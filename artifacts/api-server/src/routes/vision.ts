import { Router, type IRouter } from "express";
import multer from "multer";
import OpenAI from "openai";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function getOpenAIClient(): OpenAI {
  const apiKey = process.env["OPENAI_API_KEY"];
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY environment variable is not set.");
  }
  return new OpenAI({ apiKey });
}

router.post(
  "/vision-parse",
  upload.single("image"),
  async (req, res): Promise<void> => {
    if (!req.file) {
      res.status(400).json({ error: "No image file provided." });
      return;
    }

    const base64Image = req.file.buffer.toString("base64");
    const mimeType = req.file.mimetype || "image/png";

    let openai: OpenAI;
    try {
      openai = getOpenAIClient();
    } catch (err) {
      req.log.error({ err }, "OpenAI client init failed");
      res.status(500).json({ error: "Vision AI not configured." });
      return;
    }

    const systemPrompt = `You are a technical support analyst for a proxy service (proxies.sx). 
Analyze the provided screenshot of a support ticket, forum post, or social media complaint.
Extract structured data and return ONLY a valid JSON object with these exact fields:

{
  "username": "the exact forum handle, profile name, or username visible in the image — use 'unknown' if not visible",
  "detectedIssue": "a concise 1-sentence technical summary of the reported problem (e.g. 'User reports SOCKS5 connection timeout on residential IPs with HTTP 403 responses from target domains')",
  "severity": "one of: Critical | High | Medium | Low — classify based on: total IP block/ban = Critical; auth failure/403 = High; latency/slowness = Medium; minor/unclear = Low",
  "timestamp": "ISO 8601 date string — extract the post date if visible in the image, otherwise use today's date"
}

Classification guidance:
- Critical: total IP ban, account suspended, all proxies blocked, service completely down
- High: 403 Forbidden, IP detected/flagged, authentication failure, SOCKS5/HTTP handshake error
- Medium: high latency, partial connectivity, DNS errors, intermittent failures
- Low: general complaints, speed issues, unconfirmed problems

Return ONLY the JSON object. No markdown, no explanation, no code blocks.`;

    try {
      req.log.info({ filename: req.file.originalname }, "Vision parse request");

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        max_tokens: 512,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: `data:${mimeType};base64,${base64Image}`,
                  detail: "high",
                },
              },
              {
                type: "text",
                text: systemPrompt,
              },
            ],
          },
        ],
      });

      const raw = response.choices[0]?.message?.content ?? "";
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
      res.status(500).json({ error: "Vision AI analysis failed." });
    }
  }
);

export default router;
