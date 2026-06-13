import type { StagedIssue } from "@/hooks/use-issue-compiler";

export interface DiagnosticResult {
  signature: string;
  suggestion: string;
  formatted: string;
}

const WAF_PATTERN =
  /\b(ip\s*ban|cloudflare|waf|datadome|rate[\s-]?limit|blocked|fingerprint|challenge|captcha|403|bot\s*detect)\b/i;

const BGP_PATTERN =
  /\b(timeout|latency|socks5?|proxy\s*error|gateway|routing|handshake|connection\s*refused|reset|packet\s*loss|hop|traceroute|unreachable)\b/i;

export function runDiagnostic(
  items: StagedIssue[],
  platform: string,
  severity: string
): DiagnosticResult {
  const corpus = items
    .map((i) => `${i.description} ${i.technicalNotes}`)
    .join(" ");

  const wafScore = (corpus.match(WAF_PATTERN) ?? []).length;
  const bgpScore = (corpus.match(BGP_PATTERN) ?? []).length;

  let signature: string;
  let suggestion: string;

  if (wafScore >= bgpScore && wafScore > 0) {
    signature = "Suspected Carrier Subnet Flagged / Target WAF Rate-Limit Spike";
    suggestion = `recommend shifting proxies.sx mobile pool to failover EU-2 gateway subnets`;
  } else if (bgpScore > 0) {
    signature = "Suspected BGP Flap / Proxy Gateway Routing Failure";
    suggestion = `recommend forcing reroute via AS backup path and cycling SOCKS5 pool`;
  } else {
    signature = "Unidentified High-Density Traffic Contention";
    suggestion = `recommend load-balancing incident volume across secondary datacenter nodes`;
  }

  const formatted = `[DIAGNOSTIC] ${items.length}x ${severity} ${platform}: ${signature} — ${suggestion}.`;

  return { signature, suggestion, formatted };
}
