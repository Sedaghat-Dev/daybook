// The lab, and the sections made in it.
import { num, t } from '../i18n.js';
import { data, save, setDay, uid } from '../store.js';
import { ALL, label, nearestDay, short, todayKey } from '../dates.js';
import { h, popup, panel, swatches, segmented, scaleColors, field, remover, yearGrid, monthCalendar } from '../ui.js';

// Each choice is a plain question; fields and layout follow from it.
const KINDS = [
  { field: 'color', ask: 'how was it?', hint: 'pick a color, rough to great', layout: 'grid' },
  { field: 'done', ask: 'did i do it?', hint: 'one tap, yes or no', layout: 'grid' },
  { field: 'num', ask: 'how much?', hint: 'a number, deeper color means more', layout: 'grid' },
  { field: 'note', ask: 'just a note', hint: 'write a line or two', layout: 'list' },
];
const has = (v) => v !== undefined && v !== null && v !== '' && v !== false;
const shade = (share) => `color-mix(in srgb, var(--c8) ${Math.round(25 + share * 75)}%, var(--empty))`;

function openEntry(section, k, from, done) {
  const table = (data.custom[section.id] ??= {});
  const rec = table[k] ?? {};
  const put = (patch) => setDay(table, k, patch);
  const on = (f) => section.fields.includes(f);
  popup(label(k), h('div', { className: 'stack' },
    on('color') ? [h('span', { className: 'muted' }, t('how was it?')), swatches(scaleColors(section.scale), rec.v, (v) => put({ v }))] : null,
    on('done') ? [h('span', { className: 'muted' }, t('did you do it?')),
      segmented([[true, t('yes')], [false, t('no')]], rec.done ? true : null, (done) => put({ done }))] : null,
    on('num') ? field(t('how much?'), h('input', { type: 'number', step: 'any', value: rec.num ?? '', oninput: (e) => put({ num: e.target.value }) })) : null,
    on('note') ? h('textarea', { rows: 3, value: rec.note ?? '', placeholder: t('note'), ariaLabel: t('note'), oninput: (e) => put({ note: e.target.value }) }) : null,
  ), { from, onClose: done });
}

// Lines for the hover card.
const details = (section, rec) => [
  has(rec.v) ? t('rated {n} of {total}', { n: rec.v + 1, total: scaleColors(section.scale).length }) : '',
  rec.done ? t('done') : '', has(rec.num) ? num(rec.num) : '', rec.note ?? '',
].filter(has);

const summary = (rec) => [rec.done ? t('done') : '', has(rec.num) ? num(rec.num) : '', rec.note ?? ''].filter(has).join(' · ');

export const customSection = (section) => (view, rerender) => {
  const table = data.custom[section.id] ?? {};
  const most = Math.max(0, ...Object.values(table).map((r) => Math.abs(Number(r.num) || 0)));
  const color = (k) => {
    const rec = table[k];
    if (!rec) return '';
    if (has(rec.v)) return scaleColors(section.scale)[rec.v];
    if (has(rec.num)) return shade(most ? Math.abs(Number(rec.num)) / most : 0);
    if (rec.done) return 'var(--c8)';
    return section.fields.some((f) => f !== 'note') ? 'var(--line)' : 'var(--c8)';
  };
  const opts = { color, title: (k) => (table[k] ? details(section, table[k]) : []), onDay: (k, el) => openEntry(section, k, el, rerender) };

  if (section.layout === 'grid') {
    const k = nearestDay();
    const before = todayKey() < ALL[0];
    view.append(h('div', { className: 'yearpage' }, panel({
      line: table[k] ? details(section, table[k]).join(' · ') || t('logged') : t(before ? 'starts january 1' : 'not logged yet'),
      action: t(before ? 'log january 1' : todayKey() > ALL.at(-1) ? 'log december 31' : table[k] ? 'edit today' : 'log today'),
      onclick: (el) => openEntry(section, k, el, rerender),
      ...section.fields.includes('color') ? { colors: scaleColors(section.scale), ends: [t('rough'), t('great')] }
        : section.fields.includes('num') ? { colors: [0, .25, .5, .75, 1].map(shade), ends: [t('less'), t('more')] } : {},
    }), yearGrid(opts)));
    return {};
  }
  else if (section.layout === 'calendar') view.append(monthCalendar(opts, rerender));
  else {
    const days = ALL.filter((k) => table[k]).reverse();
    view.append(days.length
      ? h('div', { className: 'list' }, days.map((k) => h('article', { className: 'card' },
        h('button', { className: 'open', onclick: (e) => openEntry(section, k, e.currentTarget, rerender) },
          h('small', {}, h('i', { className: 'dot', style: `background:${color(k)}` }), short(k)),
          h('p', {}, summary(table[k]))))))
      : h('p', { className: 'empty' }, t('nothing logged yet. press “today” to start')));
  }
  // a year that is over has no today to add
  if (todayKey() > ALL.at(-1)) return {};
  return { add: (el) => openEntry(section, nearestDay(), el, rerender), addLabel: t('today') };
};

// A small made-up sample of what the new section will look like.
function preview(kind, name) {
  const scale = scaleColors('5');
  const roll = (i) => Math.abs(Math.sin(i * 5.1 + 2) * 997) % 1;
  const color = (i) => {
    if (i >= 30 || kind.field === 'note') return 'var(--empty)';
    if (kind.field === 'color') return scale[Math.floor(roll(i) * 5)];
    if (kind.field === 'num') return shade(roll(i));
    return roll(i) > 0.4 ? 'var(--c8)' : 'var(--empty)';
  };
  const answer = kind.field === 'color' ? h('div', { className: 'swatches' }, scale.map((c) => h('i', { style: `background:${c}` })))
    : kind.field === 'done' ? h('div', { className: 'chips' }, h('span', { className: 'chip' }, t('yes')), h('span', { className: 'chip' }, t('no')))
      : h('div', { className: 'fake' }, kind.field === 'num' ? num(0) : t('a line about today…'));
  return [
    h('span', { className: 'muted' }, t('preview')),
    h('h2', {}, name || t('new section')),
    kind.field === 'note' ? null : h('div', { className: 'mini' }, Array.from({ length: 42 }, (_, i) => h('i', { style: `background:${color(i)}` }))),
    h('div', { className: 'stack frame' }, h('span', {}, t(kind.ask)), answer),
  ].filter(Boolean);
}

export function lab(view, rerender, go) {
  let kind = KINDS[0];
  let note = true;
  const name = h('input', { maxLength: 24, placeholder: t('workouts, reading, water…') });
  const error = h('p', { className: 'error', ariaLive: 'polite' });
  const shown = h('div', { className: 'preview-card' });
  const paint = () => shown.replaceChildren(...preview(kind, name.value.trim().toLowerCase()));
  name.oninput = () => { error.textContent = ''; paint(); };

  const noteToggle = h('label', { className: 'check' },
    h('input', { type: 'checkbox', checked: true, onchange: (e) => { note = e.target.checked; } }),
    h('span', {}, t('and let me add a note')));

  const choices = h('div', { className: 'stack' }, KINDS.map((k) => h('button', {
    type: 'button', className: 'choice', ariaPressed: String(k === kind),
    onclick: (e) => {
      kind = k;
      [...choices.children].forEach((b) => b.setAttribute('aria-pressed', 'false'));
      e.currentTarget.setAttribute('aria-pressed', 'true');
      noteToggle.hidden = k.field === 'note';
      paint();
    },
  }, h('strong', {}, t(k.ask)), h('small', {}, t(k.hint)))));

  const form = h('form', {
    className: 'stack',
    onsubmit: (e) => {
      e.preventDefault();
      const title = name.value.trim().toLowerCase();
      if (!title) { error.textContent = t('give it a name first'); name.focus(); return; }
      const fields = kind.field === 'note' || !note ? [kind.field] : [kind.field, 'note'];
      const section = { id: uid(), name: title, fields, layout: kind.layout, scale: '5' };
      data.sections.push(section);
      save();
      go(section.id);
    },
  },
  field(t('what do you want to track?'), name),
  h('span', { className: 'muted' }, t('what will you answer each day?')),
  choices, noteToggle, error,
  h('button', { className: 'solid', textContent: t('create section') }));

  const made = data.sections.length ? h('div', { className: 'stack made' },
    h('span', { className: 'muted' }, t('your sections')),
    data.sections.map((s) => h('div', { className: 'row' }, h('span', {}, s.name), remover(() => {
      data.sections = data.sections.filter((x) => x.id !== s.id);
      delete data.custom[s.id];
      save();
      rerender();
    })))) : null;

  paint();
  view.append(h('div', { className: 'columns' }, form, h('div', { className: 'stack' }, shown, made)));
  return {};
}
