# proxies.sx CRM Dashboard

A B2B CRM and Customer Support Escalation Dashboard for proxies.sx — mobile-first, permanent dark mode, Telegram/Instagram aesthetic. Two-tab SPA for staging, compiling, and operationally briefing infrastructure issues.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React 18 + Vite + Tailwind v4 + shadcn/ui
- State: localStorage-only (no backend for CRM data), React Context for cross-tab state
- Forms: react-hook-form + zod
- Icons: lucide-react
- API: Express 5 (api-server artifact, not used by CRM tab currently)
- DB: PostgreSQL + Drizzle ORM (api-server only)

## Where things live

- `artifacts/proxies-crm/src/` — main CRM SPA
  - `pages/Dashboard.tsx` — root shell, tab routing, DiagnosticsProvider
  - `components/IssueAnalysisTab.tsx` — Tab 1: Intel Compiler (issue form, defect matrix, cluster alerts)
  - `components/GatewaySettingsTab.tsx` — Tab 2: Outreach Bot (gateway config, outreach sequencer, Telegram briefing)
  - `components/DefectMatrix.tsx` — Platform×Severity grid with tap-to-filter
  - `components/ClusterAlert.tsx` — Anomalous Incident Cluster Alert banner
  - `components/StagingDrawer.tsx` — Bottom-sheet staging queue (createPortal)
  - `components/DupAlert.tsx` — Top toast duplicate guard (createPortal)
  - `contexts/diagnostics-context.tsx` — Cross-tab diagnostic state bridge
  - `hooks/use-issue-compiler.ts` — Queue, compile, export, duplicate detection
  - `hooks/use-local-config.ts` — Gateway config persisted to localStorage
  - `lib/diagnostic-engine.ts` — Regex pattern-matching for WAF/BGP signatures
  - `lib/display.ts` — Shared platform/severity badge class helpers
  - `src/index.css` — Custom keyframes: dup-slide-down, fade-in-up, pulse-glow, cluster-slide-in

## Architecture decisions

- **No backend for CRM data** — all queue, history, and config state is localStorage. The api-server artifact exists for future expansion but the CRM SPA is fully self-contained.
- **createPortal for overlays** — DupAlert and StagingDrawer portal to document.body to escape the CSS transform stacking context from the sliding tab container. Fixed positioning inside transformed parents breaks without this.
- **DiagnosticsContext for cross-tab state** — React Context (not localStorage) bridges Tab 1 cluster diagnostics into Tab 2's Telegram briefing at compile time. Diagnostics are consumed and cleared on briefing generation.
- **useMemo + useRef dismiss guard for cluster detection** — `dismissedClusters` is a `useRef<Set<string>>` (session-only, survives re-renders, resets on reload). A `dismissVersion` counter forces `useMemo` to re-evaluate on dismiss since ref mutations don't trigger renders.
- **Springy cluster-slide-in keyframe** — 3-keyframe overshoot animation (−14px → +3px at 60% → 0) gives the banner a native iOS spring feel without a JS animation library.

## Product

**Tab 1 — Intel Compiler:**
- Issue staging form with SHA-256 screenshot fingerprinting and URL-based platform auto-detection
- Duplicate detection (URL + image hash) against both live queue and compiled history
- Technical Defect Matrix (Platform × Severity grid) — tap any cell to open the drawer filtered to that intersection
- Anomalous Incident Cluster Alert: fires when ≥3 staged items share the same platform + severity cell; shows WAF/BGP/fallback diagnostic with "Isolate Cluster" and "Append to Briefing" actions
- Staging Drawer (bottom sheet): shows filtered or full queue, diagnostic block, compile + CSV export

**Tab 2 — Outreach Bot:**
- Gateway endpoint + token config (persisted to localStorage)
- Knowledge Base upload (.md files)
- Outreach data upload (JSON/CSV/TXT) with animated line-by-line processing capsule
- Auto-compiles Telegram Ops Briefing on sequence completion
- If diagnostics were appended from Tab 1, prepends a `🔬 DIAGNOSTIC INTEL` section to the briefing header before the daily log

## User preferences

- Strict mobile-first design, 390px primary viewport
- Permanent dark mode enforced via `document.documentElement.classList.add("dark")` in App.tsx
- Zero TypeScript errors is a hard requirement — always run full typecheck before shipping
- Touch targets minimum 44px, `active:scale-95` on all interactive elements
- `navigator.vibrate()` for haptic feedback on key actions (dup detect, dismiss, append)

## Gotchas

- **Do NOT use `pnpm run dev` at workspace root** — use `restart_workflow` instead. Individual artifacts need `PORT` + `BASE_PATH` env vars wired by the workflow config.
- **Portals are required for fixed overlays** — any component using `position: fixed` that lives inside the slide-transform container MUST use `createPortal(…, document.body)`.
- **`pnpm --filter @workspace/proxies-crm run typecheck`** is the fastest per-artifact check. Root `pnpm run typecheck` checks all 4 packages.
- The `dismissVersion` state counter pattern is intentional — it's the standard way to force a `useMemo` to re-read a `useRef` value.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
