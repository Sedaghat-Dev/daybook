// A themed replacement for the system clock window: scroll columns for hour, minute, am/pm.
import { num, t } from './i18n.js';
import { h } from './ui.js';

const pad = (n) => String(n).padStart(2, '0');

export function pretty(time) {
  if (!time) return '– : –';
  const hour = Number(time.slice(0, 2));
  return `${num(hour % 12 || 12)}:${num(time.slice(3))} ${t(hour < 12 ? 'am' : 'pm')}`;
}

// Fields share one panel; `fields` is a list of { name, value, start, onPick }.
export function timeFields(fields) {
  const panel = h('div', { className: 'wheels', hidden: true });
  let open = null;

  const buttons = fields.map((f) => h('button', {
    type: 'button', className: 'timefield', ariaExpanded: 'false', onclick: () => toggle(f),
  }, h('small', {}, t(f.name)), h('span', {}, pretty(f.value))));

  function toggle(f) {
    open = open === f ? null : f;
    buttons.forEach((b, i) => b.setAttribute('aria-expanded', String(fields[i] === open)));
    panel.hidden = !open;
    if (open) draw();
  }

  function draw() {
    const f = open;
    const [hour, minute] = (f.value || f.start).split(':').map(Number);
    const set = (nextHour, nextMinute) => {
      f.value = `${pad(nextHour)}:${pad(nextMinute)}`;
      buttons[fields.indexOf(f)].lastChild.textContent = pretty(f.value);
      f.onPick(f.value);
      for (const col of panel.children) col.mark();
    };
    const now = () => (f.value || f.start).split(':').map(Number);
    const column = (label, options, isOn, pick) => {
      const col = h('div', { className: 'wheel', role: 'listbox', ariaLabel: `${t(f.name)} ${t(label)}` },
        options.map(([value, text]) => h('button', {
          type: 'button', role: 'option', textContent: text, onclick: () => pick(value),
        })));
      col.mark = () => [...col.children].forEach((b, i) => b.setAttribute('aria-selected', String(isOn(options[i][0]))));
      col.mark();
      return col;
    };

    const fives = Array.from({ length: 12 }, (_, i) => i * 5);
    const mins = fives.includes(minute) ? fives : [...fives, minute].sort((a, b) => a - b);
    panel.replaceChildren(
      column('hour', [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => [n % 12, num(n)]),
        (v) => now()[0] % 12 === v, (v) => { const [a, b] = now(); set(v + (a >= 12 ? 12 : 0), b); }),
      column('minute', mins.map((n) => [n, num(pad(n))]),
        (v) => now()[1] === v, (v) => set(now()[0], v)),
      column('am or pm', [[0, t('am')], [12, t('pm')]],
        (v) => (now()[0] >= 12) === (v === 12), (v) => { const [a, b] = now(); set((a % 12) + v, b); }));
    // bring each selected value to the middle of its column
    for (const col of panel.children) {
      const on = col.querySelector('[aria-selected="true"]');
      if (on) col.scrollTop = on.offsetTop - col.clientHeight / 2 + on.clientHeight / 2;
    }
  }

  return h('div', { className: 'stack' }, h('div', { className: 'pair' }, buttons), panel);
}
