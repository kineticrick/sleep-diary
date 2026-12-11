import { isoDate, toMinutes } from "./time.js";

const BAD = "This file isn't a Sleep Diary backup.";

export function serializeBackup(state, now = new Date()) {
  return JSON.stringify({
    app: "sleepdiary",
    schemaVersion: 1,
    exportedAt: now.toISOString(),
    nights: state.nights,
    settings: state.settings,
    chips: state.chips,
  }, null, 2);
}

// A real calendar date written YYYY-MM-DD.
function isDateKey(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  return isoDate(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) === s;
}

// null/absent, or a valid HH:MM time.
function okTime(t) {
  if (t === null || t === undefined) return true;
  if (typeof t !== "string" || !/^\d{2}:\d{2}$/.test(t)) return false;
  try { toMinutes(t); return true; } catch { return false; }
}

export function parseBackup(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error(BAD);
  }
  if (!obj || typeof obj !== "object" || obj.app !== "sleepdiary"
      || !obj.nights || typeof obj.nights !== "object" || Array.isArray(obj.nights)) {
    throw new Error(BAD);
  }
  for (const [key, n] of Object.entries(obj.nights)) {
    if (!n || typeof n !== "object" || Array.isArray(n)) throw new Error(BAD);
    if (!isDateKey(key) || n.date !== key) throw new Error(BAD);
    const m = n.morning && typeof n.morning === "object" ? n.morning : null;
    const naps = n.evening && Array.isArray(n.evening.naps) ? n.evening.naps : [];
    const times = [m?.bedTime, m?.upTime, ...naps.map((x) => x?.start)];
    if (!times.every(okTime)) throw new Error(BAD);
  }
  return { nights: obj.nights, settings: obj.settings, chips: obj.chips };
}

const content = (n) => JSON.stringify([n.evening ?? null, n.morning ?? null]);

export function mergeBackup(current, incoming) {
  const nights = structuredClone(current.nights);
  const conflicts = [];
  for (const [date, night] of Object.entries(incoming.nights)) {
    const have = nights[date];
    if (have && content(have) !== content(night)) conflicts.push(date);
    nights[date] = structuredClone(night);
  }
  return {
    state: {
      ...structuredClone(current),
      nights,
      settings: incoming.settings ? structuredClone(incoming.settings) : structuredClone(current.settings),
      chips: incoming.chips ? structuredClone(incoming.chips) : structuredClone(current.chips),
    },
    conflicts,
  };
}

export function backupFilename(now) {
  return `sleep-diary-backup_${isoDate(now)}.json`;
}
