import { t } from '../i18n.js';
import { clearDay, data, setDay } from '../store.js';
import { ALL, label, nearestDay, todayKey } from '../dates.js';
import { h, popup, panel, swatches, scaleColors, yearGrid } from '../ui.js';

// A day is rated 0 to 4. Days from before, rated out of eleven, show as the nearest of the five.
const rating = (rec) => rec?.r ?? (rec?.v === null || rec?.v === undefined ? null : Math.round(rec.v * 0.4));
const COLORS = scaleColors('5');

export const dayColor = (k) => {
  const level = rating(data.year[k]);
  return level === null ? '' : COLORS[level];
};

export function openDay(k, from, done) {
  const rec = data.year[k] ?? {};
  popup(label(k), h('div', { className: 'stack' },
    h('span', { className: 'muted' }, t('how was it?')),
    swatches(COLORS, rating(rec), (r) => setDay(data.year, k, { r, v: undefined })),
    h('textarea', {
      rows: 3, maxLength: 200, value: rec.note ?? '', placeholder: t('a line about the day'),
      ariaLabel: t('small note'), autofocus: true,
      oninput: (e) => setDay(data.year, k, { note: e.target.value }),
    })), { from, onClose: done, erase: { has: () => !!data.year[k], run: () => clearDay(data.year, k) } });
}

// The panel beside the grid: today, and one button to fill it in.
function welcome(rerender) {
  const today = todayKey();
  const k = nearestDay();
  const before = today < ALL[0];
  const rec = data.year[k];
  return panel({
    line: before ? t('2027 is almost here')
      : today > ALL.at(-1) ? t('that was your year')
        : t('day {n} of {total}', { n: ALL.indexOf(k) + 1, total: ALL.length }),
    action: t(before ? 'open january 1' : today > ALL.at(-1) ? 'open december 31' : rec ? 'edit today' : 'fill in today'),
    onclick: (el) => openDay(k, el, rerender),
    note: rec?.note,
    colors: COLORS,
    ends: [t('rough'), t('great')],
  });
}

export function year(view, rerender) {
  view.append(h('div', { className: 'yearpage' }, welcome(rerender), yearGrid({
    color: dayColor,
    title: (k) => data.year[k]?.note,
    onDay: (k, el) => openDay(k, el, rerender),
  })));
  return {};
}
