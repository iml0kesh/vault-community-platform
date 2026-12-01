/**
 * Dynamic Vault Onboarding & Application Integration Generator.
 * Produces deterministic architecture recommendations, prerequisites,
 * HCL policy, admin CLI, starter app code snippets, and Markdown export.
 */
window.VaultOnboard = (function () {
  function slug(val, fallback) {
    return window.VaultPolicy.sanitizeSlug(val, fallback);
  }

  function buildSnippet({ stack, authId, engineId, app, env, namespace, roleName, secretPath, extra }) {
    const cleanPath = secretPath.replace(/\/\*$/, "/config");
    const cliPath = cleanPath.replace(/^kv\/data\//, "kv/");
    const k8sSa = (extra.k8sSa || "").trim() || `${app}-sa`;
    const jenkinsCredId = (extra.jenkinsCredId || "").trim() || "vault-approle-cred";

    if (stack === "jenkins") {
      const vaultBlock = engineId === "kv2" || engineId === "kv1"
        ? `            vaultSecrets: [[
              path: '${cleanPath}',
              engineVersion: ${engineId === "kv2" ? 2 : 1},
              secretValues: [
                [envVar: 'APP_API_KEY', vaultKey: 'API_KEY']
              ]
            ]]`
        : engineId === "database"
          ? `            vaultSecrets: [[
              path: 'database/creds/${app}-${env}-role',
              engineVersion: 1,
              secretValues: [
                [envVar: 'DB_USER', vaultKey: 'username'],
                [envVar: 'DB_PASS', vaultKey: 'password']
              ]
            ]]`
          : `            vaultSecrets: [[
              path: '${cleanPath}',
              engineVersion: 1,
              secretValues: [
                [envVar: 'VAULT_SECRET_VALUE', vaultKey: 'password']
              ]
            ]]`;

      return `// Jenkinsfile (Declarative Pipeline, requires "HashiCorp Vault" Jenkins Plugin)
// Prerequisite: Store RoleID & SecretID in Jenkins Credentials as "${jenkinsCredId}"
pipeline {
  agent any

  stages {
    stage('Fetch Vault Secrets & Deploy') {
      steps {
        withVault([
          configuration: [
            vaultUrl: 'https://vault.example.com:8200',${namespace !== "root" ? `\n            vaultNamespace: '${namespace}',` : ""}
            vaultCredentialId: '${jenkinsCredId}'
          ],
${vaultBlock}
        ]) {
          // Secrets are masked automatically in Jenkins console logs
          sh './deploy.sh'
        }
      }
    }
  }
}`;
    }

    if (stack === "k8s-agent") {
      const k8sSecretKey = engineId === "database"
        ? `database/creds/${app}-${env}-role`
        : engineId === "pki"
          ? `pki_int/issue/${app}-${env}-dot-com`
          : cleanPath;
      return `# Kubernetes Deployment Pod Annotations (Vault Agent Injector)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${app}
  namespace: ${namespace}
spec:
  template:
    metadata:
      annotations:
        vault.hashicorp.com/agent-inject: "true"
        vault.hashicorp.com/role: "${roleName}"
        vault.hashicorp.com/agent-inject-secret-app.env: "${k8sSecretKey}"
        vault.hashicorp.com/agent-inject-template-app.env: |
          {{- with secret "${k8sSecretKey}" -}}
          {{- range $k, $v := .Data.data }}
          export {{ $k }}="{{ $v }}"
          {{- end -}}
          {{- end }}
    spec:
      serviceAccountName: ${k8sSa}`;
    }

    if (stack === "github-action") {
      const exportPath = engineId === "kv2" ? `${cliPath} API_KEY | api_key` : `${cleanPath} username | db_user`;
      return `# .github/workflows/deploy-${env}.yml
permissions:
  id-token: write   # Required for OIDC JWT token
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: ${env}
    steps:
      - name: Import Secrets from Vault
        uses: hashicorp/vault-action@v3
        with:
          url: \${{ vars.VAULT_ADDR }}${namespace !== "root" ? `\n          namespace: ${namespace}` : ""}
          method: ${authId === "jwt_oidc" ? "jwt" : authId === "jenkins" ? "approle" : authId}
          role: ${roleName}
          secrets: |
            ${exportPath}`;
    }

    if (stack === "python") {
      const authBlock = authId === "kubernetes"
        ? `with open("/var/run/secrets/kubernetes.io/serviceaccount/token") as f:
    jwt = f.read().strip()
client.auth.kubernetes.login(role="${roleName}", jwt=jwt)`
        : authId === "aws"
          ? `import boto3
session = boto3.Session()
creds = session.get_credentials().get_frozen_credentials()
client.auth.aws.iam_login(
    access_key=creds.access_key,
    secret_key=creds.secret_key,
    session_token=creds.token,
    role="${roleName}",
)`
          : (authId === "approle" || authId === "jenkins")
            ? `client.auth.approle.login(
    role_id=os.environ["VAULT_ROLE_ID"],
    secret_id=os.environ["VAULT_SECRET_ID"],
)`
            : `client.token = os.environ["VAULT_TOKEN"]  # Exchange via OIDC/CLI`;

      const readBlock = engineId === "kv2"
        ? `secret = client.secrets.kv.v2.read_secret_version(
    mount_point="kv",
    path="${app}/${env}/config",
)
data = secret["data"]["data"]`
        : engineId === "database"
          ? `creds = client.read("database/creds/${app}-${env}-role")
db_user = creds["data"]["username"]
db_pass = creds["data"]["password"]`
          : engineId === "transit"
            ? `import base64
pt = base64.b64encode(b"sensitive-value").decode()
enc = client.secrets.transit.encrypt_data(
    name="${app}-${env}-key",
    plaintext=pt,
)
ciphertext = enc["data"]["ciphertext"]`
            : `res = client.read("${cleanPath}")
print(res["data"])`;

      return `# Python integration using official 'hvac' SDK (pip install hvac)
import os
import hvac

client = hvac.Client(
    url=os.environ["VAULT_ADDR"],${namespace !== "root" ? `\n    namespace="${namespace}",` : ""}
)

# 1. Authenticate
${authBlock}
assert client.is_authenticated()

# 2. Fetch / use secret
${readBlock}`;
    }

    if (stack === "spring") {
      const springAuth = authId === "kubernetes"
        ? `      authentication: KUBERNETES
      kubernetes:
        role: ${roleName}`
        : authId === "aws"
          ? `      authentication: AWS_IAM
      aws-iam:
        role: ${roleName}`
          : `      authentication: APPROLE
      app-role:
        role-id: \${VAULT_ROLE_ID}
        secret-id: \${VAULT_SECRET_ID}`;

      return `# Spring Cloud Vault (application.yml)
spring:
  config:
    import: vault://
  cloud:
    vault:
      uri: \${VAULT_ADDR}${namespace !== "root" ? `\n      namespace: ${namespace}` : ""}
${springAuth}
      kv:
        enabled: ${engineId === "kv2" || engineId === "kv1"}
        backend: ${engineId === "kv1" ? "kv1" : "kv"}
        default-context: ${app}/${env}`;
    }

    // Default: curl / HTTP API
    const loginEndpoint = authId === "kubernetes"
      ? `curl -s --request POST --data '{"jwt":"'"$K8S_JWT"'","role":"${roleName}"}' "$VAULT_ADDR/v1/auth/kubernetes/login"`
      : (authId === "approle" || authId === "jenkins")
        ? `curl -s --request POST --data '{"role_id":"'"$VAULT_ROLE_ID"'","secret_id":"'"$VAULT_SECRET_ID"'"}' "$VAULT_ADDR/v1/auth/approle/login"`
        : authId === "jwt_oidc"
          ? `curl -s --request POST --data '{"jwt":"'"$OIDC_JWT"'","role":"${roleName}"}' "$VAULT_ADDR/v1/auth/jwt/login"`
          : `vault login -method=${authId === "aws" ? "aws" : authId} role=${roleName}`;

    const fetchCmd = engineId === "transit"
      ? `curl -s --header "X-Vault-Token: $VAULT_TOKEN" --request POST --data '{"plaintext":"aGVsbG8="}' "$VAULT_ADDR/v1/transit/encrypt/${app}-${env}-key"`
      : `curl -s --header "X-Vault-Token: $VAULT_TOKEN" "$VAULT_ADDR/v1/${cleanPath}"`;

    return `# Shell / HTTP API integration
export VAULT_ADDR="https://vault.example.com:8200"${namespace !== "root" ? `\nexport VAULT_NAMESPACE="${namespace}"` : ""}

# 1. Authenticate and extract client token
VAULT_TOKEN=$(${loginEndpoint} | jq -r '.auth.client_token')

# 2. Call Vault secret endpoint
${fetchCmd}`;
  }

  function generatePlan(input) {
    const data = window.VAULT_DATA;
    const app = slug(input.appName, "payment-service");
    const env = slug(input.env, "prod");
    const namespace = (input.namespace || "root").trim() || "root";
    const access = input.access || "read";

    const extra = {
      awsAccountId: (input.awsAccountId || "").trim().replace(/\D+/g, ""),
      awsRoleName: (input.awsRoleName || "").trim(),
      k8sSa: (input.k8sSa || "").trim(),
      ghRepo: (input.ghRepo || "").trim(),
      jenkinsCredId: (input.jenkinsCredId || "").trim()
    };

    const auth = data.AUTH_METHODS[input.platform] || data.AUTH_METHODS.approle;
    const engine = data.SECRET_ENGINES[input.secretEngine] || data.SECRET_ENGINES.kv2;

    const policyName = `${app}-${env}-policy`;
    const roleName = auth.id === "jenkins" ? `jenkins-${app}-${env}` : `${app}-${env}`;

    const caps = access === "crud"
      ? ["create", "read", "update", "delete"]
      : engine.id === "pki"
        ? ["create", "update"]
        : engine.id === "transit"
          ? ["update"]
          : ["read"];

    const rulePath = engine.id === "kv2" || engine.id === "kv1"
      ? `${app}/${env}/*`
      : engine.id === "database"
        ? `creds/${app}-${env}-role`
        : engine.id === "ldap"
          ? `static-cred/${app}-${env}-svc`
          : engine.id === "pki"
            ? `issue/${app}-${env}-dot-com`
            : `encrypt/${app}-${env}-key`;

    const policyResult = window.VaultPolicy.generateHcl({
      policyName,
      rules: [{
        engine: engine.id,
        mount: engine.mount,
        path: rulePath,
        caps,
        includeMeta: engine.id === "kv2",
        metaCaps: access === "crud" ? ["list", "read", "delete"] : ["list"]
      }]
    });

    const secretPath = engine.defaultPath(app, env);
    const engineCli = engine.adminCli({ app, env, namespace, policyName });
    const authCli = auth.adminCli({
      app,
      env,
      namespace,
      policyName,
      awsAccountId: extra.awsAccountId,
      awsRoleName: extra.awsRoleName,
      k8sSa: extra.k8sSa,
      ghRepo: extra.ghRepo,
      jenkinsCredId: extra.jenkinsCredId
    });

    const snippet = buildSnippet({
      stack: input.stack || "python",
      authId: auth.id,
      engineId: engine.id,
      app,
      env,
      namespace,
      roleName,
      secretPath,
      extra
    });

    const prerequisites = auth.prerequisites || [];
    const checklist = [
      ...prerequisites.map(p => `Prerequisite ready: ${p}`),
      `Enable & verify ${engine.name} at mount "${engine.mount}/" in non-prod first`,
      `Write policy "${policyName}" and verify least-privilege path "${secretPath}"`,
      `Configure ${auth.name} role "${roleName}" bound to "${policyName}"`,
      `Test login + secret retrieval via CLI or ${input.stack || "app SDK"} before deploying to ${env}`
    ];

    const markdownExport = [
      `# Vault Onboarding Plan: ${app} (${env})`,
      ``,
      `- **Auth Method:** ${auth.name} (\`auth/${auth.mount}/\`)`,
      `- **Secret Engine:** ${engine.name} (\`${engine.mount}/\`)`,
      `- **Namespace:** \`${namespace}\``,
      `- **Policy Name:** \`${policyName}\``,
      `- **Role Name:** \`${roleName}\``,
      `- **Target Secret Path:** \`${secretPath}\``,
      ``,
      `## Prerequisites`,
      ...prerequisites.map(p => `- [ ] ${p}`),
      ``,
      `## HCL Policy`,
      "```hcl",
      policyResult.hcl.trim(),
      "```",
      ``,
      `## Vault Setup Commands`,
      "```bash",
      engineCli,
      "",
      policyResult.cli,
      "",
      authCli,
      "```",
      ``,
      `## Validation Checklist`,
      ...checklist.map(item => `- [ ] ${item}`)
    ].join("\n");

    return {
      app,
      env,
      namespace,
      policyName,
      roleName,
      secretPath,
      auth,
      engine,
      prerequisites,
      hcl: policyResult.hcl,
      adminCli: `${engineCli}\n\n${policyResult.cli}\n\n${authCli}`,
      snippet,
      checklist,
      markdownExport
    };
  }

  return { generatePlan };
})();
