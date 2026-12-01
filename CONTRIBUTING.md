# Contributing to Vault Community Platform

Thanks for helping make HashiCorp Vault easier for everyone. We are growing this project step by step from community feedback, and contributions of all sizes are welcome.

---

## What You Can Contribute

1. **New Real-World Setup Examples**
   - Add common setups (for example: GitLab CI with JWT, Terraform Cloud, Docker Compose, Spring Boot, Azure/GCP auth) to `SCENARIOS` in `js/diagrams.js`.
2. **New Languages & App Integration Snippets**
   - Add starter code for Go, Node.js, C#, or Terraform inside `buildSnippet()` in `js/onboard.js`.
3. **More Troubleshooting Fixes**
   - Add real errors, root causes, and diagnostic CLI commands to `TROUBLESHOOT_CASES` in `js/data.js`.
4. **Beginner-Friendly Q&A Guides & Policy Templates**
   - Add clear explanations to `QA_ARTICLES` or ready-made policy templates to `POLICY_PRESETS` in `js/data.js`.
5. **Bug Reports, Typos, & UI Feedback**
   - Notice a wrong path, confusing wording, or mobile layout issue? Open an issue or send a quick fix.

---

## Where Things Live

```text
├── index.html             # Page layout and tabs
├── favicon.svg            # Site icon
├── assets/devsecops-bg.svg# Subtle background pattern
├── css/styles.css         # Light/dark theme and responsive layout
└── js/
    ├── data.js            # Auth methods, secret engines, Q&A, presets, error playbooks
    ├── diagrams.js        # Real setup examples and flow diagram builder
    ├── policy.js          # HCL policy generator and linter
    ├── onboard.js         # App setup generator and starter code snippets
    ├── search.js          # Client-side search and credential paste guard
    └── app.js             # UI interactions and tab controller
```

---

## How to Submit a Change

1. **Fork & clone** the repository:
   ```bash
   git clone https://github.com/iml0kesh/vault-community-platform.git
   cd vault-community-platform
   ```
2. **Edit** the relevant files (no build step or dependencies needed, just open `index.html` in your browser to test on desktop and mobile sizes).
3. **Keep security & quality in mind**:
   - Never include real passwords, tokens, keys, or internal company secrets.
   - Use plain, beginner-friendly explanations wherever possible.
4. **Open a Pull Request** describing what you added or fixed, or **Open an Issue** if you want to request a new setup first.
