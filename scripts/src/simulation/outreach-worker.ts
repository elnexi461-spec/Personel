/**
 * SIMULATION — outreach-worker.ts
 * ──────────────────────────────────────────────────────────────────────────────
 * Simulates an autonomous outreach loop over pending leads.
 * NO real messages are sent. All platform calls are mock functions that
 * log what would happen, introduce realistic delays, and randomly simulate
 * success / failure / rate-limit outcomes.
 * ──────────────────────────────────────────────────────────────────────────────
 */

import { db } from "@workspace/db";
import { simLeads } from "@workspace/db/schema";
import { eq, and, ne } from "drizzle-orm";
import { getValidProxySession, flagProxy, getPoolStatus, type ProxySession } from "./proxy-manager.js";

// ── Config ────────────────────────────────────────────────────────────────────

const BATCH_SIZE     = 5;
const MIN_DELAY_MS   = 2_000;   // 2s  (production: 120_000)
const MAX_DELAY_MS   = 5_000;   // 5s  (production: 300_000)
const SUCCESS_RATE   = 0.75;    // 75% of sends succeed in simulation
const RATE_LIMIT_RATE = 0.10;   // 10% trigger a 429

const MESSAGE_TEMPLATE = (username: string, platform: string) =>
  `Hey ${username}, I noticed you had an issue with your proxy service on ${platform}. ` +
  `proxies.sx offers residential & mobile IPs with a 99.9% uptime guarantee. ` +
  `Happy to set you up with a free trial — let me know if you're interested.`;

// ── Delay helper ──────────────────────────────────────────────────────────────

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function humanDelay(): Promise<void> {
  const ms = MIN_DELAY_MS + Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS);
  console.log(`  ↳ [worker] Pacing delay: ${(ms / 1000).toFixed(1)}s (simulating human timing)`);
  return delay(ms);
}

// ── Simulated platform send functions ────────────────────────────────────────

type SendResult =
  | { ok: true }
  | { ok: false; code: 403 | 429 | "error"; reason: string };

/** Simulates sending a Reddit DM */
function sim_send_reddit_dm(username: string, message: string, session: ProxySession): SendResult {
  console.log(`  [Reddit] → POST /api/v1/compose to u/${username} via ${session.proxy.host}`);
  console.log(`  [Reddit]   Message preview: "${message.slice(0, 80)}…"`);

  const roll = Math.random();
  if (roll < RATE_LIMIT_RATE)         return { ok: false, code: 429, reason: "Reddit rate limit (429)" };
  if (roll < RATE_LIMIT_RATE + 0.05)  return { ok: false, code: 403, reason: "Reddit account action blocked (403)" };
  if (roll < 1 - SUCCESS_RATE)        return { ok: false, code: "error", reason: "Reddit network timeout" };
  return { ok: true };
}

/** Simulates sending a BHW private message */
function sim_send_bhw_pm(userId: string, message: string, session: ProxySession): SendResult {
  console.log(`  [BHW]    → POST /private.php?action=send to uid:${userId} via ${session.proxy.host}`);
  console.log(`  [BHW]      Message preview: "${message.slice(0, 80)}…"`);

  const roll = Math.random();
  if (roll < RATE_LIMIT_RATE)         return { ok: false, code: 429, reason: "BHW flood limit triggered (429)" };
  if (roll < RATE_LIMIT_RATE + 0.03)  return { ok: false, code: 403, reason: "BHW session token invalid (403)" };
  if (roll < 1 - SUCCESS_RATE)        return { ok: false, code: "error", reason: "BHW connection reset" };
  return { ok: true };
}

/** Simulates sending a Discord DM */
function sim_send_discord_message(snowflake: string, message: string, session: ProxySession): SendResult {
  console.log(`  [Discord]→ POST /api/v10/users/@me/channels (snowflake: ${snowflake}) via ${session.proxy.host}`);
  console.log(`  [Discord]  Payload: { "recipient_id": "${snowflake}", "content": "${message.slice(0, 60)}…" }`);

  const roll = Math.random();
  if (roll < RATE_LIMIT_RATE)         return { ok: false, code: 429, reason: "Discord global rate limit (429)" };
  if (roll < RATE_LIMIT_RATE + 0.08)  return { ok: false, code: 403, reason: "Discord cannot DM this user (403)" };
  if (roll < 1 - SUCCESS_RATE)        return { ok: false, code: "error", reason: "Discord gateway error" };
  return { ok: true };
}

// ── DB helpers ────────────────────────────────────────────────────────────────

async function fetchPendingBatch() {
  return db
    .select()
    .from(simLeads)
    .where(eq(simLeads.status, "pending"))
    .limit(BATCH_SIZE);
}

async function updateLeadStatus(
  leadId: string,
  status: "contacted" | "failed" | "rate-limited"
) {
  await db
    .update(simLeads)
    .set({ status })
    .where(eq(simLeads.leadId, leadId));
}

// ── Main worker loop ──────────────────────────────────────────────────────────

export async function runOutreachWorker(): Promise<void> {
  console.log("\n╔══════════════════════════════════════════════════════════════╗");
  console.log("║  proxies.sx — Outreach Worker  [SIMULATION MODE]            ║");
  console.log("╚══════════════════════════════════════════════════════════════╝\n");

  const batch = await fetchPendingBatch();
  if (batch.length === 0) {
    console.log("[worker] No pending leads found. Queue is empty.");
    return;
  }

  console.log(`[worker] Fetched ${batch.length} pending lead(s). Starting outreach loop…\n`);

  for (const lead of batch) {
    console.log(`─── Lead: ${lead.leadId} ───────────────────────────────────────────`);
    console.log(`  Platform : ${lead.platform}`);
    console.log(`  Target   : ${lead.usernameOrId}`);
    console.log(`  Source   : ${lead.sourceUrl}`);
    console.log(`  Excerpt  : "${lead.extractedText.slice(0, 100)}…"`);

    let session: ProxySession;
    try {
      session = getValidProxySession();
    } catch (err) {
      console.error(`[worker] ✗ Cannot assign proxy: ${(err as Error).message}`);
      console.error("[worker] Aborting batch — all proxies in cooldown.");
      break;
    }

    const message = MESSAGE_TEMPLATE(lead.usernameOrId, lead.platform);
    let result: SendResult;

    try {
      switch (lead.platform) {
        case "Reddit":
          result = sim_send_reddit_dm(lead.usernameOrId, message, session);
          break;
        case "BHW":
          result = sim_send_bhw_pm(lead.usernameOrId, message, session);
          break;
        case "Discord":
          result = sim_send_discord_message(lead.usernameOrId, message, session);
          break;
        default:
          result = { ok: false, code: "error", reason: `Unknown platform: ${lead.platform}` };
      }
    } catch (err) {
      result = { ok: false, code: "error", reason: `Unexpected error: ${(err as Error).message}` };
    }

    if (result.ok) {
      await updateLeadStatus(lead.leadId, "contacted");
      console.log(`  ✓ [worker] Marked as CONTACTED`);
    } else {
      if (result.code === 429 || result.code === 403) {
        flagProxy(session.proxy.host, result.code);
        const newStatus = result.code === 429 ? "rate-limited" : "failed";
        await updateLeadStatus(lead.leadId, newStatus);
        console.warn(`  ✗ [worker] Marked as ${newStatus.toUpperCase()} — ${result.reason}`);
      } else {
        await updateLeadStatus(lead.leadId, "failed");
        console.error(`  ✗ [worker] Marked as FAILED — ${result.reason}`);
      }
    }

    await humanDelay();
  }

  console.log("\n[worker] Batch complete. Proxy pool status:");
  console.table(getPoolStatus());
}
