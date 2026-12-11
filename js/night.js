import { minutesBetween, isoDate, addDays } from './time.js';

export function emptyNight(date) {
  return { date, evening: null, morning: null, updatedAt: new Date().toISOString() };
}

export function awakeningSummary(a) {
  if (!a) return { count: 0, totalMin: 0 };
  if (a.mode === 'list') {
    const d = a.durations ?? [];
    return { count: d.length, totalMin: d.reduce((s, x) => s + x, 0) };
  }
  return { count: a.count ?? 0, totalMin: a.totalMin ?? 0 };
}

export function suggestedTotalSleep(morning) {
  if (!morning || !morning.bedTime || !morning.upTime) return null;
  const v = minutesBetween(morning.bedTime, morning.upTime)
    - (morning.latencyMin ?? 0)
    - awakeningSummary(morning.awakenings).totalMin;
  return Math.max(0, v);
}

export function eveningDefaultDate(now) {
  const today = isoDate(now);
  return now.getHours() < 5 ? addDays(today, -1) : today;
}

export function morningDefaultDate(now) {
  return addDays(isoDate(now), -1);
}

const EVENING_KEYS = ['naps', 'caffeine', 'stressors', 'sleepiness', 'fatigue'];
const MORNING_KEYS = ['bedTime', 'latencyMin', 'awakenings', 'upTime', 'totalSleepMin'];

const nonBlank = (s) => typeof s === 'string' && s.trim() !== '';
const present = (v) => v !== null && v !== undefined;

export function missingFields(night) {
  const missing = [];
  const e = night.evening;
  if (!e) missing.push(...EVENING_KEYS);
  else {
    if (!(e.noNaps || (e.naps ?? []).length >= 1)) missing.push('naps');
    if (!nonBlank(e.caffeine)) missing.push('caffeine');
    if (!nonBlank(e.stressors)) missing.push('stressors');
    if (!present(e.sleepiness)) missing.push('sleepiness');
    if (!present(e.fatigue)) missing.push('fatigue');
  }
  const m = night.morning;
  if (!m) missing.push(...MORNING_KEYS);
  else {
    if (!m.bedTime) missing.push('bedTime');
    if (!present(m.latencyMin)) missing.push('latencyMin');
    if (!present(m.awakenings)) missing.push('awakenings');
    if (!m.upTime) missing.push('upTime');
    if (!present(m.totalSleepMin)) missing.push('totalSleepMin');
  }
  return missing;
}

export function homeAction(now, nights) {
  const h = now.getHours();
  if (h >= 5 && h < 15) {
    const n = nights[morningDefaultDate(now)];
    if (!n || !n.morning) return 'morning';
  }
  return 'evening';
}

// What the home screen's two buttons point at, for the clock `now`.
// Call it at click time too, so a home screen left open overnight never files
// a morning entry under a stale date.
export function homeTargets(now, nights) {
  return {
    primary: homeAction(now, nights),
    eveningDate: eveningDefaultDate(now),
    morningDate: morningDefaultDate(now),
  };
}
