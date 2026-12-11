import { loadState, saveState, STORAGE_KEY } from "./store.js";
import { h, clear } from "./ui/dom.js";

let state = loadState();

export function getState() { return state; }

function showBanner(msg) {
  const b = document.getElementById("banner");
  if (!b) return;
  b.textContent = msg || "";
  b.hidden = !msg;
}

// Saves; on failure keeps the old state and shows a persistent banner.
export function commit(newState) {
  const r = saveState(newState);
  if (!r.ok) {
    showBanner("Couldn't save — your entry is still on screen. Try again.");
    return false;
  }
  state = newState;
  showBanner("");
  return true;
}

// Read-modify-write against what is in storage right now, not this document's
// copy: another open copy of the app (installed app + browser tab) may have
// saved since this one loaded. fn receives the fresh state and returns the next.
export function update(fn) {
  const fresh = loadState();
  if (state.recovery && !fresh.recovery) fresh.recovery = state.recovery;
  state = fresh;
  return commit(fn(fresh));
}

export function currentPath() {
  return location.hash.replace(/^#/, "") || "/";
}
const onHome = () => currentPath() === "/";

// Route table: pattern -> lazy screen module loader. Later tasks only add the module.
const ROUTES = [
  { re: /^\/$/, load: () => import("./ui/home.js"), params: () => ({}) },
  { re: /^\/evening\/(\d{4}-\d{2}-\d{2})$/, load: () => import("./ui/evening.js"), params: (m) => ({ date: m[1] }) },
  { re: /^\/morning\/(\d{4}-\d{2}-\d{2})$/, load: () => import("./ui/morning.js"), params: (m) => ({ date: m[1] }) },
  { re: /^\/export$/, load: () => import("./ui/exportScreen.js"), params: () => ({}) },
  { re: /^\/settings$/, load: () => import("./ui/settings.js"), params: () => ({}) },
];

function comingSoon(root) {
  clear(root);
  root.append(
    h("h1", {}, "Coming soon"),
    h("p", { class: "empty" }, "This screen isn't built yet."),
    h("a", { class: "btn", href: "#/" }, "Back to home")
  );
}

let navToken = 0;
async function route() {
  const token = ++navToken;
  const root = document.getElementById("app");
  const path = currentPath();
  if (path === "/" && reloadOnHome) { location.reload(); return; }
  const r = ROUTES.find((x) => x.re.test(path));
  if (!r) { location.hash = "#/"; return; }
  let mod = null;
  try { mod = await r.load(); } catch { mod = null; }
  if (token !== navToken) return;
  window.scrollTo(0, 0);
  if (mod && typeof mod.render === "function") {
    clear(root);
    mod.render(root, r.params(path.match(r.re)));
  } else comingSoon(root);
}

window.addEventListener("hashchange", route);

// Home's buttons depend on the clock: redraw it when the app comes back into
// view (left open overnight, restored from the back/forward cache). Form screens
// are left alone so nothing being typed is thrown away.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && onHome()) route();
});
window.addEventListener("pageshow", (e) => { if (e.persisted && onHome()) route(); });

// Another open copy of the app saved: pick up its data.
window.addEventListener("storage", (e) => {
  if (e.key !== STORAGE_KEY && e.key !== null) return;
  const recovery = state.recovery;
  state = loadState();
  if (recovery && !state.recovery) state.recovery = recovery;
  if (onHome()) route();
});

// A new service worker took over. Reload to run one consistent version of the
// code, but never under a half-filled form: wait until the user is back home.
let reloadOnHome = false;
navigator.storage?.persist?.();
if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller; // first install: nothing stale to replace
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) return;
    if (onHome()) location.reload();
    else reloadOnHome = true;
  });
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
route();
