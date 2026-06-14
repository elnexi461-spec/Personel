import { pgTable, text, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const simLeadStatusEnum = pgEnum("sim_lead_status", [
  "pending",
  "contacted",
  "failed",
  "rate-limited",
]);

export const simLeadPlatformEnum = pgEnum("sim_lead_platform", [
  "Reddit",
  "BHW",
  "Discord",
]);

export const simLeads = pgTable("sim_leads", {
  leadId:        text("lead_id").primaryKey(),
  platform:      simLeadPlatformEnum("platform").notNull(),
  usernameOrId:  text("username_or_id").notNull(),
  sourceUrl:     text("source_url").notNull(),
  extractedText: text("extracted_text").notNull(),
  status:        simLeadStatusEnum("status").notNull().default("pending"),
  timestamp:     timestamp("timestamp", { withTimezone: true }).defaultNow().notNull(),
});

export const insertSimLeadSchema = createInsertSchema(simLeads).omit({
  status: true,
  timestamp: true,
});

export type SimLead = typeof simLeads.$inferSelect;
export type InsertSimLead = z.infer<typeof insertSimLeadSchema>;
