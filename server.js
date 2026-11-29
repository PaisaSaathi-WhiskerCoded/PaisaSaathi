import express from "express";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { createTurns } from "./src/turn.js";
import { pickLang, speechLang } from "./src/i18n.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env for local runs (`npm start`). Docker passes the same values through
// docker-compose.yml. A missing .env is fine: every key is optional.
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envFile);
}

const PORT = Number(process.env.PORT) || 3000;
const AI_KEY = process.env.GEMINI_API_KEY || "";

const gnani = {
  apiKey: process.env.GNANI_API_KEY || "",
  baseUrl: (process.env.GNANI_BASE_URL || "https://api.vachana.ai").replace(/\/+$/, ""),
  sttModel: process.env.GNANI_STT_MODEL || "prisma-v3.0",
  // timbre-v3.0 voices speak all 10 languages; the language comes from the user's choice.
  ttsModel: process.env.GNANI_TTS_MODEL || "timbre-v3.0",
  ttsVoice: process.env.GNANI_TTS_VOICE || "Shivani",
};
// Hindi and other Indian languages are mixed with English in real speech, so allow both.
const sttLanguages = (lang) => (lang === "en" ? "en-IN" : `${lang}-IN,en-IN`);

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // ~30 s of 16 kHz WAV is under 1 MB
const MAX_TTS_CHARS = 500;
const UPSTREAM_TIMEOUT_MS = 15000;

// Single user (prototype): one ledger file, kept in the Docker volume at /app/data.
const turns = createTurns({
  file: path.join(__dirname, "data", "ledger.json"),
  geminiKey: AI_KEY,
  geminiModel: process.env.GEMINI_MODEL || "gemini-flash-lite-latest",
});

// Replies like "Likh diya." repeat a lot; cache their audio so they play instantly.
const ttsCache = new Map();
const TTS_CACHE_MAX = 200;

const app = express();
app.use(express.json({ limit: "64kb" }));
app.use(express.static(path.join(__dirname, "public")));
// The browser reuses the server's helper and category names, so each is translated in one place.
app.get("/shared-i18n.js", (_req, res) => res.type("text/javascript").sendFile(path.join(__dirname, "src", "i18n.js")));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    aiKeySet: Boolean(AI_KEY),
    gnaniKeySet: Boolean(gnani.apiKey),
    message: [
      gnani.apiKey ? "Gnani voice enabled" : "Gnani key not set: using browser voice",
      AI_KEY ? "AI advice enabled" : "AI key not set: using built-in rules",
    ].join(" · "),
  });
});

// Turn Gnani's error replies into one short, user-safe message.
// Auth and rate-limit errors come as {"detail": {...}}; others as {"success": false, ...}.
async function upstreamError(r) {
  let detail = "";
  try {
    const body = await r.json();
    const d = body.detail ?? body.error ?? body;
    detail = typeof d === "string" ? d : d.code || d.message || "";
  } catch {
    /* non-JSON error body */
  }
  const byStatus = {
    401: "Gnani key is invalid",
    402: "Gnani credit is used up",
    403: "Gnani key is not allowed to use this model",
    429: "Gnani is busy, try again in a moment",
  };
  return { status: r.status, error: byStatus[r.status] || `Gnani error ${r.status}`, detail };
}

function requireGnani(res) {
  if (gnani.apiKey) return true;
  res.status(503).json({ error: "Gnani key not set", fallback: "browser" });
  return false;
}

// Speech to text: the browser sends raw WAV bytes; we forward them as multipart.
app.post(
  "/api/stt",
  express.raw({ type: ["audio/*", "application/octet-stream"], limit: MAX_AUDIO_BYTES }),
  async (req, res) => {
    if (!requireGnani(res)) return;
    if (!Buffer.isBuffer(req.body) || req.body.length < 1000) {
      return res.status(400).json({ error: "No audio received" });
    }

    const form = new FormData();
    form.append("audio_file", new Blob([req.body], { type: "audio/wav" }), "speech.wav");
    form.append("language_code", sttLanguages(speechLang(pickLang(req.query.lang))));
    if (gnani.sttModel !== "prisma-v2.5") {
      form.append("model", gnani.sttModel);
      form.append("format", "transcribe"); // numbers come back as digits ("60") in every language
    }

    try {
      const r = await fetch(`${gnani.baseUrl}/stt/v3`, {
        method: "POST",
        headers: { "X-API-Key-ID": gnani.apiKey },
        body: form,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (!r.ok) {
        const e = await upstreamError(r);
        return res.status(502).json({ ...e, fallback: "browser" });
      }
      const data = await r.json();
      res.json({
        transcript: (data.transcript || "").trim(),
        language: data.detected_language_code || null,
        latencyMs: data.end_to_end_latency ? Math.round(data.end_to_end_latency * 1000) : null,
        engine: "gnani",
      });
    } catch (err) {
      res.status(504).json({ error: "Gnani did not respond", detail: err.name, fallback: "browser" });
    }
  }
);

// Text to speech: returns a WAV file the browser can play directly.
app.post("/api/tts", async (req, res) => {
  if (!requireGnani(res)) return;
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) return res.status(400).json({ error: "No text to speak" });
  if (text.length > MAX_TTS_CHARS) return res.status(400).json({ error: "Text too long to speak" });
  const lang = pickLang(req.body?.lang);
  // Slower for "dheere bolo": timbre-v3.0 accepts 0.8/1.0/1.2, timbre-v2.5 accepts 0.85-1.15.
  const speed = req.body?.slow ? (gnani.ttsModel.startsWith("timbre-v3") ? 0.8 : 0.85) : 1.0;
  const cacheKey = `${lang}|${speed}|${text}`;
  if (ttsCache.has(cacheKey)) return res.set("Content-Type", "audio/wav").send(ttsCache.get(cacheKey));

  try {
    const r = await fetch(`${gnani.baseUrl}/api/v1/tts/inference`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key-ID": gnani.apiKey },
      body: JSON.stringify({
        text,
        voice: gnani.ttsVoice,
        model: gnani.ttsModel,
        language: `${speechLang(lang)}-IN`,
        speed,
        audio_config: { sample_rate: 22050, container: "wav" },
      }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!r.ok) {
      const e = await upstreamError(r);
      return res.status(502).json({ ...e, fallback: "browser" });
    }
    const audio = Buffer.from(await r.arrayBuffer());
    if (ttsCache.size >= TTS_CACHE_MAX) ttsCache.delete(ttsCache.keys().next().value);
    ttsCache.set(cacheKey, audio);
    res.set("Content-Type", "audio/wav");
    res.send(audio);
  } catch (err) {
    res.status(504).json({ error: "Gnani did not respond", detail: err.name, fallback: "browser" });
  }
});

// One conversation turn: text in, reply + updated summary out.
app.post("/api/turn", async (req, res, next) => {
  if (typeof req.body?.text !== "string") return res.status(400).json({ error: "Send { text }" });
  try {
    res.json(await turns.turn(req.body.text, req.body.lang));
  } catch (err) {
    next(err);
  }
});

app.get("/api/summary", (_req, res) => res.json(turns.summary()));

// One-time helper setup (rate and UPI ID), usually done by a family member.
app.post("/api/helpers/:role", (req, res) => {
  try {
    res.json(turns.setHelper(req.params.role, req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/family", (req, res) => {
  try {
    res.json(turns.setFamily(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Errors from express.raw (e.g. audio too large) as JSON, not an HTML page.
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({ error: status === 413 ? "Recording too long" : "Server error" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`PaisaSaathi running on http://localhost:${PORT}`);
  console.log(gnani.apiKey ? "Gnani voice: on" : "Gnani voice: off (browser fallback)");
  // Open the TLS connection early so the first user doesn't pay the ~1 s cold start.
  if (gnani.apiKey) fetch(gnani.baseUrl, { method: "HEAD", signal: AbortSignal.timeout(5000) }).catch(() => {});
});
