import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTurns } from "../src/turn.js";

const fresh = () => createTurns({ file: path.join(fs.mkdtempSync(path.join(os.tmpdir(), "paisa-")), "ledger.json") });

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
