import { format12h, formatDuration, dayLabel, addDays } from './time.js';
import { awakeningSummary } from './night.js';

export function COLUMNS(includeWhoop) {
  const cols = [
    { key: 'day', header: 'Day & Date', section: 'evening', width: 1.2 },
    { key: 'naps', header: 'Naps: start time & length', section: 'evening', width: 2 },
    { key: 'caffeine', header: 'Caffeine or alertness medications', section: 'evening', width: 3 },
    { key: 'stressors', header: 'Unusual stressors, alcohol, & medications for sleep', section: 'evening', width: 3 },
    { key: 'sleepiness', header: 'Daytime sleepiness', section: 'evening', width: 1 },
    { key: 'fatigue', header: 'Physical fatigue', section: 'evening', width: 1 },
    { key: 'bedTime', header: 'Time you went to bed', section: 'morning', width: 1.3 },
    { key: 'latency', header: 'Time it took to fall asleep', section: 'morning', width: 1.3 },
    { key: 'awakenings', header: 'Number of awakenings', section: 'morning', width: 1.1 },
    { key: 'awake', header: '*Amount of time awake', section: 'morning', width: 1.8 },
    { key: 'upTime', header: 'Time you got up for the day', section: 'morning', width: 1.3 },
    { key: 'totalSleep', header: 'Total sleep time', section: 'morning', width: 1.2 },
  ];
  if (includeWhoop) cols.push({ key: 'whoop', header: 'Whoop (device)', section: 'device', width: 1.2 });
  return cols;
}

const str = (v) => (v === null || v === undefined ? '' : String(v));

function napText(n) {
  const start = n && n.start ? format12h(n.start) : '';
  const len = n && n.minutes != null ? formatDuration(n.minutes) : '';
  if (start && len) return `${start} for ${len}`;
  return start || len;
}

export function rowCells(night, includeWhoop) {
  const e = night.evening;
  const m = night.morning;
  const cells = [dayLabel(night.date)];
  if (e) {
    cells.push(
      e.noNaps ? 'None' : (e.naps ?? []).map(napText).filter(Boolean).join('; '),
      e.caffeine ?? '',
      e.stressors ?? '',
      str(e.sleepiness),
      str(e.fatigue),
    );
  } else cells.push('', '', '', '', '');
  if (m) {
    let count = '';
    let awake = '';
    if (m.awakenings) {
      const s = awakeningSummary(m.awakenings);
      count = String(s.count);
      awake = formatDuration(s.totalMin);
      if (m.awakenings.mode === 'list' && (m.awakenings.durations ?? []).length > 1) {
        awake = `${s.totalMin} min (${m.awakenings.durations.join(', ')})`;
      }
    }
    cells.push(
      format12h(m.bedTime ?? null),
      formatDuration(m.latencyMin ?? null),
      count,
      awake,
      format12h(m.upTime ?? null),
      formatDuration(m.totalSleepMin ?? null),
    );
    if (includeWhoop) cells.push(formatDuration(m.whoopMin ?? null));
  } else {
    cells.push('', '', '', '', '', '');
    if (includeWhoop) cells.push('');
  }
  return cells;
}

export function paginate(nights, perPage = 7) {
  const sorted = [...nights].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const pages = [];
  for (let i = 0; i < sorted.length; i += perPage) pages.push(sorted.slice(i, i + perPage));
  return pages;
}

function wrap(text, boxW, fontPx, measure) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      if (line && measure(`${line} ${w}`, fontPx) <= boxW) { line = `${line} ${w}`; continue; }
      if (line) { lines.push(line); line = ''; }
      while (measure(w, fontPx) > boxW && w.length > 1) {
        let n = w.length - 1;
        while (n > 1 && measure(w.slice(0, n), fontPx) > boxW) n--;
        lines.push(w.slice(0, n));
        w = w.slice(n);
      }
      line = w;
    }
    lines.push(line);
  }
  return lines;
}

export function fitText(text, boxW, boxH, measure, { maxFont = 22, minFont = 12, lineHeight = 1.2 } = {}) {
  for (let px = maxFont; px >= minFont; px--) {
    const lines = wrap(text, boxW, px, measure);
    if (lines.length * px * lineHeight <= boxH) return { fontPx: px, lines, overflow: false };
  }
  const px = minFont;
  const lines = wrap(text, boxW, px, measure);
  const max = Math.max(1, Math.floor(boxH / (px * lineHeight)));
  const kept = lines.slice(0, max);
  let last = kept[kept.length - 1];
  while (last.length > 0 && measure(`${last}…`, px) > boxW) last = last.slice(0, -1);
  kept[kept.length - 1] = `${last}…`;
  return { fontPx: px, lines: kept, overflow: true };
}

export function buildPages(nights, settings, { from, to }) {
  const s = settings ?? {};
  const includeWhoop = s.includeWhoop !== false;
  const inRange = Object.values(nights ?? {}).filter((n) => n.date >= from && n.date <= to);
  // Like the paper form, a skipped night still gets its dated row (blank), so
  // gaps are visible. Only between the first and last recorded nights.
  const byDate = new Map(inRange.map((n) => [n.date, n]));
  const dates = [...byDate.keys()].sort();
  const span = [];
  if (dates.length) {
    for (let d = dates[0]; d <= dates[dates.length - 1]; d = addDays(d, 1)) {
      span.push(byDate.get(d) ?? { date: d, evening: null, morning: null });
    }
  }
  let apptText = '';
  if (s.apptDate) {
    apptText = dayLabel(s.apptDate);
    if (s.apptTime) apptText += ` at ${format12h(s.apptTime)}`;
  }
  return {
    meta: {
      title: 'Sleep Diary',
      name: s.name ?? '',
      apptText,
      doctor: s.doctor ?? '',
      rangeText: `${dayLabel(from)} – ${dayLabel(to)}`,
    },
    columns: COLUMNS(includeWhoop),
    pages: paginate(span).map((page) => ({
      rangeText: `${dayLabel(page[0].date)} – ${dayLabel(page[page.length - 1].date)}`,
      rows: page.map((n) => rowCells(n, includeWhoop)),
    })),
  };
}
