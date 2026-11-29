// One conversation turn: safety check -> pending question -> intent -> confirm -> save -> reply.
import QRCode from "qrcode";
import { detectIntent, parseAmounts, scamCheck, is, ROLES, CONFUSABLE, HELPLINE } from "./hinglish.js";
import { load, save, apply, undo, dues, spent, summary, cycle, helper } from "./ledger.js";

const WRITES = new Set(["set_pension", "set_rate", "log_expense", "helper_absent", "helper_advance"]);
const CATEGORY_WORDS = { medicine: "dawai", doctor: "doctor", vegetables: "sabzi", grocery: "kirana", electricity: "bijli",
  gas: "gas", phone: "phone", travel: "aane-jaane", helper: "helpers", advance: "advance", other: "baaki cheezon" };
const UPI_ID = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

const rs = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const to = (role) => ROLES[role].to;

export function createTurns({ file, geminiKey = "", geminiModel = "gemini-flash-lite-latest" }) {
  let ledger = load(file);
  let pending = null;
  let last = null;

  const reply = (text, extra = {}) => {
    const say = text[0].toUpperCase() + text.slice(1);
    // Spoken form: "₹1,740" reads more naturally as "1,740 rupaye".
    last = { say, speak: say.replace(/₹([\d,]+)/g, "$1 rupaye"), state: pending ? (pending.ask === "confirm" || pending.ask === "pay" ? "confirm" : "clarify") : "idle", ...extra };
    return { ...last, summary: summary(ledger) };
  };

  function readback(a) {
    switch (a.intent) {
      case "set_pension": return `Pension ${rs(a.amount)} aayi.`;
      case "set_rate": return a.rateType === "daily" ? `${to(a.role)} ka rate ${rs(a.amount)} roz.` : `${to(a.role)} ki tankhwah ${rs(a.amount)} mahina.`;
      case "log_expense": return a.role ? `${rs(a.amount)} ${to(a.role)} ko diye.` : `${rs(a.amount)} ${CATEGORY_WORDS[a.category] || "kharch"} par.`;
      case "helper_absent": return `${to(a.role)} ki ${a.days} din ki chhutti${a.yesterday ? ", kal" : ""}.`;
      case "helper_advance": return `${to(a.role)} ko ${rs(a.amount)} advance.`;
    }
  }

  // Ask for anything missing or doubtful, then read back before saving.
  function propose(action) {
    const needsAmount = action.intent !== "helper_absent";
    if (needsAmount && !(action.amount > 0)) {
      pending = { ask: "amount", action };
      return reply("Kitne rupaye?");
    }
    if (CONFUSABLE[action.amount] && ["log_expense", "helper_advance"].includes(action.intent)) {
      pending = { ask: "choice", action, options: [action.amount, CONFUSABLE[action.amount]] };
      return reply(`${action.amount} ya ${CONFUSABLE[action.amount]}?`, { card: { type: "choice", options: pending.options } });
    }
    pending = { ask: "confirm", action };
    const outgoing = ["log_expense", "helper_advance"].includes(action.intent);
    const big = !outgoing ? "" : action.amount >= 50000 ? " Badi rakam hai, ek baar bete ya beti se pooch lijiye." : action.amount >= 10000 ? " Badi rakam hai, dhyan se." : "";
    return reply(`${readback(action)}${big} Likh doon?`, { card: { type: "confirm", amount: action.amount, text: readback(action) } });
  }

  function commit(action) {
    pending = null;
    apply(ledger, action);
    save(file, ledger);
    const s = summary(ledger);
    let after = "";
    if (["log_expense", "helper_advance"].includes(action.intent) && s.balance != null) after = ` Ab ${rs(s.balance)} bacha hai.`;
    if (action.intent === "set_pension") after = ` Agli pension tak roz ${rs(s.safePerDay)} kharch kar sakte hain.`;
    if (action.intent === "helper_absent") { const d = dues(ledger, action.role); if (d) after = ` Ab ${to(action.role)} ka ${rs(d.due)} banta hai.`; }
    return reply(`Likh diya.${after}`, { card: { type: "saved", amount: action.amount, text: readback(action) } });
  }

  function askRate(role, then) {
    pending = { ask: "rate", role, then };
    return reply(ROLES[role].rateType === "daily" ? `${to(role)} ko roz kitna dete hain?` : `${to(role)} ko mahine ka kitna dete hain?`);
  }

  async function payCard(role, amount) {
    const h = helper(ledger, role);
    const link = `upi://pay?pa=${h.upiId}&pn=${encodeURIComponent(h.name)}&am=${amount}&cu=INR&tn=${encodeURIComponent("PaisaSaathi")}`;
    pending = { ask: "paid", role, amount };
    return reply(`QR scan kijiye, ya UPI app kholiye. PIN sirf apni UPI app mein daaliye. Payment ho jaye to "haan" boliye.`,
      { card: { type: "pay", amount, upiId: h.upiId, name: h.name, link, qr: await QRCode.toDataURL(link, { margin: 1, width: 240 }) } });
  }

  async function handle(a, text) {
    if (WRITES.has(a.intent)) return propose({ ...a, text });
    switch (a.intent) {
      case "undo": {
        const kind = undo(ledger);
        save(file, ledger);
        return reply(kind ? "Pichli entry hata di." : "Hatane ke liye kuch nahi hai.");
      }
      case "repeat": return last ? { ...last, summary: summary(ledger) } : reply("Abhi tak kuch nahi kaha.");
      case "slower": return last ? { ...last, slow: true, summary: summary(ledger) } : reply("Abhi tak kuch nahi kaha.");
      case "query_balance": {
        const s = summary(ledger);
        if (s.balance == null) return reply(`Pehle pension bataiye. Jaise: "Pension aayi 28 hazaar".`);
        const owed = s.owed ? ` Helpers ka ${rs(s.owed)} dena baaki hai.` : "";
        return reply(`${rs(s.balance)} bacha hai. Agli pension tak roz ${rs(s.safePerDay)} kharch kar sakte hain.${owed}`,
          { card: { type: "balance", amount: s.balance, perDay: s.safePerDay } });
      }
      case "query_spend": {
        const amount = spent(ledger, { since: cycle(ledger).start, role: a.role, category: a.role ? null : a.category });
        const what = a.role ? to(a.role) : CATEGORY_WORDS[a.category] || "sab";
        return reply(`Is mahine ${what} par ${rs(amount)} gaya.`, { card: { type: "amount", amount, text: what } });
      }
      case "query_dues": {
        const d = dues(ledger, a.role);
        if (!d) return askRate(a.role, "query_dues");
        const how = d.rateType === "daily" ? `${d.days - d.absent} din, ${rs(d.rate)} roz` : `Tankhwah ${rs(d.rate)}`;
        const minus = [d.absent && `${d.absent} din chhutti`, d.advance && `${rs(d.advance)} advance`, d.paid && `${rs(d.paid)} pehle diye`].filter(Boolean).join(", ");
        return reply(`${to(a.role)} ka ${rs(d.due)} banta hai. ${how}${minus ? `, minus ${minus}` : ""}.`, { card: { type: "dues", ...d } });
      }
      case "pay_helper": {
        const d = dues(ledger, a.role);
        if (!a.amount && !d) return askRate(a.role, "pay_helper");
        const amount = a.amount || d.due;
        if (!amount) return reply(`${to(a.role)} ka kuch baaki nahi hai.`);
        if (!helper(ledger, a.role).upiId) return reply(`${to(a.role)} ka UPI ID nahi hai. Neeche "Helpers" mein daal dijiye.`);
        pending = { ask: "pay", role: a.role, amount };
        return reply(`${to(a.role)} ko ${rs(amount)} bhejun?`, { card: { type: "confirm", amount, text: `${ROLES[a.role].name} ko UPI se` } });
      }
      case "paid_done": {
        const d = dues(ledger, a.role);
        return d?.due ? propose({ intent: "log_expense", role: a.role, amount: d.due, category: "helper", method: "upi", text }) : askRate(a.role, "query_dues");
      }
      default:
        return reply(`Aap aise bol sakte hain: "Pension aayi 28 hazaar", "Doodhwale ko 60 diye", ya "Kitna bacha?"`);
    }
  }

  // Returns a reply when the text answers the open question, otherwise null.
  async function resolvePending(text) {
    const p = pending;
    const amount = parseAmounts(text)[0];
    if (p.ask === "confirm") {
      if (amount && p.action.amount != null) return commit({ ...p.action, amount }); // "nahi, sattar"
      if (is("yes", text)) return commit(p.action);
      if (is("no", text)) { pending = null; return reply("Theek hai, nahi likha."); }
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
      if (is("yes", text)) return payCard(p.role, p.amount);
      if (is("no", text)) { pending = null; return reply("Theek hai, nahi bheja."); }
    }
    if (p.ask === "paid") {
      if (is("yes", text)) return commit({ intent: "log_expense", role: p.role, amount: p.amount, category: "helper", method: "upi", text });
      if (is("no", text)) { pending = null; return reply(`Theek hai. Jab ho jaye to boliye "${to(p.role)} ko bhej diya".`); }
    }
    if (is("no", text)) { pending = null; return reply("Theek hai, chhod diya."); }
    pending = null; // a new request replaces the open question
    return null;
  }

  async function turn(rawText) {
    const text = String(rawText || "").trim().slice(0, 500);
    if (!text) return reply("Kuch sunai nahi diya. Phir se boliye.");
    const scam = scamCheck(text);
    if (scam) {
      pending = null;
      return reply(`${scam.say} ${HELPLINE}`, { state: "warning", card: { type: "warning", level: scam.level, id: scam.id } });
    }
    if (pending) {
      const answered = await resolvePending(text);
      if (answered) return answered;
    }
    const intent = detectIntent(text) || (geminiKey ? await askGemini(text, geminiKey, geminiModel) : null);
    return handle(intent || { intent: "help" }, text);
  }

  function setHelper(role, { rate, rateType, upiId }) {
    const h = helper(ledger, role);
    if (!h) throw new Error("Unknown helper");
    if (rate != null && rate !== "" && !(Number(rate) > 0 && Number(rate) <= 1e6)) throw new Error("Rate must be a positive amount");
    if (rateType && !["daily", "monthly"].includes(rateType)) throw new Error("Rate type must be daily or monthly");
    if (upiId && !UPI_ID.test(upiId)) throw new Error("UPI ID looks wrong, e.g. name@okaxis");
    Object.assign(h, {
      rate: rate === "" || rate == null ? h.rate : Number(rate),
      rateType: rateType || h.rateType || ROLES[role].rateType,
      upiId: upiId ?? h.upiId,
    });
    save(file, ledger);
    return summary(ledger);
  }

  return { turn, summary: () => summary(ledger), setHelper };
}

// Fallback understanding only. Its output is checked field by field; it never touches money maths.
const INTENTS = ["set_pension", "set_rate", "log_expense", "helper_absent", "helper_advance", "query_balance",
  "query_spend", "query_dues", "pay_helper", "undo", "help"];
async function askGemini(text, key, model) {
  const prompt = `You turn one Hindi/Hinglish sentence from an older Indian person about household money into JSON.
Intents: ${INTENTS.join(", ")}. Helper roles: ${Object.keys(ROLES).join(", ")}.
Categories: ${Object.keys(CATEGORY_WORDS).join(", ")}. amount is rupees as a number, days is a number.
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
      category: CATEGORY_WORDS[g.category] ? g.category : role ? "helper" : "other",
      rateType: ["daily", "monthly"].includes(g.rateType) ? g.rateType : role ? ROLES[role].rateType : null,
      via: "gemini",
    };
  } catch {
    return null;
  }
}
