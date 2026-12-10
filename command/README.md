# Lynx Command

Separate founder operations console for Lynx & Co. Web Studio.

## Deployment
- Cloudflare Pages project: \`lynx-command\`
- Git repository: \`TR4PMAJ/lynxleadfinder\`
- Root directory: \`command\`
- Output directory: \`public\`
- Database: Cloudflare D1 \`lynx-command-db\`, binding \`COMMAND_DB\`

## Required security setup
In Cloudflare Dashboard → Workers & Pages → lynx-command → Settings → Variables and Secrets:
1. Add \`COMMAND_ADMIN_KEY\` as an **encrypted secret** for Production and Preview.
2. Use a long random value (at least 32 random bytes, encoded as hex).
3. Redeploy after saving the secret.
4. Keep the key private. The browser stores it in session storage only.

All data APIs fail closed until the secret is configured. Never put the key in Git, HTML, or a plain-text variable.

## Current V1 features
- Founder dashboard and operational metrics
- Lead register with manual entry, status updates, and CSV import
- Project register
- AI department registry and permission descriptions
- Founder approval queue
- Financial summary from recorded payment rows
- D1 persistence and activity logging

## CSV import
Export a CSV from the existing Lynx Lead Finder. The importer recognizes common columns such as business/name, category, city, state, website, phone, email, and score.

## Deliberate limitations
- AI departments are registered but not yet connected to model inference.
- The Lead Finder is not modified; import its CSV export.
- Payment processing, email sending, website deployment, and background agent execution are not enabled.
- Configure founder authentication before entering real customer information.
