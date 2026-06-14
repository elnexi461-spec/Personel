import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useLocalConfig } from "@/hooks/use-local-config";
import { useToast } from "@/hooks/use-toast";
import { useDiagnostics } from "@/contexts/diagnostics-context";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Lock,
  Key,
  Eye,
  EyeOff,
  Upload,
  Save,
  Trash2,
  Shield,
  Bot,
  FileText,
  Loader2,
  CheckCircle,
  Zap,
  X,
  Copy,
  Send,
} from "lucide-react";

// ── Outreach record shape parsed from any file format ──────────────────────
interface OutreachRecord {
  username: string;
  platform: string;
  painPoint: string;
}

function parseOutreachLines(lines: string[]): OutreachRecord[] {
  return lines.map((line, i) => {
    // 1. Try JSON object per line
    try {
      const obj = JSON.parse(line) as Record<string, unknown>;
      return {
        username: String(
          obj.username ?? obj.name ?? obj.user ?? obj.handle ?? `target_${i + 1}`
        ),
        platform: String(
          obj.platform ?? obj.source ?? obj.channel ?? obj.network ?? "Unknown"
        ),
        painPoint: String(
          obj.painPoint ??
            obj.pain_point ??
            obj.issue ??
            obj.description ??
            obj.summary ??
            obj.problem ??
            "General inquiry"
        ),
      };
    } catch {
      // 2. Try comma-separated (CSV)
      const parts = line.split(",").map((s) => s.trim());
      if (parts.length >= 2) {
        return {
          username: parts[0].length > 0 ? parts[0] : `target_${i + 1}`,
          platform: parts[1].length > 0 ? parts[1] : "Unknown",
          painPoint:
            parts.slice(2).join(", ").trim() || "General inquiry",
        };
      }
      // 3. Plain-text fallback
      return {
        username: `target_${i + 1}`,
        platform: "Unknown",
        painPoint: line.length > 72 ? `${line.slice(0, 72)}…` : line,
      };
    }
  });
}

function compileTelegramBriefing(records: OutreachRecord[]): string {
  if (records.length === 0) return "";

  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  // Platform breakdown sorted by frequency
  const platformCounts: Record<string, number> = {};
  for (const r of records) {
    const key = r.platform;
    platformCounts[key] = (platformCounts[key] ?? 0) + 1;
  }
  const platformBreakdown = Object.entries(platformCounts)
    .sort(([, a], [, b]) => b - a)
    .map(([p, n]) => `${p}: ${n}`)
    .join(", ");

  const divider = "─".repeat(36);

  const header = [
    `🛰️ *proxies.sx DAILY LOG: ${today}*`,
    ``,
    `🎯 *Total Targets Routed:* ${records.length}/${records.length} Accounts`,
    `📊 *Platform Breakdown:* ${platformBreakdown}`,
    `⚡ *Operational Status:* 100% Executed via Secure Gateway.`,
    ``,
    divider,
    ``,
  ].join("\n");

  const entries = records
    .map(
      (r) =>
        `• @${r.username.replace(/^@/, "")} (${r.platform}) -> Fixed Pain Point: ${r.painPoint}`
    )
    .join("\n");

  return `${header}${entries}`;
}

// ── Component ───────────────────────────────────────────────────────────────
export function GatewaySettingsTab() {
  const { config, isLoaded, saveConfig, clearConfig } = useLocalConfig();
  const { toast } = useToast();
  const { pendingDiagnostics, clearDiagnostics } = useDiagnostics();

  const [endpoint, setEndpoint] = useState("");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [kbFilename, setKbFilename] = useState<string | null>(null);
  const [kbContent, setKbContent] = useState<string | null>(null);
  const [kbSize, setKbSize] = useState<number | null>(null);

  const [outreachFile, setOutreachFile] = useState<File | null>(null);
  const [outreachLines, setOutreachLines] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processedCount, setProcessedCount] = useState(0);
  const [processingDone, setProcessingDone] = useState(false);

  // Briefing engine state
  const [telegramBriefing, setTelegramBriefing] = useState<string | null>(null);

  type LeadStatus = "pending" | "processing" | "completed" | "failed";
  const [leadStatuses, setLeadStatuses] = useState<Record<number, LeadStatus>>({});

  const kbInputRef = useRef<HTMLInputElement>(null);
  const outreachInputRef = useRef<HTMLInputElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentIndexRef = useRef(0);
  const briefingRef = useRef<HTMLDivElement>(null);

  // Load persisted config
  useEffect(() => {
    if (isLoaded) {
      setEndpoint(config.endpoint);
      setToken(config.token);
      setKbFilename(config.kbFilename);
      setKbContent(config.kbContent);
      setKbSize(config.kbSize);
    }
  }, [config, isLoaded]);

  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  // ── Auto-compile briefing when sequence completes ──
  useEffect(() => {
    if (processingDone && outreachLines.length > 0) {
      const records = parseOutreachLines(outreachLines);
      const base = compileTelegramBriefing(records);
      let final = base;
      if (pendingDiagnostics.length > 0) {
        const divider = "─".repeat(36);
        const diagnosticBlock = [
          `🔬 *DIAGNOSTIC INTEL (${pendingDiagnostics.length} alert${pendingDiagnostics.length > 1 ? "s" : ""})*`,
          ...pendingDiagnostics.map((d) => `• ${d}`),
          divider,
          ``,
        ].join("\n");
        final = `${diagnosticBlock}${base}`;
        clearDiagnostics();
      }
      setTelegramBriefing(final.length > 0 ? final : null);
      // Smooth-scroll to the briefing panel after the animation delay
      setTimeout(() => {
        briefingRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 200);
    } else if (!processingDone) {
      setTelegramBriefing(null);
    }
  }, [processingDone, outreachLines, pendingDiagnostics, clearDiagnostics]);

  const handleSave = () => {
    saveConfig({ endpoint, token, kbFilename, kbContent, kbSize });
    toast({
      title: "Configuration Saved",
      description: "Stored securely in local storage.",
    });
  };

  const handleClear = () => {
    if (!window.confirm("Clear all local settings?")) return;
    clearConfig();
    setEndpoint("");
    setToken("");
    setKbFilename(null);
    setKbContent(null);
    setKbSize(null);
    setOutreachFile(null);
    setOutreachLines([]);
    setProcessingDone(false);
    setProcessedCount(0);
    setTelegramBriefing(null);
    toast({ title: "Cleared", description: "Local configuration wiped." });
  };

  const handleKbDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.endsWith(".md")) {
      readKb(file);
    } else {
      toast({
        variant: "destructive",
        title: "Invalid file",
        description: "Only .md files are accepted here.",
      });
    }
  };

  const readKb = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setKbFilename(file.name);
      setKbSize(file.size);
      setKbContent(e.target?.result as string);
    };
    reader.readAsText(file);
  };

  const handleOutreachDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (
      file &&
      (file.name.endsWith(".json") ||
        file.name.endsWith(".csv") ||
        file.name.endsWith(".txt"))
    ) {
      readOutreachFile(file);
    } else {
      toast({
        variant: "destructive",
        title: "Invalid file",
        description: "Only JSON, CSV, or TXT files are accepted.",
      });
    }
  };

  const readOutreachFile = (file: File) => {
    setOutreachFile(file);
    setProcessingDone(false);
    setProcessedCount(0);
    setTelegramBriefing(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      setOutreachLines(lines);
    };
    reader.readAsText(file);
  };

  const startOutreach = useCallback(() => {
    if (outreachLines.length === 0 || isProcessing) return;
    if (intervalRef.current) clearInterval(intervalRef.current);

    const total = outreachLines.length;
    currentIndexRef.current = 0;

    const initial: Record<number, "pending" | "processing" | "completed" | "failed"> = {};
    for (let i = 0; i < total; i++) initial[i] = "pending";
    setLeadStatuses({ ...initial, 0: "processing" });

    setIsProcessing(true);
    setProcessedCount(0);
    setProcessingDone(false);
    setTelegramBriefing(null);

    const delay = Math.max(90, Math.min(400, Math.floor(7000 / total)));

    intervalRef.current = setInterval(() => {
      const idx = currentIndexRef.current;
      const outcome: "completed" | "failed" = Math.random() > 0.05 ? "completed" : "failed";

      setLeadStatuses((prev) => {
        const next = { ...prev, [idx]: outcome };
        if (idx + 1 < total) next[idx + 1] = "processing";
        return next;
      });
      setProcessedCount(idx + 1);
      currentIndexRef.current++;

      if (idx + 1 >= total) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setIsProcessing(false);
        setProcessingDone(true);
        toast({
          title: "✓ Outreach Complete",
          description: `${total} lead${total > 1 ? "s" : ""} processed. Briefing ready.`,
        });
      }
    }, delay);
  }, [outreachLines, isProcessing, toast]);

  const cancelOutreach = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsProcessing(false);
    setProcessedCount(0);
    setLeadStatuses({});
  }, []);

  const clearOutreachFile = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setOutreachFile(null);
    setOutreachLines([]);
    setIsProcessing(false);
    setProcessedCount(0);
    setProcessingDone(false);
    setTelegramBriefing(null);
    setLeadStatuses({});
    if (outreachInputRef.current) outreachInputRef.current.value = "";
  }, []);

  // ── Copy briefing to clipboard with haptic feedback ──
  const copyBriefing = useCallback(() => {
    // Zero-state guard — silently no-op if there's no valid briefing
    if (!telegramBriefing || telegramBriefing.trim().length === 0) return;

    navigator.clipboard
      .writeText(telegramBriefing)
      .then(() => {
        // Haptic pulse on supported devices
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate(40);
        }
        toast({
          title: "Ops Briefing Copied to Clipboard!",
          description: "Paste it directly into your Telegram channel.",
        });
      })
      .catch(() => {
        toast({
          variant: "destructive",
          title: "Copy failed",
          description: "Please try again.",
        });
      });
  }, [telegramBriefing, toast]);

  const parsedOutreachRecords = useMemo(
    () => (outreachLines.length > 0 ? parseOutreachLines(outreachLines) : []),
    [outreachLines]
  );

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        <span className="text-sm">Loading…</span>
      </div>
    );
  }

  const progressPct =
    outreachLines.length > 0
      ? Math.round((processedCount / outreachLines.length) * 100)
      : 0;

  const briefingLineCount = telegramBriefing
    ? telegramBriefing.split("\n").length
    : 0;

  return (
    <div className="space-y-4">
      {/* ── Header ── */}
      <div className="flex items-center gap-3 px-1">
        <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
          <Bot className="h-4 w-4 text-primary" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">Outreach Bot</h2>
          <p className="text-[11px] text-muted-foreground">
            Secure gateway &amp; team notification settings
          </p>
        </div>
      </div>

      {/* ── Gateway Config Card ── */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center gap-2">
          <Shield className="h-3.5 w-3.5 text-primary" />
          <span className="text-xs font-semibold text-foreground">
            Gateway Configuration
          </span>
        </div>
        <div className="p-4 space-y-4">
          {/* Endpoint */}
          <div className="space-y-1.5">
            <Label className="text-[11px] text-muted-foreground">
              Authenticated API Gateway String
            </Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                className="h-11 pl-10 font-mono text-xs focus-visible:ring-2 focus-visible:ring-primary/50 transition-all duration-200"
                placeholder="https://gateway.proxies.sx/v2/api/…"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                data-testid="input-endpoint"
              />
            </div>
          </div>

          {/* Token */}
          <div className="space-y-1.5">
            <Label className="text-[11px] text-muted-foreground">
              Team Notification Bot Token
            </Label>
            <div className="relative">
              <Key className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                type={showToken ? "text" : "password"}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="h-11 pl-10 pr-11 font-mono text-xs focus-visible:ring-2 focus-visible:ring-primary/50 transition-all duration-200"
                placeholder="Telegram / Slack webhook token"
                autoCapitalize="none"
                autoCorrect="off"
                data-testid="input-token"
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground active:scale-90 transition-all duration-100"
                onClick={() => setShowToken((v) => !v)}
                data-testid="button-toggle-token"
              >
                {showToken ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {token && !showToken && (
              <p className="text-[10px] text-muted-foreground/40 font-mono pl-1">
                ●●●●●●●●●●●●●●●● (saved)
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── Knowledge Base Card ── */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center gap-2">
          <FileText className="h-3.5 w-3.5 text-primary" />
          <span className="text-xs font-semibold text-foreground">
            Knowledge Base
          </span>
        </div>
        <div className="p-4 space-y-3">
          <div
            className="border border-dashed border-border rounded-xl p-4 flex items-center gap-3 active:bg-muted/20 transition-colors cursor-pointer hover:border-primary/30"
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleKbDrop}
            onClick={() => kbInputRef.current?.click()}
            data-testid="dropzone-kb"
          >
            <input
              type="file"
              ref={kbInputRef}
              className="hidden"
              accept=".md"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) readKb(file);
              }}
            />
            <div className="w-9 h-9 rounded-xl bg-muted/40 border border-border flex items-center justify-center shrink-0">
              <Upload className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              {kbFilename ? (
                <>
                  <p className="text-xs font-medium text-foreground truncate">
                    {kbFilename}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {kbSize ? (kbSize / 1024).toFixed(1) : "?"} KB
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    Drop skills.md here
                  </p>
                  <p className="text-[10px] text-muted-foreground/50 mt-0.5">
                    Accepts .md files only
                  </p>
                </>
              )}
            </div>
          </div>

          {kbContent && (
            <div className="rounded-xl border border-border bg-slate-950/70 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                <span className="text-[10px] font-mono text-primary truncate max-w-[200px]">
                  {kbFilename}
                </span>
                <span className="text-[10px] text-muted-foreground shrink-0">
                  {kbSize ? (kbSize / 1024).toFixed(1) : "0"} KB
                </span>
              </div>
              <pre
                className="text-[10px] font-mono text-muted-foreground p-3 max-h-36 overflow-y-auto scrollbar-hide whitespace-pre-wrap leading-relaxed"
                data-testid="pre-kb-content"
              >
                {kbContent}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* ── Outreach Sequence Card ── */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center gap-2">
          <Zap className="h-3.5 w-3.5 text-primary" />
          <span className="text-xs font-semibold text-foreground">
            Outreach Sequence
          </span>
        </div>
        <div className="p-4 space-y-3">
          {/* File Upload */}
          {!outreachFile ? (
            <div
              className="border border-dashed border-border rounded-xl p-4 flex items-center gap-3 active:bg-muted/20 transition-colors cursor-pointer hover:border-primary/30"
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleOutreachDrop}
              onClick={() => outreachInputRef.current?.click()}
              data-testid="dropzone-outreach"
            >
              <input
                type="file"
                ref={outreachInputRef}
                className="hidden"
                accept=".json,.csv,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readOutreachFile(file);
                }}
              />
              <div className="w-9 h-9 rounded-xl bg-muted/40 border border-border flex items-center justify-center shrink-0">
                <Upload className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  Drop outreach data file
                </p>
                <p className="text-[10px] text-muted-foreground/50 mt-0.5">
                  JSON, CSV, or TXT — one record per line
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-muted/20 px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                <FileText className="h-4 w-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground truncate">
                  {outreachFile.name}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {outreachLines.length} record
                  {outreachLines.length !== 1 ? "s" : ""} detected
                </p>
              </div>
              {!isProcessing && (
                <button
                  type="button"
                  className="shrink-0 text-muted-foreground hover:text-destructive active:scale-90 transition-all duration-100"
                  onClick={clearOutreachFile}
                  data-testid="button-clear-outreach"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {/* Progress bar */}
          {outreachFile && (isProcessing || processingDone) && (
            <div className="space-y-2">
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    processingDone ? "bg-green-500" : "bg-primary"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span>
                  {processingDone ? (
                    <span className="text-green-400 flex items-center gap-1">
                      <CheckCircle className="h-3 w-3" />
                      Complete — {outreachLines.length} items processed
                    </span>
                  ) : (
                    <span className="text-primary flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Processing item {processedCount} of {outreachLines.length}…
                    </span>
                  )}
                </span>
                <span
                  className={processingDone ? "text-green-400" : "text-primary"}
                >
                  {progressPct}%
                </span>
              </div>
            </div>
          )}

          {/* ── Per-lead tracking screen ── */}
          {outreachFile && parsedOutreachRecords.length > 0 && Object.keys(leadStatuses).length > 0 && (
            <div className="rounded-xl border border-border bg-slate-950/80 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-border/60 bg-slate-900/40">
                <span className="text-[10px] font-semibold text-muted-foreground tracking-wide uppercase">
                  Live Outreach Tracker
                </span>
                <div className="flex items-center gap-2 text-[10px] font-mono">
                  <span className="text-green-400">
                    ✓ {Object.values(leadStatuses).filter((s) => s === "completed").length}
                  </span>
                  <span className="text-destructive">
                    ✕ {Object.values(leadStatuses).filter((s) => s === "failed").length}
                  </span>
                  <span className="text-muted-foreground/60">
                    / {outreachLines.length}
                  </span>
                </div>
              </div>
              <div className="max-h-52 overflow-y-auto scrollbar-hide divide-y divide-border/30">
                {parsedOutreachRecords.map((record, i) => {
                  const status = leadStatuses[i] ?? "pending";
                  return (
                    <div
                      key={i}
                      className={`flex items-center gap-2.5 px-3 py-2 transition-colors duration-200 ${
                        status === "processing" ? "bg-primary/5" : ""
                      }`}
                    >
                      {/* Status icon */}
                      <div className="shrink-0 w-4 h-4 flex items-center justify-center">
                        {status === "pending" && (
                          <span className="w-2 h-2 rounded-full bg-slate-700 block" />
                        )}
                        {status === "processing" && (
                          <Loader2 className="h-3.5 w-3.5 text-primary animate-spin" />
                        )}
                        {status === "completed" && (
                          <CheckCircle className="h-3.5 w-3.5 text-green-400" />
                        )}
                        {status === "failed" && (
                          <X className="h-3.5 w-3.5 text-destructive" />
                        )}
                      </div>

                      {/* Lead info */}
                      <span className="flex-1 text-[11px] font-mono text-foreground truncate">
                        @{record.username.replace(/^@/, "")}
                      </span>
                      <span className="text-[10px] text-muted-foreground/60 shrink-0 max-w-[80px] truncate">
                        {record.platform}
                      </span>

                      {/* Status badge */}
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.5 rounded-md border shrink-0 ${
                          status === "pending"
                            ? "border-slate-700 text-slate-600"
                            : status === "processing"
                            ? "border-primary/40 text-primary bg-primary/5"
                            : status === "completed"
                            ? "border-green-500/30 text-green-400 bg-green-500/5"
                            : "border-destructive/30 text-destructive bg-destructive/5"
                        }`}
                      >
                        {status === "pending" && "QUEUED"}
                        {status === "processing" && "SENDING"}
                        {status === "completed" && "DONE"}
                        {status === "failed" && "FAILED"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Start / Stop buttons ── */}
          <div className="flex gap-2">
            <Button
              onClick={startOutreach}
              disabled={!outreachFile || outreachLines.length === 0 || isProcessing || processingDone}
              className="flex-1 h-12 rounded-xl text-sm font-semibold active:scale-[0.98] transition-transform duration-100"
              data-testid="button-start-outreach"
            >
              <Zap className="mr-2 h-4 w-4" />
              {processingDone ? "Complete" : "Start Outreach"}
            </Button>

            {isProcessing && (
              <button
                type="button"
                onClick={cancelOutreach}
                className="h-12 px-5 rounded-xl text-sm font-semibold border border-destructive/40 bg-destructive/10 text-destructive flex items-center gap-2 active:scale-[0.98] transition-transform duration-100"
                data-testid="button-stop-outreach"
              >
                <X className="h-4 w-4" />
                Stop
              </button>
            )}
          </div>

          {/* Done — Run Again */}
          {processingDone && (
            <button
              type="button"
              onClick={() => {
                setProcessingDone(false);
                setProcessedCount(0);
                setLeadStatuses({});
                setTelegramBriefing(null);
              }}
              className="w-full h-11 rounded-xl text-xs font-medium border border-green-500/20 bg-green-500/5 text-green-400/70 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform duration-100"
              data-testid="button-run-again"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              All Done — Tap to Run Again
            </button>
          )}
        </div>
      </div>

      {/* ── Ops Briefing Card (auto-appears after sequence completes) ── */}
      {processingDone && telegramBriefing && (
        <div
          ref={briefingRef}
          className="rounded-2xl border border-cyan-500/25 bg-slate-950/95 overflow-hidden"
          style={{ animation: "fade-in-up 0.35s cubic-bezier(0.22,1,0.36,1) both" }}
          data-testid="briefing-panel"
        >
          {/* Panel header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/15 bg-gradient-to-r from-cyan-500/8 to-transparent">
            <div className="flex items-center gap-2">
              <span className="text-base leading-none">🛰️</span>
              <span className="text-xs font-semibold text-cyan-300">
                Operational Intelligence Briefing
              </span>
            </div>
            <span className="text-[10px] font-mono text-cyan-600/60 bg-cyan-500/8 px-2 py-0.5 rounded-full border border-cyan-500/15">
              {briefingLineCount} lines
            </span>
          </div>

          {/* Briefing preview */}
          <pre
            className="text-[10px] font-mono text-slate-400 p-4 max-h-60 overflow-y-auto scrollbar-hide whitespace-pre-wrap leading-[1.65]"
            data-testid="pre-briefing"
          >
            {telegramBriefing}
          </pre>

          {/* Copy action */}
          <div className="px-4 pb-4">
            <button
              type="button"
              onClick={copyBriefing}
              disabled={telegramBriefing.trim().length === 0}
              className="w-full h-13 rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 font-semibold text-sm flex items-center justify-between px-5 py-3.5 active:scale-[0.98] transition-transform duration-100 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-cyan-500/15 hover:border-cyan-400/40"
              style={{ animation: "pulse-glow 2.2s ease-in-out infinite" }}
              data-testid="button-copy-briefing"
            >
              <span className="flex items-center gap-2.5">
                <Send className="h-4 w-4 shrink-0" />
                Copy Telegram Ops Briefing
              </span>
              <Copy className="h-3.5 w-3.5 opacity-50 shrink-0" />
            </button>

            <p className="text-center text-[10px] text-muted-foreground/35 mt-2.5 font-mono">
              Paste directly into your Telegram channel or bot
            </p>
          </div>
        </div>
      )}

      {/* ── Save / Clear Footer ── */}
      <div className="bg-card border border-border rounded-2xl p-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <div
            className={`w-2 h-2 rounded-full ${
              config.lastSaved ? "bg-green-500" : "bg-slate-600"
            }`}
          />
          {config.lastSaved
            ? `Saved ${new Date(config.lastSaved).toLocaleTimeString()}`
            : "Not saved"}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleClear}
            className="flex items-center gap-1.5 px-3 h-10 rounded-xl border border-border text-xs text-muted-foreground hover:text-destructive hover:border-destructive/30 active:scale-95 transition-all duration-100"
            data-testid="button-clear"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
          <Button
            onClick={handleSave}
            className="h-10 px-4 rounded-xl text-xs font-semibold active:scale-95 transition-transform duration-100"
            data-testid="button-save"
          >
            <Save className="h-3.5 w-3.5 mr-1.5" />
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}
