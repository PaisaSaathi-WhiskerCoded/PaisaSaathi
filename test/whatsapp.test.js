import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createWhatsApp, mirrorScript, userId } from "../src/whatsapp.js";

const ME = "+91 98765 00001";
const fresh = (deps = {}) => createWhatsApp({ dir: fs.mkdtempSync(path.join(os.tmpdir(), "paisa-wa-")), ...deps });
const texts = (out) => out.filter((m) => m.type !== "audio" && m.type !== "image").map((m) => m.text);

// Speech fakes: the "audio" is just the words, so tests run with no Gnani key and no ffmpeg.
const fakeVoice = {
  stt: async (wav) => wav.toString().replace(/^WAV:/, ""),
  tts: async (t) => Buffer.from(`SPOKEN:${t}`),
  audio: { toWav16k: async (b) => Buffer.from(`WAV:${b}`), toVoiceNote: async (b) => Buffer.from(`OGG:${b}`) },
};

test("whatsapp: asks the language first, then welcomes in it", async () => {
  const wa = fresh();
  let out = await wa.handle(ME, { type: "text", text: "Hi" });
  assert.equal(out[0].type, "list");
  assert.equal(out[0].rows.length, 11);
  out = await wa.handle(ME, { type: "button", id: "lang:hn" });
  assert.match(out[0].text, /Namaste ji/);
  assert.match(out[0].text, /Pension aayi 28 hazaar/);
});

test("whatsapp: read-back uses buttons, and a button tap confirms", async () => {
  const wa = fresh();
  await wa.handle(ME, { type: "text", text: "Hi" });
  await wa.handle(ME, { type: "text", text: "2" }); // Hinglish by its number in the menu
  let out = await wa.handle(ME, { type: "text", text: "Doodhwale ko 60 diye" });
  assert.equal(out[0].type, "buttons");
  assert.match(out[0].text, /Likh doon/);
  assert.deepEqual(out[0].buttons.map((b) => b.id.split("@")[0]), ["haan", "nahi"]);
  out = await wa.handle(ME, { type: "button", id: out[0].buttons[0].id });
  assert.match(out[0].text, /^✓ Likh diya/);
  assert.equal(wa.summary(ME).recent.length, 1);
});

test("whatsapp: an old button can't answer a newer question", async () => {
  const wa = fresh();
  await wa.handle(ME, { type: "button", id: "lang:hn" });
  const first = await wa.handle(ME, { type: "text", text: "Doodhwale ko 60 diye" });
  const oldYes = first[0].buttons[0].id;
  const second = await wa.handle(ME, { type: "text", text: "Dawai 1850 ki li" });
  const out = await wa.handle(ME, { type: "button", id: oldYes });
  assert.deepEqual(out, [second[0]], "the current question is sent again");
  assert.equal(wa.summary(ME).recent.length, 0, "nothing saved by the stale tap");
  await wa.handle(ME, { type: "button", id: second[0].buttons[0].id });
  assert.equal(wa.summary(ME).recent[0].amount, 1850);
});

test("whatsapp: paying a helper sends the UPI ID on its own, the QR, and yes / cash / no", async () => {
  const wa = fresh();
  await wa.handle(ME, { type: "button", id: "lang:hn" });
  wa.setup(ME, { helper: { role: "maid", nickname: "Kamla", rate: 3000, rateType: "monthly", upiId: "kamla@okaxis", bankName: "KAMLA DEVI" } });
  await wa.handle(ME, { type: "text", text: "Bai ko 3000 bhej do" });
  const out = await wa.handle(ME, { type: "button", id: "haan" });
  assert.ok(out.some((m) => m.type === "text" && m.text === "kamla@okaxis"), "UPI ID alone, for long-press copy");
  const qr = out.find((m) => m.type === "image");
  assert.equal(qr.mime, "image/png");
  assert.ok(qr.data.length > 100);
  assert.ok(out.some((m) => m.type === "text" && /₹2,000/.test(m.text)), "over ₹2,000: gallery QR warning");
  const last = out.at(-1);
  assert.deepEqual(last.buttons.map((b) => b.id.split("@")[0]), ["haan", "cash", "nahi"]);
  assert.match(last.text, /KAMLA DEVI/);
});

test("whatsapp: scam warning gives the family number and 1930", async () => {
  const wa = fresh();
  await wa.handle(ME, { type: "button", id: "lang:hn" });
  wa.setup(ME, { family: { name: "Rahul", phone: "9123456780" } });
  const out = await wa.handle(ME, { type: "text", text: "Police ne kaha paise bhejo warna arrest" });
  assert.match(out[0].text, /^🛑 Ruk jaiye/);
  assert.ok(texts(out).some((t) => /Rahul.*\+91 9123456780/.test(t)));
  assert.ok(texts(out).some((t) => /1930/.test(t)));
});

test("whatsapp: a voice note is heard, echoed and answered with a voice note", async () => {
  const wa = fresh(fakeVoice);
  await wa.handle(ME, { type: "button", id: "lang:hn" });
  const out = await wa.handle(ME, { type: "audio", data: Buffer.from("Kitna bacha?") });
  assert.match(out[0].text, /"Kitna bacha\?"/);
  const note = out.find((m) => m.type === "audio");
  assert.ok(note.voice);
  assert.match(note.data.toString(), /^OGG:SPOKEN:/);
  // Typed messages get text only.
  const typed = await wa.handle(ME, { type: "text", text: "Kitna bacha?" });
  assert.ok(!typed.some((m) => m.type === "audio"));
});

test("whatsapp: without voice set up, a voice note asks them to type", async () => {
  const wa = fresh();
  await wa.handle(ME, { type: "button", id: "lang:hn" });
  const out = await wa.handle(ME, { type: "audio", data: Buffer.from("x") });
  assert.match(out[0].text, /type/);
});

test("whatsapp: each phone number has its own ledger and language", async () => {
  const wa = fresh();
  const other = "9988776655";
  await wa.handle(ME, { type: "button", id: "lang:hn" });
  await wa.handle(other, { type: "button", id: "lang:en" });
  await wa.handle(ME, { type: "text", text: "Pension aayi 28 hazaar" });
  await wa.handle(ME, { type: "button", id: "haan" });
  assert.equal(wa.summary(ME).pension, 28000);
  assert.equal(wa.summary(other).pension, null);
  const out = await wa.handle(other, { type: "text", text: "How much is left?" });
  assert.doesNotMatch(out[0].text, /bacha/);
});

test("whatsapp: 'language' reopens the menu; numbers, script mirroring", async () => {
  const wa = fresh();
  await wa.handle(ME, { type: "button", id: "lang:hi" });
  assert.equal((await wa.handle(ME, { type: "text", text: "language" }))[0].type, "list");
  assert.match((await wa.handle(ME, { type: "text", text: "தமிழ்" }))[0].text, /🙏/);
  assert.equal(userId("+91 98765 43210"), "9876543210");
  assert.throws(() => userId("12345"));
  assert.equal(mirrorScript("hi", "kitna bacha"), "hn");
  assert.equal(mirrorScript("hn", "कितना बचा"), "hi");
  assert.equal(mirrorScript("ta", "kitna"), "ta");
});
