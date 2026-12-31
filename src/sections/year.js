import { data, setDay } from '../store.js';
import { ALL, label, nearestDay, todayKey } from '../dates.js';
import { h, popup, panel, swatches, scaleColors, yearGrid } from '../ui.js';

export const dayColor = (k) => {
  const v = data.year[k]?.v;
  return v === null || v === undefined ? '' : `var(--c${v})`;
};

export function openDay(k, from, done) {
  const rec = data.year[k] ?? {};
  popup(label(k), h('div', { className: 'stack' },
    h('span', { className: 'muted' }, 'how was it?'),
    swatches(scaleColors('11'), rec.v, (v) => setDay(data.year, k, { v })),
    h('textarea', {
      rows: 3, maxLength: 200, value: rec.note ?? '', placeholder: 'a line about the day',
      ariaLabel: 'small note', autofocus: true,
      oninput: (e) => setDay(data.year, k, { note: e.target.value }),
    })), { from, onClose: done });
}

// The panel beside the grid: today, and one button to fill it in.
function welcome(rerender) {
  const today = todayKey();
  const k = nearestDay();
  const before = today < ALL[0];
  const rec = data.year[k];
  return panel({
    line: before ? '2027 is almost here'
      : today > ALL.at(-1) ? 'that was your year'
        : `day ${ALL.indexOf(k) + 1} of ${ALL.length}`,
    action: before ? 'open january 1' : rec ? 'edit today' : 'fill in today',
    onclick: (el) => openDay(k, el, rerender),
    note: rec?.note,
    colors: scaleColors('11'),
    ends: ['rough', 'great'],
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
