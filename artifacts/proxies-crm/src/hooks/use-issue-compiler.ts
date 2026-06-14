import { useState, useCallback, useEffect } from "react";

const HISTORY_KEY = "proxies-sx-compiled-history";
const MANIFEST_KEY = "proxies-sx-manifest";
const PUBLISHED_IDS_KEY = "proxies-sx-published-lead-ids";

// ── Partner Integration Constants ───────────────────────────────────────────
export const PARTNER_ID = "elbadoo461@gmail.com" as const;

export type SignalStrength = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

/** Strict partner-feed lead object (proxies.sx Partner Integration spec v1.0) */
export interface PartnerLead {
  lead_id: string;           // SHA-256[0:16] of source_url|handle
  captured_at: string;       // ISO 8601 UTC
  source: string;            // Platform name
  source_url: string;        // Canonical source URL
  signal_strength: SignalStrength;
  need: string;              // One-sentence technical problem description
  evidence_quote: string;    // Supporting evidence / technical notes
  contact: { handle: string; platform: string };
  partner_id: typeof PARTNER_ID;
}

export interface ManifestBatch {
  batch_id: string;
  filename: string;
  compiled_at: string;
  lead_count: number;
  sha256: string;
}

export interface LeadManifest {
  schema_version: "1.0";
  partner_id: typeof PARTNER_ID;
  generated_at: string;
  total_leads: number;
  batches: ManifestBatch[];
}

export interface StagedIssue {
  id: string;
  clientRef: string;
  sourceUrl: string;
  platform: string;
  category: string;
  severity: string;
  description: string;
  technicalNotes: string;
  screenshotFilename: string | null;
  screenshotHash: string | null;
  addedAt: string;
}

export interface CompiledReport extends StagedIssue {
  reportId: string;
  compiledAt: string;
}

export type DuplicateCheckResult =
  | { isDuplicate: false }
  | { isDuplicate: true; reason: string; source: "queue" | "history" };

const PLATFORM_MAP: [string, string][] = [
  ["twitter.com", "Twitter / X"],
  ["x.com", "Twitter / X"],
  ["reddit.com", "Reddit"],
  ["facebook.com", "Facebook"],
  ["fb.com", "Facebook"],
  ["blackhatworld.com", "BlackHatWorld"],
  ["bhw.com", "BlackHatWorld"],
  ["news.ycombinator.com", "Hacker News"],
  ["discord.com", "Discord"],
  ["discord.gg", "Discord"],
  ["t.me", "Telegram"],
  ["telegram.org", "Telegram"],
  ["linkedin.com", "LinkedIn"],
  ["github.com", "GitHub"],
  ["quora.com", "Quora"],
  ["stackoverflow.com", "Stack Overflow"],
  ["stackexchange.com", "Stack Exchange"],
  ["youtube.com", "YouTube"],
  ["youtu.be", "YouTube"],
  ["instagram.com", "Instagram"],
  ["tiktok.com", "TikTok"],
  ["whatsapp.com", "WhatsApp"],
  ["medium.com", "Medium"],
  ["warriorforum.com", "Warrior Forum"],
  ["affiliatefix.com", "AffiliateFix"],
  ["affpaying.com", "AffPaying"],
  ["v7n.com", "V7N Forum"],
  ["digitalpoint.com", "Digital Point"],
  ["namepros.com", "NamePros"],
  ["sitepoint.com", "SitePoint"],
];

export function detectPlatform(url: string): string {
  try {
    const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    for (const [key, label] of PLATFORM_MAP) {
      if (hostname === key || hostname.endsWith(`.${key}`) || hostname.includes(key)) {
        return label;
      }
    }
    return hostname || "Unknown";
  } catch {
    return "Unknown";
  }
}

export async function hashFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ── Partner-schema helpers ───────────────────────────────────────────────────

function severityToSignal(s: string): SignalStrength {
  const l = s.toLowerCase();
  if (l === "critical") return "CRITICAL";
  if (l === "high")     return "HIGH";
  if (l === "low")      return "LOW";
  return "MEDIUM";
}

async function computeLeadId(sourceUrl: string, handle: string): Promise<string> {
  const data = new TextEncoder().encode(`${sourceUrl}|${handle}`);
  const buf  = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

async function sha256Hex(content: string): Promise<string> {
  const data = new TextEncoder().encode(content);
  const buf  = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function reportToPartnerLead(r: CompiledReport): Promise<PartnerLead> {
  return {
    lead_id:         await computeLeadId(r.sourceUrl, r.clientRef),
    captured_at:     r.compiledAt,
    source:          r.platform,
    source_url:      r.sourceUrl,
    signal_strength: severityToSignal(r.severity),
    need:            r.description,
    evidence_quote:  r.technicalNotes.trim() || r.description,
    contact:         { handle: r.clientRef, platform: r.platform },
    partner_id:      PARTNER_ID,
  };
}

function isoFilename(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}` +
    `T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z.json`
  );
}

function loadManifest(): LeadManifest {
  try {
    const raw = localStorage.getItem(MANIFEST_KEY);
    if (raw) return JSON.parse(raw) as LeadManifest;
  } catch { /* ignore */ }
  return { schema_version: "1.0", partner_id: PARTNER_ID, generated_at: new Date().toISOString(), total_leads: 0, batches: [] };
}

function loadPublishedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(PUBLISHED_IDS_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed as string[]);
    }
  } catch { /* ignore */ }
  return new Set();
}

function persistPublishedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(PUBLISHED_IDS_KEY, JSON.stringify([...ids]));
  } catch { /* ignore */ }
}

function downloadBlob(content: string, filename: string, mime = "application/json;charset=utf-8;"): void {
  const blob = new Blob([content], { type: mime });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.setAttribute("href", url);
  a.setAttribute("download", filename);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Static spec assets ───────────────────────────────────────────────────────

const SKILL_MD = `# proxies.sx Partner Integration Feed

## Purpose
Structured lead intelligence exported from the proxies.sx CRM Dashboard.
Leads represent proxy-service pain points captured from public forums and social channels.

## Schema (v1.0)

| Field | Type | Description |
|-------|------|-------------|
| \`lead_id\` | string | SHA-256[0:16] of \`source_url|handle\` — stable, idempotent |
| \`captured_at\` | ISO 8601 | UTC compilation timestamp |
| \`source\` | string | Platform name (e.g. Reddit, Twitter / X) |
| \`source_url\` | string (URI) | Canonical URL of the originating post |
| \`signal_strength\` | enum | \`CRITICAL\` / \`HIGH\` / \`MEDIUM\` / \`LOW\` |
| \`need\` | string | One-sentence technical summary of the problem |
| \`evidence_quote\` | string | Supporting technical notes or evidence |
| \`contact.handle\` | string | Un-anonymized public forum handle |
| \`contact.platform\` | string | Platform of the contact |
| \`partner_id\` | const | Always \`"elbadoo461@gmail.com"\` |

## Compliance
- Only publicly-visible forum handles are collected — no private PII.
- \`lead_id\` is a deterministic hash; it does not encode PII.
- All leads originate from public posts and open forums.

## File Convention
Batch files in \`/leads/\` use ISO-8601 naming: \`YYYY-MM-DDTHHMMSSZ.json\`

## Manifest
\`manifest.json\` is auto-updated on every compilation.
It lists all batches with filenames, lead counts, and sha256 checksums.
`;

const SCHEMA_JSON = JSON.stringify({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://proxies.sx/partner/schema/lead.json",
  title: "PartnerLead",
  description: "Single intelligence lead — proxies.sx Partner Integration spec v1.0",
  type: "object",
  required: ["lead_id","captured_at","source","source_url","signal_strength","need","evidence_quote","contact","partner_id"],
  properties: {
    lead_id:         { type: "string", description: "SHA-256 first 16 hex chars of source_url|handle.", pattern: "^[0-9a-f]{16}$" },
    captured_at:     { type: "string", format: "date-time", description: "ISO 8601 UTC timestamp." },
    source:          { type: "string", description: "Platform or channel name." },
    source_url:      { type: "string", format: "uri",  description: "Canonical URL of originating post." },
    signal_strength: { type: "string", enum: ["CRITICAL","HIGH","MEDIUM","LOW"], description: "Issue severity." },
    need:            { type: "string", description: "One-sentence technical problem description." },
    evidence_quote:  { type: "string", description: "Supporting evidence or technical notes." },
    contact: {
      type: "object", required: ["handle","platform"],
      properties: {
        handle:   { type: "string", description: "Un-anonymized public handle." },
        platform: { type: "string", description: "Platform of the contact." },
      },
      additionalProperties: false,
    },
    partner_id: { type: "string", const: "elbadoo461@gmail.com", description: "Always 'elbadoo461@gmail.com'." },
  },
  additionalProperties: false,
}, null, 2);

const CSV_COLUMNS = [
  "reportId",
  "clientRef",
  "sourceUrl",
  "platform",
  "category",
  "severity",
  "description",
  "technicalNotes",
  "screenshotFilename",
  "screenshotHash",
  "compiledAt",
] as const;

function loadHistory(): CompiledReport[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as CompiledReport[];
  } catch {
    // ignore
  }
  return [];
}

export function useIssueCompiler() {
  const [queue, setQueue] = useState<StagedIssue[]>([]);
  const [batchReports, setBatchReports] = useState<CompiledReport[] | null>(null);
  const [history, setHistory] = useState<CompiledReport[]>(() => loadHistory());
  const [manifest, setManifest] = useState<LeadManifest>(() => loadManifest());

  useEffect(() => {
    setHistory(loadHistory());
    setManifest(loadManifest());
  }, []);

  const persistHistory = useCallback((updated: CompiledReport[]) => {
    setHistory(updated);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch {
      // storage quota exceeded — fail silently
    }
  }, []);

  const persistManifest = useCallback((updated: LeadManifest) => {
    setManifest(updated);
    try { localStorage.setItem(MANIFEST_KEY, JSON.stringify(updated)); } catch { }
  }, []);

  // ── Staging queue (PartnerLead[]) ─────────────────────────────────────────
  // Compiled reports and manually uploaded leads sit here until the user
  // explicitly confirms and publishes. Nothing is sent automatically.
  const [stagingLeads, setStagingLeads] = useState<PartnerLead[]>([]);


  // ── History Sync: populate staging from existing localStorage history ─────
  // Runs on mount and whenever history changes (e.g. after a new compilation).
  // Converts CompiledReport[] → PartnerLead[] and merges into staging,
  // skipping any leads that have already been published.
  useEffect(() => {
    if (history.length === 0) return;
    let cancelled = false;

    (async () => {
      try {
        const converted = await Promise.all(history.map(reportToPartnerLead));
        if (cancelled) return;
        const alreadyPublished = loadPublishedIds();
        setStagingLeads((prev) => {
          const existing = new Set(prev.map((l) => l.lead_id));
          const fresh = converted.filter(
            (l) => !existing.has(l.lead_id) && !alreadyPublished.has(l.lead_id)
          );
          if (fresh.length === 0) return prev;
          return [...prev, ...fresh];
        });
      } catch { /* ignore */ }
    })();

    return () => { cancelled = true; };
  }, [history]);

  const checkDuplicate = useCallback(
    (url: string, imageHash: string | null): DuplicateCheckResult => {
      const normalized = url.trim().toLowerCase();

      const queueUrlMatch = queue.find(
        (item) => item.sourceUrl.trim().toLowerCase() === normalized
      );
      if (queueUrlMatch) {
        return {
          isDuplicate: true,
          reason: "This URL is already in the staging queue.",
          source: "queue",
        };
      }

      const historyUrlMatch = history.find(
        (item) => item.sourceUrl.trim().toLowerCase() === normalized
      );
      if (historyUrlMatch) {
        return {
          isDuplicate: true,
          reason: `URL was previously compiled (Report ID: ${historyUrlMatch.reportId.slice(0, 8)}…).`,
          source: "history",
        };
      }

      if (imageHash) {
        const queueHashMatch = queue.find(
          (item) => item.screenshotHash === imageHash
        );
        if (queueHashMatch) {
          return {
            isDuplicate: true,
            reason: "An identical screenshot is already in the staging queue.",
            source: "queue",
          };
        }

        const historyHashMatch = history.find(
          (item) => item.screenshotHash === imageHash
        );
        if (historyHashMatch) {
          return {
            isDuplicate: true,
            reason: `Identical screenshot was previously compiled (Report ID: ${historyHashMatch.reportId.slice(0, 8)}…).`,
            source: "history",
          };
        }
      }

      return { isDuplicate: false };
    },
    [queue, history]
  );

  const addToQueue = useCallback(
    (item: Omit<StagedIssue, "id" | "addedAt">) => {
      const staged: StagedIssue = {
        ...item,
        id: crypto.randomUUID(),
        addedAt: new Date().toISOString(),
      };
      setQueue((prev) => [...prev, staged]);
    },
    []
  );

  const removeFromQueue = useCallback((id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearQueue = useCallback(() => {
    setQueue([]);
    setBatchReports(null);
  }, []);

  const compileBatch = useCallback(() => {
    if (queue.length === 0) return;

    const now = new Date().toISOString();
    const compiled: CompiledReport[] = queue.map((item) => ({
      ...item,
      reportId: crypto.randomUUID(),
      compiledAt: now,
    }));

    setBatchReports(compiled);
    persistHistory([...history, ...compiled]);
    setQueue([]);
  }, [queue, history, persistHistory]);

  const exportBatchCsv = useCallback((reports: CompiledReport[]) => {
    if (reports.length === 0) return;

    const header = CSV_COLUMNS.join(",");
    const rows = reports.map((r) =>
      CSV_COLUMNS.map((col) => {
        const val = r[col] ?? "";
        return `"${String(val).replace(/"/g, '""')}"`;
      }).join(",")
    );

    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateStr = new Date().toISOString().split("T")[0];
    link.setAttribute("href", objectUrl);
    link.setAttribute("download", `proxies-sx-batch-${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }, []);

  const exportHistoryCsv = useCallback(() => {
    if (history.length === 0) return;

    const header = CSV_COLUMNS.join(",");
    const rows = history.map((r) =>
      CSV_COLUMNS.map((col) => {
        const val = r[col] ?? "";
        return `"${String(val).replace(/"/g, '""')}"`;
      }).join(",")
    );

    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateStr = new Date().toISOString().split("T")[0];
    link.setAttribute("href", objectUrl);
    link.setAttribute("download", `proxies-sx-history-${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }, [history]);

  const exportHistoryJson = useCallback(() => {
    if (history.length === 0) return;

    const json = JSON.stringify(history, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateStr = new Date().toISOString().split("T")[0];
    link.setAttribute("href", objectUrl);
    link.setAttribute("download", `proxies-sx-history-${dateStr}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }, [history]);

  const exportHistoryExcel = useCallback(async () => {
    if (history.length === 0) return;

    const seen = new Set<string>();
    const deduped = history.filter((r) => {
      if (seen.has(r.reportId)) return false;
      seen.add(r.reportId);
      return true;
    });

    const XLSX = await import("xlsx");

    const rows = deduped.map((r) => ({
      "Report ID": r.reportId.slice(0, 8),
      "Username": r.clientRef,
      "Source URL": r.sourceUrl,
      "Platform": r.platform,
      "Category": r.category,
      "Severity": r.severity,
      "Description": r.description,
      "Technical Notes": r.technicalNotes,
      "Screenshot": r.screenshotFilename ?? "",
      "Compiled At": new Date(r.compiledAt).toLocaleString(),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 12 }, { wch: 20 }, { wch: 45 }, { wch: 18 },
      { wch: 18 }, { wch: 12 }, { wch: 50 }, { wch: 40 },
      { wch: 25 }, { wch: 22 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Leads");

    const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
    const blob = new Blob([out], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateStr = new Date().toISOString().split("T")[0];
    link.setAttribute("href", objectUrl);
    link.setAttribute("download", `proxies-sx-leads-${dateStr}.xlsx`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }, [history]);

  const exportHistoryDocx = useCallback(async () => {
    if (history.length === 0) return;

    const seen = new Set<string>();
    const deduped = history.filter((r) => {
      if (seen.has(r.reportId)) return false;
      seen.add(r.reportId);
      return true;
    });

    const {
      Document,
      Packer,
      Paragraph,
      Table,
      TableRow,
      TableCell,
      TextRun,
      HeadingLevel,
      WidthType,
      AlignmentType,
    } = await import("docx");

    const HEADERS = ["#", "Username", "Source URL", "Platform", "Severity", "Description", "Compiled At"];
    const WIDTHS =  [500, 1400, 2800, 1300, 1000, 3200, 1800];

    const makeCell = (text: string, bold = false, isHeader = false) =>
      new TableCell({
        width: { size: WIDTHS[0], type: WidthType.DXA },
        shading: isHeader ? { fill: "0f172a" } : undefined,
        children: [
          new Paragraph({
            alignment: AlignmentType.LEFT,
            children: [
              new TextRun({
                text,
                bold,
                size: isHeader ? 18 : 16,
                color: isHeader ? "94a3b8" : "e2e8f0",
                font: "Calibri",
              }),
            ],
          }),
        ],
      });

    const headerRow = new TableRow({
      tableHeader: true,
      children: HEADERS.map((h, i) =>
        new TableCell({
          width: { size: WIDTHS[i], type: WidthType.DXA },
          shading: { fill: "0f172a" },
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: h, bold: true, size: 18, color: "38bdf8", font: "Calibri" }),
              ],
            }),
          ],
        })
      ),
    });

    const dataRows = deduped.map((r, i) => {
      const cells = [
        String(i + 1),
        r.clientRef,
        r.sourceUrl,
        r.platform,
        r.severity,
        r.description,
        new Date(r.compiledAt).toLocaleString(),
      ];
      return new TableRow({
        children: cells.map((text, ci) =>
          new TableCell({
            width: { size: WIDTHS[ci], type: WidthType.DXA },
            shading: { fill: i % 2 === 0 ? "1e293b" : "0f172a" },
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: String(text ?? ""), size: 16, color: "cbd5e1", font: "Calibri" }),
                ],
              }),
            ],
          })
        ),
      });
    });

    const dateStr = new Date().toLocaleDateString("en-GB", {
      day: "2-digit", month: "short", year: "numeric",
    });

    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              children: [
                new TextRun({
                  text: "proxies.sx — Lead Intelligence Report",
                  bold: true, size: 40, color: "0f172a", font: "Calibri",
                }),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun({
                  text: `Generated: ${dateStr}   ·   Total Leads: ${deduped.length}   ·   Duplicates Removed: ${history.length - deduped.length}`,
                  size: 20, color: "64748b", font: "Calibri",
                }),
              ],
            }),
            new Paragraph({ children: [new TextRun({ text: "" })] }),
            new Table({
              rows: [headerRow, ...dataRows],
              width: { size: 100, type: WidthType.PERCENTAGE },
            }),
            new Paragraph({ children: [new TextRun({ text: "" })] }),
            new Paragraph({
              children: [
                new TextRun({
                  text: "CONFIDENTIAL — proxies.sx CRM Export",
                  size: 16, color: "94a3b8", italics: true, font: "Calibri",
                }),
              ],
            }),
          ],
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const fileDateStr = new Date().toISOString().split("T")[0];
    link.setAttribute("href", objectUrl);
    link.setAttribute("download", `proxies-sx-leads-${fileDateStr}.docx`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }, [history]);

  const clearHistory = useCallback(() => {
    setHistory([]);
    setBatchReports(null);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      // ignore
    }
  }, []);

  const deleteHistoryRecord = useCallback((reportId: string) => {
    setHistory((prev) => {
      const updated = prev.filter((r) => r.reportId !== reportId);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  const importFromJson = useCallback((incoming: CompiledReport[]) => {
    setHistory((prev) => {
      const existingIds = new Set(prev.map((r) => r.reportId));
      const newRecords = incoming.filter((r) => r.reportId && !existingIds.has(r.reportId));
      const merged = [...prev, ...newRecords];
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged;
    });
  }, []);

  const exportManifest = useCallback(() => {
    downloadBlob(JSON.stringify(loadManifest(), null, 2), "manifest.json");
  }, []);

  const exportSkillMd = useCallback(() => {
    downloadBlob(SKILL_MD, "skill.md", "text/markdown;charset=utf-8;");
  }, []);

  const exportSchemaJson = useCallback(() => {
    downloadBlob(SCHEMA_JSON, "schema.json");
  }, []);

  // ── Staging management ────────────────────────────────────────────────────

  const addToStaging = useCallback((leads: PartnerLead[]) => {
    setStagingLeads((prev) => {
      const existing = new Set(prev.map((l) => l.lead_id));
      const fresh = leads.filter((l) => !existing.has(l.lead_id));
      if (fresh.length === 0) return prev;
      return [...prev, ...fresh];
    });
  }, []);

  const removeFromStaging = useCallback((leadId: string) => {
    setStagingLeads((prev) => prev.filter((l) => l.lead_id !== leadId));
  }, []);

  const clearStaging = useCallback(() => setStagingLeads([]), []);

  /** Full publish pipeline — only called after explicit user confirmation. */
  const publishStagedLeads = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (stagingLeads.length === 0) return { ok: false, message: "No staged leads to publish." };

    const now    = new Date();
    const fname  = isoFilename(now);
    const json   = JSON.stringify(stagingLeads, null, 2);
    const chksum = await sha256Hex(json);

    // 1. Download the ISO-8601 named batch file locally
    downloadBlob(json, fname);

    // 2. Append-only manifest update
    const current = loadManifest();
    const updated: LeadManifest = {
      ...current,
      generated_at: now.toISOString(),
      total_leads:  current.total_leads + stagingLeads.length,
      batches: [
        ...current.batches,
        {
          batch_id:    crypto.randomUUID(),
          filename:    fname,
          compiled_at: now.toISOString(),
          lead_count:  stagingLeads.length,
          sha256:      chksum,
        },
      ],
    };
    persistManifest(updated);

    // 3. Mark these lead_ids as published so they never re-appear in staging
    const newPublishedIds = new Set([...loadPublishedIds(), ...stagingLeads.map((l) => l.lead_id)]);
    persistPublishedIds(newPublishedIds);

    // 4. POST to API server → writes /leads/{fname} + attempts git push
    const base = (import.meta.env.BASE_URL as string) ?? "/";
    try {
      const resp = await fetch(`${base}api/push-leads`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ filename: fname, leads: stagingLeads }),
      });
      const data = (await resp.json()) as { ok: boolean; git: { pushed: boolean; message: string } };
      setStagingLeads([]);
      return {
        ok:      true,
        message: data.git?.pushed
          ? `Published ${stagingLeads.length} leads and pushed to GitHub (${fname}).`
          : `Published ${stagingLeads.length} leads locally. Git: ${data.git?.message ?? "no remote"}.`,
      };
    } catch (err) {
      // File was already downloaded; clear staging anyway
      setStagingLeads([]);
      return {
        ok:      false,
        message: `File saved locally, but API push failed: ${err instanceof Error ? err.message : "unknown error"}.`,
      };
    }
  }, [stagingLeads, persistManifest]);

  // ── PartnerLead JSON upload validation ────────────────────────────────────

  const VALID_SIGNALS = new Set<string>(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);

  const validatePartnerLeads = useCallback(
    (raw: unknown): { valid: PartnerLead[]; invalid: number } => {
      if (!Array.isArray(raw)) return { valid: [], invalid: 0 };
      const valid: PartnerLead[] = [];
      let invalid = 0;
      for (const item of raw as unknown[]) {
        if (
          item !== null &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>).lead_id        === "string" &&
          typeof (item as Record<string, unknown>).captured_at    === "string" &&
          typeof (item as Record<string, unknown>).source         === "string" &&
          typeof (item as Record<string, unknown>).source_url     === "string" &&
          typeof (item as Record<string, unknown>).signal_strength === "string" &&
          VALID_SIGNALS.has((item as Record<string, unknown>).signal_strength as string) &&
          typeof (item as Record<string, unknown>).need           === "string" &&
          typeof (item as Record<string, unknown>).evidence_quote === "string" &&
          typeof (item as Record<string, unknown>).partner_id     === "string" &&
          typeof (item as Record<string, unknown>).contact        === "object" &&
          (item as Record<string, unknown>).contact !== null &&
          typeof ((item as Record<string, unknown>).contact as Record<string, unknown>).handle   === "string" &&
          typeof ((item as Record<string, unknown>).contact as Record<string, unknown>).platform === "string"
        ) {
          valid.push(item as PartnerLead);
        } else {
          invalid++;
        }
      }
      return { valid, invalid };
    },
    []
  );

  return {
    queue,
    batchReports,
    history,
    manifest,
    stagingLeads,
    addToStaging,
    removeFromStaging,
    clearStaging,
    publishStagedLeads,
    validatePartnerLeads,
    checkDuplicate,
    addToQueue,
    removeFromQueue,
    clearQueue,
    compileBatch,
    exportBatchCsv,
    exportHistoryCsv,
    exportHistoryJson,
    exportHistoryExcel,
    exportHistoryDocx,
    exportManifest,
    exportSkillMd,
    exportSchemaJson,
    clearHistory,
    deleteHistoryRecord,
    importFromJson,
  };
}
