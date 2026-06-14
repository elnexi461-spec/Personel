/**
 * SIMULATION — init-db.ts
 * ──────────────────────────────────────────────────────────────────────────────
 * Seeds the sim_leads table with synthetic leads for the outreach simulation.
 * Safe to run multiple times — uses INSERT … ON CONFLICT DO NOTHING so existing
 * leads are never overwritten.
 *
 * Run: pnpm --filter @workspace/scripts run sim:init
 * ──────────────────────────────────────────────────────────────────────────────
 */

import { db } from "@workspace/db";
import { simLeads, type InsertSimLead } from "@workspace/db/schema";
import { sql } from "drizzle-orm";

const SEED_LEADS: InsertSimLead[] = [
  // ── Reddit ──────────────────────────────────────────────────────────────────
  {
    leadId:        "sim-reddit-001",
    platform:      "Reddit",
    usernameOrId:  "u/proxy_frustrated",
    sourceUrl:     "https://reddit.com/r/SEO/comments/sim001",
    extractedText: "My residential proxies keep getting flagged on Google. 403 errors every 10 requests. Anyone know a reliable provider that actually rotates IPs?",
  },
  {
    leadId:        "sim-reddit-002",
    platform:      "Reddit",
    usernameOrId:  "u/scrape_guy_99",
    sourceUrl:     "https://reddit.com/r/webscraping/comments/sim002",
    extractedText: "Looking for mobile proxies for Instagram scraping. My current provider's IPs are getting detected after about 50 requests. Budget is $200/mo.",
  },
  {
    leadId:        "sim-reddit-003",
    platform:      "Reddit",
    usernameOrId:  "u/affiliate_marketer",
    sourceUrl:     "https://reddit.com/r/Affiliatemarketing/comments/sim003",
    extractedText: "Need a proxy service that works with BHW tools. SOCKS5 support required. All the cheap ones I've tried get blocked within hours.",
  },

  // ── BlackHatWorld ────────────────────────────────────────────────────────────
  {
    leadId:        "sim-bhw-001",
    platform:      "BHW",
    usernameOrId:  "37841",
    sourceUrl:     "https://www.blackhatworld.com/seo/need-proxies-thread.sim001",
    extractedText: "My proxy provider just went down for 3 days no warning. Lost a lot of money. Looking for a reliable residential proxy service ASAP.",
  },
  {
    leadId:        "sim-bhw-002",
    platform:      "BHW",
    usernameOrId:  "52234",
    sourceUrl:     "https://www.blackhatworld.com/seo/proxy-comparison-thread.sim002",
    extractedText: "Has anyone used proxies.sx? I need sticky sessions for at least 30 minutes for my automation tool. Current provider only gives 1 minute.",
  },
  {
    leadId:        "sim-bhw-003",
    platform:      "BHW",
    usernameOrId:  "61029",
    sourceUrl:     "https://www.blackhatworld.com/seo/datacenter-vs-residential.sim003",
    extractedText: "Running into CAPTCHA walls constantly with datacenter proxies. Ready to switch to residential. What's the most reliable option right now?",
  },

  // ── Discord ──────────────────────────────────────────────────────────────────
  {
    leadId:        "sim-discord-001",
    platform:      "Discord",
    usernameOrId:  "837492018374920193",
    sourceUrl:     "https://discord.com/channels/sim-proxy-server/sim001",
    extractedText: "yo anyone know why my proxies keep returning ECONNRESET? been trying to hit Amazon product pages and getting blocked after like 20 requests",
  },
  {
    leadId:        "sim-discord-002",
    platform:      "Discord",
    usernameOrId:  "912837465019283746",
    sourceUrl:     "https://discord.com/channels/sim-proxy-server/sim002",
    extractedText: "need help — my entire subnet got banned on Twitter. need a fresh pool of IPs from different ASNs. any suggestions for a good proxy provider?",
  },
  {
    leadId:        "sim-discord-003",
    platform:      "Discord",
    usernameOrId:  "748291034857261094",
    sourceUrl:     "https://discord.com/channels/sim-tools-server/sim003",
    extractedText: "Looking for mobile proxies with 4G rotation. Current setup has 99ms avg latency but my provider doesn't offer true mobile IPs.",
  },
];

async function seedDatabase(): Promise<void> {
  console.log("╔══════════════════════════════════════════════════════════════╗");
  console.log("║  proxies.sx — Simulation DB Init  [SIMULATION MODE]         ║");
  console.log("╚══════════════════════════════════════════════════════════════╝\n");

  console.log(`Seeding ${SEED_LEADS.length} synthetic leads into sim_leads…\n`);

  let inserted = 0;
  let skipped  = 0;

  for (const lead of SEED_LEADS) {
    const result = await db
      .insert(simLeads)
      .values(lead)
      .onConflictDoNothing()
      .returning({ leadId: simLeads.leadId });

    if (result.length > 0) {
      console.log(`  ✓ Inserted  [${lead.platform}] ${lead.leadId} — ${lead.usernameOrId}`);
      inserted++;
    } else {
      console.log(`  ↷ Skipped   [${lead.platform}] ${lead.leadId} — already exists`);
      skipped++;
    }
  }

  console.log(`\n────────────────────────────────────────`);
  console.log(`  Inserted : ${inserted}`);
  console.log(`  Skipped  : ${skipped} (already in DB)`);
  console.log(`  Total    : ${SEED_LEADS.length}`);
  console.log(`────────────────────────────────────────`);
  console.log("\n[init-db] Done. Run 'pnpm --filter @workspace/scripts run sim:run' to start the simulation.\n");

  await (db as unknown as { $client: { end: () => Promise<void> } }).$client.end();
}

seedDatabase().catch((err: unknown) => {
  console.error("[init-db] Fatal error:", err);
  process.exit(1);
});
