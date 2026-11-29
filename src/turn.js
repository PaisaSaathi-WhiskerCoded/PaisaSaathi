// One conversation turn: safety check -> pending question -> intent -> confirm -> save -> reply.
// Replies come from i18n.js in the user's language; all maths stays in ledger.js.
import QRCode from "qrcode";
import { detectIntent, parseAmounts, parseItems, scamCheck, is, ROLES, CONFUSABLE } from "./hinglish.js";
import { load, save, apply, undo, dues, spent, summary, cycle, helper, aliases, jeevanPramaan } from "./ledger.js";
import { m, has, pickLang, roleName, roleIn, catName, currencyWord, SCAM_GROUP } from "./i18n.js";

const WRITES = new Set(["set_pension", "set_rate", "log_expense", "helper_absent", "helper_advance", "set_name", "jeevan_done"]);
const NEEDS_AMOUNT = new Set(["set_pension", "set_rate", "log_expense", "helper_advance"]);
const CATEGORIES = ["medicine", "doctor", "vegetables", "grocery", "electricity", "gas", "phone", "travel", "helper", "advance", "other"];
const UPI_ID = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

// "+91 98765 43210" -> "9876543210"; null when not given, throws when it isn't an Indian mobile number.
function mobile(v) {
  if (v == null || v === "") return v == null ? null : "";
  const p = String(v).replace(/[\s-]/g, "").replace(/^(\+91|0)/, "");
  if (!/^[6-9]\d{9}$/.test(p)) throw new Error("Phone number: 10 digits, e.g. 98765 43210");
  return p;
}

const rs = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function createTurns({ file, geminiKey = "", geminiModel = "gemini-flash-lite-latest" }) {
  let ledger = load(file);
  let pending = null;
  let last = null;
  let L = "hi"; // language of the current turn
  const t = (id, p) => m(L, id, p);
  // Spoken name: the helper's own name once set ("Kamla"), otherwise the role in this language.
  const to = (role) => helper(ledger, role)?.nickname || roleIn(L, role);

  const reply = (text, extra = {}) => {
    const say = cap(text);
    // Spoken form: "₹1,740" reads more naturally as "1,740 rupaye" (or the word in this language).
    last = { say, speak: say.replace(/₹([\d,]+)/g, `$1 ${currencyWord(L)}`), lang: L,
      state: pending ? (pending.ask === "confirm" || pending.ask === "pay" ? "confirm" : "clarify") : "idle", ...extra };
    return { ...last, summary: summary(ledger) };
  };

  function readback(a) {
    const p = { amt: rs(a.amount || 0), name: a.role ? to(a.role) : "", n: a.days };
    switch (a.intent) {
      case "set_pension": return t("rbPension", p);
      case "set_rate": return t(a.rateType === "daily" ? "rbRateDaily" : "rbRateMonthly", p);
      case "log_expense": return a.role ? t("rbPaidHelper", p) : t("rbSpent", { ...p, cat: catName(L, a.category) });
      case "helper_absent": return t("rbAbsent", p);
      case "helper_advance": return t("rbAdvance", p);
      case "set_name": return t("rbName", { role: roleIn(L, a.role), name: cap(a.name) });
      case "jeevan_done": return t("rbJeevan");
    }
  }

  // Ask for anything missing or doubtful, then read back before saving.
  function propose(action) {
    if (NEEDS_AMOUNT.has(action.intent) && !(action.amount > 0)) {
      pending = { ask: "amount", action };
      return reply(t("howMuch"));
    }
    if (CONFUSABLE[action.amount] && ["log_expense", "helper_advance"].includes(action.intent)) {
      pending = { ask: "choice", action, options: [action.amount, CONFUSABLE[action.amount]] };
      return reply(t("choice", { a: action.amount, b: CONFUSABLE[action.amount] }), { card: { type: "choice", options: pending.options } });
    }
    pending = { ask: "confirm", action };
    const outgoing = ["log_expense", "helper_advance"].includes(action.intent);
    const big = !outgoing ? "" : action.amount >= 50000 ? ` ${t("veryBig")}` : action.amount >= 10000 ? ` ${t("big")}` : "";
    return reply(`${readback(action)}${big} ${t("confirmQ")}`, { card: { type: "confirm", amount: action.amount, text: readback(action) } });
  }

  // Several items from one sentence: one read-back, one "haan".
  // shortcut: no "7 ya 60?" check per item; items with a confusable amount are still read back.
  function proposeBatch(items) {
    pending = { ask: "confirm", batch: items };
    const total = items.reduce((s, a) => s + a.amount, 0);
    return reply(`${items.map(readback).join(" ")} ${t("total", { amt: rs(total) })} ${t("confirmQ")}`,
      { card: { type: "batch", amount: total, items: items.map((a) => ({ text: readback(a), amount: a.amount })) } });
  }

  function commitBatch(items) {
    pending = null;
    items.forEach((a) => apply(ledger, a));
    save(file, ledger);
    const s = summary(ledger);
    return reply(`${t("batchSaved", { n: items.length })}${s.balance != null ? ` ${t("leftNow", { amt: rs(s.balance) })}` : ""}`,
      { card: { type: "saved", amount: items.reduce((sum, a) => sum + a.amount, 0), text: t("batchSaved", { n: items.length }) } });
  }

  function commit(action) {
    pending = null;
    apply(ledger, action);
    save(file, ledger);
    const s = summary(ledger);
    let after = "";
    if (["log_expense", "helper_advance"].includes(action.intent) && s.balance != null) after = ` ${t("leftNow", { amt: rs(s.balance) })}`;
    if (action.intent === "set_pension") after = ` ${t("perDay", { amt: rs(s.safePerDay) })}`;
    if (action.intent === "helper_absent") { const d = dues(ledger, action.role); if (d) after = ` ${t("owedNow", { name: to(action.role), amt: rs(d.due) })}`; }
    return reply(`${t("saved")}${after}`, { card: { type: "saved", amount: action.amount, text: readback(action) } });
  }

  function askRate(role, then) {
    pending = { ask: "rate", role, then };
    return reply(t(ROLES[role].rateType === "daily" ? "rateDailyQ" : "rateMonthlyQ", { name: to(role) }));
  }

  // NPCI blocks "open UPI app" links for person-to-person payments (OC 76A), so the QR,
  // scanned from another phone, and the typed UPI ID or number are the main ways to pay.
  // A QR opened from the gallery on the same phone is capped at ₹2,000.
  async function payCard(role, amount) {
    const h = helper(ledger, role);
    const name = h.nickname || roleName(L, role);
    const month = new Date().toLocaleString("en-IN", { month: "short", year: "numeric" });
    const note = `${h.nickname || cap(role)} ${month}`.slice(0, 50);
    const link = `upi://pay?pa=${h.upiId}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
    pending = { ask: "paid", role, amount };
    const say = [t("payHow", { amt: rs(amount) }), h.bankName && t("payName", { bank: h.bankName })].filter(Boolean).join(" ");
    return reply(say, { card: { type: "pay", amount, upiId: h.upiId, upiPhone: h.upiPhone || "", bankName: h.bankName || "", name, link,
      overLimit: amount > 2000, qr: await QRCode.toDataURL(link, { margin: 1, width: 240 }) } });
  }

  async function handle(a, text) {
    if (WRITES.has(a.intent)) return propose({ ...a, text });
    switch (a.intent) {
      case "undo": {
        const kind = undo(ledger);
        save(file, ledger);
        return reply(t(kind ? "undone" : "nothingToUndo"));
      }
      case "repeat": return last ? { ...last, summary: summary(ledger) } : reply(t("nothingYet"));
      case "slower": return last ? { ...last, slow: true, summary: summary(ledger) } : reply(t("nothingYet"));
      case "query_balance": {
        const s = summary(ledger);
        if (s.balance == null) return reply(t("needPension"));
        const owed = s.owed ? ` ${t("helpersOwed", { amt: rs(s.owed) })}` : "";
        return reply(`${t("balance", { amt: rs(s.balance) })} ${t("perDay", { amt: rs(s.safePerDay) })}${owed}`,
          { card: { type: "balance", amount: s.balance, perDay: s.safePerDay } });
      }
      case "query_spend": {
        const amount = spent(ledger, { since: cycle(ledger).start, role: a.role, category: a.role ? null : a.category });
        const what = a.role ? to(a.role) : catName(L, a.category);
        return reply(t("spent", { what, amt: rs(amount) }), { card: { type: "amount", amount, text: what } });
      }
      case "query_dues": {
        const d = dues(ledger, a.role);
        if (!d) return askRate(a.role, "query_dues");
        const how = d.rateType === "daily" ? t("duesDaily", { days: d.days - d.absent, rate: rs(d.rate) }) : t("duesMonthly", { rate: rs(d.rate) });
        const minus = [d.absent && t("offDays", { n: d.absent }), d.advance && t("advanceAmt", { amt: rs(d.advance) }), d.paid && t("paidBefore", { amt: rs(d.paid) })].filter(Boolean).join(", ");
        return reply(`${t("dues", { name: to(a.role), amt: rs(d.due) })} ${how}${minus ? `, ${t("minus")} ${minus}` : ""}.`, { card: { type: "dues", ...d } });
      }
      case "pay_helper": {
        const d = dues(ledger, a.role);
        if (!a.amount && !d) return askRate(a.role, "pay_helper");
        const amount = a.amount || d.due;
        if (!amount) return reply(t("nothingDue", { name: to(a.role) }));
        if (!helper(ledger, a.role).upiId) return reply(t("noUpi", { name: to(a.role) }));
        pending = { ask: "pay", role: a.role, amount };
        return reply(t("sendQ", { name: to(a.role), amt: rs(amount) }), { card: { type: "confirm", amount, text: `${to(a.role)} · UPI` } });
      }
      case "paid_done": {
        const d = dues(ledger, a.role);
        return d?.due ? propose({ intent: "log_expense", role: a.role, amount: d.due, category: "helper", method: "upi", text }) : askRate(a.role, "query_dues");
      }
      case "jeevan_info": {
        const j = jeevanPramaan(ledger);
        if (j.done) return reply(t("jeevanDone"));
        const when = j.daysLeft > 0 && j.daysLeft <= 61 ? t("jeevanDays", { n: j.daysLeft }) : j.daysLeft === 0 ? t("jeevanToday") : t("jeevanNov");
        return reply(t("jeevanInfo", { when }), { card: { type: "jeevan", daysLeft: j.daysLeft } });
      }
      case "share": {
        const msg = shareText(summary(ledger), L);
        return reply(t("shareReady"), { card: { type: "share", text: msg, link: `https://wa.me/?text=${encodeURIComponent(msg)}` } });
      }
      default:
        return reply(t("help"));
    }
  }

  // Returns a reply when the text answers the open question, otherwise null.
  // "No" is checked before "yes": a missed yes is safer than saving on a misheard no.
  async function resolvePending(text) {
    const p = pending;
    // A complete new request ("Kaamwali ko 1500 diye") replaces the open question;
    // only bare answers ("haan", "nahi, sattar", "60") answer it.
    const fresh = parseItems(text, aliases(ledger)) || detectIntent(text, aliases(ledger));
    if (fresh && !["repeat", "slower"].includes(fresh.intent)) { pending = null; return null; }
    const amount = parseAmounts(text)[0];
    const yes = is("yes", text) && !is("no", text);
    if (p.ask === "confirm" && p.batch) {
      if (amount || is("no", text)) { pending = null; return reply(t("batchRetry")); }
      if (yes) return commitBatch(p.batch);
    }
    if (p.ask === "confirm" && p.action) {
      if (amount && p.action.amount != null) return commit({ ...p.action, amount }); // "nahi, sattar"
      if (is("no", text)) { pending = null; return reply(t("cancelled")); }
      if (yes) return commit(p.action);
    }
    if (p.ask === "amount" && amount) return propose({ ...p.action, amount });
    if (p.ask === "choice" && amount) return commit({ ...p.action, amount });
    if (p.ask === "rate" && amount) {
      const rateType = is("daily", text) ? "daily" : is("monthly", text) ? "monthly" : ROLES[p.role].rateType;
      pending = null;
      apply(ledger, { intent: "set_rate", role: p.role, amount, rateType });
      save(file, ledger);
      return handle({ intent: p.then, role: p.role }, text);
    }
    if (p.ask === "pay") {
      if (is("no", text)) { pending = null; return reply(t("notSent")); }
      if (yes) return payCard(p.role, p.amount);
    }
    if (p.ask === "paid") {
      if (is("no", text)) { pending = null; return reply(t("paidLater", { name: to(p.role) })); }
      if (is("cash", text)) return commit({ intent: "log_expense", role: p.role, amount: p.amount, category: "helper", method: "cash", text });
      if (yes) return commit({ intent: "log_expense", role: p.role, amount: p.amount, category: "helper", method: "upi", text });
    }
    if (is("no", text)) { pending = null; return reply(t("dropped")); }
    pending = null; // a new request replaces the open question
    return null;
  }

  async function turn(rawText, lang) {
    L = pickLang(lang);
    const text = String(rawText || "").trim().slice(0, 500);
    if (!text) return reply(t("didntHear"));
    const scam = scamCheck(text);
    if (scam) {
      pending = null;
      // Order from fraud-awareness research: what is true and what to do, then "not your fault"
      // (shame stops people reporting), then the 1930 helpline. Hindi has a message per scam type.
      const warning = has(L, `sc_${scam.id}`) ? t(`sc_${scam.id}`) : t(SCAM_GROUP[scam.id] || "scamOther");
      return reply(`${warning} ${t("notYourFault")} ${t("helpline")}`, { state: "warning", card: { type: "warning", level: scam.level, id: scam.id,
        family: ledger.profile.familyPhone ? { name: ledger.profile.familyName || "", phone: ledger.profile.familyPhone } : null } });
    }
    if (pending) {
      const answered = await resolvePending(text);
      if (answered) return answered;
    }
    const items = parseItems(text, aliases(ledger));
    if (items) return proposeBatch(items);
    const intent = detectIntent(text, aliases(ledger)) || (geminiKey ? await askGemini(text, geminiKey, geminiModel) : null);
    return handle(intent || { intent: "help" }, text);
  }

  function setHelper(role, { rate, rateType, upiId, nickname, upiPhone, bankName }) {
    const h = helper(ledger, role);
    if (!h) throw new Error("Unknown helper");
    if (rate != null && rate !== "" && !(Number(rate) > 0 && Number(rate) <= 1e6)) throw new Error("Rate must be a positive amount");
    if (rateType && !["daily", "monthly"].includes(rateType)) throw new Error("Rate type must be daily or monthly");
    if (upiId && !UPI_ID.test(upiId)) throw new Error("UPI ID looks wrong, e.g. name@okaxis");
    if (nickname && !/^[\p{L}\p{M} ]{2,20}$/u.test(nickname)) throw new Error("Name: 2-20 letters, e.g. Kamla");
    const phone = mobile(upiPhone);
    if (bankName && !/^[\p{L}\p{M} .]{2,40}$/u.test(bankName)) throw new Error("Bank name: letters only, as the UPI app shows it");
    Object.assign(h, {
      rate: rate === "" || rate == null ? h.rate : Number(rate),
      rateType: rateType || h.rateType || ROLES[role].rateType,
      upiId: upiId ?? h.upiId,
      upiPhone: phone ?? h.upiPhone ?? "",
      bankName: bankName ?? h.bankName ?? "",
      nickname: nickname ?? h.nickname ?? "",
    });
    save(file, ledger);
    return summary(ledger);
  }

  // The person to ring on a scam warning (set once by family, like the helpers).
  function setFamily({ name, phone }) {
    if (name && !/^[\p{L}\p{M} ]{2,20}$/u.test(name)) throw new Error("Name: 2-20 letters, e.g. Beta");
    const p = mobile(phone);
    ledger.profile = { ...ledger.profile, familyName: name ?? ledger.profile.familyName ?? "", familyPhone: p ?? ledger.profile.familyPhone ?? "" };
    save(file, ledger);
    return summary(ledger);
  }

  return { turn, summary: () => summary(ledger), setHelper, setFamily };
}

// The monthly summary a parent can forward to family. Plain text, so it works on any phone.
export function shareText(s, lang = "hi") {
  const t = (id, p) => m(lang, id, p);
  const lines = [t("shTitle")];
  if (s.pension != null) lines.push(`${t("shPension")}: ${rs(s.pension)}`, `${t("shSpent")}: ${rs(s.spent)}`, `${t("shLeft")}: ${rs(s.balance)} (${t("shPerDay", { amt: rs(s.safePerDay) })})`);
  else lines.push(`${t("shSpent")}: ${rs(s.spent)}`);
  if (s.dues.length) lines.push(`${t("shDues")}: ${s.dues.map((d) => `${d.name} ${rs(d.due)}`).join(", ")}`);
  if (s.recent.length) lines.push(`${t("shRecent")}: ${s.recent.slice(0, 5).map((e) => `${e.text || catName(lang, e.category)} ${rs(e.amount)}`).join("; ")}`);
  if (s.jeevanPramaan?.show) lines.push(t("shJeevan", { n: s.jeevanPramaan.daysLeft }));
  return lines.join("\n");
}

// Fallback understanding only. Its output is checked field by field; it never touches money maths.
const INTENTS = ["set_pension", "set_rate", "log_expense", "helper_absent", "helper_advance", "query_balance",
  "query_spend", "query_dues", "pay_helper", "undo", "help"];
async function askGemini(text, key, model) {
  const prompt = `You turn one sentence from an older Indian person about household money into JSON.
The sentence may be in Hindi, Hinglish, English, Bengali, Marathi, Tamil, Telugu, Kannada, Malayalam, Gujarati or Punjabi.
Intents: ${INTENTS.join(", ")}. Helper roles: ${Object.keys(ROLES).join(", ")}.
Categories: ${CATEGORIES.join(", ")}. amount is rupees as a number, days is a number.
If the sentence is not about these, use intent "help". Sentence: ${JSON.stringify(text)}`;
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: { type: "OBJECT", properties: {
            intent: { type: "STRING", enum: INTENTS }, role: { type: "STRING", nullable: true },
            amount: { type: "NUMBER", nullable: true }, days: { type: "NUMBER", nullable: true },
            category: { type: "STRING", nullable: true }, rateType: { type: "STRING", nullable: true } }, required: ["intent"] },
        },
      }),
      signal: AbortSignal.timeout(4000), // a slow fallback must not keep the user waiting
    });
    if (!r.ok) return null;
    const g = JSON.parse((await r.json()).candidates?.[0]?.content?.parts?.[0]?.text || "{}");
    if (!INTENTS.includes(g.intent)) return null;
    const role = ROLES[g.role] ? g.role : null;
    const needsRole = ["set_rate", "helper_absent", "helper_advance", "query_dues", "pay_helper"].includes(g.intent);
    if (needsRole && !role) return null;
    const amount = Number.isFinite(g.amount) && g.amount > 0 && g.amount <= 1e7 ? Math.round(g.amount) : null;
    return {
      intent: g.intent, role, amount,
      days: Number.isInteger(g.days) && g.days > 0 && g.days <= 31 ? g.days : 1,
      category: CATEGORIES.includes(g.category) ? g.category : role ? "helper" : "other",
      rateType: ["daily", "monthly"].includes(g.rateType) ? g.rateType : role ? ROLES[role].rateType : null,
      via: "gemini",
    };
  } catch {
    return null;
  }
}
