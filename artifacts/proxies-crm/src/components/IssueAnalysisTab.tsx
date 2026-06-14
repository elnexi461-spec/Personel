import { useState, useRef, useCallback, useMemo } from "react";
import {
  useIssueCompiler,
  detectPlatform,
  hashFile,
} from "@/hooks/use-issue-compiler";
import type { CompiledReport } from "@/hooks/use-issue-compiler";
import { useToast } from "@/hooks/use-toast";
import { DefectMatrix, type CellFilter } from "@/components/DefectMatrix";
import { ClusterAlert } from "@/components/ClusterAlert";
import { DupAlert } from "@/components/DupAlert";
import { StagingDrawer } from "@/components/StagingDrawer";
import { StorageScanner } from "@/components/StorageScanner";
import { runDiagnostic } from "@/lib/diagnostic-engine";
import { useDiagnostics } from "@/contexts/diagnostics-context";
import { getPlatformClass, getSeverityClass } from "@/lib/display";
import {
  Upload,
  Layers,
  X,
  Fingerprint,
  Loader2,
  Globe,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  CheckCircle,
  Clock,
  Cpu,
  Zap,
  Trash2,
  Search,
} from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL as string;

interface VisionResult {
  username: string;
  detectedIssue: string;
  severity: string;
  timestamp: string;
}

async function callVisionParse(file: File): Promise<VisionResult> {
  const form = new FormData();
  form.append("image", file);
  const res = await fetch(`${BASE_URL}api/vision-parse`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Vision API error ${res.status}`);
  }
  return res.json() as Promise<VisionResult>;
}

export function IssueAnalysisTab() {
  const {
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
  } = useIssueCompiler();

  const { toast } = useToast();

  // ── screenshot state ──
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [screenshotHash, setScreenshotHash] = useState<string | null>(null);
  const [isHashing, setIsHashing] = useState(false);

  // ── source URL ──
  const [sourceUrl, setSourceUrl] = useState("");
  const [detectedPlatform, setDetectedPlatform] = useState<string | null>(null);

  // ── vision AI state ──
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [visionResult, setVisionResult] = useState<VisionResult | null>(null);
  const [visionError, setVisionError] = useState<string | null>(null);

  // ── UI state ──
  const [dupMessage, setDupMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [clearHistoryConfirm, setClearHistoryConfirm] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [cellFilter, setCellFilter] = useState<CellFilter | null>(null);
  const [dismissVersion, setDismissVersion] = useState(0);

  // ── publish modal state ──
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<{ ok: boolean; message: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importJsonRef = useRef<HTMLInputElement>(null);
  const partnerJsonRef = useRef<HTMLInputElement>(null);
  const dismissedClusters = useRef<Set<string>>(new Set());

  // ── trigger Vision AI whenever both file + URL are ready ──
  const triggerVisionParse = useCallback(
    async (file: File, url: string) => {
      if (!url || url.length < 10) return;
      setIsAnalyzing(true);
      setVisionResult(null);
      setVisionError(null);
      try {
        const result = await callVisionParse(file);
        setVisionResult(result);
        // Auto-add to queue
        const platform = detectPlatform(url);
        const hash = await hashFile(file).catch(() => null);
        const dup = checkDuplicate(url, hash);
        if (dup.isDuplicate) {
          setDupMessage(dup.reason);
          if (typeof navigator !== "undefined" && navigator.vibrate)
            navigator.vibrate([40, 30, 40]);
        } else {
          addToQueue({
            clientRef: result.username,
            sourceUrl: url,
            platform,
            category: "Connection Error",
            severity: result.severity,
            description: result.detectedIssue,
            technicalNotes: `Vision AI parsed at ${result.timestamp}`,
            screenshotFilename: file.name,
            screenshotHash: hash,
          });
          if (typeof navigator !== "undefined" && navigator.vibrate)
            navigator.vibrate([30, 20, 60]);
          toast({
            title: "✓ Auto-Staged",
            description: `${result.username} — ${result.severity} issue queued.`,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Vision AI failed";
        setVisionError(msg);
        toast({ variant: "destructive", title: "Vision Error", description: msg });
      } finally {
        setIsAnalyzing(false);
      }
    },
    [checkDuplicate, addToQueue, toast]
  );

  const handleFileChange = useCallback(
    async (file: File) => {
      setScreenshot(file);
      setVisionResult(null);
      setVisionError(null);
      setIsHashing(true);
      setScreenshotHash(null);
      const reader = new FileReader();
      reader.onload = (e) => setPreview(e.target?.result as string);
      reader.readAsDataURL(file);
      try {
        const hash = await hashFile(file);
        setScreenshotHash(hash);
      } finally {
        setIsHashing(false);
      }
      // Trigger vision if URL already present
      if (sourceUrl.length >= 10) {
        await triggerVisionParse(file, sourceUrl);
      }
    },
    [sourceUrl, triggerVisionParse]
  );

  const handleFileDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const file = e.dataTransfer.files?.[0];
      if (file && file.type.startsWith("image/")) void handleFileChange(file);
    },
    [handleFileChange]
  );

  const handleUrlChange = useCallback(
    async (url: string) => {
      setSourceUrl(url);
      if (url.length > 8) {
        try {
          setDetectedPlatform(detectPlatform(url));
        } catch {
          setDetectedPlatform(null);
        }
      } else {
        setDetectedPlatform(null);
      }
      // Trigger vision if screenshot already present
      if (screenshot && url.length >= 10) {
        await triggerVisionParse(screenshot, url);
      }
    },
    [screenshot, triggerVisionParse]
  );

  const clearForm = useCallback(() => {
    setScreenshot(null);
    setPreview(null);
    setScreenshotHash(null);
    setSourceUrl("");
    setDetectedPlatform(null);
    setVisionResult(null);
    setVisionError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const dismissDup = useCallback(() => setDupMessage(null), []);

  const handleCellTap = useCallback((platform: string, severity: string) => {
    setCellFilter({ platform, severity });
    setDrawerOpen(true);
  }, []);

  const handleCompile = useCallback(() => {
    const count = queue.length;
    compileBatch();
    setDrawerOpen(false);
    toast({
      title: "Batch Compiled",
      description: `${count} issue${count > 1 ? "s" : ""} processed.`,
    });
  }, [queue.length, compileBatch, toast]);

  const copyBatchJson = useCallback(() => {
    if (!batchReports) return;
    navigator.clipboard
      .writeText(JSON.stringify(batchReports, null, 2))
      .then(() => toast({ title: "Copied", description: "JSON copied to clipboard." }))
      .catch(() => toast({ variant: "destructive", title: "Copy failed" }));
  }, [batchReports, toast]);

  const displayQueue = cellFilter
    ? queue.filter(
        (i) => i.platform === cellFilter.platform && i.severity === cellFilter.severity
      )
    : queue;

  const filterLabel = cellFilter ? `${cellFilter.severity} — ${cellFilter.platform}` : null;

  const SEVERITY_ORDER = ["Critical", "High", "Medium", "Low"];

  const activeCluster = useMemo(() => {
    void dismissVersion;
    const freq = new Map<string, { platform: string; severity: string; count: number }>();
    for (const item of queue) {
      const key = `${item.platform}::${item.severity}`;
      const entry = freq.get(key);
      if (entry) entry.count += 1;
      else freq.set(key, { platform: item.platform, severity: item.severity, count: 1 });
    }
    const clusters = Array.from(freq.values()).filter(
      (c) => c.count >= 3 && !dismissedClusters.current.has(`${c.platform}::${c.severity}`)
    );
    clusters.sort(
      (a, b) =>
        SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)
    );
    return clusters[0] ?? null;
  }, [queue, dismissVersion]);

  const handleDismissCluster = useCallback((platform: string, severity: string) => {
    dismissedClusters.current.add(`${platform}::${severity}`);
    setDismissVersion((v) => v + 1);
    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(30);
  }, []);

  const handleImportJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed: unknown = JSON.parse(e.target?.result as string);
          if (!Array.isArray(parsed)) throw new Error("Not an array");
          const records = parsed as import("@/hooks/use-issue-compiler").CompiledReport[];
          importFromJson(records);
          toast({
            title: `Imported ${records.length} record${records.length !== 1 ? "s" : ""}`,
            description: "Records merged into history.",
          });
        } catch {
          toast({ variant: "destructive", title: "Import failed", description: "Invalid JSON format." });
        }
        if (importJsonRef.current) importJsonRef.current.value = "";
      };
      reader.readAsText(file);
    },
    [importFromJson, toast]
  );

  // ── Partner JSON upload ────────────────────────────────────────────────────
  const handlePartnerJsonUpload = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed: unknown = JSON.parse(e.target?.result as string);
          const { valid, invalid } = validatePartnerLeads(parsed);
          if (valid.length === 0 && invalid === 0) {
            toast({ variant: "destructive", title: "Empty file", description: "No items found in the uploaded JSON." });
            return;
          }
          if (valid.length > 0) {
            addToStaging(valid);
            toast({
              title: `Staged ${valid.length} lead${valid.length !== 1 ? "s" : ""}`,
              description: invalid > 0 ? `${invalid} item${invalid !== 1 ? "s" : ""} failed validation and were skipped.` : "All leads passed PartnerLead schema validation.",
            });
          } else {
            toast({ variant: "destructive", title: "Validation failed", description: `All ${invalid} item${invalid !== 1 ? "s" : ""} failed PartnerLead schema validation. Check required fields.` });
          }
        } catch {
          toast({ variant: "destructive", title: "Parse error", description: "File is not valid JSON." });
        }
        if (partnerJsonRef.current) partnerJsonRef.current.value = "";
      };
      reader.readAsText(file);
    },
    [validatePartnerLeads, addToStaging, toast]
  );

  // ── Publish confirmation handler ──────────────────────────────────────────
  const handlePublishConfirm = useCallback(async () => {
    setIsPublishing(true);
    setPublishResult(null);
    try {
      const result = await publishStagedLeads();
      setPublishResult(result);
      if (result.ok) {
        toast({ title: "Batch published", description: result.message });
        setShowPublishModal(false);
        setPublishResult(null);
      }
    } finally {
      setIsPublishing(false);
    }
  }, [publishStagedLeads, toast]);

  const { appendDiagnostic } = useDiagnostics();

  const activeDiagnostic = useMemo((): string | null => {
    if (!activeCluster) return null;
    const clusterItems = queue.filter(
      (i) =>
        i.platform === activeCluster.platform && i.severity === activeCluster.severity
    );
    if (clusterItems.length === 0) return null;
    return runDiagnostic(clusterItems, activeCluster.platform, activeCluster.severity).formatted;
  }, [activeCluster, queue]);

  const handleAppendBriefing = useCallback(() => {
    if (activeDiagnostic) appendDiagnostic(activeDiagnostic);
  }, [activeDiagnostic, appendDiagnostic]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return [...history].reverse();
    return [...history].reverse().filter(
      (r) =>
        r.clientRef.toLowerCase().includes(q) ||
        r.sourceUrl.toLowerCase().includes(q) ||
        r.platform.toLowerCase().includes(q) ||
        r.severity.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [history, historySearch]);

  const readyToAnalyze = screenshot !== null && sourceUrl.length >= 10;
  const isLocked = isAnalyzing;

  return (
    <>
      <DupAlert message={dupMessage} onDismiss={dismissDup} />

      <StagingDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        queue={displayQueue}
        totalCount={queue.length}
        filterLabel={filterLabel}
        onClearFilter={() => setCellFilter(null)}
        diagnostic={activeDiagnostic}
        onAppendBriefing={activeDiagnostic ? handleAppendBriefing : null}
        batchReports={batchReports}
        onRemove={removeFromQueue}
        onClear={clearQueue}
        onCompile={handleCompile}
        onExportCsv={exportBatchCsv}
      />

      {/* ── SPLIT-VIEW LAYOUT ── */}
      <div className="flex flex-col gap-3">

        {/* ═══ TOP ZONE — Upload + URL + Action Bar ═══ */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">

          {/* Header row */}
          <div className="px-4 pt-3 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="h-3.5 w-3.5 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">Intel Compiler</h2>
              {detectedPlatform && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border font-mono ${getPlatformClass(detectedPlatform)}`}
                >
                  <Globe className="h-2.5 w-2.5" />
                  {detectedPlatform}
                </span>
              )}
            </div>
            {/* Compile + Export inline in header */}
            <div className="flex items-center gap-1.5">
              {batchReports && batchReports.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={copyBatchJson}
                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
                    data-testid="button-copy-json"
                  >
                    <Copy className="h-3 w-3" /> JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => exportBatchCsv(batchReports)}
                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
                    data-testid="button-export-csv"
                  >
                    <Download className="h-3 w-3" /> CSV
                  </button>
                </>
              )}
            </div>
          </div>

          {/* ── Screenshot Dropzone ── */}
          <div className="px-4 pb-3 space-y-2">
            <div
              className={`border border-dashed rounded-xl p-3 flex items-center gap-3 transition-colors cursor-pointer ${
                isLocked
                  ? "border-primary/40 bg-primary/5 cursor-default"
                  : "border-border hover:border-primary/30 active:bg-muted/30"
              }`}
              onDragOver={(e) => !isLocked && e.preventDefault()}
              onDrop={(e) => !isLocked && void handleFileDrop(e)}
              onClick={() => !isLocked && fileInputRef.current?.click()}
              data-testid="dropzone-screenshot"
            >
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/png,image/jpeg,image/webp"
                disabled={isLocked}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileChange(file);
                }}
              />

              {isAnalyzing ? (
                /* ── Analyzing spinner — fits inside zone, no layout shift ── */
                <div className="flex items-center gap-3 w-full">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <Loader2 className="h-4 w-4 text-primary animate-spin" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-primary font-medium">Analyzing via Vision AI…</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      GPT-4o extracting issue data from screenshot
                    </p>
                  </div>
                  {preview && (
                    <img
                      src={preview}
                      alt="Preview"
                      className="h-10 w-10 object-cover rounded-lg border border-border shrink-0 opacity-50"
                    />
                  )}
                </div>
              ) : visionResult ? (
                /* ── Vision success state ── */
                <div className="flex items-center gap-3 w-full">
                  <div className="w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/30 flex items-center justify-center shrink-0">
                    <CheckCircle className="h-4 w-4 text-green-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-green-400 font-medium">
                      Auto-staged: {visionResult.username}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                      {visionResult.severity} · {visionResult.detectedIssue.slice(0, 60)}…
                    </p>
                  </div>
                  <button
                    type="button"
                    className="shrink-0 text-muted-foreground hover:text-destructive active:scale-90 transition-all duration-100"
                    onClick={(e) => { e.stopPropagation(); clearForm(); }}
                    data-testid="button-clear-screenshot"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : preview ? (
                /* ── File selected, waiting for URL ── */
                <div className="flex items-center gap-3 w-full">
                  <img
                    src={preview}
                    alt="Preview"
                    className="h-10 w-10 object-cover rounded-lg border border-border shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-foreground truncate">{screenshot?.name}</p>
                    <p className="text-[10px] text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Fingerprint className="h-2.5 w-2.5 shrink-0" />
                      {isHashing ? (
                        <span className="flex items-center gap-1">
                          <Loader2 className="h-2.5 w-2.5 animate-spin" /> Hashing…
                        </span>
                      ) : screenshotHash ? (
                        <span className="font-mono truncate">
                          SHA-256: {screenshotHash.slice(0, 12)}…
                        </span>
                      ) : null}
                    </p>
                    {!readyToAnalyze && (
                      <p className="text-[10px] text-primary/70 mt-0.5">
                        Paste URL below to auto-analyze ↓
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="shrink-0 text-muted-foreground hover:text-destructive active:scale-90 transition-all duration-100"
                    onClick={(e) => { e.stopPropagation(); clearForm(); }}
                    data-testid="button-clear-screenshot"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                /* ── Empty drop zone ── */
                <div className="flex items-center gap-3 w-full">
                  <div className="w-10 h-10 rounded-xl bg-muted/40 border border-border flex items-center justify-center shrink-0">
                    <Upload className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground font-medium">
                      Upload screenshot to auto-analyze
                    </p>
                    <p className="text-[10px] text-muted-foreground/50 mt-0.5">
                      Tap or drag · PNG, JPG, WebP · SHA-256 fingerprinted
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* ── Source URL input ── */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => void handleUrlChange(e.target.value)}
                  disabled={isLocked}
                  placeholder="Paste source URL to trigger Vision AI…"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="w-full h-10 pl-8 pr-3 text-xs font-mono rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
                  data-testid="input-source-url"
                />
              </div>
              {visionError && (
                <button
                  type="button"
                  onClick={() => screenshot && void triggerVisionParse(screenshot, sourceUrl)}
                  className="h-10 px-3 text-xs rounded-xl border border-destructive/40 text-destructive hover:bg-destructive/10 active:scale-95 transition-all duration-100 shrink-0"
                  title="Retry vision parse"
                >
                  Retry
                </button>
              )}
            </div>

            {/* ── Dynamic Control Bar ── */}
            <div className="flex items-center justify-between gap-2 p-2 bg-slate-900/60 border border-slate-800 rounded-lg">
              {/* Queue badge */}
              <button
                type="button"
                onClick={() => { setCellFilter(null); setDrawerOpen(true); }}
                className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-muted/40 border border-border/50 active:bg-muted/60 active:scale-95 transition-all duration-100"
                data-testid="button-view-queue-bar"
              >
                <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground font-medium">Queue</span>
                {queue.length > 0 && (
                  <span
                    className="bg-primary text-primary-foreground text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center"
                    style={{ animation: queue.length > 0 ? "pulse-glow 2.5s ease-in-out infinite" : "none" }}
                  >
                    {queue.length}
                  </span>
                )}
              </button>

              {/* Vision AI status pill */}
              <div className="flex items-center gap-1.5">
                {isAnalyzing ? (
                  <span className="flex items-center gap-1 text-[10px] text-primary font-mono">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Parsing…
                  </span>
                ) : visionResult ? (
                  <span className="flex items-center gap-1 text-[10px] text-green-400 font-mono">
                    <Zap className="h-3 w-3" />
                    AI Staged
                  </span>
                ) : visionError ? (
                  <span className="text-[10px] text-destructive font-mono truncate max-w-[120px]" title={visionError}>
                    ⚠ {visionError.slice(0, 24)}…
                  </span>
                ) : (
                  <span className="text-[10px] text-muted-foreground/50 font-mono">
                    {readyToAnalyze ? "Analyzing…" : "Upload + URL → auto-stage"}
                  </span>
                )}
              </div>

              {/* Compile button */}
              <button
                type="button"
                onClick={handleCompile}
                disabled={queue.length === 0}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold active:scale-95 transition-all duration-100 disabled:opacity-40 disabled:cursor-not-allowed"
                data-testid="button-compile-bar"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Compile
              </button>
            </div>
          </div>
        </div>

        {/* ═══ BOTTOM ZONE — ClusterAlert + Defect Matrix ═══ */}
        <div className="space-y-3">
          {/* ── Anomalous Incident Cluster Alert ── */}
          {activeCluster && (
            <ClusterAlert
              platform={activeCluster.platform}
              severity={activeCluster.severity}
              count={activeCluster.count}
              diagnostic={activeDiagnostic}
              onIsolate={() => handleCellTap(activeCluster.platform, activeCluster.severity)}
              onAppendBriefing={activeDiagnostic ? handleAppendBriefing : null}
              onDismiss={() =>
                handleDismissCluster(activeCluster.platform, activeCluster.severity)
              }
            />
          )}

          {/* ── Technical Defect Matrix ── */}
          <DefectMatrix
            queue={queue}
            activeCell={cellFilter}
            onCellTap={handleCellTap}
          />

          {/* ── Batch Output Card ── */}
          {batchReports && batchReports.length > 0 && (
            <div
              className="bg-slate-950/80 border border-border rounded-2xl overflow-hidden"
              style={{ animation: "fade-in-up 0.3s ease-out both" }}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                <span className="text-xs font-semibold text-green-400 flex items-center gap-1.5">
                  <CheckCircle className="h-3.5 w-3.5" />
                  Compiled — {batchReports.length} report{batchReports.length > 1 ? "s" : ""}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={copyBatchJson}
                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
                    data-testid="button-copy-json-bottom"
                  >
                    <Copy className="h-3 w-3" /> JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => exportBatchCsv(batchReports)}
                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
                    data-testid="button-export-csv-bottom"
                  >
                    <Download className="h-3 w-3" /> CSV
                  </button>
                </div>
              </div>
              <pre
                className="text-[10px] font-mono text-muted-foreground p-3 overflow-x-auto max-h-44 scrollbar-hide whitespace-pre leading-relaxed"
                data-testid="pre-batch-json"
              >
                {JSON.stringify(batchReports[0], null, 2)}
                {batchReports.length > 1
                  ? `\n\n… +${batchReports.length - 1} more report${batchReports.length - 1 > 1 ? "s" : ""}`
                  : ""}
              </pre>
            </div>
          )}

          {/* ── History Panel ── */}
          {history.length > 0 && (
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((o) => !o)}
                  className="flex items-center gap-2 text-xs font-semibold text-foreground active:opacity-70 transition-opacity"
                  data-testid="button-toggle-history"
                >
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  Report History
                  <span className="bg-muted text-muted-foreground text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-border">
                    {history.length}
                  </span>
                  {historyOpen ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>
                <div className="flex items-center gap-1.5">
                  {/* Hidden JSON import input */}
                  <input
                    ref={importJsonRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImportJson(file);
                    }}
                    data-testid="input-import-json"
                  />
                  <button
                    type="button"
                    onClick={() => importJsonRef.current?.click()}
                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
                    title="Import records from a JSON file"
                    data-testid="button-import-json"
                  >
                    <Upload className="h-3 w-3" /> Import
                  </button>
                  <button
                    type="button"
                    onClick={exportHistoryJson}
                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
                    title={`Download all ${history.length} records as JSON`}
                    data-testid="button-export-history-json"
                  >
                    <Download className="h-3 w-3" /> JSON
                  </button>
                  <button
                    type="button"
                    onClick={exportHistoryCsv}
                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
                    title={`Download all ${history.length} records as CSV`}
                    data-testid="button-export-history-csv"
                  >
                    <Download className="h-3 w-3" /> CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void exportHistoryExcel();
                      toast({ title: "Generating Excel…", description: "Duplicates removed automatically." });
                    }}
                    className="text-[10px] text-emerald-400/80 hover:text-emerald-400 flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-emerald-500/30"
                    title="Download de-duplicated Excel spreadsheet"
                    data-testid="button-export-history-excel"
                  >
                    <Download className="h-3 w-3" /> XLS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void exportHistoryDocx();
                      toast({ title: "Generating Word Doc…", description: "Duplicates removed automatically." });
                    }}
                    className="text-[10px] text-blue-400/80 hover:text-blue-400 flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-blue-500/30"
                    title="Download de-duplicated Word document"
                    data-testid="button-export-history-docx"
                  >
                    <Download className="h-3 w-3" /> DOC
                  </button>

                  {/* ── Clear History (two-step confirm) ── */}
                  {clearHistoryConfirm ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          clearHistory();
                          setClearHistoryConfirm(false);
                          setHistoryOpen(false);
                          toast({ title: "History cleared", description: "All report records have been deleted." });
                        }}
                        className="text-[10px] text-destructive hover:text-destructive/80 flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-destructive/40 bg-destructive/10"
                        data-testid="button-confirm-clear-history"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setClearHistoryConfirm(false)}
                        className="text-[10px] text-muted-foreground hover:text-foreground active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
                        data-testid="button-cancel-clear-history"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setClearHistoryConfirm(true)}
                      className="text-[10px] text-muted-foreground hover:text-destructive flex items-center gap-1 active:scale-90 transition-transform duration-100 px-2 py-1 rounded-lg border border-border/50"
                      title="Clear all history"
                      data-testid="button-clear-history"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {historyOpen && (
                <div
                  className="border-t border-border divide-y divide-border/60"
                  style={{ animation: "fade-in-up 0.2s ease-out both" }}
                >
                  {/* ── Search bar ── */}
                  <div className="px-4 py-2 border-b border-border/60">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
                      <input
                        type="text"
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        placeholder="Filter by name, URL, platform, severity…"
                        className="w-full h-8 pl-7 pr-8 text-[11px] font-mono rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/50 transition-all"
                        data-testid="input-history-search"
                      />
                      {historySearch && (
                        <button
                          type="button"
                          onClick={() => setHistorySearch("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    {historySearch && (
                      <p className="text-[10px] text-muted-foreground/50 font-mono mt-1">
                        {filteredHistory.length} of {history.length} record{history.length !== 1 ? "s" : ""}
                      </p>
                    )}
                  </div>

                  {filteredHistory.length === 0 ? (
                    <div className="px-4 py-6 text-center text-[11px] text-muted-foreground/50 font-mono">
                      No records match "{historySearch}"
                    </div>
                  ) : null}

                  {filteredHistory.map((r: CompiledReport) => (
                    <div
                      key={r.reportId}
                      className="px-4 py-3 space-y-1.5 group relative"
                      data-testid={`history-row-${r.reportId}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
                          <span className="text-xs font-semibold text-foreground">{r.clientRef}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-md border font-mono ${getPlatformClass(r.platform)}`}
                          >
                            {r.platform}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-md border ${getSeverityClass(r.severity)}`}
                          >
                            {r.severity}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteHistoryRecord(r.reportId)}
                          className="shrink-0 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive active:scale-90 transition-all duration-100 p-0.5 rounded"
                          title="Delete this record"
                          data-testid={`button-delete-record-${r.reportId}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p
                        className="text-[11px] text-muted-foreground font-mono truncate"
                        title={r.sourceUrl}
                      >
                        {r.sourceUrl}
                      </p>
                      <p className="text-[10px] text-muted-foreground/40 font-mono">
                        {new Date(r.compiledAt).toLocaleString()} · {r.reportId.slice(0, 8)}…
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Storage Scanner ── */}
        <StorageScanner
          onLoad={(records, count) => {
            importFromJson(records);
            toast({
              title: `Loaded ${count} record${count !== 1 ? "s" : ""}`,
              description: "Records merged into Report History.",
            });
          }}
        />

        {/* ── Partner Feed ── */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4 space-y-4">

          {/* Header */}
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-emerald-400" />
            <h3 className="text-sm font-semibold text-zinc-100">Partner Feed</h3>
            <span className="ml-auto rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400 font-mono">
              proxies.sx · spec v1.0
            </span>
          </div>

          {/* Published manifest stats */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md bg-zinc-800/70 p-2">
              <p className="text-lg font-bold text-emerald-400">{manifest.total_leads}</p>
              <p className="text-[11px] text-zinc-500 mt-0.5">Published</p>
            </div>
            <div className="rounded-md bg-zinc-800/70 p-2">
              <p className="text-lg font-bold text-zinc-200">{manifest.batches.length}</p>
              <p className="text-[11px] text-zinc-500 mt-0.5">Batches</p>
            </div>
            <div className="rounded-md bg-zinc-800/70 p-2">
              <p className={`text-lg font-bold ${stagingLeads.length > 0 ? "text-amber-400" : "text-zinc-500"}`}>
                {stagingLeads.length}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">Staged</p>
            </div>
          </div>

          {/* Staging Queue */}
          <div className="rounded-md border border-zinc-700/70 bg-zinc-950/50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-300">
                Staging Queue
                {stagingLeads.length > 0 && (
                  <span className="ml-2 rounded-full bg-amber-900/60 px-1.5 py-0.5 text-[10px] text-amber-400">
                    {stagingLeads.length}
                  </span>
                )}
              </span>
              {stagingLeads.length > 0 && (
                <button
                  onClick={clearStaging}
                  className="text-[11px] text-zinc-600 hover:text-zinc-400 transition-colors"
                >
                  Clear all
                </button>
              )}
            </div>

            {stagingLeads.length === 0 ? (
              <p className="text-[11px] text-zinc-600 leading-relaxed">
                No staged leads. Compile a batch or upload a PartnerLead JSON file below —
                items will appear here before you publish.
              </p>
            ) : (
              <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                {stagingLeads.map((lead) => (
                  <div
                    key={lead.lead_id}
                    className="flex items-center gap-2 rounded px-2 py-1.5 bg-zinc-900/60 hover:bg-zinc-900 transition-colors group"
                  >
                    <span className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold tracking-wide ${
                      lead.signal_strength === "CRITICAL" ? "bg-red-900/60 text-red-400" :
                      lead.signal_strength === "HIGH"     ? "bg-orange-900/60 text-orange-400" :
                      lead.signal_strength === "MEDIUM"   ? "bg-yellow-900/60 text-yellow-400" :
                                                            "bg-zinc-800 text-zinc-500"
                    }`}>
                      {lead.signal_strength}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500 shrink-0">{lead.lead_id}</span>
                    <span className="text-[11px] text-zinc-400 truncate flex-1">{lead.need}</span>
                    <button
                      onClick={() => removeFromStaging(lead.lead_id)}
                      className="shrink-0 text-zinc-700 hover:text-zinc-400 opacity-0 group-hover:opacity-100 transition-all"
                      title="Remove from staging"
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Publish button */}
            {stagingLeads.length > 0 && (
              <button
                onClick={() => { setPublishResult(null); setShowPublishModal(true); }}
                className="mt-3 w-full flex items-center justify-center gap-2 rounded-md bg-amber-600 hover:bg-amber-500 active:bg-amber-700 px-3 py-2 text-xs font-semibold text-white transition-colors"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                Publish Staged Queue to GitHub ({stagingLeads.length} lead{stagingLeads.length !== 1 ? "s" : ""})
              </button>
            )}
          </div>

          {/* Manual JSON Upload Zone */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-zinc-400">Upload PartnerLead JSON</p>
            <div
              className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-zinc-700 bg-zinc-950/40 px-3 py-3 hover:border-zinc-500 hover:bg-zinc-900/50 transition-colors"
              onClick={() => partnerJsonRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f) handlePartnerJsonUpload(f);
              }}
            >
              <svg className="h-4 w-4 shrink-0 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <div>
                <p className="text-[11px] text-zinc-400">Drop a <code className="text-zinc-300">.json</code> file or click to browse</p>
                <p className="text-[10px] text-zinc-600 mt-0.5">Validates against PartnerLead[] schema · duplicates skipped by lead_id</p>
              </div>
            </div>
            <input
              ref={partnerJsonRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handlePartnerJsonUpload(f);
              }}
            />
          </div>

          {/* Spec file downloads */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-zinc-400">Spec Files</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={exportManifest}
                className="flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                manifest.json
              </button>
              <button
                onClick={exportSkillMd}
                className="flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                skill.md
              </button>
              <button
                onClick={exportSchemaJson}
                className="flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                </svg>
                schema.json
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Publish Confirmation Modal ── */}
      {showPublishModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget && !isPublishing) setShowPublishModal(false); }}
        >
          <div className="w-full max-w-md mx-4 rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl">
            <div className="p-6">
              <div className="flex items-start gap-3 mb-4">
                <div className="shrink-0 flex h-9 w-9 items-center justify-center rounded-full bg-amber-900/40 border border-amber-700/50">
                  <svg className="h-4 w-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">Publish to GitHub?</h3>
                  <p className="mt-1 text-[12px] text-zinc-400 leading-relaxed">
                    Are you sure you want to finalize these <span className="font-semibold text-zinc-200">{stagingLeads.length} lead{stagingLeads.length !== 1 ? "s" : ""}</span>,
                    update the append-only manifest, and push this batch live to GitHub?
                  </p>
                </div>
              </div>

              <div className="mb-4 rounded-md border border-amber-800/50 bg-amber-950/30 px-3 py-2.5">
                <p className="text-[11px] text-amber-400 leading-relaxed">
                  <span className="font-semibold">This action is permanent.</span> Once pushed, the batch is
                  recorded in the append-only manifest and appears in the live partner feed.
                  Staged leads will be cleared after publishing.
                </p>
              </div>

              {/* Staged lead preview */}
              <div className="mb-4 rounded-md bg-zinc-800/50 px-3 py-2 max-h-28 overflow-y-auto">
                {stagingLeads.slice(0, 5).map((l) => (
                  <div key={l.lead_id} className="flex items-center gap-2 py-0.5">
                    <span className={`shrink-0 text-[9px] font-bold px-1 rounded ${
                      l.signal_strength === "CRITICAL" ? "text-red-400" :
                      l.signal_strength === "HIGH"     ? "text-orange-400" :
                      l.signal_strength === "MEDIUM"   ? "text-yellow-400" : "text-zinc-500"
                    }`}>{l.signal_strength}</span>
                    <span className="font-mono text-[10px] text-zinc-600">{l.lead_id}</span>
                    <span className="text-[11px] text-zinc-400 truncate">{l.need}</span>
                  </div>
                ))}
                {stagingLeads.length > 5 && (
                  <p className="text-[10px] text-zinc-600 pt-1">…and {stagingLeads.length - 5} more</p>
                )}
              </div>

              {/* Error state */}
              {publishResult && !publishResult.ok && (
                <div className="mb-4 rounded-md border border-red-800/50 bg-red-950/30 px-3 py-2">
                  <p className="text-[11px] text-red-400">{publishResult.message}</p>
                </div>
              )}

              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowPublishModal(false)}
                  disabled={isPublishing}
                  className="rounded-md border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs text-zinc-300 hover:bg-zinc-700 disabled:opacity-40 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => void handlePublishConfirm()}
                  disabled={isPublishing}
                  className="flex items-center gap-2 rounded-md bg-amber-600 hover:bg-amber-500 disabled:bg-amber-900/50 disabled:text-amber-700 px-4 py-2 text-xs font-semibold text-white transition-colors"
                >
                  {isPublishing ? (
                    <>
                      <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Publishing…
                    </>
                  ) : (
                    "Confirm & Publish"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
