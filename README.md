# Vault Community Platform

An open HashiCorp Vault learning guide, real-setup reference, and configuration generator built step by step with community feedback.

## Features

- **Learn & Troubleshoot:** Plain-English Vault guides, live search suggestions, and beginner explanations.
- **Real Examples:** End-to-end flows for EC2 with Jenkins pipelines, Kubernetes with dynamic databases, AWS IAM, GitHub Actions, and AppRole.
- **Connect an App:** Platform prerequisites (AWS Account ID & IAM Role ARN, Kubernetes ServiceAccount, Jenkins Credential ID), HCL policies, CLI setup commands, and starter code.
- **Policy Builder:** Multi-path HCL policy generator with KV v2 `/data/` and `/metadata/` support plus an HCL policy checker.
- **Fix an Error:** Common Vault errors (`403`, `invalid secret_id`, `lease expired`, `503 sealed`) with customizable diagnostic commands.

## Run Locally

Open `index.html` directly in your browser, or run a local static server:

```bash
python -m http.server 8080
```

## Contribute & Feedback

Want to add a setup, fix a mistake, or request a feature?
- Read [CONTRIBUTING.md](CONTRIBUTING.md) for what to contribute and how to submit changes.
- [Open an Issue](https://github.com/iml0kesh/vault-community-platform/issues/new) to share feedback or request a configuration.
