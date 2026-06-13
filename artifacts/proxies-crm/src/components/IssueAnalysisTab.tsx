import { useState, useRef, useCallback, useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useIssueCompiler,
  detectPlatform,
  hashFile,
} from "@/hooks/use-issue-compiler";
import type { CompiledReport } from "@/hooks/use-issue-compiler";
import { useToast } from "@/hooks/use-toast";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DupAlert } from "@/components/DupAlert";
import { StagingDrawer } from "@/components/StagingDrawer";
import { DefectMatrix, type CellFilter } from "@/components/DefectMatrix";
import { ClusterAlert } from "@/components/ClusterAlert";
import { runDiagnostic } from "@/lib/diagnostic-engine";
import { useDiagnostics } from "@/contexts/diagnostics-context";
import { getPlatformClass, getSeverityClass } from "@/lib/display";
import {
  Upload,
  Plus,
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
} from "lucide-react";

const issueSchema = z.object({
  clientRef: z.string().min(1, "Required"),
  sourceUrl: z.string().min(1, "Required").url("Must be a valid URL"),
  category: z.string().min(1, "Required"),
  severity: z.string().min(1, "Required"),
  description: z.string().min(10, "At least 10 characters"),
  technicalNotes: z.string().optional(),
});

type IssueFormValues = z.infer<typeof issueSchema>;

export function IssueAnalysisTab() {
  const {
    queue,
    batchReports,
    history,
    checkDuplicate,
    addToQueue,
    removeFromQueue,
    clearQueue,
    compileBatch,
    exportBatchCsv,
  } = useIssueCompiler();

  const { toast } = useToast();

  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [screenshotHash, setScreenshotHash] = useState<string | null>(null);
  const [isHashing, setIsHashing] = useState(false);
  const [dupMessage, setDupMessage] = useState<string | null>(null);
  const [detectedPlatform, setDetectedPlatform] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [cellFilter, setCellFilter] = useState<CellFilter | null>(null);
  const [dismissVersion, setDismissVersion] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dismissedClusters = useRef<Set<string>>(new Set());

  const form = useForm<IssueFormValues>({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      clientRef: "",
      sourceUrl: "",
      category: "",
      severity: "",
      description: "",
      technicalNotes: "",
    },
  });

  const handleUrlChange = useCallback((url: string) => {
    if (url.length > 8) {
      try {
        setDetectedPlatform(detectPlatform(url));
      } catch {
        setDetectedPlatform(null);
      }
    } else {
      setDetectedPlatform(null);
    }
  }, []);

  const handleFileChange = useCallback(async (file: File) => {
    setScreenshot(file);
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
  }, []);

  const handleFileDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const file = e.dataTransfer.files?.[0];
      if (file && file.type.startsWith("image/")) {
        void handleFileChange(file);
      }
    },
    [handleFileChange]
  );

  const clearScreenshot = useCallback(() => {
    setScreenshot(null);
    setPreview(null);
    setScreenshotHash(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const dismissDup = useCallback(() => setDupMessage(null), []);

  const handleCellTap = useCallback((platform: string, severity: string) => {
    setCellFilter({ platform, severity });
    setDrawerOpen(true);
  }, []);

  const onAddToQueue = useCallback(
    (data: IssueFormValues) => {
      const dup = checkDuplicate(data.sourceUrl, screenshotHash);
      if (dup.isDuplicate) {
        setDupMessage(dup.reason);
        return;
      }

      addToQueue({
        clientRef: data.clientRef,
        sourceUrl: data.sourceUrl,
        platform: detectPlatform(data.sourceUrl),
        category: data.category,
        severity: data.severity,
        description: data.description,
        technicalNotes: data.technicalNotes ?? "",
        screenshotFilename: screenshot ? screenshot.name : null,
        screenshotHash,
      });

      form.reset();
      clearScreenshot();
      setDetectedPlatform(null);

      toast({
        title: "Staged",
        description: `${data.clientRef} added to the queue.`,
      });
    },
    [
      checkDuplicate,
      screenshotHash,
      addToQueue,
      screenshot,
      form,
      clearScreenshot,
      toast,
    ]
  );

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
        (i) =>
          i.platform === cellFilter.platform &&
          i.severity === cellFilter.severity
      )
    : queue;

  const filterLabel = cellFilter
    ? `${cellFilter.severity} — ${cellFilter.platform}`
    : null;

  const SEVERITY_ORDER = ["Critical", "High", "Medium", "Low"];

  const activeCluster = useMemo(() => {
    void dismissVersion;
    const freq = new Map<string, { platform: string; severity: string; count: number }>();
    for (const item of queue) {
      const key = `${item.platform}::${item.severity}`;
      const entry = freq.get(key);
      if (entry) {
        entry.count += 1;
      } else {
        freq.set(key, { platform: item.platform, severity: item.severity, count: 1 });
      }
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

  const { appendDiagnostic } = useDiagnostics();

  const activeDiagnostic = useMemo((): string | null => {
    if (!activeCluster) return null;
    const clusterItems = queue.filter(
      (i) =>
        i.platform === activeCluster.platform &&
        i.severity === activeCluster.severity
    );
    if (clusterItems.length === 0) return null;
    return runDiagnostic(clusterItems, activeCluster.platform, activeCluster.severity)
      .formatted;
  }, [activeCluster, queue]);

  const handleAppendBriefing = useCallback(() => {
    if (activeDiagnostic) appendDiagnostic(activeDiagnostic);
  }, [activeDiagnostic, appendDiagnostic]);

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

      <div className="space-y-4">
        {/* ── Form Card ── */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-4 pt-4 pb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Stage New Issue</h2>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Fill in the fields then add to the staging queue.
              </p>
            </div>
            {detectedPlatform && (
              <span
                className={`inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-full border font-mono ${getPlatformClass(
                  detectedPlatform
                )}`}
                data-testid="badge-detected-platform"
              >
                <Globe className="h-2.5 w-2.5" />
                {detectedPlatform}
              </span>
            )}
          </div>

          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onAddToQueue)}
              className="px-4 pb-4 space-y-3"
            >
              {/* Row 1 */}
              <div className="grid grid-cols-2 gap-2">
                <FormField
                  control={form.control}
                  name="clientRef"
                  render={({ field }) => (
                    <FormItem className="space-y-1">
                      <FormLabel className="text-[11px] text-muted-foreground">
                        Client Ref ID
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="ENT-4821"
                          className="h-11 text-sm focus-visible:ring-2 focus-visible:ring-primary/50 transition-all duration-200"
                          data-testid="input-client-ref"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-[10px]" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem className="space-y-1">
                      <FormLabel className="text-[11px] text-muted-foreground">
                        Category
                      </FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger
                            className="h-11 text-sm focus-visible:ring-2 focus-visible:ring-primary/50 transition-all duration-200"
                            data-testid="select-category"
                          >
                            <SelectValue placeholder="Select…" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Connection Error">Connection Error</SelectItem>
                          <SelectItem value="Latency / Routing Fault">Latency / Routing</SelectItem>
                          <SelectItem value="Authentication Failure">Auth Failure</SelectItem>
                          <SelectItem value="IP Blocklist Detection">IP Blocklist</SelectItem>
                          <SelectItem value="DNS Resolution Error">DNS Error</SelectItem>
                          <SelectItem value="Bandwidth Throttling">Bandwidth</SelectItem>
                          <SelectItem value="Protocol Mismatch">Protocol Mismatch</SelectItem>
                          <SelectItem value="Other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage className="text-[10px]" />
                    </FormItem>
                  )}
                />
              </div>

              {/* Source URL */}
              <FormField
                control={form.control}
                name="sourceUrl"
                render={({ field }) => (
                  <FormItem className="space-y-1">
                    <FormLabel className="text-[11px] text-muted-foreground">
                      Source Community URL
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="https://reddit.com/r/..."
                        className="h-11 text-sm font-mono focus-visible:ring-2 focus-visible:ring-primary/50 transition-all duration-200"
                        data-testid="input-source-url"
                        inputMode="url"
                        autoCapitalize="none"
                        autoCorrect="off"
                        {...field}
                        onChange={(e) => {
                          field.onChange(e);
                          handleUrlChange(e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage className="text-[10px]" />
                  </FormItem>
                )}
              />

              {/* Severity */}
              <FormField
                control={form.control}
                name="severity"
                render={({ field }) => (
                  <FormItem className="space-y-1">
                    <FormLabel className="text-[11px] text-muted-foreground">
                      Severity Level
                    </FormLabel>
                    <div className="grid grid-cols-4 gap-1.5">
                      {["Critical", "High", "Medium", "Low"].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => field.onChange(s)}
                          className={`h-9 text-xs rounded-lg border font-medium transition-all duration-150 active:scale-95 ${
                            field.value === s
                              ? getSeverityClass(s) + " ring-1 ring-current/30"
                              : "border-border text-muted-foreground bg-muted/20 hover:border-border/80"
                          }`}
                          data-testid={`sev-${s.toLowerCase()}`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <FormMessage className="text-[10px]" />
                  </FormItem>
                )}
              />

              {/* Description */}
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="space-y-1">
                    <FormLabel className="text-[11px] text-muted-foreground">
                      Issue Description
                    </FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Summary of the reported problem…"
                        className="min-h-[80px] text-sm resize-none focus-visible:ring-2 focus-visible:ring-primary/50 transition-all duration-200"
                        data-testid="textarea-description"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-[10px]" />
                  </FormItem>
                )}
              />

              {/* Technical Notes */}
              <FormField
                control={form.control}
                name="technicalNotes"
                render={({ field }) => (
                  <FormItem className="space-y-1">
                    <FormLabel className="text-[11px] text-muted-foreground">
                      Technical Notes
                    </FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Routing path, affected gateway nodes…"
                        className="min-h-[60px] font-mono text-xs resize-none focus-visible:ring-2 focus-visible:ring-primary/50 transition-all duration-200"
                        data-testid="textarea-tech-notes"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-[10px]" />
                  </FormItem>
                )}
              />

              {/* Screenshot */}
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  Screenshot (optional)
                </Label>
                <div
                  className="border border-dashed border-border rounded-xl p-3 flex items-center gap-3 active:bg-muted/30 transition-colors cursor-pointer hover:border-primary/30"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleFileDrop}
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="dropzone-screenshot"
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleFileChange(file);
                    }}
                  />
                  {preview ? (
                    <>
                      <img
                        src={preview}
                        alt="Preview"
                        className="h-10 w-10 object-cover rounded-lg border border-border shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-foreground truncate">
                          {screenshot?.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Fingerprint className="h-2.5 w-2.5 shrink-0" />
                          {isHashing ? (
                            <span className="flex items-center gap-1">
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                              Hashing…
                            </span>
                          ) : screenshotHash ? (
                            <span className="font-mono truncate">
                              SHA-256: {screenshotHash.slice(0, 12)}…
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="shrink-0 text-muted-foreground hover:text-destructive active:scale-90 transition-all duration-100"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearScreenshot();
                        }}
                        data-testid="button-clear-screenshot"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="w-10 h-10 rounded-xl bg-muted/40 border border-border flex items-center justify-center shrink-0">
                        <Upload className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Tap or drag to upload
                        </p>
                        <p className="text-[10px] text-muted-foreground/50 mt-0.5">
                          SHA-256 fingerprinted
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Add to Queue */}
              <Button
                type="submit"
                className="w-full h-12 rounded-xl text-sm font-semibold active:scale-[0.98] transition-transform duration-100"
                style={{ animation: "none" }}
                data-testid="button-add-to-queue"
              >
                <Plus className="mr-2 h-4 w-4" />
                Add to Staging Queue
              </Button>
            </form>
          </Form>
        </div>

        {/* ── Anomalous Incident Cluster Alert ── */}
        {activeCluster && (
          <ClusterAlert
            platform={activeCluster.platform}
            severity={activeCluster.severity}
            count={activeCluster.count}
            diagnostic={activeDiagnostic}
            onIsolate={() =>
              handleCellTap(activeCluster.platform, activeCluster.severity)
            }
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

        {/* ── View Queue Bar (sticky above bottom nav) ── */}
        {queue.length > 0 && (
          <div className="sticky bottom-20 -mx-0">
            <button
              type="button"
              onClick={() => { setCellFilter(null); setDrawerOpen(true); }}
              className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-between px-4 active:scale-[0.98] transition-transform duration-100 shadow-xl shadow-primary/20"
              style={{ animation: "pulse-glow 2.5s ease-in-out infinite" }}
              data-testid="button-view-queue"
            >
              <span className="flex items-center gap-2">
                <Layers className="h-4 w-4" />
                View Staging Queue
              </span>
              <span className="bg-white/20 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                {queue.length}
              </span>
            </button>
          </div>
        )}

        {/* ── Batch Output Card ── */}
        {batchReports && batchReports.length > 0 && (
          <div
            className="bg-slate-950/80 border border-border rounded-2xl overflow-hidden"
            style={{ animation: "fade-in-up 0.3s ease-out both" }}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <span className="text-xs font-semibold text-green-400 flex items-center gap-1.5">
                <CheckCircle className="h-3.5 w-3.5" />
                Compiled — {batchReports.length} report
                {batchReports.length > 1 ? "s" : ""}
              </span>
              <div className="flex gap-2">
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
              </div>
            </div>
            <pre
              className="text-[10px] font-mono text-muted-foreground p-3 overflow-x-auto max-h-44 scrollbar-hide whitespace-pre leading-relaxed"
              data-testid="pre-batch-json"
            >
              {JSON.stringify(batchReports[0], null, 2)}
              {batchReports.length > 1
                ? `\n\n… +${batchReports.length - 1} more report${
                    batchReports.length - 1 > 1 ? "s" : ""
                  }`
                : ""}
            </pre>
          </div>
        )}

        {/* ── History Panel ── */}
        {history.length > 0 && (
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setHistoryOpen((o) => !o)}
              className="w-full flex items-center justify-between px-4 py-3 text-left active:bg-muted/20 transition-colors"
              data-testid="button-toggle-history"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                Report History
                <span className="bg-muted text-muted-foreground text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-border">
                  {history.length}
                </span>
              </span>
              {historyOpen ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              )}
            </button>

            {historyOpen && (
              <div
                className="border-t border-border divide-y divide-border/60"
                style={{ animation: "fade-in-up 0.2s ease-out both" }}
              >
                {[...history].reverse().map((r) => (
                  <div
                    key={r.reportId}
                    className="px-4 py-3 space-y-1.5"
                    data-testid={`history-row-${r.reportId}`}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-foreground">
                        {r.clientRef}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-md border font-mono ${getPlatformClass(
                          r.platform
                        )}`}
                      >
                        {r.platform}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-md border ${getSeverityClass(
                          r.severity
                        )}`}
                      >
                        {r.severity}
                      </span>
                    </div>
                    <p
                      className="text-[11px] text-muted-foreground font-mono truncate"
                      title={r.sourceUrl}
                    >
                      {r.sourceUrl}
                    </p>
                    <p className="text-[10px] text-muted-foreground/40 font-mono">
                      {new Date(r.compiledAt).toLocaleString()} ·{" "}
                      {r.reportId.slice(0, 8)}…
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
