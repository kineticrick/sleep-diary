import { getState } from "../app.js";
import { h, clear } from "./dom.js";
import { dayLabel } from "../time.js";
import { homeTargets, missingFields } from "../night.js";

const EVENING_KEYS = ["naps", "caffeine", "stressors", "sleepiness", "fatigue"];
const DAY_MS = 86400000;

export function backupNudge(state, now = new Date()) {
  const nights = Object.values(state.nights);
  if (state.lastBackupAt) {
    const last = Date.parse(state.lastBackupAt);
    const days = Math.floor((now - last) / DAY_MS);
    const dirty = nights.some((n) => Date.parse(n.updatedAt) > last);
    return dirty && days >= 3 ? `Last backup ${days} days ago — back up now` : null;
  }
  return nights.length >= 3 ? "Not backed up yet — back up now" : null;
}

function nightButton(n) {
  const missing = missingFields(n);
  const eveningDone = !missing.some((k) => EVENING_KEYS.includes(k));
  const half = eveningDone ? "morning" : "evening";
  return h("button", { class: "night", onclick: () => { location.hash = `#/${half}/${n.date}`; } },
    h("span", {}, dayLabel(n.date)),
    missing.length
      ? h("span", { class: "tag" }, `incomplete · ${missing.length} missing`)
      : h("span", { class: "ok" }, "complete"));
}

export function render(root) {
  const state = getState();
  const now = new Date();
  clear(root);

  if (state.recovery) {
    if (state.recovery.ok) {
      const note = h("div", { class: "notice" },
        "Your saved diary data couldn't be read. A copy was kept so it can be recovered — restore from a backup in Settings.",
        h("div", {}, h("button", { onclick: () => { delete state.recovery; note.remove(); } }, "Dismiss")));
      root.append(note);
    } else {
      root.append(h("div", { class: "notice" },
        "Your saved diary data couldn't be read and a copy could not be saved. Don't enter new data yet; restore from a backup in Settings."));
    }
  }

  root.append(h("h1", {}, "Sleep Diary"));

  // Labels and order come from the clock now; the target date is worked out
  // again at tap time, in case this screen has been open since last night.
  const t = homeTargets(now, state.nights);
  const go = (kind) => (e) => {
    e.preventDefault();
    const fresh = homeTargets(new Date(), getState().nights);
    location.hash = `#/${kind}/${kind === "morning" ? fresh.morningDate : fresh.eveningDate}`;
  };
  const ev = (cls) => h("a", { class: `btn ${cls}`, href: `#/evening/${t.eveningDate}`, onclick: go("evening") }, "Before bed");
  const mo = (cls) => h("a", { class: `btn ${cls}`, href: `#/morning/${t.morningDate}`, onclick: go("morning") }, "This morning");
  if (t.primary === "morning") root.append(mo("btn-primary"), ev("btn-secondary"));
  else root.append(ev("btn-primary"), mo("btn-secondary"));

  const nudge = backupNudge(state, now);
  if (nudge) root.append(h("div", { class: "notice nudge", style: "margin-top:16px" }, h("a", { href: "#/settings" }, nudge)));

  root.append(h("h2", {}, "Recorded nights"));
  const nights = Object.values(state.nights).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!nights.length) root.append(h("p", { class: "empty" }, "No nights recorded yet."));
  else root.append(h("ul", { class: "night-list" }, nights.map((n) => h("li", {}, nightButton(n)))));

  root.append(h("div", { class: "footer" }, h("a", { href: "#/export" }, "Export"), h("a", { href: "#/settings" }, "Settings")));
}
