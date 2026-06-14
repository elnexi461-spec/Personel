/**
 * SIMULATION — run.ts
 * ──────────────────────────────────────────────────────────────────────────────
 * Entry point for the outreach simulation loop.
 * Run: pnpm --filter @workspace/scripts run sim:run
 * ──────────────────────────────────────────────────────────────────────────────
 */

import { db } from "@workspace/db";
import { runOutreachWorker } from "./outreach-worker.js";

runOutreachWorker()
  .catch((err: unknown) => {
    console.error("[run] Fatal error in outreach worker:", err);
    process.exit(1);
  })
  .finally(async () => {
    await (db as unknown as { $client: { end: () => Promise<void> } }).$client.end();
  });
