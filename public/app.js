import { createVoice } from "./voice.js";

const $ = (id) => document.getElementById(id);
const rs = (n) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k != null));
  return e;
};

const health = await fetch("/api/health").then((r) => r.json()).catch(() => ({ gnaniKeySet: false, message: "" }));
$("status").textContent = health.message || "";
const voice = createVoice({ useGnani: Boolean(health.gnaniKeySet), onStatus: (msg) => ($("status").textContent = msg) });

let listening = false; // the mic is open
let sending = false; // a request is on its way (short); speaking never blocks taps
let stopRequested = null; // ends the current recording when "Bas" or the mic is tapped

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
  $("listenTitle").textContent = mode === "thinking" ? "Soch raha hoon…" : "Sun raha hoon…";
  $("listenTip").textContent = mode === "thinking" ? "Ek second…" : 'Aaram se boliye. Khatam ho to "Bas" dabaiye.';
  $("stop").hidden = mode !== "listening";
  $("mic").disabled = mode === "thinking";
  if (mode === "listening") $("stop").focus();
}

// --- One reply, shown as a conversation ---
const sentences = (t) => t.split(/(?<=[.?!])\s+/).filter(Boolean);

function botBody(r) {
  const c = r.card || {};
  const parts = [];
  const big = (n) => el("div", { className: "num", textContent: rs(n) });
  const say = (t, q) => el("div", { className: `say${q ? " q" : ""}`, textContent: t });

  if (c.type === "confirm" || c.type === "batch") {
    const all = sentences(r.say);
    const question = all.pop();
    const extra = all.filter((s) => !c.text || !c.text.startsWith(s.replace(/\.$/, ""))).filter((s) => !/^₹|^Kul/.test(s));
    parts.push(say(question, true), big(c.amount));
    if (c.type === "batch") parts.push(el("ul", {}, ...c.items.map((i) => el("li", {}, el("span", { textContent: i.text.replace(/\.$/, "") })))));
    else parts.push(el("div", { className: "what", textContent: c.text.replace(/\.$/, "").replace(/^₹[\d,]+\s*/, "") }));
    extra.forEach((s) => parts.push(el("div", { className: "what", textContent: s })));
  } else if (c.type === "choice") {
    parts.push(el("div", { className: "num", textContent: r.say }));
  } else if (c.type === "dues") {
    parts.push(say(sentences(r.say)[0]), big(c.due));
    const lines = [`${c.rateType === "daily" ? `${c.days} din × ${rs(c.rate)}` : `Tankhwah ${rs(c.rate)}`} = ${rs(c.gross)}`];
    if (c.absent) lines.push(`Chhutti: ${c.absent} din`);
    if (c.advance) lines.push(`Advance: −${rs(c.advance)}`);
    if (c.paid) lines.push(`Pehle diye: −${rs(c.paid)}`);
    parts.push(el("ul", {}, ...lines.map((t) => el("li", { textContent: t }))));
  } else if (c.type === "pay") {
    parts.push(say(rs(c.amount) + " · " + c.name, true),
      el("img", { src: c.qr, alt: `UPI QR code, ${c.name}, ${rs(c.amount)}`, width: 220, height: 220 }),
      el("div", { className: "what", textContent: c.upiId }),
      el("a", { href: c.link, className: "btn yes", textContent: "UPI app kholiye" }),
      say(r.say));
  } else if (c.type === "share") {
    parts.push(say(r.say), el("pre", { textContent: c.text }),
      el("a", { href: c.link, target: "_blank", rel: "noopener", className: "btn wa", textContent: "WhatsApp par bhejiye" }));
  } else if (c.type === "warning") {
    parts.push(say(r.say), el("a", { href: "tel:1930", className: "btn call", textContent: "📞 1930 par call karein" }));
  } else if (c.type === "saved" || c.type === "balance" || c.type === "amount") {
    parts.push(say(`${c.type === "saved" ? "✓ " : ""}${r.say}`), c.amount != null ? big(c.amount) : null);
  } else {
    parts.push(say(r.say));
  }
  return parts.filter(Boolean);
}

function renderTurn(r, text, engine) {
  $("hello").hidden = true;
  $("convo").hidden = false;
  $("me").replaceChildren(el("span", { className: "by", textContent: `Aapne kaha${engine === "gnani" ? " · Gnani" : engine === "browser" ? " · Browser" : ""}` }), text);
  $("bot").className = `bot${r.state === "warning" ? " warning" : ""}`;
  $("bot").replaceChildren(...botBody(r));

  // One decision per screen: hide the dashboard while a question is open.
  const focus = ["confirm", "clarify", "warning"].includes(r.state) || ["pay", "share"].includes(r.card?.type);
  $("dash").hidden = focus;

  const box = $("actions");
  box.className = "actions";
  box.replaceChildren();
  const add = (label, say, cls) => box.append(el("button", { type: "button", className: `btn ${cls}`, textContent: label, onclick: () => send(say) }));
  if (r.card?.type === "choice") r.card.options.forEach((n, i) => add(rs(n), String(n), i === 1 ? "yes" : "no"));
  else if (r.state === "confirm" || r.card?.type === "pay") { add("✓ Haan", "haan", "yes"); add("✕ Nahi", "nahi", "no"); }
  if (r.state === "confirm" && r.card?.type === "confirm") box.append(el("p", { className: "hint", textContent: 'Galat hai? Boliye "nahi, sattar"' }));
  if (r.say) box.append(el("button", { type: "button", className: "again", textContent: "🔁 Phir se suniye", onclick: () => send("phir se bolo") }));
}

// --- Dashboard + Hisaab ---
function renderSummary(s) {
  if (!s) return;
  $("bal").textContent = s.balance == null ? "—" : rs(s.balance);
  $("balSub").textContent = s.balance == null ? 'Boliye: "Pension aayi 28 hazaar"' : `Roz ${rs(s.safePerDay)} tak · agli pension ${new Date(s.nextPension).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
  const jp = s.jeevanPramaan;
  $("jpTile").hidden = !jp?.show;
  if (jp?.show) $("jpWhen").textContent = jp.daysLeft === 0 ? "Aaj" : jp.daysLeft === 1 ? "Kal" : `${jp.daysLeft} din`;
  $("owedTile").classList.toggle("wide", !jp?.show);
  $("owed").textContent = rs(s.owed);
  $("owedSub").textContent = s.dues.length ? `${s.dues.length} log · hisaab dekhein` : "Hisaab dekhein";

  $("hMonth").textContent = `${new Date().toLocaleDateString("en-IN", { month: "long" })}${s.pension != null ? ` · ${rs(s.pension)} pension` : ""}`;
  $("hBal").textContent = s.balance == null ? "—" : rs(s.balance);
  $("hSub").textContent = s.balance == null ? 'Pehle boliye: "Pension aayi 28 hazaar"' : `bacha hai · ${rs(s.spent)} kharch hua`;
  $("spentBar").style.width = s.pension ? `${Math.min(100, Math.round((s.spent / s.pension) * 100))}%` : "0";
  $("dues").replaceChildren(...(s.dues.length
    ? s.dues.map((d) => el("button", { type: "button", className: "h", onclick: () => send(`${d.name.split(" (")[0]} ka kitna bana?`) },
      el("div", { style: "text-align:left" }, el("div", { className: "n", textContent: d.name }),
        el("div", { className: "w", textContent: d.rateType === "daily" ? `${d.days - d.absent} din × ${rs(d.rate)}${d.absent ? ` · ${d.absent} chhutti` : ""}` : `${rs(d.rate)} mahina${d.absent ? ` · ${d.absent} din chhutti` : ""}` })),
      el("div", { className: "num", textContent: rs(d.due) })))
    : [el("p", { className: "note", textContent: 'Boliye: "Doodhwale ko 60 roz dete hain"' })]));
  $("recent").replaceChildren(...(s.recent.length
    ? s.recent.map((e) => el("li", {}, el("span", { textContent: `${new Date(e.ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${e.text || e.category}` }), el("b", { textContent: rs(e.amount) })))
    : [el("li", { textContent: "Abhi koi kharcha nahi" })]));
  if (!$("helperSetup").open) renderHelpers(s.helpers);
}

function renderHelpers(helpers) {
  $("helpers").replaceChildren(...helpers.map((h) => {
    const type0 = h.rateType || (h.role === "milkman" ? "daily" : "monthly");
    const rate = el("input", { type: "number", min: 1, inputMode: "numeric", value: h.rate ?? "", placeholder: "Rate ₹", ariaLabel: `${h.name} rate` });
    const type = el("select", { ariaLabel: `${h.name} roz ya mahina` },
      el("option", { value: "daily", textContent: "roz", selected: type0 === "daily" }),
      el("option", { value: "monthly", textContent: "mahina", selected: type0 === "monthly" }));
    const nick = el("input", { className: "full", value: h.nickname || "", placeholder: "Naam (jaise Kamla)", ariaLabel: `${h.name} naam` });
    const upi = el("input", { className: "full", value: h.upiId, placeholder: "UPI ID (naam@okaxis)", ariaLabel: `${h.name} UPI ID` });
    const save = el("button", { type: "button", textContent: "Save" });
    save.onclick = async () => {
      const r = await fetch(`/api/helpers/${h.role}`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rate: rate.value, rateType: type.value, upiId: upi.value.trim(), nickname: nick.value.trim() }) });
      const data = await r.json();
      $("status").textContent = r.ok ? `${h.name}: saved` : data.error;
      if (r.ok) renderSummary(data);
    };
    return el("div", { className: "helper" }, el("div", { className: "name", textContent: h.name }), rate, type, nick, upi, save);
  }));
}

// --- Sending a turn ---
async function send(text, engine) {
  if ((listening && !engine) || sending) return;
  sending = true;
  voice.stopSpeaking(); // tapping "Haan" mid-sentence should just work
  showTab("home");
  let r;
  try {
    r = await fetch("/api/turn", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).then((x) => x.json());
  } catch {
    r = { say: "Kuch gadbad hui, phir se boliye." };
  } finally {
    sending = false;
    overlay(null);
  }
  // Show first, then speak: the screen updates ~1 s before the voice starts.
  renderTurn(r, text, engine);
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
    else { overlay(null); renderTurn({ say: "Kuch sunai nahi diya. Phir se boliye." }, "…"); }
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
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && stopRequested) stopRequested(); });
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-say]");
  if (b) send(b.dataset.say);
});
$("jpDone").addEventListener("click", (e) => { e.stopPropagation(); send("Jeevan Pramaan jama kar diya"); });
$("jpTile").addEventListener("click", () => send("Jeevan Pramaan kaise karein"));
$("typeToggle").addEventListener("click", () => { $("typeForm").hidden = false; $("typeToggle").hidden = true; $("typeInput").focus(); });
$("typeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("typeInput").value.trim();
  if (text) { $("typeInput").value = ""; send(text); }
});

renderSummary(await fetch("/api/summary").then((r) => r.json()).catch(() => null));
