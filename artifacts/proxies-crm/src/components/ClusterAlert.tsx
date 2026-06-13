import { X, AlertTriangle, Crosshair, FileText } from "lucide-react";

export interface ClusterAlertProps {
  platform: string;
  severity: string;
  count: number;
  diagnostic: string | null;
  onIsolate: () => void;
  onAppendBriefing: (() => void) | null;
  onDismiss: () => void;
}

export function ClusterAlert({
  platform,
  severity,
  count,
  diagnostic,
  onIsolate,
  onAppendBriefing,
  onDismiss,
}: ClusterAlertProps) {
  return (
    <div
      className="rounded-xl border border-amber-500/30 bg-amber-950/40 backdrop-blur-xl overflow-hidden"
      style={{ animation: "cluster-slide-in 300ms ease-out both" }}
      role="alert"
      aria-live="assertive"
      data-testid="cluster-alert"
    >
      {/* Main row */}
      <div className="px-3 py-2.5 flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />

        <div className="flex-1 min-w-0">
          <p className="text-[11px] leading-[1.45] text-amber-300 font-medium">
            <span className="font-semibold text-amber-200">⚠️ Infrastructure Friction Spike:</span>{" "}
            <span className="font-mono">{count}x</span> {severity} incidents localized on{" "}
            <span className="font-semibold">{platform}</span>. Recommend prioritizing immediate
            infrastructure adjustment.
          </p>

          <button
            type="button"
            onClick={onIsolate}
            className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-400 hover:text-amber-200 active:scale-95 transition-all duration-100"
            data-testid="cluster-isolate"
          >
            <Crosshair className="h-3 w-3" />
            Isolate Cluster
          </button>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 mt-0.5 text-amber-500/50 hover:text-amber-300 active:scale-90 transition-all duration-100 touch-manipulation"
          aria-label="Dismiss cluster alert"
          data-testid="cluster-dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Diagnostic block */}
      {diagnostic && (
        <div className="mx-3 mb-2.5 rounded-lg border border-amber-500/20 bg-black/30 px-3 py-2">
          <p
            className="text-[10px] font-mono text-amber-200/80 leading-[1.6] break-words"
            data-testid="cluster-diagnostic-text"
          >
            {diagnostic}
          </p>
          {onAppendBriefing && (
            <button
              type="button"
              onClick={onAppendBriefing}
              className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-500 hover:text-amber-300 active:scale-95 transition-all duration-100"
              data-testid="cluster-append-briefing"
            >
              <FileText className="h-3 w-3" />
              Append to Briefing
            </button>
          )}
        </div>
      )}
    </div>
  );
}
