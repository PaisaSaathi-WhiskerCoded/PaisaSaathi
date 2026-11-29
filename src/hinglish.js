// Understanding Hindi/Hinglish speech: script normalising, Indian number words,
// intents and the scam guard. Other languages add their words through i18n.js. Pure functions, no I/O.
import { NATIVE, CAT_NATIVE, hasNative } from "./i18n.js";

// --- Devanagari -> rough Latin, so one set of rules covers both scripts ---
const VOWELS = { "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऋ": "ri" };
const MATRAS = { "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri" };
const CONSONANTS = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
  "ष": "sh", "स": "s", "ह": "h", "क़": "k", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "d", "ढ़": "dh", "फ़": "f", "य़": "y",
};
const NUKTA = { "ज": "z", "फ": "f", "ड": "d", "ढ": "dh", "क": "k", "ख": "kh", "ग": "g" };

export function transliterate(text) {
  const chars = [...text.normalize("NFC")];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (VOWELS[c]) out += VOWELS[c];
    else if (MATRAS[c]) out += MATRAS[c];
    else if (CONSONANTS[c]) {
      let latin = CONSONANTS[c];
      if (chars[i + 1] === "़") { latin = NUKTA[c] || latin; i++; }
      const next = chars[i + 1];
      // Inherent "a" unless a matra or virama follows, or the word ends (schwa deletion).
      const wordEnds = !next || !/[ऀ-ॣ]/.test(next) || /[ंँः]/.test(next);
      out += latin + (MATRAS[next] || next === "्" || wordEnds ? "" : "a");
    } else if (c === "ं" || c === "ँ") out += "n";
    else if (c === "ः") out += "h";
    else if (c === "्" || c === "़") continue;
    else if (c >= "०" && c <= "९") out += String(c.charCodeAt(0) - 0x0966);
    else if (c === "।") out += ".";
    else out += c;
  }
  return out;
}

// One spelling for many: "saath"/"साठ" -> "sath", "hazaar"/"hajar" -> "hajar".
export function canon(text) {
  return transliterate(String(text))
    .toLowerCase()
    .replace(/₹|rs\.?(?=\s|\d|$)/g, " ")
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/[^a-z0-9.\s]/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/w/g, "v").replace(/z/g, "j").replace(/ph/g, "f").replace(/q/g, "k")
    .replace(/ee/g, "i").replace(/oo/g, "u")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// Keyword -> regex that also accepts a written-out schwa ("kitna" matches "kitana")
// and any word ending ("nahi" matches "nahin").
function kw(word) {
  const c = canon(word);
  const body = [...c].map((ch, i) => {
    const consonant = /[b-df-hj-np-tv-z]/;
    return ch + (consonant.test(ch) && consonant.test(c[i + 1] || "") ? "a?" : "");
  }).join("");
  return body.replace(/ /g, "\\s+");
}
const any = (...words) => new RegExp(`(?:^|\\s)(?:${words.map(kw).join("|")})`);
// Whole words only, for short words like "ha" that would match "hai" as a prefix.
const exact = (...words) => new RegExp(`(?:^|\\s)(?:${words.map(kw).join("|")})(?:\\s|$)`);

// --- Numbers ---
const NUMBER_WORDS = {
  ek: 1, do: 2, tin: 3, teen: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chhah: 6, chhe: 6, che: 6, saat: 7, sat: 7,
  aath: 8, ath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16,
  satrah: 17, atharah: 18, unnis: 19, bees: 20, ikkis: 21, bais: 22, teis: 23, chaubis: 24, pachchis: 25,
  chhabbis: 26, sattais: 27, atthais: 28, untis: 29, tees: 30, chalis: 40, pachas: 50, pachaas: 50, pachpan: 55,
  saath: 60, sath: 60, painsath: 65, sattar: 70, pachattar: 75, assi: 80, nabbe: 90, sau: 100,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20,
  fifty: 50, sixty: 60, seventy: 70, hundred: 100,
};
const NUM = Object.fromEntries(Object.entries(NUMBER_WORDS).map(([w, n]) => [canon(w), n]));
const MULT = { [canon("sau")]: 100, [canon("hundred")]: 100, [canon("hazaar")]: 1000, [canon("hajar")]: 1000,
  [canon("thousand")]: 1000, [canon("lakh")]: 100000, [canon("lac")]: 100000 };
const FRACTION = { [canon("sawa")]: "sawa", [canon("dedh")]: "dedh", [canon("derh")]: "dedh",
  [canon("dhai")]: "dhai", [canon("dhaai")]: "dhai", [canon("paune")]: "paune" };
const CURRENCY = /^(rupaye|rupay|rupe|rupi|rupis|rupees|rupya|rs)$/;
const DAY = /^(din|dino|dinon|day|days)$/;

// Every money amount in the text, in order. Days ("do din") are excluded.
export function parseAmounts(text) {
  const tokens = canon(text).split(" ");
  const amounts = [];
  let total = 0, current = 0, frac = null, seen = false, wordOnly = true;
  const flush = (accept) => {
    if (seen && accept) amounts.push(Math.round(total + current));
    total = 0; current = 0; frac = null; seen = false; wordOnly = true;
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i], next = tokens[i + 1] || "";
    const n = /^\d+(\.\d+)?$/.test(t) ? Number(t) : NUM[t];
    if (n !== undefined && !(t in MULT)) {
      if (DAY.test(next)) { flush(true); continue; }
      current += n; seen = true;
      if (/^\d/.test(t)) wordOnly = false;
    } else if (t in FRACTION) {
      frac = FRACTION[t]; seen = true;
    } else if (t in MULT) {
      let base = current || 1;
      if (frac === "dedh") base = current ? current + 0.5 : 1.5;
      if (frac === "dhai") base = current ? current + 0.5 : 2.5;
      if (frac === "sawa") base += 0.25;
      if (frac === "paune") base -= 0.25;
      frac = null; seen = true; wordOnly = false;
      if (MULT[t] >= 1000) { total += base * MULT[t]; current = 0; } else current = base * MULT[t];
    } else if (seen) {
      // Small spoken numbers alone are usually words ("bhej do"), so they need "rupaye".
      flush(!wordOnly || CURRENCY.test(t) || total + current > 10);
    }
  }
  flush(!wordOnly || total + current > 10);
  return amounts;
}

export function parseDays(text) {
  const m = canon(text).match(/(\S+)\s+(?:din|dino|dinon|days?)\b/);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUM[m[1]];
  return n || null;
}

// shortcut: only pairs we have seen misheard (saath -> 7); add pairs as testing finds them.
export const CONFUSABLE = { 7: 60, 17: 70 };

// --- Who and what ---
export const ROLES = {
  // `to` is the spoken form before ko/ka: "doodhwale ko", "doodhwale ka".
  milkman: { name: "Doodhwala", to: "doodhwale", rateType: "daily", match: any("dudh", "doodh", "milk", "milkman") },
  maid: { name: "Kaamwali bai", to: "kaamwali bai", rateType: "monthly", match: any("bai", "kamvali", "kaamwali", "maid", "safai") },
  newspaper: { name: "Akhbaar", to: "akhbaar wale", rateType: "monthly", match: any("akhbar", "akhbaar", "newspaper", "paper") },
  dhobi: { name: "Dhobi", to: "dhobi", rateType: "monthly", match: any("dhobi", "press", "istri") },
  cook: { name: "Khana banane wali", to: "khana banane wali", rateType: "monthly", match: any("cook", "khana banane", "rasoi") },
};

const CATEGORIES = {
  medicine: any("davai", "dawai", "dava", "dawa", "medicine", "chemist", "goli", "tablet"),
  doctor: any("doctor", "daktar", "hospital", "test", "checkup"),
  vegetables: any("sabji", "sabzi", "vegetable", "fruit", "phal"),
  grocery: any("kirana", "ration", "rashan", "grocery", "atta", "aata", "chaval", "dal"),
  electricity: any("bijli", "electricity", "light bill"),
  gas: any("gas", "cylinder", "silinder"),
  phone: any("recharge", "phone", "mobile"),
  travel: any("auto", "rickshaw", "bus", "taxi", "train", "ticket"),
};

// "kamala" (from कमला) and "kamla" compare equal once the written-out schwa is dropped.
export const skeleton = (word) => canon(word).replace(/([b-df-hj-np-tv-z])a(?=[b-df-hj-np-tv-z])/g, "$1");

// aliases: { skeleton("Kamla"): "maid" }, from helper names the user has set.
export function findRole(text, aliases = {}) {
  const c = canon(text);
  const named = c.split(" ").map(skeleton).find((w) => aliases[w]);
  if (named) return aliases[named];
  return Object.keys(ROLES).find((r) => ROLES[r].match.test(c) || hasNative(NATIVE[r], text)) || null;
}

export function findCategory(text) {
  const c = canon(text);
  return Object.keys(CATEGORIES).find((k) => CATEGORIES[k].test(c) || hasNative(CAT_NATIVE[k], text)) || "other";
}

const RX = {
  yes: exact("haan", "han", "ha", "haa", "ji", "theek", "thik", "theek hai", "sahi", "ok", "okay", "yes", "likh do", "kar do", "bilkul", "hanji", "haan ji", "sure", "correct", "save it"),
  no: exact("nahi", "nahin", "na", "no", "galat", "mat", "cancel", "rehne do", "dont", "wrong"),
  undo: any("pichla hatao", "pichhla hatao", "last vala hatao", "undo", "pichli entry", "galat entry", "delete last", "remove last"),
  repeat: any("phir se", "fir se", "dobara bolo", "repeat", "kya bola", "say again"),
  slower: any("dhire", "dheere", "slow"),
  pension: any("pension", "penshan", "pensan"),
  absent: any("chhutti", "chuti", "nahi aaya", "nahi aayi", "nahin aaya", "nahin aayi", "nahi aaye", "absent", "leave", "didnt come", "did not come", "day off", "days off"),
  advance: any("advance", "edvans"),
  daily: any("roj", "roz", "rozana", "daily", "har din", "din ka", "per day", "a day"),
  monthly: any("mahina", "mahine", "mahine ka", "monthly", "salary", "tankha", "tankhvah", "month"),
  pay: any("bhej", "bhejo", "payment kar", "pay kar", "de do", "chuka do", "hisab karke", "send", "pay the", "pay my"),
  paidDone: any("bhej diya", "bhej diye", "ho gaya", "kar diya", "de diya", "payment ho"),
  spent: any("diye", "diya", "die", "dia", "de diye", "kharch", "liya", "li", "lie", "bhara", "bhar diya", "paid", "kharida", "chukaya", "laga", "gave", "spent", "bought"),
  balance: any("kitna bacha", "kitne bache", "balance", "bacha hai", "bache hai", "kitna paisa", "kitne paise", "how much left", "how much is left", "how much money", "remaining"),
  spendQuery: any("kitna gaya", "kitna kharch", "kharcha kitna", "kitna laga", "kitne gaye", "how much did i spend", "how much spent", "how much went"),
  dues: any("kitna bana", "kitna banta", "kitna dena", "kitna hua", "hisab", "hisaab", "baki", "baaki", "dena hai", "owe", "dues", "how much to pay"),
  help: any("madad", "help", "kya kar sakte", "kaise"),
  jeevan: any("jivan praman", "jeevan pramaan", "jivan pramaan", "life certificate", "jivan parman"),
  done: any("jama kar diya", "jama ho gaya", "ho gaya", "kar diya", "de diya", "submit", "jama kiya", "done"),
  family: any("bete ko", "beti ko", "bachon ko", "bachchon ko", "family", "parivar", "ghar valon", "whatsapp", "my son", "my daughter"),
  tell: any("bhej", "bata", "share", "dikha", "send", "tell"),
};
// Rules for Roman/Devanagari text, plus each language's own words (i18n.js) matched in the original script.
export const is = (name, text) => RX[name].test(canon(text)) || hasNative(NATIVE[name] || [], text);

// Rules-first intent detection. Returns null when unsure (then Gemini may try).
export function detectIntent(text, aliases = {}) {
  const role = findRole(text, aliases);
  const amounts = parseAmounts(text);
  const amount = amounts[0] ?? null;
  const t = (n) => is(n, text);

  if (t("undo")) return { intent: "undo" };
  if (t("repeat")) return { intent: "repeat" };
  if (t("slower")) return { intent: "slower" };
  if (t("jeevan")) return { intent: t("done") ? "jeevan_done" : "jeevan_info" };
  if (t("family") && t("tell") && !amount) return { intent: "share" };
  // "Bai ka naam Kamla hai": the word after "naam" is the helper's name.
  const named = role && canon(text).match(/\bnam\s+(?:hai\s+)?([a-z]+)/);
  if (named && !["hai", "ka", "ki", "kya"].includes(named[1])) return { intent: "set_name", role, name: named[1] };
  if (t("pension") && !t("balance")) return { intent: "set_pension", amount };
  if (role && t("advance")) return { intent: "helper_advance", role, amount };
  if (role && t("absent")) return { intent: "helper_absent", role, days: parseDays(text) || 1, yesterday: /\bkal\b/.test(canon(text)) };
  if (role && amount && (t("daily") || t("monthly")) && !t("spent")) {
    return { intent: "set_rate", role, amount, rateType: t("daily") ? "daily" : "monthly" };
  }
  if (role && t("paidDone") && !amount) return { intent: "paid_done", role };
  if (role && t("pay") && !t("spent")) return { intent: "pay_helper", role, amount };
  if (t("balance")) return { intent: "query_balance" };
  if (t("spendQuery")) return { intent: "query_spend", role, category: role ? null : findCategory(text) };
  if (role && t("dues")) return { intent: "query_dues", role };
  if (amount && (t("spent") || role)) return { intent: "log_expense", role, amount, category: role ? "helper" : findCategory(text) };
  if (t("help")) return { intent: "help" };
  return null;
}

// "Kaamwali ko dedh hazaar, sabzi pe sawa sau" -> two expenses. Null unless 2+ parts each have an amount.
export function parseItems(text, aliases = {}) {
  const parts = String(text).replace(/(\d),(?=\d)/g, "$1") // "1,850" is one number
    .split(/[,;।]|\s(?:aur|and|phir|fir|और)\s/i).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const items = parts.map((p) => {
    const amount = parseAmounts(p)[0];
    const other = detectIntent(p, aliases);
    if (!amount || (other && other.intent !== "log_expense")) return null; // advances, days off etc. go one at a time
    const role = findRole(p, aliases);
    return { intent: "log_expense", amount, role, category: role ? "helper" : findCategory(p), text: p };
  });
  return items.length >= 2 && items.every(Boolean) ? items : null;
}

// --- Scam guard: combinations of words, not single words ---
const SCAM = [
  { id: "digital_arrest", level: "stop",
    test: (c) => /\b(arest|giraftar|digital arest)/.test(c) || (AUTH.test(c) && any("video call", "parcel", "drugs", "money laundering", "case darj", "fir").test(c)),
    say: "Ruk jaiye. Police ya CBI kabhi video call par arrest nahi karti, aur paise nahi maangti. Call kaat dijiye aur abhi apne bete ya beti ko phone kijiye." },
  { id: "pin_to_receive", level: "stop",
    test: (c) => /\bpin\b/.test(c) && any("paise milenge", "paisa milega", "lene", "receive", "aayenge", "refund", "cashback").test(c),
    say: "Dhyan dijiye. UPI PIN sirf paise bhejne ke liye lagta hai, paise lene ke liye kabhi nahi. Ye dhokha hai." },
  { id: "otp_share", level: "stop",
    test: (c) => /\b(otp|o t p)\b/.test(c) && any("bata", "share", "maang", "de do", "bhej", "puch").test(c),
    say: "OTP kisi ko mat bataiye, bank wale ko bhi nahi. Bank kabhi OTP nahi maangta." },
  { id: "remote_app", level: "stop",
    test: (c) => any("anydesk", "any desk", "teamviewer", "quick support", "screen share", "screen shair").test(c),
    say: "Koi app download mat kijiye. Agar kar liya hai to internet band kijiye aur bank ko phone kijiye." },
  { id: "kyc", level: "warn",
    test: (c) => any("kyc", "pan update", "account block", "account band", "khata band").test(c),
    say: "Bank SMS link se KYC nahi karata. Kisi link par click mat kijiye. Bank ki branch ya bank ki app se hi check kijiye." },
  { id: "electricity", level: "warn",
    test: (c) => any("bijli", "light").test(c) && any("kat", "cut", "disconnect").test(c) && any("sms", "message", "number", "call", "officer").test(c),
    say: "Bijli company aise SMS ya call se line nahi kaatti. Sirf official app ya bill se check kijiye." },
  { id: "pension_scam", level: "warn",
    // Needs a sign that someone contacted them, so "jeevan pramaan kaise update karein" is a question, not a scam.
    test: (c) => any("pension", "jivan praman", "jeevan pramaan", "life certificate").test(c)
      && any("link pe", "link par", "link bheja", "link aaya", "call aaya", "phone aaya", "sms aaya", "message aaya", "bola", "keh raha", "kaha").test(c),
    say: "Pension office phone karke update nahi karata. Jeevan Pramaan sirf jeevanpramaan.gov.in, bank ya CSC se hota hai." },
  { id: "relative_emergency", level: "warn",
    test: (c) => any("accident", "hospital", "jail", "bail", "thana").test(c) && any("paise bhej", "paise chahiye", "turant", "abhi bhej", "naya number").test(c),
    say: "Pehle us rishtedaar ko unke purane number par khud phone kijiye. Jaldi mein paise mat bhejiye." },
  { id: "investment", level: "warn",
    test: (c) => any("guaranteed", "pakka munafa", "double ho", "trading group", "stock tip", "ipo allotment", "nikalne ke liye fee").test(c),
    say: "Pakka munafa wali koi bhi scheme dhokha hai. Nikalne ke liye fee maangna scam ki pehchaan hai." },
  { id: "mistake_refund", level: "warn",
    test: (c) => any("galti se").test(c) && any("paise", "paisa", "vapas", "wapas").test(c),
    say: "Wapas mat bhejiye. Unse kahiye ki apne bank se reversal karwa lein." },
];
const AUTH = any("police", "cbi", "enforcement", "customs", "crime branch", "rbi", "court", "judge", "trai", "income tax", "officer");
const URGENT = any("abhi", "turant", "jaldi", "varna", "warna", "nahi to", "urgent", "aaj raat");
const SECRET = any("kisi ko mat", "mat batana", "mat batao", "secret", "akele");
const MONEY = any("paise bhej", "transfer", "bhejna", "upi", "account number", "qr scan");

export function scamCheck(text) {
  const c = canon(text);
  const hit = SCAM.find((s) => s.test(c));
  if (hit) return { id: hit.id, level: hit.level, say: hit.say };
  if (AUTH.test(c) && (URGENT.test(c) || SECRET.test(c)) && MONEY.test(c)) {
    return { id: "pressure", level: "stop", say: "Ruk jaiye. Koi sarkari afsar phone par jaldi paise nahi maangta. Call kaatiye aur apne bete ya beti ko phone kijiye." };
  }
  // Other languages: arrest, or police plus an amount, or a request for OTP/PIN.
  const n = (k) => hasNative(NATIVE[k], text);
  if (n("arrest") || (n("police") && /\d/.test(c))) return { id: "digital_arrest", level: "stop", say: SCAM[0].say };
  if (n("otp")) return { id: "otp_share", level: "stop", say: SCAM[2].say };
  if (n("pin")) return { id: "pin_to_receive", level: "stop", say: SCAM[1].say };
  return null;
}
