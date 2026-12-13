# proxies.sx CRM Dashboard

A mobile-first CRM and customer-support dashboard for operating and communicating about infrastructure incidents. The application provides a staging queue, technical issue compiler, defect matrix, diagnostics, and an outreach briefing workflow.

## Use cases

- Stage and de-duplicate infrastructure support incidents.
- Compile structured technical issue reports.
- Filter incidents by platform and severity.
- Correlate repeated platform/severity incidents into cluster alerts.
- Prepare and export Telegram/Instagram-style operational briefings.
- Upload a local knowledge base and outreach data for sequence processing.

## Stack

- pnpm workspaces
- Node.js
- React 18 and Vite
- Tailwind CSS and shadcn/ui
- Express 5 API artifact
- PostgreSQL and Drizzle ORM in the API artifact

## Run the CRM

```bash
cd Personel
pnpm install
pnpm --filter @workspace/proxies-crm run dev
```

The main CRM implementation is in `artifacts/proxies-crm/src/`.

## Verification

```bash
pnpm run typecheck
pnpm run build
```

Run the typecheck for the main artifact specifically:

```bash
pnpm --filter @workspace/proxies-crm run typecheck
```

## Project structure

```text
artifacts/proxies-crm/   Customer-support CRM SPA
artifacts/api-server/    Express API artifact
artifacts/mockup-sandbox/ UI mockup sandbox
scripts/                 Workspace scripts
replit.md                Detailed workspace and product notes
```

## Data handling

The CRM uses browser-local state for staging, history and gateway configuration. It does not currently persist CRM queue data in the database. Keep access tokens and operator credentials outside source control.
