import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTurns } from "../src/turn.js";

// Most tests speak Hinglish, so a turn without a language is "hn" here (the app itself defaults to Devanagari Hindi).
const fresh = () => {
  const t = createTurns({ file: path.join(fs.mkdtempSync(path.join(os.tmpdir(), "paisa-")), "ledger.json") });
  const turn = t.turn;
  return { ...t, turn: (text, lang = "hn") => turn(text, lang) };
};

test("demo: pension, read-back, correction, balance", async () => {
  const t = fresh();
  let r = await t.turn("Pension aayi 28 hazaar");
  assert.equal(r.state, "confirm");
  assert.match(r.say, /28,000.*Likh doon/);
  r = await t.turn("haan");
  assert.equal(r.summary.pension, 28000);

  r = await t.turn("Doodhwale ko 60 diye");
  assert.match(r.say, /₹60 doodhwale ko diye/);
  r = await t.turn("nahi, sattar"); // corrected in one step
  assert.match(r.say, /Likh diya/);
  assert.equal(r.summary.balance, 28000 - 70);
  assert.match(r.speak, /27,930 rupaye/);

  r = await t.turn("Kitna bacha?");
  assert.match(r.say, /27,930 bacha hai/);
});

test("demo: Gnani's saath -> 7 gets a 7 ya 60 question", async () => {
  const t = fresh();
  let r = await t.turn("आज दूध वाले को 7 रुपये दिए।");
  assert.equal(r.state, "clarify");
  assert.match(r.say, /7 ya 60/);
  r = await t.turn("saath");
  assert.match(r.say, /Likh diya/);
  assert.equal(r.summary.recent[0].amount, 60);
});

test("demo: several things, helper dues with days off, undo", async () => {
  const t = fresh();
  let r = await t.turn("Doodhwale ka kitna bana?");
  assert.match(r.say, /roz kitna/); // asks the rate first
  r = await t.turn("60 rupaye roz");
  assert.match(r.say, /banta hai/);
  await t.turn("Doodhwala nahi aaya");
  r = await t.turn("haan");
  assert.match(r.say, /Likh diya.*banta hai/);
  r = await t.turn("pichla hatao");
  assert.match(r.say, /hata di/);
});

test("demo: pay asks for a UPI ID, then shows a QR", async () => {
  const t = fresh();
  await t.turn("Bai ki salary 3000 mahina");
  await t.turn("haan");
  let r = await t.turn("Bai ka hisaab karke bhej do");
  assert.match(r.say, /UPI ID nahi/);
  t.setHelper("maid", { upiId: "kamla@okaxis" });
  r = await t.turn("Bai ka hisaab karke bhej do");
  assert.equal(r.state, "confirm");
  r = await t.turn("haan");
  assert.equal(r.card.type, "pay");
  assert.match(r.card.link, /^upi:\/\/pay\?pa=kamla@okaxis&.*am=\d+/);
  assert.match(r.card.qr, /^data:image\/png;base64,/);
  r = await t.turn("haan"); // payment done
  assert.match(r.say, /Likh diya/);
  assert.throws(() => t.setHelper("maid", { upiId: "not a upi" }));
});

test("pay: QR card has phone, bank-name check and limit warning; cash also closes it", async () => {
  const t = fresh();
  await t.turn("Bai ki salary 3000 mahina");
  await t.turn("haan");
  t.setHelper("maid", { upiId: "kamla@okaxis", upiPhone: "+91 98765 43210", bankName: "KAMLA DEVI" });
  await t.turn("Bai ka hisaab karke bhej do");
  let r = await t.turn("haan");
  assert.match(r.card.link, /am=3000\.00&cu=INR&tn=Maid%20/);
  assert.equal(r.card.upiPhone, "9876543210");
  assert.equal(r.card.overLimit, true);
  assert.match(r.say, /"KAMLA DEVI" dikhna chahiye/);
  r = await t.turn("cash diya");
  assert.match(r.say, /Likh diya/);
  assert.throws(() => t.setHelper("maid", { upiPhone: "12345" }));
});

test("demo: scam warning stops everything, even mid-confirmation", async () => {
  const t = fresh();
  await t.turn("Doodhwale ko 60 diye");
  const r = await t.turn("Police wale ne kaha 50,000 bhejo warna arrest");
  assert.equal(r.state, "warning");
  assert.match(r.say, /1930/);
  assert.equal((await t.turn("haan")).summary.recent.length, 0); // the pending entry was dropped
});

test("batch: two expenses, one read-back, one haan", async () => {
  const t = fresh();
  await t.turn("Pension aayi 10 hazaar");
  await t.turn("haan");
  let r = await t.turn("Kaamwali ko dedh hazaar diye, sabzi pe sawa sau");
  assert.equal(r.card.type, "batch");
  assert.match(r.say, /₹1,500 kaamwali bai ko diye\. ₹125 sabzi par\. Kul ₹1,625\. Likh doon\?/);
  r = await t.turn("haan");
  assert.match(r.say, /2 kharche likh diye\. Ab ₹8,375 bacha hai/);
});

test("names: set by voice, then used in speech and understanding", async () => {
  const t = fresh();
  await t.turn("Bai ka naam Kamla hai");
  let r = await t.turn("haan");
  assert.match(r.say, /Likh diya/);
  r = await t.turn("Kamla ko 500 advance diya");
  assert.match(r.say, /Kamla ko ₹500 advance/);
  await t.turn("haan");
  assert.equal(r.summary.helpers.find((h) => h.role === "maid").nickname, "Kamla");
});

test("share: WhatsApp link with the month's summary", async () => {
  const t = fresh();
  await t.turn("Pension aayi 28 hazaar");
  await t.turn("haan");
  const r = await t.turn("Bete ko hisaab bhej do");
  assert.equal(r.card.type, "share");
  assert.match(r.card.link, /^https:\/\/wa\.me\/\?text=/);
  assert.match(r.card.text, /Pension: ₹28,000/);
});

test("jeevan pramaan: info, then mark done", async () => {
  const t = fresh();
  let r = await t.turn("Jeevan Pramaan kab tak dena hai?");
  assert.match(r.say, /pension ruk sakti hai/);
  await t.turn("Jeevan Pramaan jama kar diya");
  r = await t.turn("haan");
  assert.equal(r.summary.jeevanPramaan.done, true);
  assert.equal(r.summary.jeevanPramaan.show, false);
});

test("a new full request while a question is open is not taken as a correction", async () => {
  const t = fresh();
  await t.turn("Pension aayi 10 hazaar"); // waiting for haan
  const r = await t.turn("Kaamwali ko dedh hazaar diye, sabzi pe sawa sau");
  assert.equal(r.card.type, "batch");
  assert.equal(r.summary.pension, null); // the pension was not overwritten with 1500
  assert.match((await t.turn("nahi")).say, /nahi likha/);
});

test("multilingual: Tamil expense, read back and saved in Tamil", async () => {
  const t = fresh();
  await t.turn("பென்ஷன் வந்தது 28000", "ta");
  let r = await t.turn("ஆம்", "ta");
  assert.match(r.say, /சேமித்தேன்/);
  r = await t.turn("பால்காரருக்கு 60 ரூபாய் கொடுத்தேன்", "ta");
  assert.equal(r.state, "confirm");
  assert.match(r.say, /பால்காரர்: ₹60 கொடுத்தது\. சேமிக்கவா\?/);
  assert.match(r.speak, /60 ரூபாய்/); // spoken currency word in Tamil
  r = await t.turn("ஆம்", "ta");
  assert.match(r.say, /₹27,940 மீதி உள்ளது/);
  r = await t.turn("எவ்வளவு மீதி?", "ta");
  assert.match(r.say, /₹27,940 மீதி உள்ளது\./);
});

test("multilingual: Bengali no, English flow, Marathi correction", async () => {
  const t = fresh();
  await t.turn("দুধওয়ালাকে 60 টাকা দিলাম", "bn");
  assert.match((await t.turn("না", "bn")).say, /লিখলাম না/);
  let r = await t.turn("I paid 60 rupees to the milkman", "en");
  assert.match(r.say, /₹60 paid to the milkman\. Shall I save it\?/);
  assert.match((await t.turn("yes", "en")).say, /^Saved\./);
  await t.turn("दूधवाल्याला 60 रुपये दिले", "mr");
  r = await t.turn("नाही, 70", "mr");
  assert.match(r.say, /लिहिलं/);
  assert.equal(r.summary.recent[0].amount, 70);
});

test("multilingual: scam warnings in the user's language", async () => {
  const t = fresh();
  let r = await t.turn("পুলিশ বলছে 50000 পাঠাও নইলে গ্রেফতার", "bn");
  assert.equal(r.state, "warning");
  assert.match(r.say, /পুলিশ বা CBI.*1930/s);
  r = await t.turn("ஓடிபி சொல்லுங்கள் என்று கேட்டார்கள்", "ta");
  assert.match(r.say, /OTP.*1930/s);
  assert.equal((await t.turn("Police wale ne kaha paise bhejo warna arrest", "hn")).say.startsWith("Ruk jaiye"), true);
  assert.match((await t.turn("पुलिस वाले ने कहा पैसे भेजो वरना अरेस्ट", "hi")).say, /^रुक जाइए।.*घबराइए नहीं.*1930/);
});

test("unknown language falls back to Devanagari Hindi", async () => {
  const t = fresh();
  assert.match((await t.turn("Kitna bacha?", "xx")).say, /पहले पेंशन बताइए/);
});

test("Devanagari Hindi: spoken Hindi in, Devanagari reply out", async () => {
  const t = fresh();
  await t.turn("पेंशन आई 28 हज़ार", "hi");
  let r = await t.turn("हाँ", "hi");
  assert.match(r.say, /^लिख दिया।/);
  r = await t.turn("दूधवाले को 60 दिए", "hi");
  assert.match(r.say, /₹60 दूधवाले को दिए। लिख दूँ?/);
  assert.match(r.speak, /60 रुपये/);
});

test("family contact: saved once, offered on every scam warning", async () => {
  const t = fresh();
  assert.equal((await t.turn("Police ne kaha paise bhejo warna arrest")).card.family, null);
  t.setFamily({ name: "Beta", phone: "098765 43210" });
  const r = await t.turn("Police ne kaha paise bhejo warna arrest");
  assert.deepEqual(r.card.family, { name: "Beta", phone: "9876543210" });
  assert.match(r.say, /Ghabraiye nahi.*1930/);
  assert.throws(() => t.setFamily({ phone: "555" }));
});
