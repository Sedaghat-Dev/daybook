// How good a night was, from when it started and how long it lasted.
import { isFarsi, t } from './i18n.js';

// worst to best; 'night owl' is a night with no sleep at all
export const LEVELS = ['night owl', 'restless', 'terrible', 'fair', 'good', 'great'];

const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const slept = (bed, wake) => (minutes(wake) - minutes(bed) + 1440) % 1440;

export function hours(bed, wake) {
  if (!bed || !wake) return '';
  const total = slept(bed, wake);
  const [h, m] = [Math.floor(total / 60), total % 60];
  // Farsi says a round number of hours without "and zero minutes"
  if (isFarsi()) return t(m ? '{h}h {m}m' : '{h}h', { h, m });
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

// The place of a saved night in LEVELS, or null if there's nothing to grade yet.
export const grade = (night) => {
  if (night?.none) return 0;
  const level = score(night?.bed, night?.wake);
  return level === null ? null : level + 1;
};

// 0 (restless) to 4 (great), or null until both times are in. The target is in bed by
// 10 pm and up at 6 am; whichever of the two misses by more sets the grade.
export function score(bed, wake) {
  if (!bed || !wake) return null;
  if (slept(bed, wake) < 5 * 60) return 0;

  // signed distance from a target time, going the short way round the clock
  const from = (t, hour) => (minutes(t) - hour * 60 + 2160) % 1440 - 720;
  // early to bed is fine; waking early or late both count
  const off = Math.max(from(bed, 22), Math.abs(from(wake, 6)));

  if (off < 15) return 4;
  if (off < 45) return 3;
  if (off < 2 * 60) return 2;
  return off < 4 * 60 ? 1 : 0;
}
