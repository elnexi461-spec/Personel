import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";

interface DupAlertProps {
  message: string | null;
  onDismiss: () => void;
}

export function DupAlert({ message, onDismiss }: DupAlertProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!message) return;

    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([55, 35, 55]);
    }

    timerRef.current = setTimeout(onDismiss, 2500);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [message, onDismiss]);

  if (!message) return null;

  return createPortal(
    <div
      className="fixed top-0 inset-x-0 z-[999] flex justify-center px-4 pt-3 pointer-events-none"
      style={{ animation: "dup-slide-down 0.28s cubic-bezier(0.22,1,0.36,1) both" }}
      data-testid="dup-alert"
    >
      <div className="pointer-events-auto flex items-start gap-3 w-full max-w-sm bg-red-950/95 backdrop-blur-xl border border-red-500/25 text-red-200 rounded-2xl px-4 py-3 shadow-2xl shadow-black/60">
        <div className="shrink-0 mt-0.5 w-7 h-7 rounded-full bg-red-500/15 flex items-center justify-center">
          <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-red-300 leading-none mb-1">
            Duplicate Detected
          </p>
          <p className="text-xs text-red-400/80 leading-snug">{message}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 text-red-500/50 hover:text-red-400 transition-colors active:scale-90 duration-100"
          data-testid="dup-alert-dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>,
    document.body
  );
}
