// Journal, good moments and shelf: collections of small written things.
import { t } from '../i18n.js';
import { data, save, uid } from '../store.js';
import { FIRST, newDay, short, thisYear } from '../dates.js';
import { h, popup, remover, segmented, field } from '../ui.js';
import { searchable } from '../search.js';
import { openNight } from './sleep.js';

function drop(list, id, rerender) {
  data[list] = data[list].filter((x) => x.id !== id);
  save();
  rerender();
}

const blank = (text, add) => h('div', { className: 'empty' },
  h('p', {}, t(text)),
  h('button', { className: 'chip', textContent: t('add the first one'), onclick: (e) => add(e.currentTarget) }));

// Items are stored only once they hold some text.
function keep(list, item, filled) {
  const at = data[list].findIndex((x) => x.id === item.id);
  if (!filled) { if (at >= 0) data[list].splice(at, 1); }
  else if (at < 0) data[list].push(item);
  save();
}

const dateInput = (item, onChange) => h('input', {
  type: 'date', value: item.date, min: `${FIRST}-01-01`, max: `${thisYear()}-12-31`, ariaLabel: t('date'),
  onchange: (e) => { if (e.target.value) { item.date = e.target.value; onChange(); } },
});

const WRITING = {
  journal: { rows: 12, placeholder: 'write whatever you like', title: 'journal' },
  moments: { rows: 4, placeholder: 'something good that happened', title: 'a good moment' },
};

function editEntry(list, item, from, rerender) {
  const { rows, placeholder, title } = WRITING[list];
  const put = () => keep(list, item, item.text.trim());
  popup(t(title), h('div', { className: 'stack' },
    dateInput(item, put),
    h('textarea', {
      rows, value: item.text, placeholder: t(placeholder), ariaLabel: t('text'), autofocus: true,
      oninput: (e) => { item.text = e.target.value; put(); },
    })), { from, onClose: rerender });
}

function dated(list, { empty, className }) {
  return (view, rerender) => {
    const edit = (item, from) => editEntry(list, item, from, rerender);
    const items = [...data[list]].sort((a, b) => b.date.localeCompare(a.date));
    const page = items.length
      ? h('div', { className: className }, items.map((item) => h('article', { className: 'card' },
        h('button', { className: 'open', onclick: (e) => edit(item, e.currentTarget) },
          h('small', {}, short(item.date)), h('p', {}, item.text)),
        remover(() => drop(list, item.id, rerender)))))
      : blank(empty, (el) => add(el));
    searchable(view, page, rerender, open);
    function add(el) { edit({ id: uid(), date: newDay(), text: '' }, el); }
    return { add, addLabel: '+' };
  };
}

export const journal = dated('journal', { empty: 'an empty page', className: 'list' });
export const moments = dated('moments', { empty: 'nothing collected yet', className: 'wall' });

const KINDS = [['book', 'book'], ['film', 'film'], ['game', 'game']];

function editShelf(item, from, rerender) {
  const put = () => keep('shelf', item, item.title.trim());
  popup(t('on the shelf'), h('div', { className: 'stack' },
    segmented(KINDS.map(([kind, name]) => [kind, t(name)]), item.kind, (kind) => { item.kind = kind; put(); }),
    field(t('title'), h('input', { value: item.title, autofocus: true, oninput: (e) => { item.title = e.target.value; put(); } })),
    field(t('verdict'), h('textarea', { rows: 3, value: item.verdict, oninput: (e) => { item.verdict = e.target.value; put(); } }))),
    { from, onClose: rerender });
}

const open = { entry: editEntry, shelf: editShelf, night: openNight };

export function shelf(view, rerender) {
  const edit = (item, from) => editShelf(item, from, rerender);
  const page = data.shelf.length
    ? h('div', { className: 'shelves' }, KINDS.map(([kind]) => {
      const items = data.shelf.filter((x) => x.kind === kind);
      return items.length ? h('section', {}, h('h3', {}, t(`${kind}s`)),
        h('div', { className: 'wall' }, items.map((item) => h('article', { className: 'card' },
          h('button', { className: 'open', onclick: (e) => edit(item, e.currentTarget) },
            h('strong', {}, item.title), h('p', {}, item.verdict)),
          remover(() => drop('shelf', item.id, rerender)))))) : null;
    }))
    : blank('nothing on the shelf yet', (el) => add(el));
  searchable(view, page, rerender, open);
  function add(el) { edit({ id: uid(), kind: 'book', title: '', verdict: '' }, el); }
  return { add, addLabel: '+' };
}
