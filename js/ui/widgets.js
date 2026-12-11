// Shared form widgets for the evening and morning screens.
import { h } from "./dom.js";
import { dayLabel, addDays, hmToMinutes } from "../time.js";
import { loadDraft, saveDraft, clearDraft } from "../draft.js";

// True only for a real calendar date written YYYY-MM-DD.
export function validDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}

// Header with previous/next-date arrows; navigates to the other date's route.
export function dateHeader(prefix, date, kind) {
  const go = (n) => () => { location.hash = `#/${kind}/${addDays(date, n)}`; };
  return h("div", { class: "datehead" },
    h("button", { type: "button", "aria-label": "Previous day", onclick: go(-1) }, "◀"),
    h("h1", {}, prefix + dayLabel(date)),
    h("button", { type: "button", "aria-label": "Next day", onclick: go(1) }, "▶"));
}

// "" or non-numeric -> null; otherwise a non-negative integer.
export function numOrNull(v) {
  if (v === "" || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

// Quick-pick buttons plus a number field, kept in sync. Returns { el, get, set }.
export function numberPick(values, initial, { unit = "min", onchange = () => {}, label = "minutes" } = {}) {
  const input = h("input", { type: "number", inputmode: "numeric", min: "0", "aria-label": label, class: "num", placeholder: unit });
  const row = h("div", { class: "picks" });
  const buttons = values.map((v) => h("button", { type: "button", class: "pick", onclick: () => { api.set(v); onchange(); } }, String(v)));
  const sync = () => {
    const cur = numOrNull(input.value);
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(cur === values[i])));
  };
  input.addEventListener("input", () => { sync(); onchange(); });
  row.append(...buttons, input);
  const api = {
    el: row,
    get: () => numOrNull(input.value),
    set: (v) => { input.value = v == null ? "" : String(v); sync(); },
  };
  api.set(initial);
  return api;
}

// Hours + minutes inputs; hours may be a decimal (7.5 = 7h 30m).
// Returns { el, get (total minutes | null), set, raw, setRaw }.
export function hoursMinutes(initial, label, onchange = () => {}) {
  const hh = h("input", { type: "number", inputmode: "decimal", step: "any", min: "0", class: "num", "aria-label": `${label} hours` });
  const mm = h("input", { type: "number", inputmode: "numeric", min: "0", class: "num", "aria-label": `${label} minutes` });
  hh.addEventListener("input", onchange);
  mm.addEventListener("input", onchange);
  const api = {
    el: h("div", { class: "hm" }, hh, h("span", {}, "h"), mm, h("span", {}, "m")),
    get: () => hmToMinutes(hh.value, mm.value),
    raw: () => ({ h: hh.value, m: mm.value }),
    setRaw(v) { hh.value = v?.h ?? ""; mm.value = v?.m ?? ""; },
    set(total) {
      if (total == null) { hh.value = ""; mm.value = ""; return; }
      hh.value = String(Math.floor(total / 60));
      mm.value = String(total % 60);
    },
  };
  api.set(initial);
  return api;
}

// 0-10 scale as two rows of large buttons; tapping the chosen value again clears it.
export function scale(initial, onchange = () => {}) {
  let value = initial ?? null;
  const btns = Array.from({ length: 11 }, (_, i) => h("button", {
    type: "button", class: "scale-btn",
    onclick: () => { value = value === i ? null : i; paint(); onchange(); },
  }, String(i)));
  const paint = () => btns.forEach((b, i) => b.setAttribute("aria-pressed", String(value === i)));
  paint();
  return { el: h("div", { class: "scale" }, btns), get: () => value, set: (v) => { value = v ?? null; paint(); } };
}

// Text field with recent-entry chips; tapping a chip appends it comma-separated.
export function chipText(label, initial, chips) {
  const ta = h("textarea", { rows: "2", "aria-label": label });
  ta.value = initial ?? "";
  const row = h("div", { class: "chips" }, chips.map((c) => h("button", {
    type: "button", class: "chip",
    onclick: () => {
      const parts = ta.value.split(",").map((s) => s.trim()).filter(Boolean);
      if (!parts.some((p) => p.toLowerCase() === c.toLowerCase())) parts.push(c);
      ta.value = parts.join(", ");
    },
  }, c)));
  return {
    el: h("div", {}, ta, chips.length ? row : null),
    get: () => ta.value.trim(),
    raw: () => ta.value,
    set: (v) => { ta.value = v ?? ""; },
  };
}

export function splitParts(text) {
  return String(text).split(",").map((s) => s.trim()).filter(Boolean);
}

export function field(label, ...children) {
  return h("section", { class: "field" }, h("h2", {}, label), ...children);
}

// Keeps a form's unsaved values in a per-route draft (sessionStorage).
// snapshot() returns the form's values as plain JSON; apply(v) puts them back.
// Call after the form is built from the stored night: that is the baseline.
// If a different draft exists it is applied and `notice` offers to discard it.
export function formDraft(path, snapshot, apply) {
  const baseline = JSON.stringify(snapshot());
  let done = false;
  let notice = null;
  const draft = loadDraft(path);
  if (draft && JSON.stringify(draft) !== baseline) {
    apply(draft);
    notice = h("div", { class: "notice draft-note", role: "status" },
      "Restored your unsaved changes.",
      h("div", {}, h("button", { type: "button", onclick: () => {
        clearDraft(path);
        apply(JSON.parse(baseline));
        notice.remove();
      } }, "Discard")));
  } else if (draft) clearDraft(path);
  const persist = () => {
    if (done) return;
    const cur = JSON.stringify(snapshot());
    if (cur === baseline) clearDraft(path);
    else saveDraft(path, JSON.parse(cur));
  };
  return {
    notice,
    // Save on every edit. Clicks too: toggles, picks and remove buttons change state.
    watch(el) { for (const t of ["input", "change", "click"]) el.addEventListener(t, persist); return el; },
    // After a successful Save, or Cancel: drop the draft and stop recording.
    finish() { done = true; clearDraft(path); },
  };
}
