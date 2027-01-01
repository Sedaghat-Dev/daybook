import { t } from '../i18n.js';
import { clearDay, data, setDay } from '../store.js';
import { ALL, label, nearestDay, todayKey } from '../dates.js';
import { h, popup, panel, scaleColors, yearGrid } from '../ui.js';
import { LEVELS, grade, hours } from '../sleepScore.js';
import { timeFields } from '../timePicker.js';

// night owl sits one step past restless: the same red, sunk toward midnight
const COLORS = ['color-mix(in srgb, var(--c0) 52%, #2b2142)', ...scaleColors('5')];

const describe = (night) => `${night.none ? t('no sleep') : hours(night.bed, night.wake)} · ${t(LEVELS[grade(night)])}`;

// A few words with a night: a dream, say. The box appears only once asked for.
function nightNote(k) {
  const holder = h('div', { className: 'stack' });
  const box = () => h('textarea', {
    rows: 4, value: data.sleep[k]?.dream ?? '', dir: 'auto',
    placeholder: t('a dream, or anything about the night'), ariaLabel: t('a dream, or anything about the night'),
    oninput: (e) => setDay(data.sleep, k, { dream: e.target.value.trim() ? e.target.value : undefined }),
  });
  holder.append(data.sleep[k]?.dream ? box() : h('button', {
    type: 'button', className: 'chip owl', textContent: t('add a dream or note'),
    onclick: () => { const field = box(); holder.replaceChildren(field); field.focus(); },
  }));
  return holder;
}

export function openNight(k, from, done) {
  const result = h('p', { className: 'sum', ariaLive: 'polite' });
  const paint = () => {
    const night = data.sleep[k];
    const level = grade(night);
    result.replaceChildren(...level === null ? [] : [
      h('i', { className: 'dot', style: `background:${COLORS[level]}` }),
      describe(night)]);
  };
  const time = (name, prop, start) => ({
    name, start, value: data.sleep[k]?.[prop] ?? '',
    // `q` was the old hand-picked rating; the times decide now
    onPick: (value) => { setDay(data.sleep, k, { [prop]: value, none: undefined, q: undefined }); paint(); mark(); },
  });
  const times = h('div');
  const fields = () => times.replaceChildren(timeFields([time('to bed', 'bed', '22:00'), time('woke up', 'wake', '06:00')]));
  const owl = h('button', {
    type: 'button', className: 'chip owl', textContent: t('no sleep'),
    onclick: () => {
      const none = data.sleep[k]?.none ? undefined : true;
      setDay(data.sleep, k, { none, bed: undefined, wake: undefined, q: undefined });
      fields(); paint(); mark();
    },
  });
  const mark = () => owl.setAttribute('aria-pressed', String(!!data.sleep[k]?.none));
  fields(); paint(); mark();
  popup(label(k), h('div', { className: 'stack' }, times, owl, result, nightNote(k)), {
    from, onClose: done, erase: { has: () => !!data.sleep[k], run: () => clearDay(data.sleep, k) },
  });
}

function tonight(rerender) {
  const k = nearestDay();
  const before = todayKey() < ALL[0];
  const rec = data.sleep[k];
  return panel({
    line: grade(rec) !== null ? describe(rec)
      : t(before ? 'your first night is january 1' : 'not logged yet'),
    action: t(before ? 'log january 1' : todayKey() > ALL.at(-1) ? 'log december 31' : rec ? 'edit today' : 'log today'),
    onclick: (el) => openNight(k, el, rerender),
    note: t('best is in bed by 10 pm and up at 6 am'),
    colors: COLORS,
    ends: [t('night owl'), t('great')],
  });
}

export function sleep(view, rerender) {
  view.append(h('div', { className: 'yearpage' }, tonight(rerender), yearGrid({
    color: (k) => {
      const r = data.sleep[k];
      if (!r) return '';
      const level = grade(r);
      return level === null ? 'var(--line)' : COLORS[level];
    },
    title: (k) => {
      const r = data.sleep[k];
      const level = grade(r);
      const night = level === null ? [] : [r.none ? t('no sleep') : hours(r.bed, r.wake), t(LEVELS[level])];
      return [...night, r?.dream];
    },
    onDay: (k, el) => openNight(k, el, rerender),
  })));
  return {};
}
