// File output helpers: download, share, and PNG/PDF encoding of rendered pages.

// Downloads a Blob as a file via a temporary <a download>.
export function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000); // Android Chrome may fetch the blob lazily
}

// Opens the system share sheet with files.
// Returns true if shared, false if unsupported or cancelled, and "retry" when the browser
// refused because the tap's user activation had expired (NotAllowedError): tapping again works.
export async function shareFiles(files, title) {
  try {
    if (!navigator.canShare?.({ files })) return false;
    await navigator.share({ files, title });
    return true;
  } catch (e) {
    if (e && e.name === "NotAllowedError") return "retry";
    return false; // AbortError (cancelled) or any other failure
  }
}

// "sleep-diary_2026-12-09_to_2026-12-15"
export function exportBaseName(from, to) {
  return `sleep-diary_${from}_to_${to}`;
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't create the image."))), "image/png");
  });
}

// Incremental PDF: one landscape Letter page per addCanvas() call, the image filling the page.
// Lets callers reuse one canvas for every page instead of holding them all. Needs vendor/jspdf.umd.min.js.
export function createPdf() {
  const jsPDF = globalThis.jspdf?.jsPDF;
  if (!jsPDF) throw new Error("The PDF library didn't load. Reload the app and try again.");
  const doc = new jsPDF({ orientation: "landscape", unit: "in", format: "letter", compress: true });
  doc.setProperties({ title: "Sleep Diary" });
  let pages = 0;
  return {
    addCanvas(canvas) {
      if (pages > 0) doc.addPage();
      pages++;
      // Without a compression level jsPDF stores raw pixels (~15 MB/page); "FAST" deflates them.
      doc.addImage(canvas, "PNG", 0, 0, 11, 8.5, `page${pages}`, "FAST");
    },
    toBlob: () => doc.output("blob"),
  };
}

export function canvasesToPdfBlob(canvases) {
  const pdf = createPdf();
  canvases.forEach((c) => pdf.addCanvas(c));
  return pdf.toBlob();
}
