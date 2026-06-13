import { useCallback } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Trash2,
  Fingerprint,
  CheckCircle,
  Copy,
  Download,
  Layers,
  ChevronRight,
} from "lucide-react";
import type { StagedIssue, CompiledReport } from "@/hooks/use-issue-compiler";
import { Button } from "@/components/ui/button";
import { getPlatformClass, getSeverityClass } from "@/lib/display";
import { useToast } from "@/hooks/use-toast";

interface StagingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  queue: StagedIssue[];
  totalCount: number;
  filterLabel?: string | null;
  onClearFilter?: () => void;
  diagnostic?: string | null;
  onAppendBriefing?: (() => void) | null;
  batchReports: CompiledReport[] | null;
  onRemove: (id: string) => void;
  onClear: () => void;
  onCompile: () => void;
  onExportCsv: (reports: CompiledReport[]) => void;
}

export function StagingDrawer({
  isOpen,
  onClose,
  queue,
  totalCount,
  filterLabel,
  onClearFilter,
  diagnostic,
  onAppendBriefing,
  batchReports,
  onRemove,
  onClear,
  onCompile,
  onExportCsv,
}: StagingDrawerProps) {
  const { toast } = useToast();

  const copyJson = useCallback(() => {
    if (!batchReports) return;
    navigator.clipboard
      .writeText(JSON.stringify(batchReports, null, 2))
      .then(() => {
        toast({ title: "Copied", description: "Batch JSON copied to clipboard." });
      })
      .catch(() => {
        toast({ variant: "destructive", title: "Copy failed" });
      });
  }, [batchReports, toast]);

  return createPortal(
    <div
      className={`fixed inset-0 z-[100] transition-all duration-300 ${
        isOpen ? "pointer-events-auto" : "pointer-events-none"
      }`}
      aria-modal="true"
      role="dialog"
    >
      {/* Backdrop */}
      <div
        className={`absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "opacity-0"
        }`}
        onClick={onClose}
      />

      {/* Sheet */}
      <div
        className={`absolute bottom-0 inset-x-0 bg-slate-900 rounded-t-[1.5rem] border-t border-slate-700/60 shadow-2xl flex flex-col transition-transform duration-300 ease-out ${
          isOpen ? "translate-y-0" : "translate-y-full"
        }`}
        style={{ maxHeight: "82vh" }}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-2 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-600" />
        </div>

        {/* Active filter banner */}
        {filterLabel && (
          <div className="mx-4 mb-2 shrink-0 flex items-center justify-between bg-cyan-500/8 border border-cyan-500/20 rounded-xl px-3 py-2">
            <span className="text-[10px] font-mono text-cyan-300 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              Filtered: <strong>{filterLabel}</strong>
            </span>
            <button
              type="button"
              onClick={onClearFilter}
              className="text-[10px] text-cyan-500/60 hover:text-cyan-300 transition-colors active:scale-90 duration-100 font-medium"
              data-testid="drawer-clear-filter"
            >
              Show All
            </button>
          </div>
        )}

        {/* Diagnostic block (shown when drawer is filtered to a cluster) */}
        {filterLabel && diagnostic && (
          <div className="mx-4 mb-2 shrink-0 rounded-lg border border-amber-500/25 bg-amber-950/30 backdrop-blur-sm px-3 py-2">
            <p
              className="text-[10px] font-mono text-amber-200/80 leading-[1.6] break-words"
              data-testid="drawer-diagnostic-text"
            >
              {diagnostic}
            </p>
            {onAppendBriefing && (
              <button
                type="button"
                onClick={onAppendBriefing}
                className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-500 hover:text-amber-300 active:scale-95 transition-all duration-100"
                data-testid="drawer-append-briefing"
              >
                <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>
                Append to Briefing
              </button>
            )}
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between px-5 pb-3 shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            <span className="font-semibold text-sm text-foreground">
              Staging Queue
            </span>
            <span
              className={`text-xs font-mono px-1.5 py-0.5 rounded-full border ${
                queue.length > 0
                  ? "bg-primary/10 text-primary border-primary/20"
                  : "bg-slate-800 text-slate-500 border-slate-700"
              }`}
            >
              {queue.length}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {queue.length > 0 && (
              <button
                type="button"
                className="text-xs text-slate-500 hover:text-red-400 transition-colors active:scale-90 duration-100"
                onClick={onClear}
                data-testid="drawer-clear-all"
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              className="text-slate-400 hover:text-foreground transition-colors active:scale-90 duration-100"
              onClick={onClose}
              data-testid="drawer-close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Queue items — scrollable */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {queue.length === 0 && !batchReports ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
              <Layers className="h-8 w-8 mb-3 opacity-20" />
              <p className="text-sm">Queue is empty</p>
              <p className="text-xs opacity-60 mt-1">Add issues from the form.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {queue.map((item, index) => (
                <div
                  key={item.id}
                  className="flex items-start gap-3 px-5 py-3.5 active:bg-slate-800/40 transition-colors"
                  data-testid={`drawer-row-${item.id}`}
                >
                  <span className="text-xs font-mono text-slate-600 mt-1 w-4 shrink-0 text-right">
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-foreground">
                        {item.clientRef}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-md border font-mono ${getPlatformClass(
                          item.platform
                        )}`}
                      >
                        {item.platform}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-md border ${getSeverityClass(
                          item.severity
                        )}`}
                      >
                        {item.severity}
                      </span>
                    </div>
                    <p
                      className="text-[11px] text-slate-500 font-mono truncate"
                      title={item.sourceUrl}
                    >
                      {item.sourceUrl}
                    </p>
                    {item.screenshotFilename && (
                      <p className="text-[10px] text-slate-600 flex items-center gap-1">
                        <Fingerprint className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">{item.screenshotFilename}</span>
                        {item.screenshotHash && (
                          <span className="font-mono shrink-0">
                            · {item.screenshotHash.slice(0, 8)}…
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="shrink-0 p-1 text-slate-600 hover:text-red-400 active:scale-90 transition-all duration-100 mt-0.5"
                    onClick={() => onRemove(item.id)}
                    data-testid={`drawer-remove-${item.id}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Batch output (inside drawer, after compile) */}
          {batchReports && batchReports.length > 0 && (
            <div className="mx-4 my-3 rounded-xl border border-slate-700/60 bg-slate-950/80 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800">
                <span className="text-xs font-semibold text-green-400 flex items-center gap-1.5">
                  <CheckCircle className="h-3.5 w-3.5" />
                  Compiled — {batchReports.length} report{batchReports.length > 1 ? "s" : ""}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={copyJson}
                    className="text-[10px] text-slate-400 hover:text-foreground flex items-center gap-1 active:scale-90 duration-100 transition-transform"
                    data-testid="drawer-copy-json"
                  >
                    <Copy className="h-3 w-3" /> JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportCsv(batchReports)}
                    className="text-[10px] text-slate-400 hover:text-foreground flex items-center gap-1 active:scale-90 duration-100 transition-transform"
                    data-testid="drawer-export-csv"
                  >
                    <Download className="h-3 w-3" /> CSV
                  </button>
                </div>
              </div>
              <pre className="text-[10px] font-mono text-slate-500 p-3 overflow-x-auto whitespace-pre leading-relaxed max-h-40">
                {JSON.stringify(batchReports[0], null, 2)}
                {batchReports.length > 1 &&
                  `\n… +${batchReports.length - 1} more`}
              </pre>
            </div>
          )}
        </div>

        {/* Footer action */}
        <div className="px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-slate-800 shrink-0">
          <Button
            className="w-full h-12 rounded-xl text-sm font-semibold active:scale-[0.98] transition-transform duration-100"
            disabled={totalCount === 0}
            onClick={onCompile}
            data-testid="drawer-compile-batch"
          >
            <CheckCircle className="mr-2 h-4 w-4" />
            Compile and Export Batch
            {queue.length > 0 && (
              <span className="ml-2 text-xs opacity-70 flex items-center gap-0.5">
                <ChevronRight className="h-3 w-3" />
                {queue.length} item{queue.length > 1 ? "s" : ""}
              </span>
            )}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
