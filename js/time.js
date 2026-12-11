const pad = (n) => String(n).padStart(2, '0');

export function toMinutes(hhmm) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm));
  if (!m) throw new Error(`Invalid time: ${hhmm}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new Error(`Invalid time: ${hhmm}`);
  return h * 60 + min;
}

export function minutesBetween(start, end) {
  return (toMinutes(end) - toMinutes(start) + 1440) % 1440;
}

export function format12h(hhmm) {
  if (hhmm == null) return '';
  const total = toMinutes(hhmm);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h < 12 ? 'AM' : 'PM';
  return `${h % 12 || 12}:${pad(m)} ${suffix}`;
}

export function formatDuration(min) {
  if (min == null) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function isoDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, n) {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dayLabel(iso) {
  const d = parseIso(iso);
  return `${DAYS[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`;
}

// Hours (decimals allowed, e.g. "7.5") + minutes -> integer total minutes.
// Both blank -> null. A negative or non-numeric entry -> null.
export function hmToMinutes(h, m) {
  const parse = (v) => {
    if (v === '' || v == null) return { blank: true };
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? { n } : { bad: true };
  };
  const a = parse(h);
  const b = parse(m);
  if (a.bad || b.bad) return null;
  if (a.blank && b.blank) return null;
  return Math.round((a.n ?? 0) * 60) + Math.round(b.n ?? 0);
}
