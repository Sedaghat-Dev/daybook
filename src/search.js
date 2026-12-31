// One field over the journal, good moments and the shelf; it searches all three at once.
import { t } from './i18n.js';
import { data } from './store.js';
import { short } from './dates.js';
import { h } from './ui.js';

let query = '';
export const clearSearch = () => { query = ''; };

// case, and the Arabic and Persian forms of the same letter, make no difference
const fold = (text) => String(text ?? '').toLowerCase()
  .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/‌/g, ' ').replace(/[ً-ٟ]/g, '');

const newest = (list) => [...list].sort((a, b) => b.date.localeCompare(a.date));

function results(words, rerender, open) {
  const match = (...parts) => { const all = fold(parts.join(' ')); return words.every((w) => all.includes(w)); };
  const card = (onclick, ...kids) => h('article', { className: 'card' },
    h('button', { className: 'open', onclick: (e) => onclick(e.currentTarget) }, ...kids));
  const written = (list) => newest(data[list]).filter((x) => match(x.text))
    .map((x) => card((from) => open.entry(list, x, from, rerender), h('small', {}, short(x.date)), h('p', {}, x.text)));
  const dreams = () => Object.entries(data.sleep).filter(([, night]) => night.dream && match(night.dream))
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, night]) => card((from) => open.night(day, from, rerender), h('small', {}, short(day)), h('p', {}, night.dream)));
  const groups = [
    ['sleep', 'sleep', dreams],
    ['journal', 'journal', () => written('journal')],
    ['moments', 'good moments', () => written('moments')],
    ['shelf', 'shelf', () => data.shelf.filter((x) => match(x.title, x.verdict))
      .map((x) => card((from) => open.shelf(x, from, rerender), h('strong', {}, x.title), h('p', {}, x.verdict)))],
  ].filter(([id]) => !data.hidden[id])
    .map(([, name, find]) => [name, find()])
    .filter(([, found]) => found.length);
  return groups.length
    ? groups.map(([name, found]) => h('section', {}, h('h3', {}, t(name)), h('div', { className: 'wall' }, found)))
    : h('p', { className: 'muted none' }, t('nothing found'));
}

// Puts the field above a section's own page, which stays as it was until something is typed.
export function searchable(view, page, rerender, open) {
  const dreamt = Object.values(data.sleep).some((night) => night.dream);
  if (!data.journal.length && !data.moments.length && !data.shelf.length && !dreamt) return view.append(page);
  const found = h('div', { className: 'shelves' });
  const show = () => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    page.hidden = !!words.length;
    found.hidden = !words.length;
    found.replaceChildren(...words.length ? [results(words, rerender, open)].flat() : []);
  };
  const input = h('input', {
    type: 'text', value: query, dir: 'auto', spellcheck: false, enterKeyHint: 'search',
    placeholder: t('search your writing'), ariaLabel: t('search your writing'),
    oninput: (e) => { query = e.target.value; clear.hidden = !query; show(); },
    onkeydown: (e) => { if (e.key === 'Escape') empty(); },
  });
  const empty = () => { query = input.value = ''; clear.hidden = true; show(); input.focus(); };
  const clear = h('button', { type: 'button', textContent: '×', ariaLabel: t('clear search'), hidden: !query, onclick: empty });
  const glass = h('span', { ariaHidden: 'true', innerHTML: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>' });
  show();
  view.append(h('div', { className: 'searchbar' }, glass, input, clear), found, page);
}
