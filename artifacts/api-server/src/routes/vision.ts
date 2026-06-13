import { Router, type IRouter } from "express";
import multer from "multer";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function getGeminiClient(): GoogleGenerativeAI {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not set.");
  }
  return new GoogleGenerativeAI(apiKey);
}

const VISION_PROMPT = `You are a technical support analyst for a proxy service (proxies.sx).
Analyze this screenshot of a support ticket, forum post, or social media complaint.
Extract structured data and return ONLY a valid JSON object — no markdown, no code blocks, no explanation.

Return exactly this shape:
{
  "username": "the exact forum handle or profile name visible — use 'unknown' if not visible",
  "detectedIssue": "concise 1-sentence technical summary of the reported problem",
  "severity": "one of: Critical | High | Medium | Low",
  "timestamp": "ISO 8601 date — extract from image if visible, otherwise today's date"
}

Severity classification:
- Critical: total IP ban, account suspended, all proxies blocked, complete service outage
- High: 403 Forbidden, IP detected/flagged, auth failure, SOCKS5/HTTP handshake error
- Medium: high latency, partial connectivity, DNS errors, intermittent failures
- Low: general slowness, unconfirmed issues, minor complaints`;

router.post(
  "/vision-parse",
  upload.single("image"),
  async (req, res): Promise<void> => {
    if (!req.file) {
      res.status(400).json({ error: "No image file provided." });
      return;
    }

    let genAI: GoogleGenerativeAI;
    try {
      genAI = getGeminiClient();
    } catch (err) {
      req.log.error({ err }, "Gemini client init failed");
      res.status(500).json({ error: "Vision AI not configured — GEMINI_API_KEY missing." });
      return;
    }

    const base64Image = req.file.buffer.toString("base64");
    const mimeType = req.file.mimetype || "image/jpeg";

    try {
      req.log.info({ filename: req.file.originalname }, "Vision parse request");

      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

      const result = await model.generateContent([
        {
          inlineData: {
            data: base64Image,
            mimeType,
          },
        },
        VISION_PROMPT,
      ]);

      const raw = result.response.text().trim();
      req.log.info({ raw }, "Vision parse raw response");

      let parsed: {
        username: string;
        detectedIssue: string;
        severity: string;
        timestamp: string;
      };

      try {
        const jsonText = raw
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/```\s*$/i, "")
          .trim();
        parsed = JSON.parse(jsonText) as typeof parsed;
      } catch {
        req.log.warn({ raw }, "Failed to parse vision response as JSON");
        res.status(422).json({
          error: "Vision AI returned an unparseable response.",
          raw,
        });
        return;
      }

      const validSeverities = ["Critical", "High", "Medium", "Low"];
      if (!validSeverities.includes(parsed.severity)) {
        parsed.severity = "Medium";
      }

      if (!parsed.timestamp || isNaN(Date.parse(parsed.timestamp))) {
        parsed.timestamp = new Date().toISOString();
      }

      res.json({
        username: parsed.username || "unknown",
        detectedIssue: parsed.detectedIssue || "Issue detected in screenshot.",
        severity: parsed.severity,
        timestamp: parsed.timestamp,
      });
    } catch (err) {
      req.log.error({ err }, "Vision parse failed");
      const message = err instanceof Error ? err.message : "Unknown error";
      res.status(500).json({ error: `Vision AI analysis failed: ${message}` });
    }
  }
);

export default router;
