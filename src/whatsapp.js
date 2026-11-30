// WhatsApp channel (prototype). One ledger per phone number, the same conversation brain as the web app.
//
// handle(from, message) takes one incoming WhatsApp message and returns the messages to send back.
// It knows nothing about the provider: the simulator (/whatsapp) calls it today, and a Meta Cloud API
// webhook can call it later, mapping these shapes to Graph API calls.
//
// In:  { type: "text", text } | { type: "button", id } | { type: "audio", data: Buffer }
// Out: { type: "text", text }
//      { type: "buttons", text, buttons: [{ id, title }] }   (WhatsApp allows 3 buttons, titles up to 20 characters)
//      { type: "list", text, rows: [{ id, title }] }         (the language menu)
//      { type: "image", data: Buffer, mime, caption }       (the UPI QR)
//      { type: "audio", data: Buffer, mime, voice: true }   (a voice note: OGG/Opus)
import fs from "node:fs";
import path from "node:path";
import { createTurns } from "./turn.js";
import { m, pickLang, LANGS } from "./i18n.js";
import { LANGS as LANG_NAMES, ui } from "../public/i18n.js";

const MAX_SPEAK = 500; // Gnani's limit for one spoken reply
const LANG_WORDS = /^(language|lang|bhasha|bhaasha|bhasa|भाषा|ভাষা|மொழி|భాష|ಭಾಷೆ|ഭാഷ|ભાષા|ਭਾਸ਼ਾ|🌐)$/iu;
const DEVANAGARI = /[ऀ-ॿ]/;

const rs = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const text = (t) => ({ type: "text", text: t });

// Without a Gnani key there is no server-side speech-to-text; typed messages still work.
const VOICE_OFF =
  "🎙️ Voice notes need the Gnani key (GNANI_API_KEY) and ffmpeg on the server. Please type for now.\n" +
  "🎙️ Voice note abhi nahi sun sakte. Abhi likh kar bhejiye.";

/** Phone number → a stable id: the last 10 digits (Indian mobile without +91 or 0). */
export function userId(from) {
  const digits = String(from ?? "").replace(/\D/g, "");
  const id = digits.slice(-10);
  if (!/^[6-9]\d{9}$/.test(id)) throw new Error("Phone number: 10 digits, e.g. 98765 43210");
  return id;
}

// Someone typing Roman letters in Hindi mode gets Hinglish back, and Devanagari in Hinglish mode gets Hindi.
export function mirrorScript(lang, typed) {
  if (lang === "hi" && /[a-z]/i.test(typed) && !DEVANAGARI.test(typed)) return "hn";
  if (lang === "hn" && DEVANAGARI.test(typed)) return "hi";
  return lang;
}

export function createWhatsApp({ dir, geminiKey = "", geminiModel, stt = null, tts = null, audio = null }) {
  fs.mkdirSync(dir, { recursive: true });
  const prefsFile = path.join(dir, "users.json");
  let prefs = {};
  try {
    prefs = JSON.parse(fs.readFileSync(prefsFile, "utf8"));
  } catch {
    /* first run */
  }
  const savePrefs = () => {
    fs.writeFileSync(`${prefsFile}.tmp`, JSON.stringify(prefs, null, 2));
    fs.renameSync(`${prefsFile}.tmp`, prefsFile);
  };

  const sessions = new Map();
  const ledgerFile = (id) => path.join(dir, `${id}.json`);
  const session = (id) => {
    if (!sessions.has(id)) sessions.set(id, createTurns({ file: ledgerFile(id), geminiKey, geminiModel }));
    return sessions.get(id);
  };

  // WhatsApp keeps old buttons tappable. Each reply gets a number and its buttons carry it ("haan@4"),
  // so a tap on an old question can't answer a newer one; it gets the current question again instead.
  const asked = new Map(); // user id → { n, ask: the latest buttons message or null }

  const voiceIn = Boolean(stt && audio);
  const voiceOut = Boolean(tts && audio);

  function languageMenu() {
    return {
      type: "list",
      text: "🌐 Bhasha chuniye · भाषा चुनिए · Choose your language\n(1–11)",
      rows: LANG_NAMES.map(([code, name], i) => ({ id: `lang:${code}`, title: `${i + 1}. ${name}` })),
    };
  }

  // A language choice: a menu tap ("lang:ta"), its number ("6"), or the language's own name ("தமிழ்").
  function pickedLanguage(msg) {
    const raw = (msg.type === "button" ? msg.id : msg.text || "").trim();
    if (raw.startsWith("lang:") && LANGS.includes(raw.slice(5))) return raw.slice(5);
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 1 && n <= LANG_NAMES.length) return LANG_NAMES[n - 1][0];
    const byName = LANG_NAMES.find(([, name]) => name.toLowerCase() === raw.toLowerCase());
    return byName ? byName[0] : null;
  }

  function welcome(lang) {
    return text(`🙏 ${ui(lang, "hello1")} ${ui(lang, "hello2")}\n${ui(lang, "helloSub")} 🎙️\n\n${m(lang, "help")}\n\n🌐 language`);
  }

  // One turn's reply as WhatsApp messages. Buttons send the same fixed words as the web app's buttons.
  function toMessages(r, lang) {
    const c = r.card || {};
    const yes = { id: "haan", title: ui(lang, "yes") };
    const no = { id: "nahi", title: ui(lang, "no") };
    const out = [];

    if (c.type === "pay") {
      // In WhatsApp the person is on the same phone, so the UPI ID to copy comes first; each value is its own
      // message so a long-press copies just that value. A QR opened from the gallery is capped at ₹2,000.
      out.push(text(`💸 ${rs(c.amount)} · ${c.name}`), text(c.upiId));
      if (c.upiPhone) out.push(text(c.upiPhone));
      out.push({ type: "image", data: Buffer.from(c.qr.split(",")[1], "base64"), mime: "image/png", caption: ui(lang, "scanOther") });
      if (c.overLimit) out.push(text(`⚠️ ${ui(lang, "overLimit")}`));
      out.push({ type: "buttons", text: r.say, buttons: [yes, { id: "cash", title: ui(lang, "cashPaid") }, no] });
    } else if (c.type === "choice") {
      out.push({ type: "buttons", text: r.say, buttons: c.options.slice(0, 3).map((n) => ({ id: String(n), title: rs(n) })) });
    } else if (r.state === "confirm") {
      out.push({ type: "buttons", text: r.say, buttons: [yes, no] });
    } else if (c.type === "warning") {
      out.push(text(`🛑 ${r.say}`));
      if (c.family) out.push(text(`${ui(lang, "callFamily", { name: c.family.name || c.family.phone })}: +91 ${c.family.phone}`));
      out.push(text(ui(lang, "call1930")));
    } else if (c.type === "share") {
      out.push(text(r.say), text(c.text));
    } else {
      out.push(text(`${c.type === "saved" ? "✓ " : ""}${r.say}`));
    }
    return out;
  }

  async function voiceNote(r, lang) {
    try {
      const wav = await tts(r.speak.slice(0, MAX_SPEAK), lang);
      return { type: "audio", data: await audio.toVoiceNote(wav), mime: "audio/ogg", voice: true };
    } catch {
      return null; // the text reply still goes out
    }
  }

  async function handle(from, msg) {
    const id = userId(from);
    const p = (prefs[id] ||= { lang: null });

    // Language: asked on first contact, and again whenever they say "language".
    const picked = pickedLanguage(msg);
    if (picked && (!p.lang || p.menu)) {
      p.lang = picked;
      p.menu = false;
      savePrefs();
      return [welcome(picked)];
    }
    if (!p.lang || (msg.type === "text" && LANG_WORDS.test(msg.text.trim()))) {
      p.menu = true;
      savePrefs();
      return [languageMenu()];
    }
    if (p.menu) {
      p.menu = false;
      savePrefs();
    }

    let lang = pickLang(p.lang);
    let said;
    const out = [];
    if (msg.type === "audio") {
      if (!voiceIn) return [text(VOICE_OFF)];
      try {
        said = (await stt(await audio.toWav16k(msg.data), lang)).trim();
      } catch {
        return [text(ui(lang, "error"))];
      }
      if (!said) return [text(ui(lang, "noHear"))];
      out.push(text(`🎙️ ${ui(lang, "you")}: "${said}"`)); // what was heard, so a mishearing is visible
    } else if (msg.type === "button") {
      const [word, n] = String(msg.id || "").split("@");
      const now = asked.get(id);
      if (n && Number(n) !== now?.n) return now?.ask ? [now.ask] : [];
      said = word;
    } else {
      said = String(msg.text || "").trim();
      lang = mirrorScript(lang, said);
    }
    if (!said) return [];

    let r;
    try {
      r = await session(id).turn(said, lang);
    } catch {
      return [...out, text(ui(lang, "error"))];
    }
    // Voice in, voice out: a voice note gets a spoken reply first; typed messages get text only.
    if (msg.type === "audio" && voiceOut) {
      const note = await voiceNote(r, lang);
      if (note) out.push(note);
    }
    const n = (asked.get(id)?.n ?? 0) + 1;
    const reply = toMessages(r, lang).map((m) =>
      m.type === "buttons" ? { ...m, buttons: m.buttons.map((b) => ({ ...b, id: `${b.id}@${n}` })) } : m);
    asked.set(id, { n, ask: reply.find((m) => m.type === "buttons") || null });
    return [...out, ...reply];
  }

  // Setup a family member does once (helper's UPI ID, family contact). The simulator calls this directly.
  function setup(from, { helper, family } = {}) {
    const id = userId(from);
    const t = session(id);
    if (helper?.role) t.setHelper(helper.role, helper);
    if (family) t.setFamily(family);
    return t.summary();
  }

  function reset(from) {
    const id = userId(from);
    sessions.delete(id);
    asked.delete(id);
    delete prefs[id];
    savePrefs();
    fs.rmSync(ledgerFile(id), { force: true });
  }

  return { handle, setup, reset, summary: (from) => session(userId(from)).summary(), status: { voiceIn, voiceOut } };
}
