import { useState, useCallback, useEffect } from "react";

const HISTORY_KEY = "proxies-sx-compiled-history";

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

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  const persistHistory = useCallback((updated: CompiledReport[]) => {
    setHistory(updated);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch {
      // storage quota exceeded — fail silently
    }
  }, []);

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

  return {
    queue,
    batchReports,
    history,
    checkDuplicate,
    addToQueue,
    removeFromQueue,
    clearQueue,
    compileBatch,
    exportBatchCsv,
    exportHistoryCsv,
    exportHistoryJson,
    clearHistory,
    deleteHistoryRecord,
    importFromJson,
  };
}
