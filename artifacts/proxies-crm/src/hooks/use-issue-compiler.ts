import { useState, useCallback } from "react";

export interface CompiledReport {
  clientRef: string;
  sourceUrl: string;
  category: string;
  severity: string;
  description: string;
  technicalNotes: string;
  screenshotFilename: string | null;
  compiledAt: string;
  reportId: string;
}

export function useIssueCompiler() {
  const [report, setReport] = useState<CompiledReport | null>(null);

  const compile = useCallback((data: Omit<CompiledReport, "compiledAt" | "reportId">) => {
    const newReport: CompiledReport = {
      ...data,
      compiledAt: new Date().toISOString(),
      reportId: crypto.randomUUID(),
    };
    setReport(newReport);
    return newReport;
  }, []);

  const exportCsv = useCallback(() => {
    if (!report) return;

    const headers = Object.keys(report).join(",");
    const values = Object.values(report).map((v) => {
      const val = v === null ? "" : String(v);
      return `"${val.replace(/"/g, '""')}"`;
    }).join(",");

    const csvContent = `${headers}\n${values}`;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateStr = report.compiledAt.split("T")[0];
    
    link.setAttribute("href", url);
    link.setAttribute("download", `proxies-sx-report-${report.clientRef}-${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [report]);

  return {
    report,
    compile,
    exportCsv
  };
}