import { createVoice } from "./voice.js";
import { ui, LANGS } from "./i18n.js";
import { roleName, catName } from "./shared-i18n.js";

const $ = (id) => document.getElementById(id);
const rs = (n) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k != null));
  return e;
};

// Language: remembered on this device only (a convenience; the app works without it).
const stored = (() => { try { return localStorage.getItem("lang"); } catch { return null; } })();
let lang = LANGS.some(([c]) => c === stored) ? stored : "hi";
const T = (id, p) => ui(lang, id, p);
const date = (iso, opts) => new Date(iso).toLocaleDateString(`${lang}-IN`, opts);

const health = await fetch("/api/health").then((r) => r.json()).catch(() => ({ gnaniKeySet: false, message: "" }));
$("status").textContent = health.message || "";
const voice = createVoice({ useGnani: Boolean(health.gnaniKeySet), lang, onStatus: (msg) => ($("status").textContent = msg) });

let listening = false; // the mic is open
let sending = false; // a request is on its way (short); speaking never blocks taps
let stopRequested = null; // ends the current recording when "Bas" or the mic is tapped
let lastSummary = null;

// --- Language ---
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((e) => (e.textContent = T(e.dataset.i18n)));
  document.querySelectorAll("[data-i18n-ph]").forEach((e) => (e.placeholder = T(e.dataset.i18nPh)));
  $("langName").textContent = LANGS.find(([c]) => c === lang)[1];
  $("mic").setAttribute("aria-label", T("navMic"));
  renderSummary(lastSummary);
}

function openPicker() {
  // First-time users may not read Hindi, so the title also says it in English.
  $("pickerTitle").textContent = lang === "en" ? T("langTitle") : `${T("langTitle")} · Choose your language`;
  $("langList").replaceChildren(...LANGS.map(([code, name]) => el("button", {
    type: "button", lang: code, textContent: name, ariaPressed: String(code === lang),
    onclick: () => {
      lang = code;
      try { localStorage.setItem("lang", code); } catch { /* private mode: keep for this visit */ }
      voice.setLang(code);
      $("picker").hidden = true;
      applyLang();
    },
  })));
  $("picker").hidden = false;
  $("langList").querySelector('[aria-pressed="true"]')?.focus();
}

// --- Tabs ---
function showTab(name) {
  $("home").hidden = name !== "home";
  $("hisaab").hidden = name !== "hisaab";
  document.querySelectorAll(".tab").forEach((t) => (t.dataset.tab === name ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current")));
  window.scrollTo(0, 0);
}

// --- Full-screen listening / thinking state ---
function overlay(mode) {
  const o = $("listen");
  o.hidden = !mode;
  o.classList.toggle("on", mode === "listening");
  o.classList.toggle("thinking", mode === "thinking");
  $("listenTitle").textContent = T(mode === "thinking" ? "thinking" : "listening");
  $("listenTip").textContent = T(mode === "thinking" ? "thinkTip" : "listenTip");
  $("stop").hidden = mode !== "listening";
  $("mic").disabled = mode === "thinking";
  if (mode === "listening") $("stop").focus();
}

// --- One reply, shown as a conversation ---
const sentences = (t) => t.split(/(?<=[.?!।])\s+/).filter(Boolean);

function botBody(r) {
  const c = r.card || {};
  const parts = [];
  const big = (n) => el("div", { className: "num", textContent: rs(n) });
  const say = (t, q) => el("div", { className: `say${q ? " q" : ""}`, textContent: t });

  if (c.type === "confirm" || c.type === "batch") {
    const all = sentences(r.say);
    const question = all.pop();
    parts.push(say(question, true), big(c.amount));
    if (c.type === "batch") parts.push(el("ul", {}, ...c.items.map((i) => el("li", {}, el("span", { textContent: i.text.replace(/[.।]$/, "") })))));
    else {
      parts.push(el("div", { className: "what", textContent: c.text.replace(/[.।]$/, "") }));
      all.filter((s) => s !== c.text).forEach((s) => parts.push(el("div", { className: "what", textContent: s }))); // large-amount warnings
    }
  } else if (c.type === "choice") {
    parts.push(el("div", { className: "num", textContent: r.say }));
  } else if (c.type === "dues") {
    parts.push(say(sentences(r.say)[0]), big(c.due));
    const lines = [`${c.rateType === "daily" ? T("dDaily", { d: c.days, r: rs(c.rate) }) : `${T("tankhwah")} ${rs(c.rate)}`} = ${rs(c.gross)}`];
    if (c.absent) lines.push(T("chhutti", { n: c.absent }));
    if (c.advance) lines.push(`${T("advance")}: −${rs(c.advance)}`);
    if (c.paid) lines.push(`${T("paidBefore")}: −${rs(c.paid)}`);
    parts.push(el("ul", {}, ...lines.map((t) => el("li", { textContent: t }))));
  } else if (c.type === "pay") {
    // QR from another phone and the typed UPI ID always work; the app link often doesn't (NPCI P2P rules).
    const copyRow = (value) => {
      const b = el("button", { type: "button", textContent: T("copy"), ariaLabel: `${T("copy")} ${value}` });
      b.onclick = async () => { try { await navigator.clipboard.writeText(value); b.textContent = T("copied"); } catch { /* clipboard blocked: the value is on screen */ } };
      return el("div", { className: "copyrow" }, el("b", { textContent: value }), b);
    };
    parts.push(say(rs(c.amount) + " · " + c.name, true),
      el("div", { className: "what", textContent: T("scanOther") }),
      el("img", { src: c.qr, alt: `UPI QR, ${c.name}, ${rs(c.amount)}`, width: 220, height: 220 }),
      copyRow(c.upiId), c.upiPhone ? copyRow(c.upiPhone) : null,
      c.bankName ? el("div", { className: "note", textContent: T("nameCheck", { bank: c.bankName }) }) : null,
      c.overLimit ? el("div", { className: "note warn", textContent: T("overLimit") }) : null,
      el("a", { href: c.link, className: "applink", textContent: T("openUpiMaybe") }));
  } else if (c.type === "share") {
    parts.push(say(r.say), el("pre", { textContent: c.text }),
      el("a", { href: c.link, target: "_blank", rel: "noopener", className: "btn wa", textContent: T("waSend") }));
  } else if (c.type === "warning") {
    parts.push(say(r.say),
      c.family ? el("a", { href: `tel:+91${c.family.phone}`, className: "btn yes", textContent: T("callFamily", { name: c.family.name || c.family.phone }) }) : null,
      el("a", { href: "tel:1930", className: "btn call", textContent: T("call1930") }));
  } else if (c.type === "saved" || c.type === "balance" || c.type === "amount") {
    parts.push(say(`${c.type === "saved" ? "✓ " : ""}${r.say}`), c.amount != null ? big(c.amount) : null);
  } else {
    parts.push(say(r.say));
  }
  return parts.filter(Boolean);
}

function renderTurn(r, shown, engine) {
  $("hello").hidden = true;
  $("convo").hidden = false;
  $("me").replaceChildren(el("span", { className: "by", textContent: `${T("you")}${engine === "gnani" ? " · Gnani" : engine === "browser" ? " · Browser" : ""}` }), shown);
  $("bot").className = `bot${r.state === "warning" ? " warning" : ""}`;
  $("bot").replaceChildren(...botBody(r));

  // One decision per screen: hide the dashboard while a question is open.
  const focus = ["confirm", "clarify", "warning"].includes(r.state) || ["pay", "share"].includes(r.card?.type);
  $("dash").hidden = focus;

  const box = $("actions");
  box.replaceChildren();
  // Buttons send fixed words the server understands in every language ("haan", "nahi", "60").
  const add = (label, say, cls) => box.append(el("button", { type: "button", className: `btn ${cls}`, textContent: label, onclick: () => send(say, undefined, label) }));
  if (r.card?.type === "choice") r.card.options.forEach((n, i) => add(rs(n), String(n), i === 1 ? "yes" : "no"));
  else if (r.state === "confirm" || r.card?.type === "pay") { add(T("yes"), "haan", "yes"); add(T("no"), "nahi", "no"); }
  if (r.card?.type === "pay") add(T("cashPaid"), "cash", "no wide");
  if (r.state === "confirm" && r.card?.type === "confirm") box.append(el("p", { className: "hint", textContent: T("hint") }));
  if (r.say) box.append(el("button", { type: "button", className: "again", textContent: T("again"), onclick: () => send("phir se bolo", undefined, T("again")) }));
}

// --- Dashboard + Hisaab ---
const helperLabel = (s, role) => {
  const h = s.helpers.find((x) => x.role === role);
  return h?.nickname ? `${h.nickname} (${roleName(lang, role)})` : roleName(lang, role);
};

function renderSummary(s) {
  if (!s) return;
  lastSummary = s;
  $("bal").textContent = s.balance == null ? "—" : rs(s.balance);
  $("balSub").textContent = s.balance == null ? T("balEmpty") : T("balSub", { amt: rs(s.safePerDay), date: date(s.nextPension, { day: "numeric", month: "short" }) });
  const jp = s.jeevanPramaan;
  $("jpTile").hidden = !jp?.show;
  if (jp?.show) $("jpWhen").textContent = jp.daysLeft === 0 ? T("jpToday") : jp.daysLeft === 1 ? T("jpTomorrow") : T("jpDays", { n: jp.daysLeft });
  $("owedTile").classList.toggle("wide", !jp?.show);
  $("owed").textContent = rs(s.owed);
  const owing = s.dues.filter((d) => d.due > 0).length; // people still owed, not everyone with a rate
  $("owedSub").textContent = owing ? T("owedSub", { n: owing }) : T("owedSub0");

  $("hMonth").textContent = s.pension != null ? T("hMonth", { month: date(Date.now(), { month: "long" }), amt: rs(s.pension) }) : date(Date.now(), { month: "long" });
  $("hBal").textContent = s.balance == null ? "—" : rs(s.balance);
  $("hSub").textContent = s.balance == null ? T("hSubEmpty") : T("hSub", { amt: rs(s.spent) });
  $("spentBar").style.width = s.pension ? `${Math.min(100, Math.round((s.spent / s.pension) * 100))}%` : "0";
  $("dues").replaceChildren(...(s.dues.length
    ? s.dues.map((d) => el("button", { type: "button", className: "h", onclick: () => send(`${roleName("hn", d.role)} ka kitna bana?`, undefined, helperLabel(s, d.role)) },
      el("div", { style: "text-align:left" }, el("div", { className: "n", textContent: helperLabel(s, d.role) }),
        el("div", { className: "w", textContent: d.rateType === "daily"
          ? `${T("dDaily", { d: d.days - d.absent, r: rs(d.rate) })}${d.absent ? ` · ${T("dOff", { n: d.absent })}` : ""}`
          : `${T("dMonthly", { r: rs(d.rate) })}${d.absent ? ` · ${T("dOff", { n: d.absent })}` : ""}` })),
      el("div", { className: "num", textContent: rs(d.due) })))
    : [el("p", { className: "note", textContent: T("noDues") })]));
  $("recent").replaceChildren(...(s.recent.length
    ? s.recent.map((e) => el("li", {}, el("span", { textContent: `${date(e.ts, { day: "numeric", month: "short" })} · ${e.text || catName(lang, e.category)}` }), el("b", { textContent: rs(e.amount) })))
    : [el("li", { textContent: T("noRecent") })]));
  if (!$("helperSetup").open) renderHelpers(s.helpers, s.family);
}

function renderHelpers(helpers, family = {}) {
  const fName = el("input", { value: family.name || "", placeholder: T("familyNamePh"), ariaLabel: T("familyNamePh") });
  const fPhone = el("input", { type: "tel", inputMode: "numeric", value: family.phone || "", placeholder: T("familyPhonePh"), ariaLabel: T("familyPhonePh") });
  const fSave = el("button", { type: "button", textContent: T("save") });
  fSave.onclick = async () => {
    const r = await fetch("/api/family", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: fName.value.trim(), phone: fPhone.value.trim() }) });
    const data = await r.json();
    $("status").textContent = r.ok ? `${T("familyH")}: ✓` : data.error;
    if (r.ok) renderSummary(data);
  };
  const familyBox = el("div", { className: "helper" }, el("div", { className: "name", textContent: T("familyH") }), fName, fPhone, fSave);
  $("helpers").replaceChildren(familyBox, ...helpers.map((h) => {
    const name = roleName(lang, h.role);
    const type0 = h.rateType || (h.role === "milkman" ? "daily" : "monthly");
    const rate = el("input", { type: "number", min: 1, inputMode: "numeric", value: h.rate ?? "", placeholder: T("ratePh"), ariaLabel: `${name} ${T("ratePh")}` });
    const type = el("select", { ariaLabel: `${name} ${T("roz")} / ${T("mahina")}` },
      el("option", { value: "daily", textContent: T("roz"), selected: type0 === "daily" }),
      el("option", { value: "monthly", textContent: T("mahina"), selected: type0 === "monthly" }));
    const nick = el("input", { className: "full", value: h.nickname || "", placeholder: T("namePh"), ariaLabel: `${name} ${T("namePh")}` });
    const upi = el("input", { className: "full", value: h.upiId, placeholder: T("upiPh"), ariaLabel: `${name} UPI ID` });
    const phone = el("input", { className: "full", type: "tel", inputMode: "numeric", value: h.upiPhone || "", placeholder: T("phonePh"), ariaLabel: `${name} ${T("phonePh")}` });
    const bank = el("input", { className: "full", value: h.bankName || "", placeholder: T("bankPh"), ariaLabel: `${name} ${T("bankPh")}` });
    const save = el("button", { type: "button", textContent: T("save") });
    save.onclick = async () => {
      const r = await fetch(`/api/helpers/${h.role}`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rate: rate.value, rateType: type.value, upiId: upi.value.trim(), nickname: nick.value.trim(),
          upiPhone: phone.value.trim(), bankName: bank.value.trim() }) });
      const data = await r.json();
      $("status").textContent = r.ok ? `${name}: ✓` : data.error;
      if (r.ok) renderSummary(data);
    };
    return el("div", { className: "helper" }, el("div", { className: "name", textContent: name }), rate, type, nick, upi, phone, bank, save);
  }));
}

// --- Sending a turn ---
// text: what the server reads; shown: what the user sees in their bubble (their language).
async function send(text, engine, shown = text) {
  if ((listening && !engine) || sending) return;
  sending = true;
  voice.stopSpeaking(); // tapping "Haan" mid-sentence should just work
  showTab("home");
  let r;
  try {
    r = await fetch("/api/turn", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang }) }).then((x) => x.json());
  } catch {
    r = { say: T("error") };
  } finally {
    sending = false;
    overlay(null);
  }
  // Show first, then speak: the screen updates ~1 s before the voice starts.
  renderTurn(r, shown, engine);
  renderSummary(r.summary);
  if (r.speak) voice.speak(r.speak, { slow: r.slow });
}

async function listen() {
  if (stopRequested) return stopRequested();
  if (listening || sending) return;
  listening = true;
  voice.stopSpeaking();
  try {
    const { transcript, engine } = await voice.listen({
      onListening: () => overlay("listening"),
      waitForStop: (recorder) => new Promise((resolve) => { stopRequested = resolve; recorder.onAutoStop = resolve; }),
      registerStop: (stop) => (stopRequested = stop),
    });
    stopRequested = null;
    overlay("thinking");
    if (transcript) await send(transcript, engine);
    else { overlay(null); renderTurn({ say: T("noHear") }, "…"); }
  } catch (err) {
    overlay(null);
    renderTurn({ say: err.message }, "…");
  } finally {
    stopRequested = null;
    listening = false;
    overlay(null);
  }
}

// --- Wiring ---
$("mic").addEventListener("click", listen);
$("stop").addEventListener("click", () => stopRequested?.());
$("langBtn").addEventListener("click", openPicker);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (stopRequested) stopRequested();
  else if (!$("picker").hidden) $("picker").hidden = true;
});
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-say]");
  if (b) send(b.dataset.say, undefined, b.dataset.label ? T(b.dataset.label) : b.dataset.say);
});
$("jpDone").addEventListener("click", (e) => { e.stopPropagation(); send("Jeevan Pramaan jama kar diya", undefined, T("jpDone")); });
$("jpTile").addEventListener("click", () => send("Jeevan Pramaan kaise karein", undefined, T("jpK")));
$("typeToggle").addEventListener("click", () => { $("typeForm").hidden = false; $("typeToggle").hidden = true; $("typeInput").focus(); });
$("typeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("typeInput").value.trim();
  if (text) { $("typeInput").value = ""; send(text); }
});

lastSummary = await fetch("/api/summary").then((r) => r.json()).catch(() => null);
applyLang();
if (!stored) openPicker(); // first visit: choose a language before anything else
