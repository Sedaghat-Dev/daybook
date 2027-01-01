import { locale } from './i18n.js';

// The app began with 2027 and moves on with the calendar; earlier years stay to look back on.
export const FIRST = 2027;
export const thisYear = () => Math.max(FIRST, new Date().getFullYear());

const pad = (n) => String(n).padStart(2, '0');
export const key = (m, d) => `${YEAR}-${pad(m + 1)}-${pad(d)}`;
export const daysIn = (m) => new Date(YEAR, m + 1, 0).getDate();

// the year on show, and every day of it
export let YEAR;
export let ALL;
export function showYear(year) {
  YEAR = year;
  ALL = Array.from({ length: 12 }, (_, m) =>
    Array.from({ length: daysIn(m) }, (_, d) => key(m, d + 1))).flat();
}
showYear(thisYear());

export const todayKey = () => {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
};
// Today, held inside the year on show so new entries always have a place to go.
export const nearestDay = () => {
  const t = todayKey();
  return t < ALL[0] ? ALL[0] : t > ALL.at(-1) ? ALL.at(-1) : t;
};

// where a new piece of writing is dated: today, whichever year is on show
export const newDay = () => (todayKey() < `${FIRST}-01-01` ? `${FIRST}-01-01` : todayKey());

const parse = (k) => new Date(`${k}T12:00:00`);
// a day from another year says which
const dated = (k) => (Number(k.slice(0, 4)) === thisYear() ? {} : { year: 'numeric' });
export const label = (k) =>
  parse(k).toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric', ...dated(k) }).toLowerCase();
export const short = (k) =>
  parse(k).toLocaleDateString(locale(), { month: 'short', day: 'numeric', ...dated(k) }).toLowerCase();
export const monthName = (m) =>
  new Date(YEAR, m, 1).toLocaleDateString(locale(), { month: 'long' }).toLowerCase();
