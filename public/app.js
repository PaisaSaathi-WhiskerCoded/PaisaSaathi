import { createVoice } from "./voice.js";

const $ = (id) => document.getElementById(id);
const rs = (n) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

const health = await fetch("/api/health").then((r) => r.json()).catch(() => ({ gnaniKeySet: false, message: "" }));
$("status").textContent = health.message || "";

const voice = createVoice({ useGnani: Boolean(health.gnaniKeySet), onStatus: (msg) => ($("status").textContent = msg) });

let busy = false;
let stopRequested = null; // resolves the current Gnani recording when the user taps again

function setState(state) {
  const mic = $("mic");
  mic.classList.toggle("listening", state === "listening");
  mic.disabled = state === "thinking";
  $("micLabel").textContent = { idle: "Boliye", listening: "Rukiye", thinking: "…" }[state];
  $("hint").textContent = {
    idle: "Dabaiye aur boliye (tap and speak)",
    listening: "Sun raha hoon… khatam ho to dobara dabaiye (tap again when done)",
    thinking: "Soch raha hoon… (thinking)",
  }[state];
}

function renderCard(card) {
  const body = $("cardBody");
  body.replaceChildren();
  if (!card) return;
  if (card.amount != null && card.type !== "warning") body.append(el("div", { className: "big", textContent: rs(card.amount) }));
  if (card.type === "dues") {
    const lines = [`${card.rateType === "daily" ? `${card.days} din × ${rs(card.rate)}` : `Tankhwah ${rs(card.rate)}`} = ${rs(card.gross)}`];
    if (card.absent) lines.push(`Chhutti: ${card.absent} din`);
    if (card.advance) lines.push(`Advance: −${rs(card.advance)}`);
    if (card.paid) lines.push(`Pehle diye: −${rs(card.paid)}`);
    body.append(el("ul", {}, ...lines.map((t) => el("li", { textContent: t }))));
  }
  if (card.type === "balance") body.append(el("div", { textContent: `Roz kharch kar sakte hain: ${rs(card.perDay)}` }));
  if (card.type === "batch") body.append(el("ul", {}, ...card.items.map((i) => el("li", { textContent: i.text }))));
  if (card.type === "share") {
    body.append(
      el("pre", { className: "share", textContent: card.text }),
      el("div", { className: "actions" }, el("a", { href: card.link, target: "_blank", rel: "noopener", className: "btn primary", textContent: "WhatsApp par bhejiye" })),
    );
  }
  if (card.type === "pay") {
    body.append(
      el("img", { src: card.qr, alt: `UPI QR code: ${card.name}, ${rs(card.amount)}`, width: 240, height: 240 }),
      el("div", { textContent: `${card.name} · ${card.upiId}` }),
      el("div", { className: "actions" }, el("a", { href: card.link, className: "btn primary", textContent: "UPI app kholiye" })),
    );
  }
}

function renderActions(r) {
  const box = $("actions");
  box.replaceChildren();
  const add = (label, text, primary) => box.append(el("button", { type: "button", className: primary ? "primary" : "", textContent: label, onclick: () => send(text) }));
  if (r.card?.type === "choice") r.card.options.forEach((n, i) => add(rs(n), String(n), i === 1));
  else if (r.state === "confirm" || r.card?.type === "pay") { add("Haan ✓", "haan", true); add("Nahi ✗", "nahi"); }
  if (r.say) add("🔁 Phir se", "phir se bolo");
}

function renderSummary(s) {
  if (!s) return;
  $("sPension").textContent = rs(s.pension);
  $("sBalance").textContent = rs(s.balance);
  $("sPerDay").textContent = rs(s.safePerDay);
  const j = s.jeevanPramaan;
  $("jeevan").hidden = !j?.show;
  if (j?.show) $("jeevanText").textContent = j.daysLeft === 0
    ? "Aaj Jeevan Pramaan ka aakhri din hai. Jama nahi kiya to pension ruk sakti hai."
    : `Jeevan Pramaan ${j.daysLeft} din mein (30 Nov tak) jama karna hai, warna pension ruk sakti hai.`;
  $("dues").replaceChildren(...(s.dues.length
    ? s.dues.map((d) => el("li", {}, el("span", { textContent: d.name }), el("b", { textContent: rs(d.due) })))
    : [el("li", { textContent: 'Boliye: "Doodhwale ko 60 roz dete hain"' })]));
  $("recent").replaceChildren(...(s.recent.length
    ? s.recent.map((e) => el("li", {}, el("span", { textContent: `${new Date(e.ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${e.text || e.category}` }), el("b", { textContent: rs(e.amount) })))
    : [el("li", { textContent: "Abhi koi kharcha nahi" })]));
  if (!$("helperSetup").open) renderHelpers(s.helpers);
}

function renderHelpers(helpers) {
  $("helpers").replaceChildren(...helpers.map((h) => {
    const rate = el("input", { type: "number", min: 1, value: h.rate ?? "", placeholder: "Rate ₹", ariaLabel: `${h.name} rate` });
    const type = el("select", { ariaLabel: `${h.name} rate type` },
      el("option", { value: "daily", textContent: "roz", selected: (h.rateType || (h.role === "milkman" ? "daily" : "monthly")) === "daily" }),
      el("option", { value: "monthly", textContent: "mahina", selected: (h.rateType || (h.role === "milkman" ? "daily" : "monthly")) === "monthly" }));
    const nick = el("input", { className: "upi", value: h.nickname || "", placeholder: "Naam (jaise Kamla)", ariaLabel: `${h.name} naam` });
    const upi = el("input", { className: "upi", value: h.upiId, placeholder: "UPI ID (naam@okaxis)", ariaLabel: `${h.name} UPI ID` });
    const save = el("button", { type: "button", textContent: "Save" });
    save.onclick = async () => {
      const r = await fetch(`/api/helpers/${h.role}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rate: rate.value, rateType: type.value, upiId: upi.value.trim(), nickname: nick.value.trim() }) });
      const data = await r.json();
      $("status").textContent = r.ok ? `${h.name}: saved` : data.error;
      if (r.ok) renderSummary(data);
    };
    return el("div", { className: "helper" }, el("div", { className: "name", textContent: h.name }), rate, type, nick, upi, save);
  }));
}

async function send(text, engine) {
  if (busy && !engine) return; // typed/tapped input waits while the mic is in use
  const own = !engine;
  if (own) busy = true;
  $("transcript").textContent = text;
  $("engine").textContent = engine === "gnani" ? "Gnani" : engine === "browser" ? "Browser" : "Typed";
  setState("thinking");
  try {
    const r = await fetch("/api/turn", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).then((x) => x.json());
    // Show first, then speak: the screen updates ~1 s before the voice starts.
    $("replyText").textContent = r.say || r.error;
    $("reply").classList.toggle("warning", r.state === "warning");
    renderCard(r.card);
    renderActions(r);
    renderSummary(r.summary);
    if (r.speak) await voice.speak(r.speak, { slow: r.slow });
  } catch (err) {
    $("replyText").textContent = "Kuch gadbad hui, phir se boliye.";
  } finally {
    if (own) busy = false;
    setState("idle");
  }
}

$("mic").addEventListener("click", async () => {
  if (stopRequested) return stopRequested();
  if (busy) return;
  busy = true;
  try {
    const { transcript, engine } = await voice.listen({
      onListening: () => setState("listening"),
      waitForStop: (recorder) => new Promise((resolve) => { stopRequested = resolve; recorder.onAutoStop = resolve; }),
    });
    stopRequested = null;
    if (transcript) await send(transcript, engine);
    else $("replyText").textContent = "Kuch sunai nahi diya. Phir se boliye.";
  } catch (err) {
    $("replyText").textContent = err.message;
  } finally {
    stopRequested = null;
    busy = false;
    setState("idle");
  }
});

$("typeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("typeInput").value.trim();
  if (text) { $("typeInput").value = ""; send(text); }
});

$("jeevanDone").addEventListener("click", () => send("Jeevan Pramaan jama kar diya"));
$("jeevanHow").addEventListener("click", () => send("Jeevan Pramaan kaise karein"));
$("shareBtn").addEventListener("click", () => send("Bete ko hisaab bhej do"));

renderSummary(await fetch("/api/summary").then((r) => r.json()).catch(() => null));
setState("idle");
