import { data, setDay } from '../store.js';
import { ALL, label, nearestDay, todayKey } from '../dates.js';
import { h, popup, panel, scaleColors, yearGrid } from '../ui.js';
import { LEVELS, hours, score } from '../sleepScore.js';
import { timeFields } from '../timePicker.js';

const COLORS = scaleColors('5');

function openNight(k, from, done) {
  const rec = data.sleep[k] ?? {};
  const result = h('p', { className: 'sum', ariaLive: 'polite' });
  const paint = () => {
    const { bed, wake } = data.sleep[k] ?? {};
    const level = score(bed, wake);
    result.replaceChildren(...level === null ? [] : [
      h('i', { className: 'dot', style: `background:${COLORS[level]}` }),
      `${hours(bed, wake)} · ${LEVELS[level]}`]);
  };
  const time = (name, prop, start) => ({
    name, start, value: rec[prop] ?? '',
    // `q` was the old hand-picked rating; the times decide now
    onPick: (value) => { setDay(data.sleep, k, { [prop]: value, q: undefined }); paint(); },
  });
  paint();
  popup(label(k), h('div', { className: 'stack' },
    timeFields([time('to bed', 'bed', '22:00'), time('woke up', 'wake', '06:00')]),
    result), { from, onClose: done });
}

function tonight(rerender) {
  const k = nearestDay();
  const before = todayKey() < ALL[0];
  const rec = data.sleep[k];
  const level = score(rec?.bed, rec?.wake);
  return panel({
    line: level !== null ? `${hours(rec.bed, rec.wake)} · ${LEVELS[level]}`
      : before ? 'your first night is january 1' : 'not logged yet',
    action: before ? 'log january 1' : rec ? 'edit today' : 'log today',
    onclick: (el) => openNight(k, el, rerender),
    note: 'best is in bed by 10 pm and up at 6 am',
    colors: COLORS,
    ends: ['restless', 'great'],
  });
}

export function sleep(view, rerender) {
  view.append(h('div', { className: 'yearpage' }, tonight(rerender), yearGrid({
    color: (k) => {
      const r = data.sleep[k];
      if (!r) return '';
      const level = score(r.bed, r.wake);
      return level === null ? 'var(--line)' : COLORS[level];
    },
    title: (k) => {
      const r = data.sleep[k];
      const level = score(r?.bed, r?.wake);
      return level === null ? [] : [hours(r.bed, r.wake), LEVELS[level]];
    },
    onDay: (k, el) => openNight(k, el, rerender),
  })));
  return {};
}
