/**
 * SIMULATION — proxy-manager.ts
 * ──────────────────────────────────────────────────────────────────────────────
 * Simulates a residential/mobile proxy rotation pool.
 * No real network connections are made — all proxies are synthetic.
 * ──────────────────────────────────────────────────────────────────────────────
 */

export interface ProxyConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  region: string;
  type: "residential" | "mobile" | "datacenter";
}

export interface ProxySession {
  proxy: ProxyConfig;
  /** Formatted for use with node-fetch / got / axios */
  url: string;
  /** Formatted for Playwright launch args */
  playwrightArg: string;
  assignedAt: Date;
}

interface ProxyHealth {
  proxy: ProxyConfig;
  flaggedAt: Date | null;
  failureCount: number;
}

// ── Synthetic proxy pool (read from env in a real deployment) ─────────────────
function buildPool(): ProxyConfig[] {
  const raw = process.env["SIM_PROXY_LIST"];
  if (raw) {
    try {
      return JSON.parse(raw) as ProxyConfig[];
    } catch {
      console.warn("[proxy-manager] SIM_PROXY_LIST is set but not valid JSON — using defaults");
    }
  }

  return [
    { host: "sim-proxy-us-01.example.com", port: 8000, username: "sim_user1", password: "sim_pass1", region: "US-East",    type: "residential" },
    { host: "sim-proxy-us-02.example.com", port: 8001, username: "sim_user2", password: "sim_pass2", region: "US-West",    type: "mobile"      },
    { host: "sim-proxy-uk-01.example.com", port: 8002, username: "sim_user3", password: "sim_pass3", region: "UK-London",  type: "residential" },
    { host: "sim-proxy-de-01.example.com", port: 8003, username: "sim_user4", password: "sim_pass4", region: "DE-Berlin",  type: "mobile"      },
    { host: "sim-proxy-ca-01.example.com", port: 8004, username: "sim_user5", password: "sim_pass5", region: "CA-Toronto", type: "datacenter"  },
  ];
}

const POOL: ProxyHealth[] = buildPool().map((proxy) => ({
  proxy,
  flaggedAt: null,
  failureCount: 0,
}));

const FLAG_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

// ── Helpers ───────────────────────────────────────────────────────────────────

function isAvailable(h: ProxyHealth): boolean {
  if (!h.flaggedAt) return true;
  return Date.now() - h.flaggedAt.getTime() > FLAG_COOLDOWN_MS;
}

function buildSession(proxy: ProxyConfig): ProxySession {
  const url = `http://${proxy.username}:${proxy.password}@${proxy.host}:${proxy.port}`;
  return {
    proxy,
    url,
    playwrightArg: `--proxy-server=${proxy.host}:${proxy.port}`,
    assignedAt: new Date(),
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns a healthy proxy session.
 * Rotates through the pool, skipping flagged proxies still in cooldown.
 * Throws if all proxies are flagged.
 */
export function getValidProxySession(): ProxySession {
  const available = POOL.filter(isAvailable);
  if (available.length === 0) {
    throw new Error("[proxy-manager] All proxies are currently flagged — waiting for cooldown.");
  }
  const entry = available[Math.floor(Math.random() * available.length)];
  const session = buildSession(entry.proxy);
  console.log(
    `[proxy-manager] Assigned proxy: ${entry.proxy.region} (${entry.proxy.type}) — ${entry.proxy.host}:${entry.proxy.port}`
  );
  return session;
}

/**
 * Call this when a proxy receives a 403 or 429 response.
 * Flags the proxy for cooldown and prevents immediate reuse.
 */
export function flagProxy(host: string, statusCode: 403 | 429): void {
  const entry = POOL.find((h) => h.proxy.host === host);
  if (!entry) return;
  entry.flaggedAt = new Date();
  entry.failureCount += 1;
  const reason = statusCode === 429 ? "rate-limited" : "forbidden";
  console.warn(
    `[proxy-manager] ⚠  Flagged ${host} — ${reason} (total failures: ${entry.failureCount}). Cooling down for ${FLAG_COOLDOWN_MS / 1000}s.`
  );
}

/**
 * Returns the current health of the entire proxy pool.
 */
export function getPoolStatus(): Array<{
  host: string;
  region: string;
  type: string;
  available: boolean;
  failureCount: number;
  flaggedAt: string | null;
}> {
  return POOL.map((h) => ({
    host:         h.proxy.host,
    region:       h.proxy.region,
    type:         h.proxy.type,
    available:    isAvailable(h),
    failureCount: h.failureCount,
    flaggedAt:    h.flaggedAt ? h.flaggedAt.toISOString() : null,
  }));
}
