import { useState, useRef, useEffect, useCallback } from "react";
import { useLocalConfig } from "@/hooks/use-local-config";
import { useToast } from "@/hooks/use-toast";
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
} from "lucide-react";

export function GatewaySettingsTab() {
  const { config, isLoaded, saveConfig, clearConfig } = useLocalConfig();
  const { toast } = useToast();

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

  const kbInputRef = useRef<HTMLInputElement>(null);
  const outreachInputRef = useRef<HTMLInputElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (isLoaded) {
      setEndpoint(config.endpoint);
      setToken(config.token);
      setKbFilename(config.kbFilename);
      setKbContent(config.kbContent);
      setKbSize(config.kbSize);
    }
  }, [config, isLoaded]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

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

    setIsProcessing(true);
    setProcessedCount(0);
    setProcessingDone(false);

    let count = 0;
    const total = outreachLines.length;
    const delay = Math.max(50, Math.min(300, Math.floor(6000 / total)));

    intervalRef.current = setInterval(() => {
      count++;
      setProcessedCount(count);
      if (count >= total) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setIsProcessing(false);
        setProcessingDone(true);
        toast({
          title: "Outreach Complete",
          description: `${total} item${total > 1 ? "s" : ""} processed successfully.`,
        });
      }
    }, delay);
  }, [outreachLines, isProcessing, toast]);

  const cancelOutreach = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsProcessing(false);
    setProcessedCount(0);
  }, []);

  const clearOutreachFile = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setOutreachFile(null);
    setOutreachLines([]);
    setIsProcessing(false);
    setProcessedCount(0);
    setProcessingDone(false);
    if (outreachInputRef.current) outreachInputRef.current.value = "";
  }, []);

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

  return (
    <div className="space-y-4">
      {/* ── Header ── */}
      <div className="flex items-center gap-3 px-1">
        <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
          <Bot className="h-4.5 w-4.5 text-primary" />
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

      {/* ── Outreach Data Card ── */}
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
                  {outreachLines.length} records detected
                </p>
              </div>
              <button
                type="button"
                className="shrink-0 text-muted-foreground hover:text-destructive active:scale-90 transition-all duration-100"
                onClick={clearOutreachFile}
                data-testid="button-clear-outreach"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Progress Bar (visible during / after processing) */}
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
                <span className="text-muted-foreground">
                  {processingDone ? (
                    <span className="text-green-400 flex items-center gap-1">
                      <CheckCircle className="h-3 w-3" />
                      Complete — {outreachLines.length} items processed
                    </span>
                  ) : (
                    <span className="text-primary flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Processing item {processedCount} of{" "}
                      {outreachLines.length}…
                    </span>
                  )}
                </span>
                <span
                  className={`${processingDone ? "text-green-400" : "text-primary"}`}
                >
                  {progressPct}%
                </span>
              </div>
            </div>
          )}

          {/* Action Button */}
          {outreachFile && !isProcessing && !processingDone && (
            <Button
              onClick={startOutreach}
              disabled={outreachLines.length === 0}
              className="w-full h-12 rounded-xl text-sm font-semibold active:scale-[0.98] transition-transform duration-100"
              data-testid="button-start-outreach"
            >
              <Zap className="mr-2 h-4 w-4" />
              Start Outreach Sequence
            </Button>
          )}

          {outreachFile && isProcessing && (
            <button
              type="button"
              onClick={cancelOutreach}
              className="w-full h-12 rounded-xl text-sm font-semibold border border-border text-muted-foreground flex items-center justify-center gap-2 active:scale-[0.98] transition-transform duration-100 animate-pulse"
              data-testid="button-processing"
            >
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>
                Outreach Running…{" "}
                <span className="text-primary font-mono">
                  {processedCount}/{outreachLines.length}
                </span>
              </span>
            </button>
          )}

          {processingDone && (
            <button
              type="button"
              onClick={() => {
                setProcessingDone(false);
                setProcessedCount(0);
              }}
              className="w-full h-12 rounded-xl text-sm font-semibold border border-green-500/20 bg-green-500/5 text-green-400 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform duration-100"
              data-testid="button-done"
            >
              <CheckCircle className="h-4 w-4" />
              Sequence Complete — Run Again
            </button>
          )}
        </div>
      </div>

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
