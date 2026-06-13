import { useState, useEffect } from "react";
import { Cpu, Bot, Shield, Wifi } from "lucide-react";
import { IssueAnalysisTab } from "@/components/IssueAnalysisTab";
import { GatewaySettingsTab } from "@/components/GatewaySettingsTab";
import { DiagnosticsProvider } from "@/contexts/diagnostics-context";

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState(0);
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const hh = time.getUTCHours().toString().padStart(2, "0");
  const mm = time.getUTCMinutes().toString().padStart(2, "0");
  const ss = time.getUTCSeconds().toString().padStart(2, "0");

  return (
    <DiagnosticsProvider>
    <div className="h-screen overflow-hidden bg-background text-foreground flex flex-col select-none">
      {/* ── Compact Header ── */}
      <header className="h-12 shrink-0 border-b border-border/60 bg-card/80 backdrop-blur-md px-4 flex items-center justify-between z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Wifi className="h-3 w-3 text-primary" />
          </div>
          <span className="font-bold text-sm tracking-tight text-foreground">
            proxies<span className="text-primary">.sx</span>
          </span>
          <span className="hidden sm:inline text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest ml-1">
            CRM
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-green-500/8 border border-green-500/15 text-green-400 px-2 py-0.5 rounded-full">
            <Shield className="h-2.5 w-2.5" />
            <span className="text-[10px] font-mono font-medium">Secure</span>
          </div>
          <span className="text-[10px] font-mono text-muted-foreground/50 tabular-nums">
            {hh}:{mm}:{ss}
          </span>
        </div>
      </header>

      {/* ── Sliding Content Area ── */}
      <div className="flex-1 overflow-hidden relative">
        <div
          className="flex h-full w-full transition-transform duration-300 ease-out will-change-transform"
          style={{ transform: `translateX(${activeTab === 0 ? "0%" : "-100%"})` }}
        >
          {/* Panel 0 — Intel Compiler */}
          <div
            className={`w-full h-full shrink-0 overflow-y-auto scrollbar-hide transition-opacity duration-200 ${
              activeTab === 0 ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
            }`}
          >
            <div className="p-4 pb-24">
              <IssueAnalysisTab />
            </div>
          </div>

          {/* Panel 1 — Outreach Bot */}
          <div
            className={`w-full h-full shrink-0 overflow-y-auto scrollbar-hide transition-opacity duration-200 ${
              activeTab === 1 ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
            }`}
          >
            <div className="p-4 pb-24">
              <GatewaySettingsTab />
            </div>
          </div>
        </div>
      </div>

      {/* ── Glassmorphic Bottom Nav ── */}
      <nav
        className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/80 bg-slate-950/85 backdrop-blur-xl"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="flex h-[3.75rem]">
          <button
            type="button"
            onClick={() => setActiveTab(0)}
            data-testid="nav-intel-compiler"
            className={`flex-1 flex flex-col items-center justify-center gap-1 transition-all duration-200 active:scale-95 relative ${
              activeTab === 0
                ? "text-primary"
                : "text-slate-500 hover:text-slate-400"
            }`}
          >
            {activeTab === 0 && (
              <span className="absolute top-0 inset-x-6 h-[2px] bg-primary rounded-full" />
            )}
            <Cpu
              className={`h-5 w-5 transition-transform duration-200 ${
                activeTab === 0 ? "scale-110" : "scale-100"
              }`}
            />
            <span className="text-[10px] font-medium tracking-wide">
              Intel Compiler
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab(1)}
            data-testid="nav-outreach-bot"
            className={`flex-1 flex flex-col items-center justify-center gap-1 transition-all duration-200 active:scale-95 relative ${
              activeTab === 1
                ? "text-primary"
                : "text-slate-500 hover:text-slate-400"
            }`}
          >
            {activeTab === 1 && (
              <span className="absolute top-0 inset-x-6 h-[2px] bg-primary rounded-full" />
            )}
            <Bot
              className={`h-5 w-5 transition-transform duration-200 ${
                activeTab === 1 ? "scale-110" : "scale-100"
              }`}
            />
            <span className="text-[10px] font-medium tracking-wide">
              Outreach Bot
            </span>
          </button>
        </div>
      </nav>
    </div>
    </DiagnosticsProvider>
  );
}
