import { dayKey } from '../store/LibraryContext.jsx';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LANGUAGE_LABELS = {
  telugu: 'Telugu', hindi: 'Hindi', tamil: 'Tamil', kannada: 'Kannada', malayalam: 'Malayalam',
  english: 'English', punjabi: 'Punjabi', marathi: 'Marathi', bengali: 'Bengali', bhojpuri: 'Bhojpuri',
  gujarati: 'Gujarati', urdu: 'Urdu', other: 'Other',
};

/** Monday 00:00 of the week `weeksAgo` weeks back. */
function weekStart(weeksAgo = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - weeksAgo * 7);
  return d;
}

/** Seconds listened per day, Mon..Sun, for this week (0) or last week (1). */
export function weekSeries(stats, weeksAgo = 0) {
  const start = weekStart(weeksAgo);
  const today = dayKey();
  return DAY_LABELS.map((label, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = dayKey(d);
    return { label, key, sec: stats.days[key]?.sec || 0, isToday: key === today, isFuture: key > today };
  });
}

function sumSince(stats, field, since) {
  const from = dayKey(since);
  return Object.entries(stats.days).reduce((n, [k, v]) => (k >= from ? n + (v[field] || 0) : n), 0);
}

/** Consecutive days with listening, ending today (or yesterday, if today has none yet). */
export function currentStreak(stats) {
  const d = new Date();
  const has = (date) => (stats.days[dayKey(date)]?.plays || 0) > 0 || (stats.days[dayKey(date)]?.sec || 0) > 0;
  if (!has(d)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (has(d) && n < 3650) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function summarize(stats, liked) {
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const totalSec = Object.values(stats.days).reduce((n, v) => n + (v.sec || 0), 0);
  return {
    plays: stats.plays,
    playsThisWeek: sumSince(stats, 'plays', weekAgo),
    favorites: liked.length,
    favoritesThisWeek: liked.filter((t) => t.likedAt && t.likedAt >= weekAgo.setHours(0, 0, 0, 0)).length,
    hours: totalSec / 3600,
    hoursThisWeek: sumSince(stats, 'sec', weekAgo) / 3600,
    streak: currentStreak(stats),
  };
}

export function formatHours(h) {
  if (h < 1) return `${Math.round(h * 60)}m`;
  return h < 10 ? h.toFixed(1) : Math.round(h).toString();
}
