// Export screen: pick a range, preview page 1, save/share PDF + PNGs, or show a table.
import { getState } from "../app.js";
import { h, clear } from "./dom.js";
import { addDays } from "../time.js";
import { buildPages } from "../layout.js";
import { renderPage } from "../render.js";
import { canvasToPngBlob, createPdf, exportBaseName, saveFile, shareFiles } from "../export.js";
import { validDate } from "./widgets.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function canShareFiles() {
  try {
    const probe = new File(["x"], "x.png", { type: "image/png" });
    return !!navigator.canShare?.({ files: [probe] });
  } catch {
    return false;
  }
}

// The same rows as the export, as an HTML table (text nodes only).
function tableView(model) {
  const cols = model.columns;
  const count = (sec) => cols.filter((c) => c.section === sec).length;
  const superRow = h("tr", {},
    h("th", { colspan: String(count("evening")), class: "sec" }, "Complete these items shortly before going to bed"),
    h("th", { colspan: String(count("morning")), class: "sec sec-start" }, "Complete these items soon after getting out of bed to start the day"),
    count("device") ? h("th", { colspan: String(count("device")), class: "device" }, "") : null);
  const headRow = h("tr", {}, cols.map((c, i) =>
    h("th", { class: cellClass(cols, i) }, c.header)));
  const body = model.pages.flatMap((p) => p.rows).map((cells) =>
    h("tr", {}, cells.map((t, i) => h(i === 0 ? "th" : "td", { class: cellClass(cols, i), scope: i === 0 ? "row" : null }, t))));
  return h("div", { class: "table-wrap" },
    h("table", { class: "diary" }, h("thead", {}, superRow, headRow), h("tbody", {}, body)));
}

function cellClass(cols, i) {
  const c = cols[i];
  const cls = [`col-${c.key}`];
  if (c.section === "device") cls.push("device");
  if (c.section === "morning" && cols[i - 1]?.section === "evening") cls.push("sec-start");
  return cls.join(" ");
}

export function render(root) {
  const state = getState();
  const dates = Object.keys(state.nights ?? {}).sort();
  clear(root);
  root.append(h("h1", {}, "Export"));

  if (!dates.length) {
    root.append(
      h("p", { class: "empty" }, "No nights recorded yet. Fill in an evening or morning entry first, then come back to export."),
      h("div", { class: "footer" }, h("a", { href: "#/" }, "Home")));
    return;
  }

  const latest = dates[dates.length - 1];
  const fromIn = h("input", { type: "date", "aria-label": "From (first night)" });
  const toIn = h("input", { type: "date", "aria-label": "To (last night)" });
  fromIn.value = addDays(latest, -13);
  toIn.value = latest;

  const warnings = h("div", { role: "status" });
  const previewBox = h("div", { class: "preview" });
  const msg = h("p", { class: "hint", role: "status" });
  const tableBox = h("div", {});
  const saveBtn = h("button", { type: "button", class: "btn-primary" }, "Save PDF + images");
  const shareBtn = h("button", { type: "button", class: "btn-secondary" }, "Share…");
  const tableBtn = h("button", { type: "button", class: "btn-secondary", "aria-expanded": "false" }, "Show as table");
  shareBtn.hidden = !canShareFiles();

  // Current export: model plus a cached promise for its encoded files. Only two page-sized
  // canvases ever exist: the page-1 preview and one reused off-screen canvas for encoding.
  let cur = null;
  const preview = h("canvas", { "aria-label": "Preview of page 1" });
  const work = document.createElement("canvas");
  const STALE = Symbol("stale");

  function setEnabled(on) {
    saveBtn.disabled = !on;
    tableBtn.disabled = !on;
    shareBtn.disabled = true;
    shareBtn.textContent = on ? "Preparing…" : "Share…";
  }

  const overflowNote = (i) => h("p", { class: "notice" }, `Some text was shortened to fit on page ${i + 1} — check the night's entry.`);

  function regenerate() {
    cur = null;
    clear(warnings);
    clear(previewBox);
    clear(tableBox);
    tableBtn.setAttribute("aria-expanded", "false");
    tableBtn.textContent = "Show as table";
    msg.textContent = "";
    const from = fromIn.value;
    const to = toIn.value;
    if (!validDate(from) || !validDate(to)) {
      warnings.append(h("p", { class: "notice" }, "Pick both dates."));
      setEnabled(false);
      return;
    }
    if (from > to) {
      warnings.append(h("p", { class: "notice" }, "The first night must be on or before the last night."));
      setEnabled(false);
      return;
    }
    const model = buildPages(state.nights, state.settings, { from, to });
    if (!model.pages.length) {
      warnings.append(h("p", { class: "notice" }, "No nights recorded in this range."));
      setEnabled(false);
      return;
    }
    // Only page 1 is drawn now; the rest are drawn one at a time when the files are built.
    if (renderPage(preview, model, 0).overflow) warnings.append(overflowNote(0));
    const n = model.pages.length;
    previewBox.append(preview, h("p", { class: "hint" }, `Page 1 of ${n} shown. ${n} page${n === 1 ? "" : "s"} will be saved.`));
    const c = { model, base: exportBaseName(from, to), files: null, ready: null };
    cur = c;
    setEnabled(true);
    // Build ahead of time so Share… can call navigator.share straight from the tap.
    setTimeout(() => {
      if (c !== cur) return;
      files(c).then((list) => markReady(c, list), (e) => {
        if (e === STALE || c !== cur) return;
        shareBtn.textContent = "Share…"; // stays disabled; Save retries the build
        msg.textContent = e?.message || "Couldn't create the files.";
      });
    }, 50);
  }

  function markReady(c, list) {
    if (c !== cur) return;
    c.ready = list;
    shareBtn.disabled = false;
    shareBtn.textContent = "Share…";
  }

  // Renders each page onto the shared off-screen canvas, adds it to the PDF and encodes its
  // PNG, keeping only Blobs. Stops as soon as the range changes.
  async function build(c) {
    const pdf = createPdf();
    const pngs = [];
    for (let i = 0; i < c.model.pages.length; i++) {
      if (c !== cur) throw STALE;
      const r = renderPage(work, c.model, i);
      pdf.addCanvas(work);
      pngs.push(await canvasToPngBlob(work)); // toBlob snapshots the bitmap when called
      if (c !== cur) throw STALE;
      if (r.overflow && i > 0) warnings.append(overflowNote(i)); // page 1 was flagged by the preview
    }
    return [
      new File([pdf.toBlob()], `${c.base}.pdf`, { type: "application/pdf" }),
      ...pngs.map((b, i) => new File([b], `${c.base}_p${i + 1}.png`, { type: "image/png" })),
    ];
  }

  function files(c) {
    if (!c.files) {
      c.files = build(c);
      c.files.catch(() => { if (c.files) c.files = null; });
    }
    return c.files;
  }

  saveBtn.addEventListener("click", async () => {
    if (!cur) return;
    const c = cur;
    msg.textContent = "Preparing files…";
    try {
      const list = await files(c);
      if (c !== cur) return;
      markReady(c, list);
      for (let i = 0; i < list.length; i++) {
        if (i > 0) await sleep(300);
        saveFile(list[i], list[i].name);
      }
      if (c === cur) msg.textContent = `Saved to your Downloads: ${list.map((f) => f.name).join(", ")}`;
    } catch (e) {
      if (e !== STALE && c === cur) msg.textContent = e?.message || "Couldn't create the files.";
    }
  });

  // Enabled only once the files are ready, so the share call happens within the tap.
  shareBtn.addEventListener("click", async () => {
    const c = cur;
    if (!c?.ready) return;
    const r = await shareFiles(c.ready, "Sleep Diary");
    if (c !== cur) return;
    if (r === true) msg.textContent = "Shared.";
    else if (r === "retry") msg.textContent = "Tap Share again.";
    else msg.textContent = "Sharing isn't available or was cancelled. Use Save PDF + images instead.";
  });

  tableBtn.addEventListener("click", () => {
    if (!cur) return;
    const open = tableBtn.getAttribute("aria-expanded") === "true";
    clear(tableBox);
    if (!open) tableBox.append(tableView(cur.model));
    tableBtn.setAttribute("aria-expanded", String(!open));
    tableBtn.textContent = open ? "Show as table" : "Hide table";
  });

  fromIn.addEventListener("change", regenerate);
  toIn.addEventListener("change", regenerate);

  root.append(
    h("div", { class: "range" },
      h("label", {}, h("span", { class: "hint" }, "First night"), fromIn),
      h("label", {}, h("span", { class: "hint" }, "Last night"), toIn)),
    warnings,
    previewBox,
    saveBtn,
    shareBtn,
    msg,
    tableBtn,
    tableBox,
    h("div", { class: "footer" }, h("a", { href: "#/" }, "Home")));
  regenerate();
}
