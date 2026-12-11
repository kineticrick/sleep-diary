import { getState, update } from "../app.js";
import { h, clear } from "./dom.js";
import { dayLabel } from "../time.js";
import { serializeBackup, parseBackup, mergeBackup, backupFilename } from "../backup.js";
import { saveFile, shareFiles } from "../export.js";
import { field } from "./widgets.js";

export function render(root, _params, notice = "") {
  const state = getState();
  const s = state.settings;
  clear(root);

  const name = h("input", { type: "text", "aria-label": "Name", autocomplete: "name" });
  name.value = s.name ?? "";
  const apptDate = h("input", { type: "date", "aria-label": "Next appointment date" });
  apptDate.value = s.apptDate ?? "";
  const apptTime = h("input", { type: "time", "aria-label": "Next appointment time" });
  apptTime.value = s.apptTime ?? "";
  const doctor = h("input", { type: "text", "aria-label": "Doctor" });
  doctor.value = s.doctor ?? "";
  const whoop = h("input", { type: "checkbox", id: "whoop-toggle" });
  whoop.checked = s.includeWhoop !== false;

  const saveMsg = h("p", { class: "hint", role: "status" });
  function save() {
    const ok = update((cur) => ({
      ...cur,
      settings: {
        ...cur.settings,
        name: name.value.trim(),
        apptDate: apptDate.value,
        apptTime: apptTime.value,
        doctor: doctor.value.trim(),
        includeWhoop: whoop.checked === true,
      },
    }));
    saveMsg.textContent = ok ? "Saved." : "";
  }

  // Backup
  const backupMsg = h("p", { class: "hint", role: "status" });
  function markBackedUp() {
    return update((cur) => ({ ...cur, lastBackupAt: new Date().toISOString() }));
  }
  function backupNow() {
    const now = new Date();
    const cur = getState();
    saveFile(new Blob([serializeBackup(cur, now)], { type: "application/json" }), backupFilename(now));
    backupMsg.textContent = markBackedUp() ? "Backup saved to your Downloads." : "";
  }
  async function shareBackup() {
    const now = new Date();
    const file = new File([serializeBackup(getState(), now)], backupFilename(now), { type: "application/json" });
    const ok = await shareFiles([file], "Sleep Diary backup");
    if (ok === true) backupMsg.textContent = markBackedUp() ? "Backup shared." : "";
    else if (ok === "retry") backupMsg.textContent = "Tap Share backup… again.";
    else backupMsg.textContent = "Sharing isn't available or was cancelled. Use Back up now instead.";
  }

  // Restore
  const restoreBox = h("div", {});
  const fileInput = h("input", { type: "file", accept: ".json,application/json", "aria-label": "Backup file", style: "width:100%" });
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    if (!file) return;
    clear(restoreBox);
    let merged, incoming;
    try {
      incoming = parseBackup(await file.text());
      merged = mergeBackup(getState(), incoming);
    } catch (e) {
      restoreBox.append(h("p", { class: "notice", role: "alert" }, e?.message || "This file isn't a Sleep Diary backup."));
      fileInput.value = "";
      return;
    }
    const apply = () => {
      let count = 0;
      const ok = update((fresh) => {
        const next = { ...mergeBackup(fresh, incoming).state };
        delete next.recovery;
        count = Object.keys(next.nights).length;
        return next;
      });
      if (ok) {
        render(root, {}, `Restored. ${count} night${count === 1 ? "" : "s"} in your diary.`);
      }
    };
    if (merged.conflicts.length) {
      const n = merged.conflicts.length;
      restoreBox.append(h("div", { class: "notice", role: "alert" },
        `${n} night${n === 1 ? "" : "s"} will be replaced by the backup's version: ${merged.conflicts.map(dayLabel).join(", ")}`,
        h("div", { class: "row" },
          h("button", { type: "button", onclick: apply }, "Confirm"),
          h("button", { type: "button", onclick: () => { clear(restoreBox); fileInput.value = ""; } }, "Cancel"))));
    } else apply();
  });

  root.append(
    h("h1", {}, "Settings"),
    field("Name", name),
    field("Next appointment", h("div", { class: "row" }, apptDate, apptTime)),
    field("Doctor", doctor),
    h("label", { class: "row", for: "whoop-toggle", style: "margin-top:16px;min-height:48px" }, whoop, h("span", {}, "Include Whoop column in exports")),
    h("button", { type: "button", class: "btn-primary save", onclick: save }, "Save settings"),
    saveMsg,
    field("Backup",
      h("p", { class: "hint" }, "Your diary lives only on this phone. Back it up regularly."),
      h("div", { class: "row" },
        h("button", { type: "button", onclick: backupNow }, "Back up now"),
        h("button", { type: "button", onclick: shareBackup }, "Share backup…")),
      backupMsg),
    field("Restore from backup", fileInput, restoreBox, h("p", { class: "hint", role: "status" }, notice)),
    h("div", { class: "footer" }, h("a", { href: "#/" }, "Home")));
}
