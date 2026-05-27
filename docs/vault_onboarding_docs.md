# HashiCorp Vault Onboarding Guidelines

## Introduction
Vault is our centralized secrets management platform. Before onboarding an application, you must determine its runtime environment and the type of secrets it requires.

## Supported Authentication Methods

### AppRole Authentication
AppRole is designed for machine-to-machine authentication.
- **Use Case:** Applications running on traditional VMs (like AWS EC2) or on-premise servers.
- **Prerequisites:** The application must be able to securely receive a RoleID and SecretID during deployment. 

### Kubernetes Authentication
Kubernetes auth allows pods to authenticate with Vault using their Service Account Tokens.
- **Use Case:** Applications running on EKS or custom Kubernetes clusters.
- **Prerequisites:** The pod must have a valid JWT token mounted, and a dedicated service account.

## Supported Secret Engines

### KV Secret Engine
The Key-Value (KV) secret engine is used to store static, arbitrary secrets.
- **Use Case:** API keys, static passwords, or configuration tokens.
- **Path structure:** Secrets should be stored in `kv/data/app-name/environment`.

### Oracle Database Secret Engine
This engine generates dynamic, short-lived credentials for Oracle databases.
- **Use Case:** Applications needing temporary access to Oracle DBs without hardcoding passwords.