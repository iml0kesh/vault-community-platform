/**
 * Public HashiCorp Vault Community Knowledge Base & Catalogs.
 * Loaded directly in browser, zero backend, zero AI model, zero network calls.
 */
window.VAULT_DATA = {
  SENSITIVE_PATTERNS: [
    { label: "Vault Token (hvs./hvb./s.)", regex: /\b(hvs\.[A-Za-z0-9_-]{10,}|hvb\.[A-Za-z0-9_-]{10,}|s\.[A-Za-z0-9]{16,})\b/ },
    { label: "AWS Access Key", regex: /\bAKIA[0-9A-Z]{16}\b/ },
    { label: "Private Key Block", regex: /-----BEGIN\s+[A-Z ]*PRIVATE KEY-----/ },
    { label: "Inline Password / Secret", regex: /\b(password|passwd|secret_id|api[_-]?key|token|secret)\s*[:=]\s*["']?[^\s"']{6,}/i }
  ],

  AUTH_METHODS: {
    approle: {
      id: "approle",
      name: "AppRole Auth",
      mount: "approle",
      badge: "Machine-to-Machine",
      bestFor: "VMs, Bare-metal servers, Cron/Batch jobs, On-prem services",
      summary: "Authenticates machines using a static RoleID (identity) paired with a short-lived, rotatable SecretID (credential).",
      why: "Ideal when workloads don't have a cloud IAM identity or Kubernetes ServiceAccount. Separating RoleID from SecretID prevents single-file credential leaks.",
      prerequisites: [
        "AppRole auth enabled in Vault (auth/approle/)",
        "Secure delivery method for SecretID (Ansible, systemd env file, or response-wrapped token)",
        "Network access from the VM/server to VAULT_ADDR (usually port 8200)"
      ],
      adminCli: ({ app, env, policyName }) => `# 1. Enable AppRole auth method (once per cluster/namespace)
vault auth enable approle

# 2. Create an AppRole bound to your policy
vault write auth/approle/role/${app}-${env} \\
  token_policies="${policyName}" \\
  token_ttl="1h" \\
  token_max_ttl="4h" \\
  secret_id_ttl="24h" \\
  secret_id_num_uses=0

# 3. Fetch RoleID (non-sensitive identifier)
vault read auth/approle/role/${app}-${env}/role-id

# 4. Generate SecretID (sensitive, deliver securely!)
vault write -f auth/approle/role/${app}-${env}/secret-id`
    },

    jenkins: {
      id: "jenkins",
      name: "Jenkins Pipeline (AppRole Auth)",
      mount: "approle",
      badge: "CI/CD Pipeline",
      bestFor: "Jenkins declarative/scripted pipelines & build agents",
      summary: "Jenkins authenticates to Vault via AppRole (stored as a Jenkins Credential) and injects secrets into build steps using the HashiCorp Vault Plugin.",
      why: "Keeps secrets out of Jenkinsfiles and console logs, Vault Plugin automatically masks fetched secrets and issues short-lived tokens per build.",
      prerequisites: [
        "HashiCorp Vault Jenkins Plugin installed on your Jenkins controller",
        "Jenkins Credential of kind 'Vault AppRole Credential' (with RoleID & SecretID)",
        "Network connectivity from Jenkins controller & build agents to VAULT_ADDR",
        "A Vault AppRole bound to your pipeline policy"
      ],
      adminCli: ({ app, env, policyName, jenkinsCredId }) => `# 1. Enable AppRole auth method (if not already enabled)
vault auth enable approle

# 2. Create an AppRole dedicated to this Jenkins pipeline
vault write auth/approle/role/jenkins-${app}-${env} \\
  token_policies="${policyName}" \\
  token_ttl="30m" \\
  token_max_ttl="2h" \\
  secret_id_ttl="720h"

# 3. Read RoleID & SecretID to store in Jenkins Credential ID "${jenkinsCredId || "vault-approle-cred"}"
vault read auth/approle/role/jenkins-${app}-${env}/role-id
vault write -f auth/approle/role/jenkins-${app}-${env}/secret-id`
    },

    kubernetes: {
      id: "kubernetes",
      name: "Kubernetes Auth",
      mount: "kubernetes",
      badge: "Cloud-Native Pods",
      bestFor: "Kubernetes Pods, EKS, GKE, AKS, OpenShift, Helm workloads",
      summary: "Pods authenticate automatically using their mounted Kubernetes ServiceAccount JWT token, no static passwords or SecretIDs to distribute.",
      why: "Zero secret-zero problem: Kubernetes already issues projected ServiceAccount tokens to every pod, and Vault validates them against the K8s TokenReview API.",
      prerequisites: [
        "Dedicated Kubernetes ServiceAccount in your target K8s namespace",
        "Kubernetes Cluster API host URL (reachable from Vault)",
        "Vault TokenReviewer ServiceAccount with 'system:auth-delegator' ClusterRoleBinding",
        "Kubernetes CA certificate configured in Vault auth/kubernetes/config"
      ],
      adminCli: ({ app, env, namespace, policyName, k8sSa }) => `# 1. Enable Kubernetes auth method (once per cluster)
vault auth enable kubernetes

# 2. Configure Vault to talk to Kubernetes API (cluster admin step)
vault write auth/kubernetes/config \\
  kubernetes_host="https://kubernetes.default.svc:443"

# 3. Bind ServiceAccount + namespace to your Vault policy
vault write auth/kubernetes/role/${app}-${env} \\
  bound_service_account_names="${k8sSa || `${app}-sa`}" \\
  bound_service_account_namespaces="${namespace}" \\
  policies="${policyName}" \\
  ttl="1h"`
    },

    aws: {
      id: "aws",
      name: "AWS IAM Auth",
      mount: "aws",
      badge: "Cloud Identity",
      bestFor: "AWS EC2, ECS, Fargate, AWS Lambda",
      summary: "Workloads prove their identity using signed AWS STS GetCallerIdentity requests derived from their attached IAM Role.",
      why: "No credentials stored on disk or in environment variables. Vault verifies the cryptographically signed IAM identity directly with AWS STS.",
      prerequisites: [
        "Your 12-digit AWS Account ID",
        "An IAM Role created and attached to your EC2 instance profile, ECS task role, or Lambda",
        "Full IAM Role ARN (arn:aws:iam::<ACCOUNT_ID>:role/<ROLE_NAME>)",
        "Vault server IAM permissions to call sts:GetCallerIdentity / iam:GetRole"
      ],
      adminCli: ({ app, env, policyName, awsAccountId, awsRoleName }) => {
        const acct = awsAccountId || "123456789012";
        const rName = awsRoleName || `${app}-${env}-role`;
        return `# 1. Enable AWS auth method (once)
vault auth enable aws

# 2. Create a Vault role bound to your exact AWS IAM Role ARN
vault write auth/aws/role/${app}-${env} \\
  auth_type="iam" \\
  bound_iam_principal_arn="arn:aws:iam::${acct}:role/${rName}" \\
  policies="${policyName}" \\
  ttl="1h" \\
  max_ttl="4h"`;
      }
    },

    jwt_oidc: {
      id: "jwt_oidc",
      name: "JWT / OIDC Auth",
      mount: "jwt",
      badge: "CI/CD & Federated",
      bestFor: "GitHub Actions OIDC, GitLab CI, Terraform Cloud, SSO Developers",
      summary: "Validates cryptographically signed OIDC/JWT tokens issued by CI/CD providers or identity providers (Okta, Entra ID, Keycloak).",
      why: "Eliminates long-lived CI/CD secrets completely, GitHub Actions or GitLab mints a short-lived OIDC JWT per workflow job.",
      prerequisites: [
        "GitHub Organization & Repository name (e.g. my-org/payment-service)",
        "Workflow job must declare 'permissions: id-token: write'",
        "OIDC discovery URL configured in Vault (https://token.actions.githubusercontent.com)"
      ],
      adminCli: ({ app, env, policyName, ghRepo }) => {
        const repo = ghRepo || `my-org/${app}`;
        const org = repo.includes("/") ? repo.split("/")[0] : "my-org";
        return `# 1. Enable JWT auth method (once)
vault auth enable jwt

# 2. Configure OIDC discovery (GitHub Actions example)
vault write auth/jwt/config \\
  oidc_discovery_url="https://token.actions.githubusercontent.com" \\
  bound_issuer="https://token.actions.githubusercontent.com"

# 3. Create role restricted to your exact repository & environment
vault write auth/jwt/role/${app}-${env} \\
  role_type="jwt" \\
  bound_audiences="https://github.com/${org}" \\
  bound_claims='{"repository":"${repo}","environment":"${env}"}' \\
  user_claim="repository" \\
  policies="${policyName}" \\
  ttl="15m"`;
      }
    },

    github: {
      id: "github",
      name: "GitHub Auth (PAT)",
      mount: "github",
      badge: "Team / Legacy CI",
      bestFor: "Developer CLI access or GitHub Org team-based authentication",
      summary: "Authenticates users or automation belonging to a specific GitHub organization and team using a GitHub Personal Access Token.",
      why: "Simple way to map existing GitHub organization teams directly to Vault policies without setting up a separate IdP. (For Actions pipelines, prefer JWT/OIDC.)",
      prerequisites: [
        "GitHub Organization name and team slug",
        "GitHub token with read:org scope"
      ],
      adminCli: ({ app, env, policyName }) => `# 1. Enable GitHub auth method
vault auth enable github

# 2. Point Vault at your GitHub Organization
vault write auth/github/config organization="my-org"

# 3. Map a GitHub team to your Vault policy
vault write auth/github/map/teams/${app}-${env}-team value="${policyName}"`
    },

    userpass: {
      id: "userpass",
      name: "Userpass Auth",
      mount: "userpass",
      badge: "Local Dev / Sandbox",
      bestFor: "Local development, testing, learning environments",
      summary: "Built-in username/password authentication inside Vault. Great for labs and local testing; use OIDC/AppRole/Cloud IAM for production.",
      why: "Zero external dependencies, works out of the box in `vault server -dev` or sandbox clusters.",
      prerequisites: ["Vault admin access to create local test user"],
      adminCli: ({ app, env, policyName }) => `# 1. Enable userpass auth method
vault auth enable userpass

# 2. Create a local dev user with your policy
vault write auth/userpass/users/${app}-dev \\
  password="CHANGE_ME_LOCAL_ONLY" \\
  policies="${policyName}"`
    }
  },

  SECRET_ENGINES: {
    kv2: {
      id: "kv2",
      name: "KV Secrets Engine v2",
      mount: "kv",
      type: "Static & Versioned",
      summary: "Stores arbitrary key-value secrets (API keys, webhook secrets, third-party tokens) with version history, soft-delete, and check-and-set.",
      defaultPath: (app, env) => `kv/data/${app}/${env}/*`,
      metadataPath: (app, env) => `kv/metadata/${app}/${env}/*`,
      adminCli: ({ app, env }) => `# Enable KV v2 (skip if already mounted at kv/)
vault secrets enable -path=kv kv-v2

# Write a sample secret (notice 'kv put', Vault adds /data/ automatically)
vault kv put kv/${app}/${env}/config \\
  API_ENDPOINT="https://api.example.com" \\
  FEATURE_FLAG="true"`
    },

    kv1: {
      id: "kv1",
      name: "KV Secrets Engine v1",
      mount: "kv1",
      type: "Static (Unversioned)",
      summary: "Lightweight key-value store without versioning overhead. Policy paths do NOT use /data/.",
      defaultPath: (app, env) => `kv1/${app}/${env}/*`,
      adminCli: ({ app, env }) => `# Enable KV v1
vault secrets enable -path=kv1 -version=1 kv

# Write a sample secret
vault kv put kv1/${app}/${env}/config API_KEY="demo-placeholder"`
    },

    database: {
      id: "database",
      name: "Database Secrets Engine",
      mount: "database",
      type: "Dynamic Short-Lived",
      summary: "Generates unique, short-lived credentials on demand for PostgreSQL, MySQL, Oracle, MongoDB, or MSSQL and revokes them automatically when the lease expires.",
      defaultPath: (app, env) => `database/creds/${app}-${env}-role`,
      adminCli: ({ app, env }) => `# 1. Enable Database secrets engine
vault secrets enable database

# 2. Configure DB connection (PostgreSQL example)
vault write database/config/${app}-${env}-db \\
  plugin_name=postgresql-database-plugin \\
  allowed_roles="${app}-${env}-role" \\
  connection_url="postgresql://{{username}}:{{password}}@db.internal:5432/appdb?sslmode=require" \\
  username="vault_admin" \\
  password="ROTATE_VIA_VAULT_ROOT"

# 3. Create dynamic role (1h TTL, 24h max)
vault write database/roles/${app}-${env}-role \\
  db_name="${app}-${env}-db" \\
  creation_statements="CREATE ROLE \\"{{name}}\\" WITH LOGIN PASSWORD '{{password}}' VALID UNTIL '{{expiration}}'; GRANT SELECT ON ALL TABLES IN SCHEMA public TO \\"{{name}}\\";" \\
  default_ttl="1h" \\
  max_ttl="24h"`
    },

    ldap: {
      id: "ldap",
      name: "LDAP / Active Directory Engine",
      mount: "ldap",
      type: "Dynamic / Auto-Rotated",
      summary: "Manages and automatically rotates Active Directory / OpenLDAP service account passwords or generates dynamic LDAP accounts.",
      defaultPath: (app, env) => `ldap/static-cred/${app}-${env}-svc`,
      adminCli: ({ app, env }) => `# 1. Enable LDAP secrets engine
vault secrets enable ldap

# 2. Configure LDAP directory connection
vault write ldap/config \\
  binddn="CN=vault-bind,OU=ServiceAccounts,DC=corp,DC=local" \\
  bindpass="ROTATE_AFTER_SETUP" \\
  url="ldaps://ad.corp.local:636"

# 3. Register auto-rotated static service account
vault write ldap/static-roles/${app}-${env}-svc \\
  dn="CN=${app}-svc,OU=ServiceAccounts,DC=corp,DC=local" \\
  username="${app}-svc" \\
  rotation_period="24h"`
    },

    pki: {
      id: "pki",
      name: "PKI Secrets Engine",
      mount: "pki_int",
      type: "Dynamic TLS Certs",
      summary: "Issues short-lived X.509 TLS certificates dynamically, eliminating manual CSR workflows and expired cert outages.",
      defaultPath: (app, env) => `pki_int/issue/${app}-${env}-dot-com`,
      adminCli: ({ app, env }) => `# 1. Enable PKI intermediate mount
vault secrets enable -path=pki_int pki

# 2. Create certificate issuing role
vault write pki_int/roles/${app}-${env}-dot-com \\
  allowed_domains="${app}.internal,example.com" \\
  allow_subdomains=true \\
  max_ttl="72h"`
    },

    transit: {
      id: "transit",
      name: "Transit Secrets Engine",
      mount: "transit",
      type: "Encryption as a Service",
      summary: "Encrypts, decrypts, signs, and hashes application data in transit/at rest without ever exposing the encryption keys outside Vault.",
      defaultPath: (app, env) => `transit/encrypt/${app}-${env}-key`,
      adminCli: ({ app, env }) => `# 1. Enable Transit secrets engine
vault secrets enable transit

# 2. Create named encryption key
vault write -f transit/keys/${app}-${env}-key`
    }
  },

  POLICY_PRESETS: [
    {
      id: "kv2-ro",
      name: "KV v2 Read-Only App",
      desc: "Standard least-privilege read access for KV v2 + metadata listing",
      rules: [
        { engine: "kv2", mount: "kv", path: "payments/prod/*", caps: ["read"], includeMeta: true, metaCaps: ["list"] }
      ]
    },
    {
      id: "kv2-crud",
      name: "KV v2 Full CRUD + Delete",
      desc: "Read, create, update, and soft-delete secrets on KV v2",
      rules: [
        { engine: "kv2", mount: "kv", path: "payments/dev/*", caps: ["create", "read", "update", "delete"], includeMeta: true, metaCaps: ["list", "read", "delete"] }
      ]
    },
    {
      id: "db-dynamic",
      name: "Dynamic DB Credentials",
      desc: "Generate short-lived database logins from a DB role",
      rules: [
        { engine: "database", mount: "database", path: "creds/payments-prod-role", caps: ["read"], includeMeta: false, metaCaps: [] }
      ]
    },
    {
      id: "pki-issue",
      name: "PKI Certificate Issuer",
      desc: "Issue TLS certs from an intermediate PKI role",
      rules: [
        { engine: "pki", mount: "pki_int", path: "issue/payments-internal", caps: ["create", "update"], includeMeta: false, metaCaps: [] }
      ]
    },
    {
      id: "transit-crypto",
      name: "Transit Encrypt & Decrypt",
      desc: "Use Vault Encryption-as-a-Service without touching raw keys",
      rules: [
        { engine: "transit", mount: "transit", path: "encrypt/orders-key", caps: ["update"], includeMeta: false, metaCaps: [] },
        { engine: "transit", mount: "transit", path: "decrypt/orders-key", caps: ["update"], includeMeta: false, metaCaps: [] }
      ]
    },
    {
      id: "multi-engine",
      name: "Multi-Engine Microservice",
      desc: "KV v2 static config + Dynamic DB creds + Transit encryption",
      rules: [
        { engine: "kv2", mount: "kv", path: "orders/prod/*", caps: ["read"], includeMeta: true, metaCaps: ["list"] },
        { engine: "database", mount: "database", path: "creds/orders-prod-db", caps: ["read"], includeMeta: false, metaCaps: [] },
        { engine: "transit", mount: "transit", path: "encrypt/orders-pii", caps: ["update"], includeMeta: false, metaCaps: [] }
      ]
    }
  ],

  TROUBLESHOOT_CASES: [
    {
      id: "kv2-missing-data",
      title: "403 Permission Denied on KV v2 Read (Missing /data/)",
      tags: ["403", "permission denied", "kv", "kv2", "policy", "read"],
      severity: "Very Common",
      symptoms: "vault kv get kv/myapp/config fails with 403 permission denied, even though your policy has path \"kv/myapp/*\".",
      cause: "KV v2 routes secrets under /data/ and metadata under /metadata/. The CLI adds /data/ automatically, so policies written without /data/ never match.",
      fixSteps: [
        "Update your HCL policy path from kv/myapp/* to kv/data/myapp/*.",
        "If users need `vault kv list`, add a separate block for kv/metadata/myapp/* with capabilities = [\"list\"].",
        "Verify what capabilities your current token actually has."
      ],
      commands: ({ role, policy, path }) => `# Inspect current token's policies
vault token lookup

# Test exact capability on the real KV v2 HTTP path
vault token capabilities ${path ? path : "kv/data/myapp/config"}

# Inspect the attached policy
vault policy read ${policy || "myapp-policy"}`
    },
    {
      id: "approle-invalid-secret-id",
      title: "AppRole Login Failing: invalid secret_id",
      tags: ["approle", "secret_id", "invalid", "400", "expired", "num_uses"],
      severity: "Common",
      symptoms: "POST /v1/auth/approle/login returns 'invalid secret_id' or 'failed to validate SecretID'.",
      cause: "The SecretID expired (secret_id_ttl), exceeded its allowed usage count (secret_id_num_uses), or belongs to a different role/namespace.",
      fixSteps: [
        "Check role settings (secret_id_ttl and secret_id_num_uses).",
        "Verify VAULT_NAMESPACE matches the namespace where the AppRole lives.",
        "Generate a fresh SecretID and update your deployment secret."
      ],
      commands: ({ role }) => `# Inspect role TTL & usage limits
vault read auth/approle/role/${role || "myapp-role"}

# Generate a fresh SecretID
vault write -f auth/approle/role/${role || "myapp-role"}/secret-id`
    },
    {
      id: "approle-invalid-role-id",
      title: "AppRole Login Failing: invalid role_id",
      tags: ["approle", "role_id", "invalid", "400"],
      severity: "Common",
      symptoms: "AppRole login fails with 'invalid role_id' or role cannot be found.",
      cause: "Wrong role_id string, extra trailing whitespace/newline when read from file, or wrong VAULT_NAMESPACE / auth mount path.",
      fixSteps: [
        "Trim newlines/spaces from the mounted role_id file.",
        "Re-read the canonical role_id from Vault and compare."
      ],
      commands: ({ role }) => `# Fetch the exact RoleID
vault read -field=role_id auth/approle/role/${role || "myapp-role"}/role-id`
    },
    {
      id: "k8s-auth-failed",
      title: "Kubernetes Auth Failing (403 / Invalid ServiceAccount JWT)",
      tags: ["kubernetes", "k8s", "pod", "jwt", "serviceaccount", "tokenreview", "403"],
      severity: "Common",
      symptoms: "Pod gets 'permission denied' or 'service account name not authorized' during auth/kubernetes/login.",
      cause: "ServiceAccount name or pod namespace doesn't match bound_service_account_names / bound_service_account_namespaces, OR Vault's TokenReviewer SA lacks system:auth-delegator ClusterRoleBinding.",
      fixSteps: [
        "Confirm the pod's actual ServiceAccount and Kubernetes namespace.",
        "Verify the Vault Kubernetes role bindings match exactly.",
        "Ensure Vault's reviewer token has system:auth-delegator permissions on the K8s cluster."
      ],
      commands: ({ role }) => `# Check Vault Kubernetes role bindings
vault read auth/kubernetes/role/${role || "myapp-role"}

# Check Vault Kubernetes auth config
vault read auth/kubernetes/config

# On Kubernetes: verify pod ServiceAccount
kubectl get pod <pod-name> -o jsonpath='{.spec.serviceAccountName}'`
    },
    {
      id: "token-lease-expired",
      title: "App Works at Startup Then Fails Later (Token or Lease Expired)",
      tags: ["token", "expired", "lease", "ttl", "403", "db", "database", "oracle", "postgres"],
      severity: "High Impact",
      symptoms: "Application reads secrets fine after deploy, then throws 403 or DB auth errors hours later.",
      cause: "Vault tokens and dynamic database credentials have finite TTLs. The app cached the initial token or DB password without renewing leases or re-authenticating.",
      fixSteps: [
        "Use Vault Agent (sidecar/systemd) for automatic token renewal & secret re-rendering.",
        "Or in app code, handle 403 / DB auth failure by re-authenticating and fetching fresh credentials.",
        "Check token_ttl / token_max_ttl and DB role default_ttl / max_ttl."
      ],
      commands: ({ role }) => `# Inspect token remaining TTL
vault token lookup

# Inspect DB role TTL settings
vault read database/roles/${role || "myapp-db-role"}`
    },
    {
      id: "vault-sealed",
      title: "Vault Returning 503: Vault is Sealed",
      tags: ["503", "sealed", "unseal", "shamir", "standby", "startup"],
      severity: "Cluster Outage",
      symptoms: "Every Vault request returns HTTP 503: 'Vault is sealed'.",
      cause: "Vault restarted or lost memory state. By design, Vault starts sealed until unsealed via Auto-Unseal (KMS/Cloud HSM) or Shamir unseal key threshold.",
      fixSteps: [
        "Run `vault status` to check Seal Type, Threshold, and Progress.",
        "If Shamir-sealed, operators must submit the required threshold of unseal keys.",
        "If Auto-Unseal, verify KMS permissions and network connectivity from Vault nodes."
      ],
      commands: () => `# Check seal state & unseal progress
vault status

# Submit unseal keys (Shamir mode, run threshold times with distinct keys)
vault operator unseal`
    },
    {
      id: "wrong-namespace",
      title: "Namespace Not Found / Policy Missing in Enterprise Vault",
      tags: ["namespace", "enterprise", "404", "missing", "policy", "token"],
      severity: "Common",
      symptoms: "Paths, roles, or policies return 404 or 'no policies' even though they exist.",
      cause: "VAULT_NAMESPACE header is missing or set to the wrong child namespace. Everything in Vault Enterprise is scoped to a namespace.",
      fixSteps: [
        "Export VAULT_NAMESPACE matching the exact target namespace (e.g., team-a/prod).",
        "Re-authenticate inside that namespace, tokens are scoped to the namespace where they were issued."
      ],
      commands: () => `# Verify current namespace environment variable
echo "$VAULT_NAMESPACE"

# List accessible namespaces (if permitted)
vault namespace list`
    },
    {
      id: "kv-secret-not-found",
      title: "404 No Value Found at Secret Path",
      tags: ["404", "not found", "empty", "deleted", "kv", "path"],
      severity: "Common",
      symptoms: "vault kv get returns 'No value found at ...', or API returns 404.",
      cause: "Secret doesn't exist yet, the latest version was soft-deleted, or API call omitted /data/ in the URL path.",
      fixSteps: [
        "Check metadata & version history using `vault kv metadata get`.",
        "If soft-deleted, undelete the version; if calling HTTP API directly, use /v1/<mount>/data/<path>."
      ],
      commands: ({ path }) => `# Inspect version history & deletion state
vault kv metadata get ${path ? path.replace("/data/", "/") : "kv/myapp/config"}

# List keys at parent folder
vault kv list kv/myapp/`
    }
  ],

  QA_ARTICLES: [
    {
      id: "what-is-vault",
      category: "Fundamentals",
      title: "What is HashiCorp Vault and why do teams use it?",
      keywords: ["what is vault", "hashicorp vault", "secrets management", "purpose", "intro", "overview", "beginner"],
      summary: "Think of Vault as a central, locked safe for your apps. Instead of putting passwords or API keys inside code or .env files, apps log into Vault and borrow what they need.",
      body: [
        "In most projects, teams accidentally scatter database passwords, API keys, and certificates across config files, laptops, and CI/CD variables. If one server leaks, every password has to be changed by hand.",
        "HashiCorp Vault keeps all of those secrets in one encrypted place. An app proves who it is (using its AWS role, Kubernetes identity, or an AppRole login), Vault checks its permissions (a policy), logs the access, and hands back only the secrets that app is allowed to read.",
        "Vault can also create temporary database logins on demand that expire automatically after an hour, so leaked passwords stop working on their own."
      ],
      example: `# Read a secret after logging in (every read is checked and logged)
vault kv get kv/payments/prod/stripe`
    },
    {
      id: "kv-v1-vs-v2",
      category: "Secret Engines",
      title: "Difference between KV v1 and KV v2",
      keywords: ["kv1", "kv2", "difference", "versioning", "metadata", "data path", "check and set"],
      summary: "KV v2 adds secret versioning, soft-delete/undelete, check-and-set (CAS) optimistic locking, and custom metadata, and uses /data/ and /metadata/ subpaths.",
      body: [
        "KV v1 stores raw key-value pairs directly at `<mount>/<path>` with no history. Deleting overwrites immediately and cannot be undone.",
        "KV v2 keeps version history (default 10 versions), supports soft delete + recovery (`undelete`), and separates API routes into `<mount>/data/<path>` (secret values) and `<mount>/metadata/<path>` (versions & listing).",
        "Most production teams use KV v2 because accidental overwrites can be rolled back in seconds."
      ],
      example: `# KV v2 CLI (adds /data/ behind the scenes)
vault kv get -version=2 kv/myapp/prod/config

# Equivalent HCL Policy MUST include /data/
path "kv/data/myapp/prod/*" {
  capabilities = ["read"]
}`
    },
    {
      id: "policies-explained",
      category: "Security & Access",
      title: "How Vault Policies & Capabilities Work",
      keywords: ["policy", "hcl", "capabilities", "read", "list", "create", "update", "delete", "sudo", "deny", "least privilege"],
      summary: "Vault is deny-by-default. Every token has attached HCL policies defining exact path patterns and allowed capabilities.",
      body: [
        "Capabilities map directly to HTTP operations: `read` (GET), `create` (POST/PUT new path), `update` (POST/PUT existing path), `delete` (DELETE), `list` (LIST), `patch` (PATCH), `sudo` (root-protected endpoints), and `deny` (explicitly blocks even if another policy allows).",
        "Note: There is NO `write` capability in Vault HCL! People often write `capabilities = [\"write\"]` by mistake, use `create` and `update` instead.",
        "Always follow least privilege: separate `dev`, `qa`, and `prod` paths and roles so a dev breach can never read prod secrets."
      ],
      example: `path "kv/data/orders/prod/*" {
  capabilities = ["read"]
}
path "kv/metadata/orders/prod/*" {
  capabilities = ["list"]
}`
    },
    {
      id: "dynamic-vs-static",
      category: "Secret Engines",
      title: "Dynamic Secrets vs Static Secrets (and Automatic Rotation)",
      keywords: ["dynamic", "static", "rotation", "rotate", "lease", "ttl", "oracle", "postgres", "mysql", "database"],
      summary: "Static secrets stay fixed until manually rotated. Dynamic secrets are generated on demand per application instance with an automatic expiration TTL.",
      body: [
        "With static secrets (KV), every instance shares the same password and rotating it requires coordinating app restarts.",
        "With dynamic secrets (Database, AWS, PKI), Vault connects to the target system and creates a brand-new unique username/password (or cert) for that exact lease duration (e.g., 1 hour). When the lease expires, Vault automatically drops the DB user.",
        "For systems that cannot create dynamic users (like some legacy AD accounts), Vault's LDAP/Database static-role feature can still auto-rotate the shared password on a schedule."
      ],
      example: `# Every read creates a unique, time-bombed PostgreSQL user
vault read database/creds/orders-prod-role`
    },
    {
      id: "approle-vs-k8s",
      category: "Authentication",
      title: "Which Auth Method Should I Choose? (AppRole vs Kubernetes vs AWS IAM vs OIDC)",
      keywords: ["which auth", "approle", "kubernetes", "aws", "iam", "oidc", "jwt", "github", "choose", "compare"],
      summary: "Match the auth method to where your workload already has a trusted platform identity, only fall back to AppRole when there is no cloud/orchestrator identity.",
      body: [
        "• **Kubernetes / EKS / GKE / OpenShift:** Use **Kubernetes Auth** (uses Pod ServiceAccount JWT, no SecretID to manage).",
        "• **AWS EC2 / ECS / Lambda:** Use **AWS IAM Auth** (uses signed STS identity from the IAM role).",
        "• **GitHub Actions / GitLab CI:** Use **JWT / OIDC Auth** (zero static CI secrets).",
        "• **On-prem VMs / Bare Metal / Legacy Batch:** Use **AppRole Auth** (RoleID + rotatable SecretID)."
      ],
      example: `# Rule of thumb: Avoid "Secret Zero" whenever the platform gives you an identity!`
    },
    {
      id: "seal-unseal",
      category: "Architecture",
      title: "What is Vault Sealing & Unsealing (Shamir vs Auto-Unseal)?",
      keywords: ["seal", "unseal", "shamir", "kms", "master key", "root key", "503", "storage"],
      summary: "Vault encrypts all stored data at rest. On boot it starts 'sealed' (knows storage location, cannot decrypt) until the root key is reconstructed.",
      body: [
        "In **Shamir mode**, the root key is split into N key shares requiring a threshold T (e.g., 3 of 5) to unseal after every restart.",
        "In **Auto-Unseal** (recommended for production), Vault delegates root-key decryption to a trusted cloud KMS or HSM (AWS KMS, GCP KMS, Azure Key Vault, Transit) so nodes unseal automatically on boot/autoscaling."
      ],
      example: `vault status
# Sealed: true -> run threshold unseals or check KMS auto-unseal`
    },
    {
      id: "tokens-leases-ttl",
      category: "Fundamentals",
      title: "Tokens, Leases, and TTLs Explained",
      keywords: ["token", "lease", "ttl", "max_ttl", "renew", "revoke", "expiration"],
      summary: "Every auth token and dynamic secret in Vault has a Time-To-Live (TTL) and Max TTL, enabling automatic revocation and blast-radius control.",
      body: [
        "• `ttl` / `default_ttl`: How long a token or dynamic credential remains valid before needing renewal.",
        "• `max_ttl`: Hard upper ceiling after which renewal is refused and the client must re-authenticate or fetch fresh credentials.",
        "• **Leases** allow Vault to revoke a compromised credential early (`vault lease revoke <lease_id>`) or revoke an entire prefix during an incident."
      ],
      example: `# Renew or revoke a specific dynamic secret lease
vault lease renew database/creds/orders-prod-role/abcd1234
vault lease revoke -prefix database/creds/orders-prod-role`
    },
    {
      id: "vault-agent",
      category: "Integration",
      title: "How Do Apps Integrate Without Writing Vault API Code? (Vault Agent)",
      keywords: ["vault agent", "sidecar", "injector", "template", "auto-auth", "kubernetes", "no code", "sdk", "hvac"],
      summary: "Vault Agent handles authentication, token renewal, and rendering secrets into files or env templates automatically, so apps just read a local file.",
      body: [
        "You have two main integration patterns:",
        "1. **SDK / Direct API** (`hvac` in Python, `Spring Cloud Vault` in Java, official Go/Node clients): Best when your app wants dynamic secrets in memory and handles lease renewal.",
        "2. **Vault Agent / K8s Agent Injector**: Runs alongside your app, logs in via Kubernetes/AWS/AppRole Auto-Auth, renews tokens, and writes secrets to an in-memory `tmpfs` file (or triggers a reload) with zero Vault code in your app."
      ],
      example: `# Kubernetes Pod Annotations for Vault Agent Injector
vault.hashicorp.com/agent-inject: "true"
vault.hashicorp.com/role: "orders-prod"
vault.hashicorp.com/agent-inject-secret-config: "kv/data/orders/prod/config"`
    },
    {
      id: "namespaces",
      category: "Enterprise & Multi-Tenancy",
      title: "How Vault Namespaces Work (Multi-Tenancy)",
      keywords: ["namespace", "multi-tenant", "enterprise", "isolation", "VAULT_NAMESPACE"],
      summary: "Vault Enterprise Namespaces provide isolated virtual Vault environments (own auth mounts, policies, secrets, tokens) inside one cluster.",
      body: [
        "Tokens, policies, and mounts live inside a single namespace. A token minted in `team-a/dev` cannot read secrets in `team-a/prod` or `root`.",
        "When troubleshooting missing roles or 404s in Vault Enterprise, always verify `VAULT_NAMESPACE` first!"
      ],
      example: `export VAULT_NAMESPACE="payments/prod"
vault token lookup`
    },
    {
      id: "pki-and-transit",
      category: "Secret Engines",
      title: "Beyond Passwords: PKI (TLS Certs) & Transit (Encryption-as-a-Service)",
      keywords: ["pki", "tls", "ssl", "certificate", "transit", "encrypt", "decrypt", "cryptography"],
      summary: "Vault isn't just a password vault, PKI issues dynamic TLS certificates and Transit encrypts PII/data without ever handing encryption keys to apps.",
      body: [
        "• **PKI Engine:** Acts as an internal CA. Services request short-lived TLS certs (e.g., 24h) automatically, no more manual renewals or 1-year wildcard certs.",
        "• **Transit Engine:** Apps send plaintext (e.g., SSN/card/PII) to `transit/encrypt/<key>` and store only the returned ciphertext (`vault:v1:...`) in their database. Keys stay locked inside Vault and rotate with one command."
      ],
      example: `# Encrypt plaintext via Transit (key never leaves Vault)
vault write transit/encrypt/orders-pii plaintext=$(base64 <<< "sensitive-payload")`
    },
    {
      id: "production-checklist",
      category: "Best Practices",
      title: "Vault Production & Security Best Practices Checklist",
      keywords: ["best practices", "production", "hardening", "checklist", "audit", "security", "root token"],
      summary: "Never use the root token in apps, enable audit logging, enforce least privilege, use short TTLs, and test in non-prod first.",
      body: [
        "1. **Revoke initial root tokens** after bootstrap; use scoped admin policies only when needed.",
        "2. **Enable at least one Audit Device** (`file` or `syslog`), Vault refuses requests if all audit devices fail, ensuring an unbroken audit trail.",
        "3. **Separate environments** (`dev` / `qa` / `prod`) with distinct auth roles, policies, and secret paths.",
        "4. **Enable TLS everywhere** (never disable TLS verification in production) and use Auto-Unseal + Raft snapshots for DR."
      ],
      example: `vault audit enable file file_path=/var/log/vault_audit.log`
    },
    {
      id: "response-wrapping",
      category: "Security & Access",
      title: "What is Response Wrapping (Solving the Secret-Zero Problem)?",
      keywords: ["response wrapping", "unwrap", "cubbyhole", "secret zero", "secret_id", "single use"],
      summary: "Response wrapping puts a sensitive response (like an AppRole SecretID) inside a single-use, short-lived cubbyhole token so interception is immediately detected.",
      body: [
        "When CI/CD creates a `secret_id` with `-wrap-ttl=5m`, Vault returns a single-use wrapping token instead of the raw `secret_id`.",
        "If an attacker intercepts and unwraps it first, the legitimate application's unwrap call fails immediately, alerting security that the secret was compromised in transit."
      ],
      example: `# Wrap SecretID for 5 minutes (single use)
vault write -wrap-ttl=5m -f auth/approle/role/myapp/secret-id

# App unwraps once to get the real secret_id
vault unwrap <wrapping_token>`
    },
    {
      id: "jenkins-pipeline",
      category: "CI/CD Integration",
      title: "How to Integrate Jenkins Pipelines with HashiCorp Vault",
      keywords: ["jenkins", "jenkinsfile", "pipeline", "ci/cd", "withvault", "vault plugin", "approle"],
      summary: "Install the HashiCorp Vault Jenkins Plugin, store an AppRole credential in Jenkins Credentials, and use withVault {} in your Jenkinsfile.",
      body: [
        "Prerequisites before editing your Jenkinsfile: (1) Install the 'HashiCorp Vault' plugin in Jenkins, (2) Create an AppRole + ACL policy in Vault for your pipeline, (3) Save the RoleID and SecretID in Jenkins → Manage Credentials as 'Vault AppRole Credential' (for example ID: vault-approle-cred).",
        "Inside your Declarative Pipeline, wrap your stage steps in `withVault([configuration: ..., vaultSecrets: ...])`. Jenkins authenticates at runtime, injects secrets as masked environment variables, and never prints them in build logs."
      ],
      example: `// Jenkinsfile (Declarative Pipeline)
withVault([
  configuration: [vaultUrl: 'https://vault.example.com:8200', vaultCredentialId: 'vault-approle-cred'],
  vaultSecrets: [[
    path: 'kv/data/payments/prod/config', engineVersion: 2,
    secretValues: [[envVar: 'API_KEY', vaultKey: 'api_key']]
  ]]
]) {
  sh 'echo "Deploying safely with masked API_KEY"'
}`
    },
    {
      id: "auth-prerequisites",
      category: "Authentication",
      title: "Prerequisites Needed Before Configuring Vault Auth (AWS ARN, K8s SA, Jenkins, OIDC)",
      keywords: ["prerequisites", "prereq", "arn", "account id", "iam role", "serviceaccount", "requirements", "need"],
      summary: "Every Vault auth method needs specific identity info from your platform first, like your AWS Role ARN, K8s ServiceAccount, or Jenkins Credential ID.",
      body: [
        "• **AWS IAM Auth:** You need your 12-digit AWS Account ID, an IAM Role attached to EC2/ECS/Lambda, and its full ARN (`arn:aws:iam::<ACCOUNT_ID>:role/<ROLE_NAME>`).",
        "• **Kubernetes Auth:** You need the Kubernetes ServiceAccount name, K8s namespace, Cluster API URL, and `system:auth-delegator` permission on Vault's TokenReviewer SA.",
        "• **Jenkins Pipeline:** You need the HashiCorp Vault Jenkins Plugin + AppRole RoleID/SecretID saved in Jenkins Credentials.",
        "• **GitHub Actions OIDC:** You need your `org/repo` name and `permissions: id-token: write` in the workflow YAML."
      ],
      example: `# Example AWS IAM Role ARN required by Vault AWS Auth:
arn:aws:iam::123456789012:role/payment-service-prod-role`
    }
  ],

  SYNONYMS: {
    k8s: ["kubernetes", "pod", "pods", "helm", "serviceaccount"],
    jenkins: ["jenkinsfile", "pipeline", "withvault", "ci/cd", "approle"],
    jenkinsfile: ["jenkins", "pipeline", "withvault"],
    arn: ["aws", "iam", "role", "account", "prerequisites"],
    prereq: ["prerequisites", "requirements", "need", "before"],
    prerequisites: ["prereq", "requirements", "arn", "serviceaccount"],
    db: ["database", "oracle", "postgres", "postgresql", "mysql", "sql"],
    ad: ["ldap", "active", "directory"],
    "403": ["permission", "denied", "forbidden", "policy"],
    "404": ["not", "found", "missing"],
    "503": ["sealed", "unseal"],
    auth: ["authentication", "login", "approle", "iam", "oidc", "jwt"],
    env: ["environment", "dev", "qa", "prod", "staging"],
    cert: ["certificate", "tls", "ssl", "pki"],
    certs: ["certificate", "tls", "ssl", "pki"],
    encrypt: ["transit", "encryption", "decrypt"],
    rotate: ["rotation", "ttl", "lease", "dynamic"]
  }
};
