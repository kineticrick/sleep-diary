// Draws one export page (the paper form's layout) onto a canvas.
// The same canvases feed both the PNG and the PDF, so the two never drift.
import { fitText } from "./layout.js";

// US Letter landscape at 200 dpi.
export const PAGE_PX = { w: 2200, h: 1700 };

const FONT = "Arial, Helvetica, sans-serif";
const INK = "#000";
const MARGIN = 64;
const ROWS = 7;
const DEVICE_GAP = 28;
const CELL_PAD = 10;

const LEGEND_TITLE = [
  { text: "AVERAGE SLEEPINESS AND FATIGUE RATING CONSIDERING " },
  { text: "THE WHOLE DAY", underline: true },
  { text: " (not just how you feel upon awakening)" }, // form prints ", not just … awakening)"; paren balanced here
];

// The paper form's five numbered instructions, verbatim. Runs carry its emphasis.
const INSTRUCTIONS = [
  [{ text: "Each day before going to bed, please take a few minutes to fill out the left side of the sleep diary.  Sleepiness and fatigue ratings = average level across the day." }],
  [
    { text: "When you get out of bed for the day, complete the right side of the sleep diary.  * “Amount of time awake”: this is all the time you spent awake during the night, from the first time you awakened to the time you got out of bed.  It " },
    { text: "does not", underline: true },
    { text: " include the time it took you to fall asleep initially." },
  ],
  [
    { text: "It’s important that you " },
    { text: "don’t watch the clock during the night to fill this out", bold: true, underline: true },
    { text: "; it’s fine to estimate the times in the morning." },
  ],
  [{ text: "Unless told otherwise by your sleep clinician, please use your own estimations, not the estimations from an electronic device (such as a FitBit, AppleWatch, or other)." }],
  [{ text: "Please fill out each box.  We can assist you more accurately with complete information." }],
];

const fontStr = (px, bold = false) => `${bold ? "bold " : ""}${px}px ${FONT}`;

function makeMeasure(ctx, bold = false) {
  return (text, px) => {
    ctx.font = fontStr(px, bold);
    return ctx.measureText(text).width;
  };
}

function line(ctx, x1, y1, x2, y2, width, color = INK) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// Fits text into a box (wrapping, shrinking) and draws it. Returns fitText's overflow.
function drawCell(ctx, text, x, y, w, h, { align = "left", bold = false, maxFont = 30, minFont = 16 } = {}) {
  if (!text) return false;
  const boxW = w - CELL_PAD * 2;
  const boxH = h - CELL_PAD * 2;
  const measure = makeMeasure(ctx, bold);
  // Don't let a size win by splitting a word ("sleepine|ss"): cap the size so the longest word fits.
  const words = String(text).split(/\s+/).filter(Boolean);
  let cap = maxFont;
  while (cap > minFont && words.some((w) => measure(w, cap) > boxW)) cap--;
  const fit = fitText(text, boxW, boxH, measure, { maxFont: cap, minFont: Math.min(minFont, cap), lineHeight: 1.2 });
  const lh = fit.fontPx * 1.2;
  ctx.font = fontStr(fit.fontPx, bold);
  ctx.fillStyle = INK;
  ctx.textBaseline = "middle";
  ctx.textAlign = align;
  const tx = align === "center" ? x + w / 2 : x + CELL_PAD;
  let ty = y + h / 2 - (fit.lines.length * lh) / 2 + lh / 2;
  for (const l of fit.lines) { ctx.fillText(l, tx, ty); ty += lh; }
  ctx.textAlign = "left";
  return fit.overflow;
}

// Greedy word wrap over styled runs. Returns lines of [{text, bold, underline}].
function wrapRuns(ctx, runs, px, maxW) {
  const words = [];
  for (const r of runs) {
    for (const part of r.text.split(/(\s+)/)) if (part) words.push({ ...r, text: part });
  }
  const lines = [];
  let cur = [];
  let curW = 0;
  for (const wd of words) {
    ctx.font = fontStr(px, wd.bold);
    const ww = ctx.measureText(wd.text).width;
    const isSpace = /^\s+$/.test(wd.text);
    if (!isSpace && curW + ww > maxW && cur.length) {
      while (cur.length && /^\s+$/.test(cur[cur.length - 1].text)) cur.pop();
      lines.push(cur);
      cur = [];
      curW = 0;
    }
    if (isSpace && !cur.length) continue;
    cur.push({ ...wd, w: ww });
    curW += ww;
  }
  if (cur.length) lines.push(cur);
  return lines;
}

function drawRunLine(ctx, segs, x, y, px) {
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK;
  for (const s of segs) {
    ctx.font = fontStr(px, s.bold);
    ctx.fillText(s.text, x, y);
    if (s.underline) line(ctx, x, y + 3, x + s.w, y + 3, s.bold ? 2 : 1.5);
    x += s.w;
  }
}

function header(ctx, meta, pageIndex, pageCount, pageRange) {
  const right = PAGE_PX.w - MARGIN;
  ctx.fillStyle = INK;
  ctx.textBaseline = "alphabetic";
  ctx.font = fontStr(52, true);
  ctx.textAlign = "left";
  ctx.fillText(meta.title || "Sleep Diary", MARGIN, MARGIN + 46);
  ctx.font = fontStr(28);
  ctx.textAlign = "right";
  ctx.fillText(`Nights: ${pageRange || meta.rangeText}    Page ${pageIndex + 1} of ${pageCount}`, right, MARGIN + 42);
  ctx.textAlign = "left";

  const parts = [];
  if (meta.name) parts.push(`Name: ${meta.name}`);
  if (meta.apptText) parts.push(`Next appointment: ${meta.apptText}`);
  if (meta.doctor) parts.push(/^dr\b\.?/i.test(meta.doctor) ? meta.doctor : `Dr. ${meta.doctor}`);
  if (parts.length) {
    ctx.font = fontStr(30);
    ctx.fillText(parts.join("        "), MARGIN, MARGIN + 100);
  }
  return MARGIN + 128; // y where the table starts
}

function legend(ctx, top) {
  const x = MARGIN;
  const w = PAGE_PX.w - MARGIN * 2;
  const h = 150;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, top, w, h);

  // Title, centered.
  const px = 24;
  const segs = wrapRuns(ctx, LEGEND_TITLE, px, w)[0];
  const titleW = segs.reduce((a, s) => a + s.w, 0);
  drawRunLine(ctx, segs, x + (w - titleW) / 2, top + 34, px);

  // Scale: labels at left, 0..10 spread evenly, anchors over 0, 5 and 10.
  const labelX = x + 24;
  const scaleL = x + 520;
  const scaleR = x + w - 200;
  const step = (scaleR - scaleL) / 10;
  const at = (i) => scaleL + step * i;
  ctx.font = fontStr(24);
  ctx.fillStyle = INK;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText("SLEEPINESS:", labelX, top + 70);
  ctx.fillText("FATIGUE:", labelX, top + 134);
  ctx.textAlign = "center";
  [["Extremely alert", 0], ["Neutral", 5], ["Extremely sleepy", 10]].forEach(([t, i]) => ctx.fillText(t, at(i), top + 70));
  ctx.font = fontStr(26, true);
  for (let i = 0; i <= 10; i++) ctx.fillText(String(i), at(i), top + 103);
  ctx.font = fontStr(24);
  [["Extremely energetic", 0], ["Neutral", 5], ["Very fatigued", 10]].forEach(([t, i]) => ctx.fillText(t, at(i), top + 134));
  ctx.textAlign = "left";
  return top + h;
}

function instructions(ctx, top) {
  const px = 23;
  const lh = 30;
  const numW = 40;
  const x = MARGIN;
  const maxW = PAGE_PX.w - MARGIN * 2 - numW;
  let y = top + px;
  INSTRUCTIONS.forEach((runs, i) => {
    ctx.font = fontStr(px);
    ctx.fillStyle = INK;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`${i + 1}.`, x, y);
    for (const segs of wrapRuns(ctx, runs, px, maxW)) {
      drawRunLine(ctx, segs, x + numW, y, px);
      y += lh;
    }
  });
  return y;
}

// Total height the bottom block (legend + instructions) needs; measured, not guessed.
function instructionsHeight(ctx) {
  const maxW = PAGE_PX.w - MARGIN * 2 - 40;
  return INSTRUCTIONS.reduce((n, runs) => n + wrapRuns(ctx, runs, 23, maxW).length, 0) * 30;
}

export function renderPage(canvas, model, pageIndex) {
  canvas.width = PAGE_PX.w;
  canvas.height = PAGE_PX.h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, PAGE_PX.w, PAGE_PX.h);

  const pageCount = Math.max(1, model.pages.length);
  const tableTop = header(ctx, model.meta, pageIndex, pageCount, model.pages[pageIndex]?.rangeText);

  // Vertical budget: header | table | legend | instructions.
  const instrH = instructionsHeight(ctx);
  const legendH = 150;
  const bottom = PAGE_PX.h - MARGIN + 10;
  const instrTop = bottom - instrH - 6;
  const legendTop = instrTop - 18 - legendH;
  const tableBottom = legendTop - 24;
  const superH = 50;
  const headH = 104;
  const bodyTop = tableTop + superH + headH;
  const rowH = (tableBottom - bodyTop) / ROWS;

  // Column x positions; the device column sits after a gap, like a margin note.
  const cols = model.columns;
  const hasDevice = cols.some((c) => c.section === "device");
  const usable = PAGE_PX.w - MARGIN * 2 - (hasDevice ? DEVICE_GAP : 0);
  const unit = usable / cols.reduce((a, c) => a + c.width, 0);
  let cx = MARGIN;
  const xs = cols.map((c) => {
    if (c.section === "device") cx += DEVICE_GAP;
    const x = cx;
    cx += c.width * unit;
    return { x, w: c.width * unit };
  });
  const formCols = cols.map((c, i) => ({ ...c, ...xs[i] })).filter((c) => c.section !== "device");
  const devCols = cols.map((c, i) => ({ ...c, ...xs[i], i })).filter((c) => c.section === "device");
  const formL = MARGIN;
  const formR = formCols[formCols.length - 1].x + formCols[formCols.length - 1].w;
  const eveEnd = formCols.filter((c) => c.section === "evening").reduce((a, c) => Math.max(a, c.x + c.w), formL);

  // Super-header.
  drawCell(ctx, "Complete these items shortly before going to bed", formL, tableTop, eveEnd - formL, superH, { align: "center", maxFont: 26 });
  drawCell(ctx, "Complete these items soon after getting out of bed to start the day", eveEnd, tableTop, formR - eveEnd, superH, { align: "center", maxFont: 26 });

  // Column headers.
  formCols.forEach((c) => drawCell(ctx, c.header, c.x, tableTop + superH, c.w, headH, { align: "center", maxFont: 25 }));
  devCols.forEach((c) => drawCell(ctx, c.header, c.x, tableTop, c.w, superH + headH, { align: "center", maxFont: 25 }));

  // Body rows (always 7, blank when there are fewer nights, like the paper form).
  const rows = model.pages[pageIndex]?.rows ?? [];
  let overflow = false;
  for (let r = 0; r < ROWS; r++) {
    const cells = rows[r];
    if (!cells) continue;
    const y = bodyTop + r * rowH;
    cols.forEach((c, i) => {
      const center = c.section !== "evening" || c.key === "sleepiness" || c.key === "fatigue";
      if (drawCell(ctx, cells[i] ?? "", xs[i].x, y, xs[i].w, rowH, { align: center ? "center" : "left" })) overflow = true;
    });
  }

  // Grid: thin inner lines, heavy outline and section divider.
  for (let r = 0; r <= ROWS; r++) line(ctx, formL, bodyTop + r * rowH, formR, bodyTop + r * rowH, 1.5);
  line(ctx, formL, tableTop + superH, formR, tableTop + superH, 1.5);
  formCols.forEach((c, i) => { if (i > 0) line(ctx, c.x, tableTop + superH, c.x, tableBottom, 1.5); });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.strokeRect(formL, tableTop, formR - formL, tableBottom - tableTop);
  line(ctx, eveEnd, tableTop, eveEnd, tableBottom, 4);

  const grey = "#8a8a8a";
  devCols.forEach((c) => {
    for (let r = 0; r <= ROWS; r++) line(ctx, c.x, bodyTop + r * rowH, c.x + c.w, bodyTop + r * rowH, 1, grey);
    ctx.strokeStyle = grey;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(c.x, tableTop, c.w, tableBottom - tableTop);
  });

  legend(ctx, legendTop);
  instructions(ctx, instrTop);
  return { overflow };
}
