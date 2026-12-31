import { locale } from './i18n.js';

export const YEAR = 2027;

const pad = (n) => String(n).padStart(2, '0');
export const key = (m, d) => `${YEAR}-${pad(m + 1)}-${pad(d)}`;
export const daysIn = (m) => new Date(YEAR, m + 1, 0).getDate();
export const ALL = Array.from({ length: 12 }, (_, m) =>
  Array.from({ length: daysIn(m) }, (_, d) => key(m, d + 1))).flat();

export const todayKey = () => {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
};
// Today, held inside 2027 so new entries always have a place to go.
export const nearestDay = () => {
  const t = todayKey();
  return t < ALL[0] ? ALL[0] : t > ALL.at(-1) ? ALL.at(-1) : t;
};

const parse = (k) => new Date(`${k}T12:00:00`);
export const label = (k) =>
  parse(k).toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric' }).toLowerCase();
export const short = (k) =>
  parse(k).toLocaleDateString(locale(), { month: 'short', day: 'numeric' }).toLowerCase();
export const monthName = (m) =>
  new Date(YEAR, m, 1).toLocaleDateString(locale(), { month: 'long' }).toLowerCase();
