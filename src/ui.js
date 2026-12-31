import { isFarsi, isRtl, locale, num, t } from './i18n.js';
import { ALL, YEAR, daysIn, key, label, monthName, todayKey } from './dates.js';

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (k.startsWith('on')) el[k] = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export const scaleColors = (scale) =>
  scale === 'one' ? ['var(--c7)']
    : scale === '5' ? [1, 3, 5, 7, 9].map((i) => `var(--c${i})`)
      : Array.from({ length: 11 }, (_, i) => `var(--c${i})`);

// Row of color chips. Picking the selected one again clears it.
export function swatches(colors, value, onPick) {
  let current = value;
  const row = h('div', { className: 'swatches' });
  const paint = () => [...row.children].forEach((b, i) => b.setAttribute('aria-pressed', String(current === i)));
  row.append(...colors.map((c, i) => h('button', {
    type: 'button', style: `background:${c}`, ariaLabel: t('rating {n} of {total}', { n: i + 1, total: colors.length }),
    onclick: () => { current = current === i ? null : i; paint(); onPick(current); },
  })));
  paint();
  return row;
}

export function segmented(options, value, onPick) {
  const row = h('div', { className: 'chips' });
  row.append(...options.map(([val, text]) => h('button', {
    type: 'button', className: 'chip', textContent: text, ariaPressed: String(val === value),
    onclick: (e) => {
      [...row.children].forEach((b) => b.setAttribute('aria-pressed', 'false'));
      e.currentTarget.setAttribute('aria-pressed', 'true');
      onPick(val);
    },
  })));
  return row;
}

export const field = (name, control) => h('label', { className: 'field' }, h('span', {}, name), control);

// First click arms, second click deletes.
export function remover(onConfirm) {
  return h('button', {
    type: 'button', className: 'quiet', textContent: '×', ariaLabel: t('delete'),
    onclick: (e) => {
      e.stopPropagation();
      const b = e.currentTarget;
      if (b.dataset.armed) return onConfirm();
      b.dataset.armed = '1';
      b.textContent = t('delete?');
      setTimeout(() => { delete b.dataset.armed; b.textContent = '×'; }, 2500);
    },
  });
}

// The pop-up. It grows from the clicked element; each theme animates it its own way.
export function popup(title, body, { from, onClose } = {}) {
  const box = h('dialog', { className: 'pop' },
    h('header', {}, h('h2', {}, title),
      h('button', { type: 'button', className: 'quiet', textContent: '×', ariaLabel: t('close'), onclick: () => close() })),
    body,
    h('footer', {}, h('button', { type: 'button', className: 'solid', textContent: t('done'), onclick: () => close() })));
  document.body.append(box);
  box.showModal();
  // without a text box to land in, focus the pop-up itself so no button starts out ringed
  if (!box.querySelector('[autofocus]')) { box.tabIndex = -1; box.focus(); }
  if (from) {
    const a = from.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    box.style.transformOrigin = `${a.x + a.width / 2 - b.x}px ${a.y + a.height / 2 - b.y}px`;
  }
  box.classList.add('in');

  let closing = false;
  function close() {
    if (closing) return;
    closing = true;
    box.classList.replace('in', 'out');
    setTimeout(finish, document.documentElement.hasAttribute('data-calm') ? 240 : 260);
  }
  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    if (box.open) box.close();
    box.remove();
    onClose?.();
  }
  // also covers the browser closing the dialog by itself (a second Escape)
  box.addEventListener('close', finish);
  box.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  let pressedOutside = false;
  box.addEventListener('pointerdown', (e) => { pressedOutside = e.target === box; });
  box.addEventListener('click', (e) => { if (pressedOutside && e.target === box) close(); });
  return close;
}

// The column beside a grid: today, one button to fill it in, and what the colors mean.
export function panel({ line, action, onclick, note, colors, ends }) {
  const now = new Date();
  return h('aside', { className: 'welcome' },
    h('p', { className: 'weekday' }, now.toLocaleDateString(locale(), { weekday: 'long' }).toLowerCase()),
    h('p', { className: 'bigdate' }, now.toLocaleDateString(locale(), { month: 'long', day: 'numeric' }).toLowerCase()),
    h('p', { className: 'muted' }, line),
    h('button', { className: 'solid', textContent: action, onclick: (e) => onclick(e.currentTarget) }),
    note ? h('p', { className: 'quote' }, note) : null,
    colors ? h('div', { className: 'legend' },
      h('div', { className: 'swatches' }, colors.map((c) => h('i', { style: `background:${c}` }))),
      h('div', {}, h('span', {}, ends[0]), h('span', {}, ends[1]))) : null);
}

// Twelve month columns, thirty-one rows.
export function yearGrid(opts) {
  const today = todayKey();
  const grid = h('div', { className: 'yeargrid' });
  grid.append(h('span'));
  for (const m of isFarsi() ? 'ژفمآمژژاساند' : 'jfmamjjasond') grid.append(h('span', { className: 'axis' }, m));
  for (let d = 1; d <= 31; d++) {
    grid.append(h('span', { className: 'axis num', style: `grid-area:${d + 1}/1` }, d === 1 || d % 5 === 0 ? num(d) : ''));
  }
  for (let m = 0; m < 12; m++) {
    grid.append(h('div', { className: 'month', style: `grid-column:${m + 2}` },
      Array.from({ length: daysIn(m) }, (_, d) => cell(key(m, d + 1), opts, today))));
  }
  return h('div', { className: 'gridbox' }, grid);
}

// The card that floats over a day: the date on top, then whatever that day holds.
let tip = null;
export function hideTip() {
  tip?.remove();
  tip = null;
}

function showTip(el, k, lines) {
  hideTip();
  tip = h('div', { className: 'tip', role: 'tooltip' },
    h('div', { className: 'tipdate' },
      el.classList.contains('filled') ? h('i', { className: 'dot', style: `background:${el.style.background}` }) : null,
      label(k)),
    lines.length ? lines.map((line) => h('p', {}, num(line))) : h('p', { className: 'muted' }, t('nothing yet')));
  document.body.append(tip);
  const a = el.getBoundingClientRect();
  const b = tip.getBoundingClientRect();
  const left = Math.min(Math.max(8, a.x + a.width / 2 - b.width / 2), window.innerWidth - b.width - 8);
  const above = a.y - b.height - 10;
  tip.style.left = `${left}px`;
  tip.style.top = `${above >= 8 ? above : a.bottom + 10}px`;
}

// `title` gives a day's hover text (a string or a list of lines).
function cell(k, { color, title, onDay }, today, text = '') {
  const lines = [title?.(k)].flat().filter((x) => x !== undefined && x !== null && x !== '');
  const c = color(k);
  return h('button', {
    type: 'button', textContent: text,
    className: `cell${k === today ? ' today' : ''}${c ? ' filled' : ''}`,
    style: c ? `background:${c}` : '',
    ariaLabel: [label(k), ...lines].join(', '),
    onpointerenter: (e) => { if (e.pointerType !== 'touch') showTip(e.currentTarget, k, lines); },
    onpointerleave: hideTip,
    onfocus: (e) => { if (e.currentTarget.matches(':focus-visible')) showTip(e.currentTarget, k, lines); },
    onblur: hideTip,
    onclick: (e) => { hideTip(); onDay(k, e.currentTarget); },
  });
}

let shownMonth = null;
export function monthCalendar(opts, rerender) {
  const today = todayKey();
  shownMonth ??= today.startsWith(String(YEAR)) ? Number(today.slice(5, 7)) - 1 : 0;
  const m = shownMonth;
  const offset = (new Date(YEAR, m, 1).getDay() + 6) % 7;
  const step = (n) => () => { shownMonth = (m + n + 12) % 12; rerender(); };
  return h('div', { className: 'calendar' },
    h('div', { className: 'calhead' },
      h('button', { className: 'quiet', textContent: '‹', ariaLabel: t('previous month'), onclick: step(-1) }),
      h('span', {}, monthName(m)),
      h('button', { className: 'quiet', textContent: '›', ariaLabel: t('next month'), onclick: step(1) })),
    h('div', { className: 'days' },
      [...isFarsi() ? 'دسچپجشی' : 'mtwtfss'].map((d) => h('span', { className: 'axis' }, d)),
      Array.from({ length: offset }, () => h('span')),
      Array.from({ length: daysIn(m) }, (_, i) => cell(key(m, i + 1), opts, today, num(i + 1)))));
}

// The text-free bar on top: it fills as the year passes, blending from month to
// month through the average color of the days rated in each.
export function progressStrip(el, ratingOf) {
  const today = todayKey();
  let ratedUpTo = 0;
  const stops = [];
  for (let m = 0; m < 12; m++) {
    const days = Array.from({ length: daysIn(m) }, (_, d) => key(m, d + 1));
    const ratings = days.map(ratingOf).filter((v) => v !== undefined && v !== null);
    if (!ratings.length) continue;
    const mean = Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length);
    const last = days.findLast((k) => ratingOf(k) !== undefined && ratingOf(k) !== null);
    ratedUpTo = ALL.indexOf(last) + 1;
    stops.push({ color: `var(--c${mean})`, at: ALL.indexOf(days[0]) + days.length / 2 });
  }
  const passed = ALL.filter((k) => k <= today).length;
  const filled = Math.max(passed, ratedUpTo);
  const fill = h('i', { style: `width:${(filled / ALL.length) * 100}%` });
  if (stops.length === 1) fill.style.background = stops[0].color;
  else if (stops.length) {
    const toward = isRtl() ? 'left' : 'right';
    const points = stops.map((s) => `${s.color} ${Math.min(100, (s.at / filled) * 100)}%`);
    fill.style.background = `linear-gradient(to ${toward}, ${points.join(', ')})`;
  }
  el.replaceChildren(fill);
  el.setAttribute('aria-label', t('{passed} of {total} days of 2027 have passed', { passed, total: ALL.length }));
}
