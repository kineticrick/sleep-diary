import { getState, update } from "../app.js";
import { h, clear } from "./dom.js";
import { upsertNight } from "../store.js";
import { suggestedTotalSleep } from "../night.js";
import { formatDuration } from "../time.js";
import { dateHeader, validDate, numOrNull, numberPick, hoursMinutes, field, formDraft } from "./widgets.js";

const QUICK = [5, 10, 15, 20, 30, 45, 60];
const AWAKE_HELP = "All the time you spent awake during the night, from the first time you awakened to the time you got out of bed. It does not include the time it took you to fall asleep initially.";

export function render(root, { date }) {
  if (!validDate(date)) { location.hash = "#/"; return; }
  const prev = getState().nights[date]?.morning ?? null;
  clear(root);

  const bed = h("input", { type: "time", "aria-label": "Time you went to bed" });
  bed.value = prev?.bedTime ?? "";
  const up = h("input", { type: "time", "aria-label": "Time you got up" });
  up.value = prev?.upTime ?? "";
  const latency = numberPick(QUICK, prev?.latencyMin, { onchange: () => paintSuggest(), label: "Minutes to fall asleep" });

  // Awakenings state
  const pa = prev?.awakenings;
  let none = !!pa && pa.mode === "list" && pa.durations.length === 0;
  let summaryMode = pa?.mode === "summary";
  const rows = pa?.mode === "list" ? pa.durations.map((d) => ({ val: d })) : [];
  const count = h("input", { type: "number", inputmode: "numeric", min: "0", class: "num", placeholder: "how many", "aria-label": "Number of awakenings" });
  const total = h("input", { type: "number", inputmode: "numeric", min: "0", class: "num", placeholder: "total min", "aria-label": "Total minutes awake" });
  if (pa?.mode === "summary") { count.value = pa.count ?? ""; total.value = pa.totalMin ?? ""; }
  count.addEventListener("input", () => paintSuggest());
  total.addEventListener("input", () => paintSuggest());
  const noneBtn = h("button", { type: "button", class: "toggle", onclick: () => {
    none = !none;
    if (none) { rows.length = 0; summaryMode = false; }
    paintAwake();
  } }, "None");
  const modeBtn = h("button", { type: "button", class: "toggle", onclick: () => {
    summaryMode = !summaryMode;
    if (summaryMode) { none = false; }
    paintAwake();
  } }, "Just a count and total");
  const awakeBox = h("div", {});
  const awakeErr = h("p", { class: "notice field-error", role: "alert", hidden: true });
  const showErr = (msg) => { awakeErr.textContent = msg || ""; awakeErr.hidden = !msg; };
  const pickers = [];
  function paintAwake() {
    showErr("");
    noneBtn.setAttribute("aria-pressed", String(none));
    modeBtn.setAttribute("aria-pressed", String(summaryMode));
    clear(awakeBox);
    pickers.length = 0;
    if (summaryMode) {
      awakeBox.append(h("div", { class: "row" }, count, total));
    } else if (!none) {
      rows.forEach((r, i) => {
        const p = numberPick(QUICK, r.val, { onchange: () => { r.val = p.get(); paintSuggest(); }, label: `Awakening ${i + 1} minutes` });
        pickers.push(p);
        awakeBox.append(h("div", { class: "awake-row" },
          h("div", { class: "awake-head" }, h("span", {}, `Awakening ${i + 1}`),
            h("button", { type: "button", "aria-label": `Remove awakening ${i + 1}`, onclick: () => { rows.splice(i, 1); paintAwake(); } }, "✕")),
          p.el));
      });
      awakeBox.append(h("button", { type: "button", class: "wide", onclick: () => { rows.push({ val: null }); paintAwake(); } }, "+ Add an awakening"));
    }
    paintSuggest();
  }

  function currentAwakenings() {
    if (summaryMode) {
      const c = numOrNull(count.value), t = numOrNull(total.value);
      return c != null && t != null ? { mode: "summary", count: c, totalMin: t } : undefined;
    }
    const durations = rows.map((r) => r.val).filter((v) => v != null);
    if (durations.length) return { mode: "list", durations };
    return none ? { mode: "list", durations: [] } : undefined;
  }

  // Total sleep
  const totalSleep = hoursMinutes(prev?.totalSleepMin, "Total sleep");
  const whoop = hoursMinutes(prev?.whoopMin, "Whoop");
  const suggestBtn = h("button", { type: "button", class: "wide suggest", onclick: () => {
    const s = suggestion();
    if (s != null) totalSleep.set(s);
  } });
  const suggestion = () => suggestedTotalSleep({
    bedTime: bed.value || null, upTime: up.value || null,
    latencyMin: latency.get(), awakenings: currentAwakenings(),
  });
  function paintSuggest() {
    const s = suggestion();
    suggestBtn.hidden = s == null;
    suggestBtn.textContent = s == null ? "" : `Suggested: ${formatDuration(s)} — use this`;
  }
  bed.addEventListener("input", paintSuggest);
  up.addEventListener("input", paintSuggest);
  paintAwake();

  const snapshot = () => ({
    bed: bed.value, up: up.value, latency: latency.get(),
    none, summaryMode, rows: rows.map((r) => r.val ?? null),
    count: count.value, total: total.value,
    totalSleep: totalSleep.raw(), whoop: whoop.raw(),
  });
  const apply = (v) => {
    bed.value = v.bed ?? ""; up.value = v.up ?? "";
    latency.set(v.latency ?? null);
    none = !!v.none; summaryMode = !!v.summaryMode;
    rows.length = 0;
    for (const val of v.rows ?? []) rows.push({ val });
    count.value = v.count ?? ""; total.value = v.total ?? "";
    totalSleep.setRaw(v.totalSleep); whoop.setRaw(v.whoop);
    paintAwake();
  };
  const draft = formDraft(`/morning/${date}`, snapshot, apply);

  // Awakenings the user started but didn't finish: block Save rather than drop them.
  function awakeningsProblem() {
    if (summaryMode) {
      const c = numOrNull(count.value), t = numOrNull(total.value);
      if ((c == null) !== (t == null)) return "Enter both the number of awakenings and the total minutes, or switch back.";
      return null;
    }
    if (none) return null;
    const i = rows.findIndex((r) => r.val == null);
    return i >= 0 ? `Awakening ${i + 1} has no minutes — enter an estimate or remove it.` : null;
  }

  function save() {
    const problem = awakeningsProblem();
    showErr(problem);
    if (problem) { awakeErr.scrollIntoView({ block: "center" }); return; }
    const morning = {
      bedTime: bed.value || null,
      latencyMin: latency.get(),
      upTime: up.value || null,
      totalSleepMin: totalSleep.get(),
      whoopMin: whoop.get(),
    };
    const a = currentAwakenings();
    if (a) morning.awakenings = a;
    if (update((s) => upsertNight(s, date, { morning }))) { draft.finish(); location.hash = "#/"; }
  }

  const form = draft.watch(h("div", {}));
  root.append(form);
  form.append(
    draft.notice,
    dateHeader("Last night — ", date, "morning"),
    h("p", { class: "hint" }, "Estimates are fine. Don't check the clock during the night."),
    field("Time you went to bed", bed),
    field("Time to fall asleep (min)", latency.el),
    field("Awakenings", h("div", { class: "row" }, noneBtn, modeBtn),
      h("p", { class: "hint" }, AWAKE_HELP), awakeBox, awakeErr),
    field("Time you got up", up),
    field("Total sleep time", suggestBtn, totalSleep.el),
    field("Whoop (device), optional", whoop.el),
    h("button", { type: "button", class: "btn-primary save", onclick: save }, "Save"),
    h("a", { class: "btn btn-secondary", href: "#/", onclick: () => draft.finish() }, "Cancel"));
}
