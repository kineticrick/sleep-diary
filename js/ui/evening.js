import { getState, update } from "../app.js";
import { h, clear } from "./dom.js";
import { upsertNight, addChip } from "../store.js";
import { dateHeader, validDate, numOrNull, chipText, scale, field, splitParts, formDraft } from "./widgets.js";

export function render(root, { date }) {
  if (!validDate(date)) { location.hash = "#/"; return; }
  const state = getState();
  const prev = state.nights[date]?.evening ?? null;
  clear(root);

  let noNaps = !!prev?.noNaps;
  const naps = (prev?.naps ?? []).map((n) => ({ start: n.start ?? "", minutes: n.minutes ?? "" }));

  // Naps
  const napBox = h("div", {});
  const noNapBtn = h("button", { type: "button", class: "toggle", onclick: () => {
    noNaps = !noNaps;
    if (noNaps) naps.length = 0;
    paintNaps();
  } }, "No naps");
  function paintNaps() {
    noNapBtn.setAttribute("aria-pressed", String(noNaps));
    clear(napBox);
    naps.forEach((n, i) => {
      const t = h("input", { type: "time", "aria-label": "Nap start" });
      t.value = n.start;
      t.addEventListener("input", () => { n.start = t.value; });
      const m = h("input", { type: "number", inputmode: "numeric", min: "0", class: "num", placeholder: "min", "aria-label": "Nap minutes" });
      m.value = n.minutes;
      m.addEventListener("input", () => { n.minutes = m.value; });
      napBox.append(h("div", { class: "row" }, t, m,
        h("button", { type: "button", "aria-label": "Remove nap", onclick: () => { naps.splice(i, 1); paintNaps(); } }, "✕")));
    });
    napBox.append(h("button", { type: "button", class: "wide", onclick: () => { noNaps = false; naps.push({ start: "", minutes: "" }); paintNaps(); } }, "+ Add a nap"));
    noNapBtn.setAttribute("aria-pressed", String(noNaps));
  }
  paintNaps();

  const caffeine = chipText("Caffeine or alertness medications", prev?.caffeine, state.chips.caffeine);
  const stressors = chipText("Unusual stressors, alcohol, and medications for sleep", prev?.stressors, state.chips.stressors);
  const sleepiness = scale(prev?.sleepiness);
  const fatigue = scale(prev?.fatigue);

  const snapshot = () => ({
    noNaps,
    naps: naps.map((n) => ({ start: n.start ?? "", minutes: String(n.minutes ?? "") })),
    caffeine: caffeine.raw(),
    stressors: stressors.raw(),
    sleepiness: sleepiness.get(),
    fatigue: fatigue.get(),
  });
  const apply = (v) => {
    noNaps = !!v.noNaps;
    naps.length = 0;
    for (const n of v.naps ?? []) naps.push({ start: n.start ?? "", minutes: n.minutes ?? "" });
    caffeine.set(v.caffeine);
    stressors.set(v.stressors);
    sleepiness.set(v.sleepiness);
    fatigue.set(v.fatigue);
    paintNaps();
  };
  const draft = formDraft(`/evening/${date}`, snapshot, apply);

  function save() {
    const napRows = naps
      .filter((n) => n.start !== "" || n.minutes !== "")
      .map((n) => ({ start: n.start || null, minutes: numOrNull(n.minutes) }));
    const evening = {
      noNaps: noNaps && napRows.length === 0,
      naps: noNaps ? [] : napRows,
      caffeine: caffeine.get(),
      stressors: stressors.get(),
      sleepiness: sleepiness.get(),
      fatigue: fatigue.get(),
    };
    const ok = update((s) => {
      const next = upsertNight(s, date, { evening });
      let cc = s.chips.caffeine, cs = s.chips.stressors;
      for (const p of splitParts(evening.caffeine)) cc = addChip(cc, p);
      for (const p of splitParts(evening.stressors)) cs = addChip(cs, p);
      return { ...next, chips: { ...next.chips, caffeine: cc, stressors: cs } };
    });
    if (ok) { draft.finish(); location.hash = "#/"; }
  }

  const form = draft.watch(h("div", {}));
  root.append(form);
  form.append(
    draft.notice,
    dateHeader("", date, "evening"),
    h("p", { class: "hint" }, "Before bed — about today."),
    field("Naps today", noNapBtn, napBox),
    field("Caffeine or alertness medications", caffeine.el),
    field("Stressors, alcohol, sleep medications", stressors.el),
    field("Daytime sleepiness",
      h("p", { class: "hint" }, "Average across the whole day"),
      sleepiness.el,
      h("div", { class: "ends" }, h("span", {}, "0 Extremely alert"), h("span", {}, "10 Extremely sleepy"))),
    field("Physical fatigue",
      h("p", { class: "hint" }, "Average across the whole day"),
      fatigue.el,
      h("div", { class: "ends" }, h("span", {}, "0 Extremely energetic"), h("span", {}, "10 Very fatigued"))),
    h("button", { type: "button", class: "btn-primary save", onclick: save }, "Save"),
    h("a", { class: "btn btn-secondary", href: "#/", onclick: () => draft.finish() }, "Cancel"));
}
