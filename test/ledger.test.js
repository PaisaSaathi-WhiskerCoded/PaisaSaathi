import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { emptyLedger, apply, undo, dues, summary, load, save } from "../src/ledger.js";

const day = (d) => new Date(2026, 10, d, 10); // November 2026, 30 days

test("milkman dues: rate x days, minus days off, advance and payments", () => {
  const l = emptyLedger();
  apply(l, { intent: "set_rate", role: "milkman", amount: 60, rateType: "daily" }, day(1));
  apply(l, { intent: "helper_absent", role: "milkman", days: 2 }, day(10));
  apply(l, { intent: "helper_advance", role: "milkman", amount: 200 }, day(12));
  apply(l, { intent: "log_expense", role: "milkman", amount: 300, category: "helper" }, day(15));
  const d = dues(l, "milkman", day(30));
  assert.equal(d.gross, (30 - 2) * 60);
  assert.equal(d.due, 1680 - 200 - 300);
});

test("maid monthly salary: pro-rata days off", () => {
  const l = emptyLedger();
  apply(l, { intent: "set_rate", role: "maid", amount: 3000, rateType: "monthly" }, day(1));
  apply(l, { intent: "helper_absent", role: "maid", days: 3 }, day(5));
  assert.equal(dues(l, "maid", day(30)).due, 3000 - 300);
});

test("pension balance and safe-to-spend per day", () => {
  const l = emptyLedger();
  apply(l, { intent: "set_pension", amount: 28000 }, day(1));
  apply(l, { intent: "log_expense", amount: 1850, category: "medicine" }, day(3));
  apply(l, { intent: "log_expense", amount: 150, category: "vegetables" }, day(3));
  const s = summary(l, day(11));
  assert.equal(s.balance, 26000);
  assert.equal(s.daysLeft, 20); // pension cycle 1 Nov -> 1 Dec
  assert.equal(s.safePerDay, 1300);
});

test("undo removes the last write, including an advance's entry", () => {
  const l = emptyLedger();
  apply(l, { intent: "set_pension", amount: 28000 }, day(1));
  apply(l, { intent: "helper_advance", role: "maid", amount: 500 }, day(2));
  assert.equal(summary(l, day(2)).balance, 27500);
  assert.equal(undo(l), "event");
  assert.equal(summary(l, day(2)).balance, 28000);
  assert.equal(undo(l), "profile");
  assert.equal(l.profile.pension, null);
  assert.equal(undo(l), null);
});

test("save and load round-trip; a damaged file is kept, not overwritten", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "paisa-"));
  const file = path.join(dir, "ledger.json");
  const l = emptyLedger();
  apply(l, { intent: "set_pension", amount: 1000 });
  save(file, l);
  assert.equal(load(file).profile.pension, 1000);
  fs.writeFileSync(file, "{ broken");
  assert.equal(load(file).profile.pension, null);
  assert.ok(fs.readdirSync(dir).some((f) => f.startsWith("ledger.json.broken-")));
});

test("jeevan pramaan banner: shown 1 Oct - 30 Nov until done", async () => {
  const { jeevanPramaan } = await import("../src/ledger.js");
  const l = emptyLedger();
  assert.deepEqual(jeevanPramaan(l, new Date(2026, 10, 29)), { show: true, done: false, daysLeft: 1 });
  assert.equal(jeevanPramaan(l, new Date(2026, 9, 1)).show, true);
  assert.equal(jeevanPramaan(l, new Date(2026, 11, 1)).show, false);
  apply(l, { intent: "jeevan_done" }, new Date(2026, 10, 20));
  assert.equal(jeevanPramaan(l, new Date(2026, 10, 29)).show, false);
});
