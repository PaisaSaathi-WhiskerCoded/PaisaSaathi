// Gnani (Vachana) speech-to-text and text-to-speech, shared by the web app and the WhatsApp channel.
import { speechLang } from "./i18n.js";

const MAX_TTS_CHARS = 500;
const TTS_CACHE_MAX = 200;

export class GnaniError extends Error {
  constructor({ status, error, detail = "" }) {
    super(error);
    this.status = status;
    this.error = error;
    this.detail = detail;
  }
}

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

export function createGnani({ apiKey = "", baseUrl, sttModel, ttsModel, ttsVoice, timeoutMs = 15000 }) {
  // Hindi and other Indian languages are mixed with English in real speech, so allow both.
  const sttLanguages = (lang) => (lang === "en" ? "en-IN" : `${lang}-IN,en-IN`);
  // Replies like "Likh diya." repeat a lot; cache their audio so they play instantly.
  const ttsCache = new Map();

  async function call(url, init) {
    let r;
    try {
      r = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      throw new GnaniError({ status: 504, error: "Gnani did not respond", detail: err.name });
    }
    if (!r.ok) throw new GnaniError(await upstreamError(r));
    return r;
  }

  /** 16 kHz mono WAV → { transcript, language, latencyMs, engine }. */
  async function stt(wav, lang) {
    const form = new FormData();
    form.append("audio_file", new Blob([wav], { type: "audio/wav" }), "speech.wav");
    form.append("language_code", sttLanguages(speechLang(lang)));
    if (sttModel !== "prisma-v2.5") {
      form.append("model", sttModel);
      form.append("format", "transcribe"); // numbers come back as digits ("60") in every language
    }
    const r = await call(`${baseUrl}/stt/v3`, { method: "POST", headers: { "X-API-Key-ID": apiKey }, body: form });
    let data;
    try {
      data = await r.json();
    } catch (err) {
      throw new GnaniError({ status: 504, error: "Gnani did not respond", detail: err.name });
    }
    return {
      transcript: (data.transcript || "").trim(),
      language: data.detected_language_code || null,
      latencyMs: data.end_to_end_latency ? Math.round(data.end_to_end_latency * 1000) : null,
      engine: "gnani",
    };
  }

  /** Text → WAV buffer. `slow` is for "dheere bolo". */
  async function tts(text, lang, { slow = false } = {}) {
    if (text.length > MAX_TTS_CHARS) throw new GnaniError({ status: 400, error: "Text too long to speak" });
    // timbre-v3.0 accepts 0.8/1.0/1.2, timbre-v2.5 accepts 0.85-1.15.
    const speed = slow ? (ttsModel.startsWith("timbre-v3") ? 0.8 : 0.85) : 1.0;
    const key = `${lang}|${speed}|${text}`;
    if (ttsCache.has(key)) return ttsCache.get(key);
    const r = await call(`${baseUrl}/api/v1/tts/inference`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key-ID": apiKey },
      body: JSON.stringify({
        text,
        voice: ttsVoice,
        model: ttsModel,
        language: `${speechLang(lang)}-IN`,
        speed,
        audio_config: { sample_rate: 22050, container: "wav" },
      }),
    });
    let audio;
    try {
      audio = Buffer.from(await r.arrayBuffer());
    } catch (err) {
      throw new GnaniError({ status: 504, error: "Gnani did not respond", detail: err.name });
    }
    if (ttsCache.size >= TTS_CACHE_MAX) ttsCache.delete(ttsCache.keys().next().value);
    ttsCache.set(key, audio);
    return audio;
  }

  return { enabled: Boolean(apiKey), baseUrl, stt, tts, MAX_TTS_CHARS };
}
