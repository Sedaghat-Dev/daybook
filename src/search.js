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
  const groups = [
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
  if (!data.journal.length && !data.moments.length && !data.shelf.length) return view.append(page);
  const found = h('div', { className: 'shelves' });
  const show = () => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    page.hidden = !!words.length;
    found.hidden = !words.length;
    found.replaceChildren(...words.length ? [results(words, rerender, open)].flat() : []);
  };
  const box = h('input', {
    type: 'search', className: 'search', value: query, dir: 'auto',
    placeholder: t('search your writing'), ariaLabel: t('search your writing'),
    oninput: (e) => { query = e.target.value; show(); },
  });
  show();
  view.append(box, found, page);
}
