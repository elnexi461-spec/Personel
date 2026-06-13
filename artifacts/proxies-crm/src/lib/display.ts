export const PLATFORM_BADGE_CLASSES: Record<string, string> = {
  "Twitter / X": "bg-sky-500/10 text-sky-400 border-sky-500/20",
  Reddit: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  Facebook: "bg-blue-600/10 text-blue-400 border-blue-600/20",
  BlackHatWorld: "bg-red-500/10 text-red-400 border-red-500/20",
  "Hacker News": "bg-orange-600/10 text-orange-500 border-orange-600/20",
  Discord: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  Telegram: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  LinkedIn: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  GitHub: "bg-zinc-400/10 text-zinc-400 border-zinc-400/20",
  YouTube: "bg-red-600/10 text-red-500 border-red-600/20",
  Instagram: "bg-pink-500/10 text-pink-400 border-pink-500/20",
  "Warrior Forum": "bg-yellow-600/10 text-yellow-400 border-yellow-600/20",
  AffiliateFix: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Medium: "bg-green-700/10 text-green-500 border-green-700/20",
  "Digital Point": "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
};

export function getPlatformClass(platform: string): string {
  return (
    PLATFORM_BADGE_CLASSES[platform] ??
    "bg-slate-700/30 text-slate-400 border-slate-600/20"
  );
}

export const SEVERITY_CLASSES: Record<string, string> = {
  Critical: "bg-red-500/10 text-red-400 border-red-500/20",
  High: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  Medium: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  Low: "bg-green-500/10 text-green-400 border-green-500/20",
};

export function getSeverityClass(severity: string): string {
  return (
    SEVERITY_CLASSES[severity] ??
    "bg-slate-700/30 text-slate-400 border-slate-600/20"
  );
}
