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

interface PushLeadsBody {
  filename: string;
  leads: unknown[];
}

async function gitPush(filename: string): Promise<{ pushed: boolean; message: string }> {
  try {
    const githubToken = process.env["GITHUB_TOKEN"];
    if (githubToken) {
      const { stdout } = await execFileAsync("git", ["remote", "get-url", "origin"], { cwd: WORKSPACE_ROOT });
      const rawUrl = stdout.trim();
      if (rawUrl.startsWith("https://") && !rawUrl.includes("@")) {
        const authed = rawUrl.replace("https://", `https://${githubToken}@`);
        await execFileAsync("git", ["remote", "set-url", "origin", authed], { cwd: WORKSPACE_ROOT });
      }
    }

    await execFileAsync("git", ["config", "user.email", "bot@proxies.sx"], { cwd: WORKSPACE_ROOT });
    await execFileAsync("git", ["config", "user.name", "proxies.sx CRM"], { cwd: WORKSPACE_ROOT });
    await execFileAsync("git", ["add", `leads/${filename}`], { cwd: WORKSPACE_ROOT });
    await execFileAsync(
      "git",
      ["commit", "-m", `feat(leads): append ${filename}`],
      { cwd: WORKSPACE_ROOT },
    );
    await execFileAsync("git", ["push", "origin", "main"], { cwd: WORKSPACE_ROOT });

    return { pushed: true, message: `Pushed leads/${filename} to origin/main.` };
  } catch (err) {
    const message = err instanceof Error ? err.message.split("\n")[0] : "Git error";
    logger.warn({ err }, "Git push skipped (non-fatal)");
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

  try {
    await fs.mkdir(LEADS_DIR, { recursive: true });
    await fs.writeFile(filepath, JSON.stringify(leads, null, 2), "utf-8");
    logger.info({ filepath, count: leads.length }, "Lead batch written");
  } catch (err) {
    logger.error({ err }, "Failed to write leads file");
    res.status(500).json({ error: "Failed to write lead batch to disk." });
    return;
  }

  const git = await gitPush(filename);

  res.json({ ok: true, filename, lead_count: leads.length, git });
});

export default router;
