import { useState, useRef, useCallback } from "react";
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
import { Badge } from "@/components/ui/badge";
import {
  Upload,
  Copy,
  Download,
  Plus,
  Layers,
  Trash2,
  X,
  AlertTriangle,
  CheckCircle,
  Fingerprint,
  Loader2,
  Globe,
} from "lucide-react";

const issueSchema = z.object({
  clientRef: z.string().min(1, "Client Reference is required"),
  sourceUrl: z
    .string()
    .min(1, "Source URL is required")
    .url("Must be a valid URL"),
  category: z.string().min(1, "Category is required"),
  severity: z.string().min(1, "Severity is required"),
  description: z.string().min(10, "Description needs at least 10 characters"),
  technicalNotes: z.string().optional(),
});

type IssueFormValues = z.infer<typeof issueSchema>;

const PLATFORM_BADGE_CLASSES: Record<string, string> = {
  "Twitter / X":
    "bg-sky-500/10 text-sky-400 border-sky-500/20",
  Reddit: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  Facebook: "bg-blue-600/10 text-blue-400 border-blue-600/20",
  BlackHatWorld: "bg-red-500/10 text-red-400 border-red-500/20",
  "Hacker News": "bg-orange-600/10 text-orange-500 border-orange-600/20",
  Discord: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  Telegram: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  LinkedIn: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  GitHub: "bg-zinc-400/10 text-zinc-400 border-zinc-400/20",
  YouTube: "bg-red-600/10 text-red-500 border-red-600/20",
  Instagram: "bg-pink-500/10 text-pink-400 border-pink-500/20",
  "Warrior Forum": "bg-yellow-600/10 text-yellow-400 border-yellow-600/20",
  AffiliateFix: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
};

function getPlatformClass(platform: string): string {
  return (
    PLATFORM_BADGE_CLASSES[platform] ??
    "bg-muted/30 text-muted-foreground border-border"
  );
}

const SEVERITY_CLASSES: Record<string, string> = {
  Critical: "bg-red-500/10 text-red-400 border-red-500/20",
  High: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  Medium: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  Low: "bg-green-500/10 text-green-400 border-green-500/20",
};

export function IssueAnalysisTab() {
  const {
    queue,
    batchReports,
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
  const [dupWarning, setDupWarning] = useState<string | null>(null);
  const [detectedPlatform, setDetectedPlatform] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleUrlChange = useCallback(
    (url: string) => {
      if (url.length > 8) {
        try {
          setDetectedPlatform(detectPlatform(url));
        } catch {
          setDetectedPlatform(null);
        }
      } else {
        setDetectedPlatform(null);
      }
      setDupWarning(null);
    },
    []
  );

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

  const onAddToQueue = useCallback(
    (data: IssueFormValues) => {
      const dupResult = checkDuplicate(data.sourceUrl, screenshotHash);
      if (dupResult.isDuplicate) {
        setDupWarning(dupResult.reason);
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
        screenshotHash: screenshotHash,
      });

      form.reset();
      clearScreenshot();
      setDupWarning(null);
      setDetectedPlatform(null);

      toast({
        title: "Added to Staging Queue",
        description: `Ticket ${data.clientRef} queued for batch compilation.`,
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

  const handleCompileBatch = useCallback(() => {
    if (queue.length === 0) return;
    compileBatch();
    toast({
      title: "Batch Compiled",
      description: `${queue.length} issue${queue.length > 1 ? "s" : ""} compiled successfully.`,
    });
  }, [queue.length, compileBatch, toast]);

  const copyBatchJson = useCallback(() => {
    if (!batchReports) return;
    navigator.clipboard
      .writeText(JSON.stringify(batchReports, null, 2))
      .then(() => {
        toast({
          title: "JSON Copied",
          description: "Batch report JSON copied to clipboard.",
        });
      })
      .catch(() => {
        toast({ variant: "destructive", title: "Copy failed" });
      });
  }, [batchReports, toast]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* ── LEFT: Input Form ── */}
      <div className="flex flex-col gap-4 bg-card border border-border p-6 rounded-lg">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Stage New Issue</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Fill in the fields below, then add to the staging queue.
            </p>
          </div>
          {detectedPlatform && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border font-mono ${getPlatformClass(detectedPlatform)}`}
              data-testid="badge-detected-platform"
            >
              <Globe className="h-3 w-3" />
              {detectedPlatform}
            </span>
          )}
        </div>

        {/* Duplicate Warning */}
        {dupWarning && (
          <div
            className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2.5 rounded"
            data-testid="alert-dup-warning"
          >
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>
              <strong className="font-semibold">Duplicate URL Detected — </strong>
              {dupWarning}
            </span>
          </div>
        )}

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onAddToQueue)}
            className="flex flex-col gap-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="clientRef"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Client Reference ID</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="ENT-4821"
                        className="h-8 text-sm"
                        data-testid="input-client-ref"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="sourceUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Source Community URL</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="https://..."
                        className="h-8 text-sm font-mono"
                        data-testid="input-source-url"
                        {...field}
                        onChange={(e) => {
                          field.onChange(e);
                          handleUrlChange(e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Issue Category</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger
                          className="h-8 text-sm"
                          data-testid="select-category"
                        >
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Connection Error">Connection Error</SelectItem>
                        <SelectItem value="Latency / Routing Fault">Latency / Routing Fault</SelectItem>
                        <SelectItem value="Authentication Failure">Authentication Failure</SelectItem>
                        <SelectItem value="IP Blocklist Detection">IP Blocklist Detection</SelectItem>
                        <SelectItem value="DNS Resolution Error">DNS Resolution Error</SelectItem>
                        <SelectItem value="Bandwidth Throttling">Bandwidth Throttling</SelectItem>
                        <SelectItem value="Protocol Mismatch">Protocol Mismatch</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="severity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Severity Level</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger
                          className="h-8 text-sm"
                          data-testid="select-severity"
                        >
                          <SelectValue placeholder="Select severity" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Critical">Critical</SelectItem>
                        <SelectItem value="High">High</SelectItem>
                        <SelectItem value="Medium">Medium</SelectItem>
                        <SelectItem value="Low">Low</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Issue Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Summary of the reported problem..."
                      className="min-h-[72px] text-sm resize-none"
                      data-testid="textarea-description"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="technicalNotes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Technical Notes</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Routing path, affected nodes..."
                      className="min-h-[56px] font-mono text-xs resize-none"
                      data-testid="textarea-tech-notes"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            {/* Screenshot Upload */}
            <div className="space-y-1.5">
              <Label className="text-xs">Upload Issue Screenshot (optional)</Label>
              <div
                className="border-2 border-dashed border-border rounded-lg p-4 flex flex-col items-center justify-center text-center hover:border-primary/40 transition-colors cursor-pointer relative"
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
                  <div className="flex items-center gap-3 w-full">
                    <img
                      src={preview}
                      alt="Screenshot preview"
                      className="h-12 w-12 object-cover rounded border border-border shrink-0"
                    />
                    <div className="flex flex-col items-start gap-1 overflow-hidden">
                      <span className="text-xs text-foreground truncate max-w-[160px]">
                        {screenshot?.name}
                      </span>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Fingerprint className="h-3 w-3 shrink-0" />
                        {isHashing ? (
                          <span className="flex items-center gap-1">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Computing hash…
                          </span>
                        ) : screenshotHash ? (
                          <span
                            className="font-mono truncate max-w-[160px]"
                            title={screenshotHash}
                          >
                            {screenshotHash.slice(0, 16)}…
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ml-auto text-muted-foreground hover:text-destructive transition-colors shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        clearScreenshot();
                      }}
                      data-testid="button-clear-screenshot"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <Upload className="h-6 w-6 text-muted-foreground mb-1.5" />
                    <span className="text-xs text-muted-foreground">
                      Drag and drop or click to upload
                    </span>
                    <span className="text-xs text-muted-foreground/60 mt-0.5">
                      PNG, JPG, WEBP — SHA-256 fingerprinted
                    </span>
                  </>
                )}
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-9 mt-1"
              data-testid="button-add-to-queue"
            >
              <Plus className="mr-2 h-4 w-4" />
              Add to Staging Queue
            </Button>
          </form>
        </Form>
      </div>

      {/* ── RIGHT: Queue + Output ── */}
      <div className="flex flex-col gap-4">
        {/* Staging Queue */}
        <div className="bg-card border border-border rounded-lg flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">Staging Queue</h2>
              <span
                className={`text-xs font-mono px-1.5 py-0.5 rounded-full border ${
                  queue.length > 0
                    ? "bg-primary/10 text-primary border-primary/20"
                    : "bg-muted text-muted-foreground border-border"
                }`}
                data-testid="badge-queue-count"
              >
                {queue.length}
              </span>
            </div>
            {queue.length > 0 && (
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-destructive transition-colors"
                onClick={clearQueue}
                data-testid="button-clear-queue"
              >
                Clear all
              </button>
            )}
          </div>

          {queue.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground"
              data-testid="empty-queue"
            >
              <Layers className="h-7 w-7 mb-2 opacity-25" />
              <p className="text-xs">No issues staged yet.</p>
              <p className="text-xs opacity-60 mt-0.5">
                Fill the form and click "Add to Staging Queue".
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {queue.map((item, index) => (
                <div
                  key={item.id}
                  className="flex items-start gap-3 px-5 py-3 hover:bg-muted/20 transition-colors"
                  data-testid={`queue-row-${item.id}`}
                >
                  <span className="text-xs font-mono text-muted-foreground/50 mt-0.5 w-4 shrink-0">
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-foreground">
                        {item.clientRef}
                      </span>
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded border font-mono ${getPlatformClass(item.platform)}`}
                        data-testid={`badge-platform-${item.id}`}
                      >
                        {item.platform}
                      </span>
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded border ${
                          SEVERITY_CLASSES[item.severity] ??
                          "bg-muted text-muted-foreground border-border"
                        }`}
                        data-testid={`badge-severity-${item.id}`}
                      >
                        {item.severity}
                      </span>
                      <Badge
                        variant="outline"
                        className="text-xs h-4 px-1.5 font-normal text-muted-foreground"
                      >
                        {item.category}
                      </Badge>
                    </div>
                    <p
                      className="text-xs text-muted-foreground font-mono truncate"
                      title={item.sourceUrl}
                    >
                      {item.sourceUrl}
                    </p>
                    {item.screenshotFilename && (
                      <p className="text-xs text-muted-foreground/50 flex items-center gap-1">
                        <Fingerprint className="h-2.5 w-2.5" />
                        {item.screenshotFilename}
                        {item.screenshotHash && (
                          <span className="font-mono">
                            · {item.screenshotHash.slice(0, 8)}…
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="shrink-0 text-muted-foreground hover:text-destructive transition-colors mt-0.5"
                    onClick={() => removeFromQueue(item.id)}
                    data-testid={`button-remove-${item.id}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="px-5 py-3.5 border-t border-border bg-muted/10">
            <Button
              className="w-full h-9"
              disabled={queue.length === 0}
              onClick={handleCompileBatch}
              data-testid="button-compile-batch"
            >
              <CheckCircle className="mr-2 h-4 w-4" />
              Compile and Export Batch
              {queue.length > 0 && (
                <span className="ml-2 text-xs opacity-70">
                  ({queue.length} item{queue.length > 1 ? "s" : ""})
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* Compiled Batch Output */}
        <div className="bg-[#0b0c10] border border-border rounded-lg flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
            <h2 className="text-sm font-semibold flex items-center gap-2 text-foreground">
              {batchReports ? (
                <CheckCircle className="h-4 w-4 text-green-500" />
              ) : (
                <div className="h-4 w-4 rounded-full border border-muted-foreground/30" />
              )}
              Batch Output
              {batchReports && (
                <span className="text-xs font-mono text-muted-foreground">
                  · {batchReports.length} report{batchReports.length > 1 ? "s" : ""}
                </span>
              )}
            </h2>
            {batchReports && batchReports.length > 0 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => exportBatchCsv(batchReports)}
                  data-testid="button-export-csv"
                >
                  <Download className="mr-1.5 h-3 w-3" />
                  Export CSV
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={copyBatchJson}
                  data-testid="button-copy-json"
                >
                  <Copy className="mr-1.5 h-3 w-3" />
                  Copy JSON
                </Button>
              </div>
            )}
          </div>

          <div className="p-4 min-h-[140px] max-h-[320px] overflow-auto relative">
            {batchReports && batchReports.length > 0 ? (
              <pre
                className="text-xs font-mono text-muted-foreground whitespace-pre-wrap break-all leading-relaxed"
                data-testid="pre-batch-json"
              >
                {JSON.stringify(batchReports, null, 2)}
              </pre>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground/40 font-mono">
                // No batch compiled yet…
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
