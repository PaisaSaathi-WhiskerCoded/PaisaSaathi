// WhatsApp simulator: plays the part of WhatsApp for the PaisaSaathi chat channel (prototype).
const $ = (id) => document.getElementById(id);
const chat = $("chat");
const from = () => $("from").value.trim();

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(Boolean));
  return n;
}
const scroll = () => { chat.scrollTop = chat.scrollHeight; };

function bubble(side, ...kids) {
  const b = el("div", { className: `msg ${side}` }, ...kids);
  chat.append(b);
  scroll();
  return b;
}

let busy = false;
function typing(on) {
  $("typing")?.remove();
  if (on) chat.append(el("div", { id: "typing", className: "typing", textContent: "PaisaSaathi is typing…" }));
  scroll();
}

// Reply buttons and the language list send their id, like a WhatsApp button tap reaches the webhook.
function buttons(list, cls = "") {
  const box = el("div", { className: `btns ${cls}` });
  for (const b of list) {
    box.append(el("button", {
      type: "button",
      textContent: b.title,
      onclick: () => {
        box.querySelectorAll("button").forEach((x) => { x.disabled = true; });
        send({ button: b.id }, b.title);
      },
    }));
  }
  return box;
}

function show(messages) {
  let firstAudio = true;
  for (const m of messages) {
    if (m.type === "text") {
      bubble(`in${m.text.startsWith("🛑") ? " warn" : ""}`, m.text);
    } else if (m.type === "buttons") {
      bubble("in", el("div", { textContent: m.text }), buttons(m.buttons));
    } else if (m.type === "list") {
      bubble("in", el("div", { textContent: m.text }), buttons(m.rows, "list"));
    } else if (m.type === "image") {
      const img = el("img", { src: m.url, alt: m.caption || "Image" });
      img.onload = scroll;
      bubble("in", img, m.caption ? el("div", { className: "caption", textContent: m.caption }) : null);
    } else if (m.type === "audio") {
      const a = el("audio", { controls: true, src: m.url });
      bubble("in", a);
      if (firstAudio && $("autoplay").checked) a.play().catch(() => {});
      firstAudio = false;
    }
  }
}

async function post(url, body, headers = { "Content-Type": "application/json" }) {
  const r = await fetch(url, { method: "POST", headers, body });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}

async function send(payload, shown) {
  if (busy) return;
  busy = true;
  if (shown) bubble("out", shown);
  typing(true);
  try {
    const data = await post("/api/wa/message", JSON.stringify({ from: from(), ...payload }));
    typing(false);
    show(data.messages);
  } catch (err) {
    typing(false);
    bubble("in", `⚠️ ${err.message}`);
  } finally {
    busy = false;
  }
}

$("composer").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("text").value.trim();
  if (!text) return;
  $("text").value = "";
  send({ text }, text);
});

// Voice notes: tap to record, tap again to send (as WhatsApp's lock-to-record).
let rec = null;
$("mic").addEventListener("click", async () => {
  if (rec) { rec.stop(); return; }
  if (busy) return;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    bubble("in", "⚠️ Microphone blocked. Allow it for this site, or type instead.");
    return;
  }
  const type = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
  const chunks = [];
  rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    $("mic").classList.remove("rec");
    $("mic").textContent = "🎙️";
    rec = null;
    const blob = new Blob(chunks, { type: type || "audio/webm" });
    if (blob.size < 500) return;
    bubble("out", el("audio", { controls: true, src: URL.createObjectURL(blob) }));
    busy = true;
    typing(true);
    try {
      const data = await post(`/api/wa/voice?from=${encodeURIComponent(from())}`, blob, { "Content-Type": blob.type.split(";")[0] });
      typing(false);
      show(data.messages);
    } catch (err) {
      typing(false);
      bubble("in", `⚠️ ${err.message}`);
    } finally {
      busy = false;
    }
  };
  rec.start();
  $("mic").classList.add("rec");
  $("mic").textContent = "■";
});

$("setup").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("toast").textContent = "";
  try {
    await post("/api/wa/setup", JSON.stringify({
      from: from(),
      helper: { role: $("role").value, nickname: $("nick").value.trim(), rate: $("rate").value, rateType: $("rateType").value,
        upiId: $("upi").value.trim(), upiPhone: $("upiPhone").value.trim(), bankName: $("bank").value.trim() },
      family: { name: $("famName").value.trim(), phone: $("famPhone").value.trim() },
    }));
    $("toast").textContent = "✓ Saved for this number";
  } catch (err) {
    $("toast").textContent = `⚠️ ${err.message}`;
  }
});

$("reset").addEventListener("click", async () => {
  try {
    await post("/api/wa/reset", JSON.stringify({ from: from() }));
    chat.replaceChildren();
    $("toast").textContent = "";
  } catch (err) {
    bubble("in", `⚠️ ${err.message}`);
  }
});

$("from").addEventListener("change", () => {
  chat.replaceChildren();
  $("who").textContent = `+91 ${from()}`;
});

fetch("/api/wa/status").then((r) => r.json()).then((s) => {
  const pill = (id, on) => { $(id).textContent = on ? "on" : "off"; $(id).className = `pill ${on ? "on" : "off"}`; };
  pill("vin", s.voiceIn);
  pill("vout", s.voiceOut);
}).catch(() => {});
$("who").textContent = `+91 ${from()}`;
