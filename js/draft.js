// Unsaved form values, kept per route in sessionStorage so a back gesture,
// date arrow or other navigation doesn't lose what was typed.
const PREFIX = "sleepdiary.draft.";

export function draftKey(route) {
  return PREFIX + route;
}

export function loadDraft(route, storage = globalThis.sessionStorage) {
  try {
    const raw = storage.getItem(draftKey(route));
    return raw == null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveDraft(route, values, storage = globalThis.sessionStorage) {
  try { storage.setItem(draftKey(route), JSON.stringify(values)); } catch { /* best effort */ }
}

export function clearDraft(route, storage = globalThis.sessionStorage) {
  try { storage.removeItem(draftKey(route)); } catch { /* best effort */ }
}
