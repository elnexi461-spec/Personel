import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from "react";

interface DiagnosticsContextValue {
  pendingDiagnostics: string[];
  appendDiagnostic: (line: string) => void;
  clearDiagnostics: () => void;
}

const DiagnosticsContext = createContext<DiagnosticsContextValue | null>(null);

export function DiagnosticsProvider({ children }: { children: ReactNode }) {
  const [pendingDiagnostics, setPendingDiagnostics] = useState<string[]>([]);

  const appendDiagnostic = useCallback((line: string) => {
    setPendingDiagnostics((prev) =>
      prev.includes(line) ? prev : [...prev, line]
    );
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(25);
    }
  }, []);

  const clearDiagnostics = useCallback(() => {
    setPendingDiagnostics([]);
  }, []);

  return (
    <DiagnosticsContext.Provider
      value={{ pendingDiagnostics, appendDiagnostic, clearDiagnostics }}
    >
      {children}
    </DiagnosticsContext.Provider>
  );
}

export function useDiagnostics(): DiagnosticsContextValue {
  const ctx = useContext(DiagnosticsContext);
  if (!ctx) {
    throw new Error("useDiagnostics must be used inside DiagnosticsProvider");
  }
  return ctx;
}
