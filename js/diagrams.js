/**
 * Real-World Vault Integration Scenarios & Clean Responsive Flow Diagrams.
 * Uses semantic HTML/CSS cards + arrows so labels wrap cleanly without edge overflow.
 */
window.VaultDiagrams = (function () {
  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Renders a minimal, non-overflowing step flow using responsive HTML nodes.
   */
  function renderFlowSvg({ nodes, arrows, note }) {
    const stepsHtml = nodes.map((n, i) => {
      const arrow = arrows && arrows.find(a => a.from === i && a.to === i + 1);
      const arrowHtml = i < nodes.length - 1
        ? `<div class="flow-connector" aria-hidden="true">
             <span class="flow-arrow-label">${arrow ? esc(arrow.label) : ""}</span>
             <span class="flow-arrow-line"></span>
           </div>`
        : "";

      return `
        <div class="flow-node flow-accent-${esc(n.accent || "blue")}">
          <div class="flow-node-head">
            <span class="flow-step-num">${i + 1}</span>
            <span class="flow-node-title">${esc(n.title)}</span>
          </div>
          <div class="flow-node-sub">${esc(n.sub)}</div>
        </div>
        ${arrowHtml}`;
    }).join("");

    const returnArrow = arrows && arrows.find(a => a.lane === "bottom");
    const returnHtml = returnArrow
      ? `<div class="flow-return-note">
           <span class="flow-return-badge">${returnArrow.dashed ? "Alternative" : "Result"}</span>
           <span>${esc(returnArrow.label)}</span>
         </div>`
      : (note ? `<div class="flow-return-note"><span>${esc(note)}</span></div>` : "");

    return `
      <div class="flow-diagram" role="region" aria-label="Architecture flow">
        <div class="flow-track">${stepsHtml}</div>
        ${returnHtml}
      </div>`;
  }

  /**
   * Builds a live connection flow for the Connect an App builder.
   */
  function renderLiveOnboardSvg(plan) {
    const platformShort = plan.auth.bestFor.split(",")[0];
    return renderFlowSvg({
      nodes: [
        { title: platformShort, sub: `Role: ${plan.roleName}`, accent: "blue" },
        { title: plan.auth.name, sub: `auth/${plan.auth.mount}/login`, accent: "purple" },
        { title: "Policy Check", sub: plan.policyName, accent: "gold" },
        { title: plan.engine.name, sub: plan.secretPath, accent: "green" }
      ],
      arrows: [
        { from: 0, to: 1, label: "Proves identity" },
        { from: 1, to: 2, label: "Issues token" },
        { from: 2, to: 3, label: "Checks path" },
        { from: 3, to: 0, label: "Vault returns the requested secret back to your app", lane: "bottom" }
      ]
    });
  }

  const SCENARIOS = [
    {
      id: "ec2-jenkins-pipeline",
      badge: "CI/CD + AWS",
      title: "Jenkins hosted on AWS EC2 fetching secrets from Vault for pipelines",
      keywords: ["ec2", "aws", "jenkins", "jenkinsfile", "pipeline", "hosted", "ci/cd", "iam", "approle", "feed"],
      summary: "Your Jenkins server runs on an AWS EC2 instance and pipelines need Vault secrets without storing passwords in Jenkinsfiles.",
      recommendedStack: { platform: "aws", engine: "kv2", stack: "jenkins" },
      diagram: {
        nodes: [
          { title: "EC2 + Jenkins", sub: "Attached IAM Role", accent: "blue" },
          { title: "AWS Auth in Vault", sub: "Checks Role ARN", accent: "purple" },
          { title: "Policy & KV Engine", sub: "jenkins-prod-policy", accent: "gold" },
          { title: "Jenkins Pipeline", sub: "Masked env variables", accent: "green" }
        ],
        arrows: [
          { from: 0, to: 1, label: "IAM proof" },
          { from: 1, to: 2, label: "Issues token" },
          { from: 2, to: 3, label: "Reads secret" },
          { from: 0, to: 3, label: "If you prefer Jenkins Credentials instead of EC2 IAM, use AppRole with the HashiCorp Vault Plugin", lane: "bottom", dashed: true }
        ]
      },
      prerequisites: [
        "EC2 instance running Jenkins has an AWS IAM Role attached (for example arn:aws:iam::123456789012:role/jenkins-ec2-role)",
        "Network access from EC2 to Vault on port 8200",
        "Optional (if using AppRole instead of IAM): HashiCorp Vault Jenkins Plugin installed"
      ],
      walkthrough: [
        "Best approach on EC2: Attach an AWS IAM Role to the EC2 instance hosting Jenkins, and bind that IAM Role ARN in Vault AWS Auth. During the pipeline build, `vault login -method=aws` proves the EC2 identity through AWS STS without saving any static password in Jenkins.",
        "Alternative approach with the Jenkins Plugin: Create an AppRole in Vault (`auth/approle/role/jenkins-ci`), save the RoleID and SecretID once in Jenkins Credentials, and wrap your build stage in `withVault(...)` so secrets are masked in logs."
      ],
      snippetTitle: "Jenkinsfile using EC2 AWS IAM Auth (no stored Jenkins passwords)",
      snippet: `// Jenkinsfile running on AWS EC2 with an attached IAM Role
pipeline {
  agent any
  environment {
    VAULT_ADDR = 'https://vault.internal:8200'
  }
  stages {
    stage('Fetch Secrets & Deploy') {
      steps {
        sh '''
          export VAULT_TOKEN=$(vault login -method=aws -token-only role=jenkins-ec2-prod)
          API_KEY=$(vault kv get -field=API_KEY kv/payments/prod/config)
          ./deploy.sh
        '''
      }
    }
  }
}`
    },
    {
      id: "k8s-pod-dynamic-db",
      badge: "Kubernetes + DB",
      title: "Kubernetes microservice reading dynamic database passwords",
      keywords: ["kubernetes", "k8s", "eks", "gke", "pod", "microservice", "database", "postgres", "oracle", "agent", "injector"],
      summary: "Pods in Kubernetes log in automatically with their ServiceAccount token, and Vault creates temporary database logins for them.",
      recommendedStack: { platform: "kubernetes", engine: "database", stack: "k8s-agent" },
      diagram: {
        nodes: [
          { title: "Kubernetes Pod", sub: "ServiceAccount JWT", accent: "blue" },
          { title: "Vault K8s Auth", sub: "Verifies with K8s API", accent: "purple" },
          { title: "Vault DB Engine", sub: "Creates 1h DB user", accent: "gold" },
          { title: "Postgres / Oracle", sub: "Temporary login", accent: "green" }
        ],
        arrows: [
          { from: 0, to: 1, label: "Pod JWT" },
          { from: 1, to: 2, label: "Token + policy" },
          { from: 2, to: 3, label: "Mints user" },
          { from: 2, to: 0, label: "Vault Agent writes the fresh credentials into /vault/secrets/db.env inside the pod", lane: "bottom" }
        ]
      },
      prerequisites: [
        "Dedicated Kubernetes ServiceAccount for your app (for example orders-sa)",
        "Vault Agent Injector installed in your cluster",
        "Vault database engine configured with an admin user that can create and drop roles"
      ],
      walkthrough: [
        "When the pod starts, the Vault Agent sidecar reads the pod's native ServiceAccount token and sends it to Vault.",
        "Vault verifies that token against the Kubernetes API and returns a scoped Vault token.",
        "Vault creates a temporary database username and password valid for 1 hour and writes them to an in-memory file inside the pod."
      ],
      snippetTitle: "Bind Kubernetes ServiceAccount to a Vault role",
      snippet: `vault write auth/kubernetes/role/orders-prod \\
  bound_service_account_names="orders-sa" \\
  bound_service_account_namespaces="orders" \\
  policies="orders-prod-policy" \\
  ttl="1h"`
    },
    {
      id: "aws-ec2-iam",
      badge: "AWS Cloud",
      title: "App on AWS EC2 or ECS fetching secrets using its IAM Role",
      keywords: ["aws", "ec2", "ecs", "lambda", "iam", "arn", "kv", "secrets", "app"],
      summary: "Your EC2 or ECS app proves its identity using its attached AWS IAM Role and reads API keys or secrets from Vault without storing passwords on the server.",
      recommendedStack: { platform: "aws", engine: "kv2", stack: "python" },
      diagram: {
        nodes: [
          { title: "EC2 / ECS App", sub: "Attached IAM Role", accent: "blue" },
          { title: "AWS STS Proof", sub: "Signed CallerIdentity", accent: "purple" },
          { title: "Vault AWS Auth", sub: "Matches IAM Role ARN", accent: "gold" },
          { title: "KV v2 Secrets", sub: "API keys & config", accent: "green" }
        ],
        arrows: [
          { from: 0, to: 1, label: "Signs request" },
          { from: 1, to: 2, label: "Checks ARN" },
          { from: 2, to: 3, label: "Reads KV" },
          { from: 3, to: 0, label: "App receives the secrets it is allowed to read without keeping static Vault passwords on disk", lane: "bottom" }
        ]
      },
      prerequisites: [
        "12-digit AWS Account ID and full IAM Role ARN attached to EC2 or ECS",
        "Vault server allowed to call AWS STS GetCallerIdentity",
        "Network access from EC2 or ECS to Vault on port 8200"
      ],
      walkthrough: [
        "Your app signs a lightweight AWS STS request using the IAM Role already attached to your EC2 instance or ECS task.",
        "Vault verifies that signed proof with AWS STS to confirm the exact IAM Role ARN.",
        "Once verified against `bound_iam_principal_arn`, Vault returns a short-lived token so your app can read its secrets."
      ],
      snippetTitle: "Bind an AWS IAM Role ARN in Vault",
      snippet: `vault write auth/aws/role/billing-prod \\
  auth_type="iam" \\
  bound_iam_principal_arn="arn:aws:iam::123456789012:role/billing-ec2-role" \\
  policies="billing-prod-policy" \\
  ttl="1h"`
    },
    {
      id: "github-actions-oidc",
      badge: "CI/CD OIDC",
      title: "GitHub Actions fetching deploy secrets with zero stored tokens",
      keywords: ["github", "actions", "oidc", "jwt", "cicd", "pipeline", "deploy", "zero secret"],
      summary: "GitHub issues a one-time OIDC token for each workflow job, and Vault checks the repo and environment before returning secrets.",
      recommendedStack: { platform: "jwt_oidc", engine: "kv2", stack: "github-action" },
      diagram: {
        nodes: [
          { title: "GitHub Actions", sub: "id-token: write", accent: "blue" },
          { title: "GitHub OIDC", sub: "Signed job token", accent: "purple" },
          { title: "Vault JWT Auth", sub: "Checks repo & env", accent: "gold" },
          { title: "KV v2 Secrets", sub: "Deploy keys", accent: "green" }
        ],
        arrows: [
          { from: 0, to: 1, label: "Requests JWT" },
          { from: 1, to: 2, label: "Logs into Vault" },
          { from: 2, to: 3, label: "Reads KV" },
          { from: 3, to: 0, label: "Secrets are exported as masked variables only for that workflow run", lane: "bottom" }
        ]
      },
      prerequisites: [
        "GitHub organization and repository name (for example acme/payments)",
        "Workflow permission `id-token: write` enabled",
        "Network reachability from GitHub runners to your Vault URL"
      ],
      walkthrough: [
        "You do not store any long-lived Vault password or token in GitHub Repository Secrets.",
        "During the job, `hashicorp/vault-action` requests a short-lived signed JWT from GitHub containing the repository and environment claims.",
        "Vault verifies those claims and returns the secrets permitted by your policy."
      ],
      snippetTitle: "Restrict a Vault JWT role to one repo and environment",
      snippet: `vault write auth/jwt/role/payments-prod \\
  role_type="jwt" \\
  bound_audiences="https://github.com/acme" \\
  bound_claims='{"repository":"acme/payments","environment":"prod"}' \\
  user_claim="repository" \\
  policies="payments-prod-policy" \\
  ttl="15m"`
    },
    {
      id: "vm-approle-wrapping",
      badge: "VM / On-Prem",
      title: "Virtual machine or on-prem server connecting with AppRole",
      keywords: ["vm", "virtual machine", "bare metal", "on-prem", "approle", "role_id", "secret_id", "wrap", "java", "python"],
      summary: "When a server has no cloud IAM or Kubernetes identity, use AppRole with a wrapped SecretID for safe delivery.",
      recommendedStack: { platform: "approle", engine: "kv2", stack: "python" },
      diagram: {
        nodes: [
          { title: "Deploy Tool", sub: "Requests wrapped token", accent: "purple" },
          { title: "Vault Cubbyhole", sub: "Single-use wrapper", accent: "gold" },
          { title: "VM Application", sub: "Unwraps & logs in", accent: "blue" },
          { title: "Vault Secrets", sub: "KV / DB / LDAP", accent: "green" }
        ],
        arrows: [
          { from: 0, to: 1, label: "Wraps SecretID" },
          { from: 1, to: 2, label: "Unwraps once" },
          { from: 2, to: 3, label: "Reads secret" }
        ]
      },
      prerequisites: [
        "Target server can reach Vault on port 8200",
        "RoleID configured on the server and SecretID delivered via Ansible or deployment script",
        "App or Vault Agent configured to renew tokens before expiration"
      ],
      walkthrough: [
        "Your deployment tool asks Vault for a wrapped SecretID (`-wrap-ttl=5m`) so the actual secret does not appear in logs.",
        "The target server unwraps that single-use token to get the real `secret_id` and logs in with `role_id` + `secret_id`.",
        "If anyone else unwraps the token first, the server's unwrap fails immediately so tampering is obvious."
      ],
      snippetTitle: "Wrapped AppRole SecretID workflow",
      snippet: `# 1. Wrap SecretID for 5 minutes during deployment
vault write -wrap-ttl=5m -f auth/approle/role/payments-prod/secret-id

# 2. Target server unwraps once and logs in
SECRET_ID=$(vault unwrap -field=secret_id <wrapping_token>)
vault write auth/approle/login role_id="$ROLE_ID" secret_id="$SECRET_ID"`
    }
  ];

  return { renderFlowSvg, renderLiveOnboardSvg, SCENARIOS };
})();
