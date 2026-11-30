import express from "express";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { createTurns } from "./src/turn.js";
import { pickLang } from "./src/i18n.js";
import { createGnani, GnaniError } from "./src/gnani.js";
import { createWhatsApp } from "./src/whatsapp.js";
import { hasFfmpeg, toWav16k, toVoiceNote } from "./src/audio.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env for local runs (`npm start`). Docker passes the same values through
// docker-compose.yml. A missing .env is fine: every key is optional.
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envFile);
}

const PORT = Number(process.env.PORT) || 3000;
const AI_KEY = process.env.GEMINI_API_KEY || "";

const gnani = createGnani({
  apiKey: process.env.GNANI_API_KEY || "",
  baseUrl: (process.env.GNANI_BASE_URL || "https://api.vachana.ai").replace(/\/+$/, ""),
  sttModel: process.env.GNANI_STT_MODEL || "prisma-v3.0",
  // timbre-v3.0 voices speak all 10 languages; the language comes from the user's choice.
  ttsModel: process.env.GNANI_TTS_MODEL || "timbre-v3.0",
  ttsVoice: process.env.GNANI_TTS_VOICE || "Shivani",
});

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // ~30 s of 16 kHz WAV is under 1 MB
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";

// Single user (prototype): one ledger file, kept in the Docker volume at /app/data.
const turns = createTurns({ file: path.join(__dirname, "data", "ledger.json"), geminiKey: AI_KEY, geminiModel: GEMINI_MODEL });

// WhatsApp channel (prototype, simulator only): one ledger per phone number in data/whatsapp.
// Voice notes need Gnani (speech) and ffmpeg (OGG/Opus <-> WAV); text messages work without either.
const ffmpegOk = await hasFfmpeg();
const wa = createWhatsApp({
  dir: path.join(__dirname, "data", "whatsapp"),
  geminiKey: AI_KEY,
  geminiModel: GEMINI_MODEL,
  stt: gnani.enabled ? async (wav, lang) => (await gnani.stt(wav, lang)).transcript : null,
  tts: gnani.enabled ? (text, lang) => gnani.tts(text, lang) : null,
  audio: ffmpegOk ? { toWav16k, toVoiceNote } : null,
});

const app = express();
app.use(express.json({ limit: "64kb" }));
app.use(express.static(path.join(__dirname, "public")));
// The browser reuses the server's helper and category names, so each is translated in one place.
app.get("/shared-i18n.js", (_req, res) => res.type("text/javascript").sendFile(path.join(__dirname, "src", "i18n.js")));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    aiKeySet: Boolean(AI_KEY),
    gnaniKeySet: gnani.enabled,
    message: [
      gnani.enabled ? "Gnani voice enabled" : "Gnani key not set: using browser voice",
      AI_KEY ? "AI advice enabled" : "AI key not set: using built-in rules",
    ].join(" · "),
  });
});

function requireGnani(res) {
  if (gnani.enabled) return true;
  res.status(503).json({ error: "Gnani key not set", fallback: "browser" });
  return false;
}

// Gnani errors to the browser: upstream refusals as 502, timeouts as 504; the browser then uses its own voice.
function sendGnaniError(res, err) {
  if (!(err instanceof GnaniError)) throw err;
  if (err.status === 400) return res.status(400).json({ error: err.error });
  if (err.status === 504) return res.status(504).json({ error: err.error, detail: err.detail, fallback: "browser" });
  res.status(502).json({ status: err.status, error: err.error, detail: err.detail, fallback: "browser" });
}

// Speech to text: the browser sends raw WAV bytes; we forward them as multipart.
app.post(
  "/api/stt",
  express.raw({ type: ["audio/*", "application/octet-stream"], limit: MAX_AUDIO_BYTES }),
  async (req, res, next) => {
    if (!requireGnani(res)) return;
    if (!Buffer.isBuffer(req.body) || req.body.length < 1000) {
      return res.status(400).json({ error: "No audio received" });
    }
    try {
      res.json(await gnani.stt(req.body, pickLang(req.query.lang)));
    } catch (err) {
      try { sendGnaniError(res, err); } catch (e) { next(e); }
    }
  }
);

// Text to speech: returns a WAV file the browser can play directly.
app.post("/api/tts", async (req, res, next) => {
  if (!requireGnani(res)) return;
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) return res.status(400).json({ error: "No text to speak" });
  try {
    const audio = await gnani.tts(text, pickLang(req.body?.lang), { slow: Boolean(req.body?.slow) });
    res.set("Content-Type", "audio/wav");
    res.send(audio);
  } catch (err) {
    try { sendGnaniError(res, err); } catch (e) { next(e); }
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

// --- WhatsApp simulator (prototype) ---
// The page at /whatsapp plays the part of WhatsApp: it sends what a webhook would receive and shows the replies.
// Audio and images go back as data URLs so the page can play and show them.
const waOut = (messages) => ({
  messages: messages.map(({ data, mime, ...msg }) => (data ? { ...msg, url: `data:${mime};base64,${data.toString("base64")}` } : msg)),
});
const waError = (res, err) => res.status(400).json({ error: err.message });

app.get("/whatsapp", (_req, res) => res.sendFile(path.join(__dirname, "public", "whatsapp.html")));
app.get("/api/wa/status", (_req, res) => res.json(wa.status));

app.post("/api/wa/message", async (req, res) => {
  const { from, text, button } = req.body || {};
  const msg = button ? { type: "button", id: String(button) } : { type: "text", text: String(text ?? "") };
  try {
    res.json(waOut(await wa.handle(from, msg)));
  } catch (err) {
    waError(res, err);
  }
});

app.post("/api/wa/voice", express.raw({ type: ["audio/*", "application/octet-stream"], limit: MAX_AUDIO_BYTES }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length < 500) return res.status(400).json({ error: "No audio received" });
  try {
    res.json(waOut(await wa.handle(req.query.from, { type: "audio", data: req.body })));
  } catch (err) {
    waError(res, err);
  }
});

app.post("/api/wa/setup", (req, res) => {
  try {
    res.json(wa.setup(req.body?.from, req.body || {}));
  } catch (err) {
    waError(res, err);
  }
});

app.post("/api/wa/reset", (req, res) => {
  try {
    wa.reset(req.body?.from);
    res.json({ ok: true });
  } catch (err) {
    waError(res, err);
  }
});

// Errors from express.raw (e.g. audio too large) as JSON, not an HTML page.
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({ error: status === 413 ? "Recording too long" : "Server error" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`PaisaSaathi running on http://localhost:${PORT}`);
  console.log(gnani.enabled ? "Gnani voice: on" : "Gnani voice: off (browser fallback)");
  // Open the TLS connection early so the first user doesn't pay the ~1 s cold start.
  if (gnani.enabled) fetch(gnani.baseUrl, { method: "HEAD", signal: AbortSignal.timeout(5000) }).catch(() => {});
});
