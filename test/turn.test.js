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
