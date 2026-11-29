// The money: one JSON file, and all maths in plain code (never the AI model).
import fs from "node:fs";
import path from "node:path";
import { ROLES } from "./hinglish.js";

export function emptyLedger() {
  return {
    profile: { pension: null, pensionReceivedAt: null },
    helpers: Object.entries(ROLES).map(([role, r]) => ({ role, name: r.name, rateType: null, rate: null, upiId: "" })),
    helperEvents: [],
    entries: [],
    lastOps: [],
  };
}

export function load(file) {
  try {
    return { ...emptyLedger(), ...JSON.parse(fs.readFileSync(file, "utf8")) };
  } catch (err) {
    if (err.code === "ENOENT") return emptyLedger();
    // Keep the damaged file instead of overwriting the user's records.
    fs.renameSync(file, `${file}.broken-${Date.now()}`);
    return emptyLedger();
  }
}

// Write to a temp file then rename, so a crash mid-write can't corrupt the ledger.
export function save(file, ledger) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(ledger, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

const id = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const monthStart = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const daysInMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
export const helper = (ledger, role) => ledger.helpers.find((h) => h.role === role);

// --- Writes (each one can be undone with "pichla hatao") ---
export function apply(ledger, action, now = new Date()) {
  const ts = now.toISOString();
  switch (action.intent) {
    case "set_pension":
      ledger.lastOps.push({ kind: "profile", before: { ...ledger.profile } });
      ledger.profile = { ...ledger.profile, pension: action.amount, pensionReceivedAt: ts };
      break;
    case "set_rate": {
      const h = helper(ledger, action.role);
      ledger.lastOps.push({ kind: "helper", role: h.role, before: { ...h } });
      Object.assign(h, { rateType: action.rateType, rate: action.amount });
      break;
    }
    case "helper_absent":
    case "helper_advance": {
      const date = action.yesterday ? new Date(now.getTime() - 86400000) : now;
      const ev = { id: id(), helperId: action.role, type: action.intent === "helper_absent" ? "absent" : "advance",
        date: date.toISOString(), days: action.days || 1, amount: action.amount || 0 };
      ledger.helperEvents.push(ev);
      ledger.lastOps.push({ kind: "event", id: ev.id });
      // An advance is money out today, so it also lowers the balance.
      if (ev.type === "advance") addEntry(ledger, { ...action, category: "advance" }, ts, ev.id);
      break;
    }
    case "log_expense":
      addEntry(ledger, action, ts);
      break;
    default:
      throw new Error(`Not a write: ${action.intent}`);
  }
  ledger.lastOps = ledger.lastOps.slice(-20);
}

function addEntry(ledger, action, ts, eventId) {
  const e = { id: id(), ts, amount: action.amount, helperId: action.role || null, category: action.category || "other",
    method: action.method || "cash", text: action.text || "", eventId: eventId || null };
  ledger.entries.push(e);
  if (!eventId) ledger.lastOps.push({ kind: "entry", id: e.id });
}

export function undo(ledger) {
  const op = ledger.lastOps.pop();
  if (!op) return null;
  if (op.kind === "entry") ledger.entries = ledger.entries.filter((e) => e.id !== op.id);
  if (op.kind === "event") {
    ledger.helperEvents = ledger.helperEvents.filter((e) => e.id !== op.id);
    ledger.entries = ledger.entries.filter((e) => e.eventId !== op.id);
  }
  if (op.kind === "profile") ledger.profile = op.before;
  if (op.kind === "helper") Object.assign(helper(ledger, op.role), op.before);
  return op.kind;
}

// --- Reads ---
// The budget cycle runs from the day the pension arrived to the same date next month.
export function cycle(ledger, now = new Date()) {
  const start = ledger.profile.pensionReceivedAt ? dayStart(new Date(ledger.profile.pensionReceivedAt)) : monthStart(now);
  const next = new Date(start.getFullYear(), start.getMonth() + 1, start.getDate());
  const daysLeft = Math.max(1, Math.ceil((next - dayStart(now)) / 86400000));
  return { start, next, daysLeft };
}

export function spent(ledger, { since, role, category } = {}) {
  return ledger.entries
    .filter((e) => (!since || new Date(e.ts) >= since) && (!role || e.helperId === role) && (!category || e.category === category))
    .reduce((sum, e) => sum + e.amount, 0);
}

// What a helper is owed this calendar month, with the working shown.
export function dues(ledger, role, now = new Date()) {
  const h = helper(ledger, role);
  if (!h?.rate) return null;
  const since = monthStart(now);
  const thisMonth = (e) => e.helperId === role && new Date(e.date || e.ts) >= since;
  const absent = ledger.helperEvents.filter((e) => e.type === "absent" && thisMonth(e)).reduce((s, e) => s + e.days, 0);
  const advance = ledger.helperEvents.filter((e) => e.type === "advance" && thisMonth(e)).reduce((s, e) => s + e.amount, 0);
  const paid = ledger.entries.filter((e) => thisMonth(e) && e.category !== "advance").reduce((s, e) => s + e.amount, 0);
  const days = h.rateType === "daily" ? now.getDate() : daysInMonth(now);
  const gross = h.rateType === "daily"
    ? Math.max(0, days - absent) * h.rate
    : Math.round(h.rate - (h.rate / days) * absent);
  return { role, name: h.name, rate: h.rate, rateType: h.rateType, days, absent, advance, paid, gross,
    due: Math.max(0, gross - advance - paid) };
}

export function summary(ledger, now = new Date()) {
  const { start, next, daysLeft } = cycle(ledger, now);
  const pension = ledger.profile.pension;
  const spentNow = spent(ledger, { since: start });
  const allDues = ledger.helpers.map((h) => dues(ledger, h.role, now)).filter(Boolean);
  const owed = allDues.reduce((s, d) => s + d.due, 0);
  const balance = pension == null ? null : pension - spentNow;
  // shortcut: treats today's helper dues as the month's remaining bills; upgrade when recurring bills exist.
  const safePerDay = balance == null ? null : Math.max(0, Math.floor((balance - owed) / daysLeft));
  return {
    pension, balance, spent: spentNow, owed, safePerDay, daysLeft, nextPension: next.toISOString(),
    dues: allDues,
    helpers: ledger.helpers,
    recent: ledger.entries.slice(-10).reverse(),
  };
}
