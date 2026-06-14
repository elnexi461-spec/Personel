import { Router, type IRouter } from "express";
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import path from "path";
import { logger } from "../lib/logger";

const execFileAsync = promisify(execFile);
const router: IRouter = Router();

const WORKSPACE_ROOT = process.cwd();
const LEADS_DIR = path.resolve(WORKSPACE_ROOT, "leads");

// YYYY-MM-DDTHHMMSSZ.json
const FILENAME_RE = /^\d{4}-\d{2}-\d{2}T\d{6}Z\.json$/;

// Git env: disable ALL interactive prompts so git fails fast instead of hanging
const GIT_ENV = {
  ...process.env,
  GIT_TERMINAL_PROMPT: "0",    // never ask for username/password in terminal
  GIT_ASKPASS: "echo",         // return empty string for any credential prompt
  SSH_ASKPASS: "echo",
};

// Per-command timeout (ms) — prevents any single git op from hanging the request
const GIT_TIMEOUT_MS = 10_000;

interface PushLeadsBody {
  filename: string;
  leads: unknown[];
}

async function run(args: string[]): Promise<string> {
  const { stdout, stderr } = await execFileAsync("git", args, {
    cwd: WORKSPACE_ROOT,
    env: GIT_ENV,
    timeout: GIT_TIMEOUT_MS,
  });
  if (stderr) console.log(`[git] ${args[0]}: ${stderr.trim()}`);
  return stdout.trim();
}

async function gitPush(filename: string): Promise<{ pushed: boolean; message: string }> {
  const githubToken = process.env["GITHUB_TOKEN"];

  if (!githubToken) {
    const msg = "GITHUB_TOKEN not set — file written locally only. Add the secret to enable git push.";
    console.log(`[push-leads] ${msg}`);
    logger.warn(msg);
    return { pushed: false, message: msg };
  }

  try {
    // Inject token into origin URL so push is non-interactive
    const rawUrl = await run(["remote", "get-url", "origin"]);
    console.log(`[push-leads] origin URL: ${rawUrl}`);

    if (rawUrl.startsWith("https://") && !rawUrl.includes("@")) {
      const authed = rawUrl.replace("https://", `https://${githubToken}@`);
      await run(["remote", "set-url", "origin", authed]);
      console.log("[push-leads] Token injected into remote URL");
    }

    await run(["config", "user.email", "elbadoo461@gmail.com"]);
    await run(["config", "user.name",  "proxies.sx CRM"]);

    await run(["add", `leads/${filename}`]);
    console.log(`[push-leads] Staged leads/${filename}`);

    try {
      await run(["commit", "-m", `feat(leads): append ${filename}`]);
      console.log("[push-leads] Committed");
    } catch (commitErr) {
      const msg = commitErr instanceof Error ? commitErr.message : String(commitErr);
      // "nothing to commit" is not a real error — treat as success
      if (msg.includes("nothing to commit") || msg.includes("nothing added")) {
        console.log("[push-leads] Nothing new to commit (file already tracked)");
        return { pushed: false, message: "Nothing to commit — file already tracked." };
      }
      throw commitErr;
    }

    await run(["push", "origin", "main"]);
    console.log(`[push-leads] Pushed leads/${filename} to origin/main`);

    return { pushed: true, message: `Pushed leads/${filename} to origin/main.` };

  } catch (err) {
    const raw   = err instanceof Error ? err.message : String(err);
    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    const message = lines.join(" | ");
    console.log(`[push-leads] Git error: ${message}`);
    logger.warn({ gitError: message }, "Git push failed (non-fatal)");
    return { pushed: false, message };
  }
}

router.post("/push-leads", async (req, res): Promise<void> => {
  const { filename, leads } = req.body as PushLeadsBody;

  if (!filename || !FILENAME_RE.test(filename)) {
    res.status(400).json({ error: "Invalid filename. Expected YYYY-MM-DDTHHMMSSZ.json" });
    return;
  }
  if (!Array.isArray(leads)) {
    res.status(400).json({ error: "leads must be an array." });
    return;
  }

  const filepath = path.join(LEADS_DIR, filename);

  // 1. Always write the file first (independent of git)
  try {
    await fs.mkdir(LEADS_DIR, { recursive: true });
    await fs.writeFile(filepath, JSON.stringify(leads, null, 2), "utf-8");
    console.log(`[push-leads] Wrote ${leads.length} leads → ${filepath}`);
    logger.info({ filepath, count: leads.length }, "Lead batch written");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`[push-leads] File write failed: ${msg}`);
    logger.error({ err }, "Failed to write leads file");
    res.status(500).json({ error: "Failed to write lead batch to disk.", detail: msg });
    return;
  }

  // 2. Attempt git push (non-blocking on failure)
  const git = await gitPush(filename);

  res.json({ ok: true, filename, lead_count: leads.length, git });
});

export default router;
