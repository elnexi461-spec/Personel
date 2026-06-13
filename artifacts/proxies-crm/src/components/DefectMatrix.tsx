import { useMemo } from "react";
import { Grid3x3 } from "lucide-react";
import type { StagedIssue } from "@/hooks/use-issue-compiler";

// ── Constants ────────────────────────────────────────────────────────────────
const SEVERITIES = ["Critical", "High", "Medium", "Low"] as const;
type Severity = (typeof SEVERITIES)[number];

const FALLBACK_PLATFORMS = ["BHW", "Reddit", "Discord", "GitHub"];

const PLATFORM_SHORT: Record<string, string> = {
  "Twitter / X": "X",
  Reddit: "Redd",
  Facebook: "FB",
  BlackHatWorld: "BHW",
  "Hacker News": "HN",
  Discord: "Disc",
  Telegram: "Tgm",
  LinkedIn: "LI",
  GitHub: "GH",
  YouTube: "YT",
  Instagram: "IG",
  "Warrior Forum": "WF",
  AffiliateFix: "AF",
  Medium: "Med",
  "Digital Point": "DP",
  Unknown: "?",
};

const SEV_DOT: Record<Severity, string> = {
  Critical: "bg-red-500",
  High: "bg-orange-500",
  Medium: "bg-yellow-500",
  Low: "bg-green-500",
};

const SEV_CELL_ACTIVE: Record<Severity, string> = {
  Critical: "bg-red-500/12 border-red-500/30",
  High: "bg-orange-500/12 border-orange-500/30",
  Medium: "bg-yellow-500/12 border-yellow-500/30",
  Low: "bg-green-500/12 border-green-500/30",
};

const SEV_LABEL: Record<Severity, string> = {
  Critical: "text-red-400",
  High: "text-orange-400",
  Medium: "text-yellow-400",
  Low: "text-green-400",
};

const SEV_COUNT_TEXT: Record<Severity, string> = {
  Critical: "text-red-300",
  High: "text-orange-300",
  Medium: "text-yellow-300",
  Low: "text-green-300",
};

// ── Types ─────────────────────────────────────────────────────────────────────
export interface CellFilter {
  platform: string;
  severity: string;
}

interface DefectMatrixProps {
  queue: StagedIssue[];
  activeCell: CellFilter | null;
  onCellTap: (platform: string, severity: string) => void;
}

// ── Component ─────────────────────────────────────────────────────────────────
export function DefectMatrix({ queue, activeCell, onCellTap }: DefectMatrixProps) {
  // Top-4 platforms by frequency; fall back to defaults when queue is empty
  const platforms = useMemo<Array<{ full: string; short: string }>>(() => {
    if (queue.length === 0) {
      return FALLBACK_PLATFORMS.map((p) => ({ full: p, short: p }));
    }
    const counts: Record<string, number> = {};
    for (const item of queue) {
      counts[item.platform] = (counts[item.platform] ?? 0) + 1;
    }
    return Object.entries(counts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 4)
      .map(([name]) => ({
        full: name,
        short: PLATFORM_SHORT[name] ?? name.slice(0, 5),
      }));
  }, [queue]);

  // Cell count map: "Platform|Severity" → count
  const cellCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of queue) {
      const key = `${item.platform}|${item.severity}`;
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [queue]);

  const colCount = platforms.length;

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground flex items-center gap-2">
          <Grid3x3 className="h-3.5 w-3.5 text-primary" />
          Technical Defect Matrix
        </span>
        <span className="text-[10px] text-muted-foreground font-mono">
          {queue.length === 0
            ? "awaiting data"
            : `${queue.length} item${queue.length > 1 ? "s" : ""} mapped`}
        </span>
      </div>

      <div className="p-3 space-y-1.5">
        {/* Column headers (platforms) */}
        <div
          className="grid gap-1.5 mb-0.5"
          style={{
            gridTemplateColumns: `2.5rem repeat(${colCount}, minmax(0, 1fr))`,
          }}
        >
          <div /> {/* corner spacer */}
          {platforms.map(({ full, short }) => {
            const isActiveCol = activeCell?.platform === full;
            return (
              <div
                key={full}
                title={full}
                className={`text-center text-[9px] font-mono font-bold uppercase tracking-widest py-1 rounded-md transition-colors duration-200 ${
                  isActiveCol
                    ? "text-cyan-300 bg-cyan-500/10"
                    : "text-muted-foreground/50"
                }`}
              >
                {short}
              </div>
            );
          })}
        </div>

        {/* Rows — one per severity */}
        {SEVERITIES.map((severity) => {
          const isActiveRow = activeCell?.severity === severity;
          return (
            <div
              key={severity}
              className="grid gap-1.5 items-center"
              style={{
                gridTemplateColumns: `2.5rem repeat(${colCount}, minmax(0, 1fr))`,
              }}
            >
              {/* Severity label */}
              <div
                className={`text-[9px] font-mono font-bold uppercase tracking-wide text-right pr-1.5 transition-colors duration-200 ${
                  isActiveRow ? SEV_LABEL[severity] : "text-muted-foreground/30"
                }`}
              >
                {severity.slice(0, 4)}
              </div>

              {/* Cells */}
              {platforms.map(({ full: platform }) => {
                const key = `${platform}|${severity}`;
                const count = cellCounts[key] ?? 0;
                const hasItems = count > 0;
                const isActive =
                  activeCell?.platform === platform &&
                  activeCell?.severity === severity;

                return (
                  <button
                    key={platform}
                    type="button"
                    onClick={() => {
                      if (hasItems) onCellTap(platform, severity);
                    }}
                    disabled={!hasItems}
                    aria-label={`${platform} ${severity}: ${count} item${count !== 1 ? "s" : ""}`}
                    className={[
                      "relative aspect-square rounded-lg border flex items-center justify-center",
                      "transition-all duration-150 will-change-transform",
                      hasItems
                        ? "cursor-pointer active:scale-[0.85]"
                        : "cursor-default",
                      isActive
                        ? "ring-1 ring-cyan-400/70 border-cyan-400/50 bg-cyan-500/10 shadow-[0_0_10px_rgba(34,211,238,0.18)]"
                        : hasItems
                        ? SEV_CELL_ACTIVE[severity]
                        : "border-slate-800/50 bg-slate-900/30",
                    ].join(" ")}
                    data-testid={`matrix-cell-${platform}-${severity}`}
                  >
                    {hasItems ? (
                      <div className="flex flex-col items-center gap-[2px]">
                        {/* Glowing dot */}
                        <span
                          className={`w-2 h-2 rounded-full ${SEV_DOT[severity]} ${
                            isActive ? "" : "animate-pulse"
                          }`}
                          style={
                            isActive
                              ? {
                                  boxShadow: `0 0 6px 1px ${
                                    severity === "Critical"
                                      ? "rgba(239,68,68,0.6)"
                                      : severity === "High"
                                      ? "rgba(249,115,22,0.6)"
                                      : severity === "Medium"
                                      ? "rgba(234,179,8,0.6)"
                                      : "rgba(34,197,94,0.6)"
                                  }`,
                                }
                              : undefined
                          }
                        />
                        {/* Count badge (2+) */}
                        {count > 1 && (
                          <span
                            className={`text-[8px] font-bold font-mono leading-none tabular-nums ${SEV_COUNT_TEXT[severity]}`}
                          >
                            {count > 9 ? "9+" : String(count)}
                          </span>
                        )}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          );
        })}

        {/* Legend row */}
        <div className="flex items-center gap-3 pt-2.5 mt-1 border-t border-border/30">
          <span className="text-[9px] text-muted-foreground/30 font-mono uppercase tracking-wide shrink-0">
            Sev:
          </span>
          <div className="flex items-center gap-2.5">
            {SEVERITIES.map((s) => (
              <span key={s} className="flex items-center gap-1">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${SEV_DOT[s]}`}
                />
                <span className="text-[9px] text-muted-foreground/40 font-mono">
                  {s.slice(0, 4)}
                </span>
              </span>
            ))}
          </div>
          {queue.length > 0 && (
            <span className="ml-auto text-[9px] text-muted-foreground/25 font-mono shrink-0">
              tap to filter
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
