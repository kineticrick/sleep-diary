import { emptyNight } from "./night.js";

export const STORAGE_KEY = "sleepdiary.v1";
export const RECOVERY_KEY = "sleepdiary.recovery";

export function defaultState() {
  return {
    schemaVersion: 1,
    nights: {},
    settings: { name: "", apptDate: "", apptTime: "", doctor: "", includeWhoop: true },
    chips: { caffeine: [], stressors: [] },
    lastBackupAt: null,
  };
}

export function loadState(storage = globalThis.localStorage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw == null) return defaultState();
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.schemaVersion === 1) {
      // Fill any missing top-level fields so later code can rely on them.
      return { ...defaultState(), ...parsed };
    }
  } catch {
    // fall through to recovery
  }
  const state = defaultState();
  try {
    const key = storage.getItem(RECOVERY_KEY) == null
      ? RECOVERY_KEY
      : `${RECOVERY_KEY}.${new Date().toISOString()}`;
    storage.setItem(key, raw);
    state.recovery = { ok: true };
  } catch {
    state.recovery = { ok: false };
  }
  return state;
}

export function saveState(state, storage = globalThis.localStorage) {
  try {
    const { recovery, ...persisted } = state; // recovery is a transient UI signal
    storage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e && e.message) || "Could not save." };
  }
}

export function upsertNight(state, date, patch, now = new Date()) {
  const existing = state.nights[date] ?? emptyNight(date);
  const night = { ...existing };
  if ("evening" in patch) night.evening = patch.evening;
  if ("morning" in patch) night.morning = patch.morning;
  night.updatedAt = now.toISOString();
  return { ...state, nights: { ...state.nights, [date]: night } };
}

export function addChip(list, value, max = 8) {
  const v = String(value ?? "").trim();
  if (!v) return list.slice(0, max);
  const lower = v.toLowerCase();
  const rest = list.filter((c) => c.toLowerCase() !== lower);
  return [v, ...rest].slice(0, max);
}
