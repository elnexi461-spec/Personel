import { useState, useCallback } from "react";
import { HardDrive, RefreshCw, ChevronDown, ChevronUp, Download } from "lucide-react";
import type { CompiledReport } from "@/hooks/use-issue-compiler";

const HISTORY_KEY = "proxies-sx-compiled-history";

interface StorageEntry {
  key: string;
  bytes: number;
  isHistoryKey: boolean;
  records: CompiledReport[] | null;
}

interface Props {
  onLoad: (records: CompiledReport[], count: number) => void;
}

function scanLocalStorage(): StorageEntry[] {
  const entries: StorageEntry[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const raw = localStorage.getItem(key) ?? "";
      const bytes = new Blob([raw]).size;
      let records: CompiledReport[] | null = null;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (
          Array.isArray(parsed) &&
          parsed.length > 0 &&
          typeof (parsed[0] as Record<string, unknown>).reportId === "string"
        ) {
          records = parsed as CompiledReport[];
        }
      } catch {
        // not JSON or not a record array
      }
      entries.push({ key, bytes, isHistoryKey: key === HISTORY_KEY, records });
    }
  } catch {
    // localStorage not available
  }
  return entries.sort((a, b) => b.bytes - a.bytes);
}

function fmtBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  return `${(b / 1024).toFixed(1)} KB`;
}

export function StorageScanner({ onLoad }: Props) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<StorageEntry[] | null>(null);

  const scan = useCallback(() => {
    const result = scanLocalStorage();
    setEntries(result);
    if (!open) setOpen(true);
  }, [open]);

  const totalBytes = entries
    ? entries.reduce((s, e) => s + e.bytes, 0)
    : 0;

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <HardDrive className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold text-foreground">Storage Scanner</span>
          {entries !== null && (
            <span className="bg-muted text-muted-foreground text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-border">
              {entries.length} key{entries.length !== 1 ? "s" : ""} · {fmtBytes(totalBytes)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={scan}
            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
            data-testid="button-scan-storage"
          >
            <RefreshCw className="h-3 w-3" /> Scan
          </button>
          {entries !== null && (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="text-muted-foreground hover:text-foreground active:scale-90 transition-transform duration-100 p-1"
            >
              {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {open && entries !== null && (
        <div
          className="border-t border-border divide-y divide-border/60"
          style={{ animation: "fade-in-up 0.2s ease-out both" }}
        >
          {entries.length === 0 ? (
            <div className="px-4 py-5 text-center text-[11px] text-muted-foreground/50 font-mono">
              localStorage is empty on this origin
            </div>
          ) : (
            entries.map((entry) => (
              <div key={entry.key} className="px-4 py-3 flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0 space-y-1">
                  <p
                    className={`text-[11px] font-mono truncate ${
                      entry.isHistoryKey ? "text-primary font-semibold" : "text-foreground"
                    }`}
                    title={entry.key}
                  >
                    {entry.isHistoryKey && (
                      <span className="mr-1.5 text-[9px] bg-primary/15 text-primary border border-primary/30 px-1 py-0.5 rounded font-sans uppercase tracking-wide">
                        CRM
                      </span>
                    )}
                    {entry.key}
                  </p>
                  <p className="text-[10px] text-muted-foreground/60 font-mono">
                    {fmtBytes(entry.bytes)}
                    {entry.records !== null && (
                      <span className="ml-2 text-green-400">
                        · {entry.records.length} report record{entry.records.length !== 1 ? "s" : ""} found
                      </span>
                    )}
                  </p>
                </div>

                {entry.records !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      if (entry.records) onLoad(entry.records, entry.records.length);
                    }}
                    className="shrink-0 text-[10px] text-primary hover:text-primary/80 flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-primary/30 bg-primary/10"
                    data-testid={`button-load-storage-${entry.key}`}
                  >
                    <Download className="h-3 w-3" /> Load
                  </button>
                )}
              </div>
            ))
          )}

          {/* Origin info */}
          <div className="px-4 py-2 bg-muted/20">
            <p className="text-[10px] text-muted-foreground/40 font-mono">
              Origin: {typeof window !== "undefined" ? window.location.origin : "—"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
