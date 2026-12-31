// Theme, which sections show and in what order, the second device, and motion.
import { data, save } from '../store.js';
import { h, segmented } from '../ui.js';
import { isPC, pair, peer } from '../sync.js';
import { spread } from '../motion.js';

const THEMES = ['linen', 'matcha', 'graphite'];

// Base sections in the saved order; ones not yet listed keep their place at the end.
export function ordered(base) {
  const at = (id) => { const i = data.order.indexOf(id); return i < 0 ? base.length : i; };
  return [...base].sort((a, b) => at(a[0]) - at(b[0]));
}

export function settings(view, rerender, base, own) {
  const set = (patch) => { Object.assign(data, patch); save(); rerender(); };

  const move = (list, i, step) => {
    const ids = list.map(([id]) => id);
    [ids[i], ids[i + step]] = [ids[i + step], ids[i]];
    if (list === base) set({ order: ids });
    else set({ sections: ids.map((id) => data.sections.find((s) => s.id === id)) });
  };

  const rows = (list) => list.map(([id, name], i) => h('div', { className: 'row' },
    h('label', { className: 'check' },
      h('input', {
        type: 'checkbox', checked: !data.hidden[id],
        onchange: (e) => {
          const hidden = { ...data.hidden };
          if (e.target.checked) delete hidden[id]; else hidden[id] = true;
          set({ hidden });
        },
      }), h('span', {}, name)),
    h('span', {},
      h('button', { className: 'quiet', textContent: '↑', ariaLabel: `move ${name} up`, disabled: i === 0, onclick: () => move(list, i, -1) }),
      h('button', { className: 'quiet', textContent: '↓', ariaLabel: `move ${name} down`, disabled: i === list.length - 1, onclick: () => move(list, i, 1) }))));

  const block = (title, ...kids) => h('section', { className: 'block' }, h('h3', {}, title), ...kids);

  // the PC shows what the phone needs; the phone shows what it is linked to
  const sync = h('div', { className: 'stack' });
  if (!data.second) {
    sync.append(h('p', { className: 'muted' }, isPC ? 'turn on to sync with your phone' : 'turn on to sync with your pc'));
  } else if (isPC) {
    window.shell.syncInfo().then((info) => sync.replaceChildren(
      h('p', { className: 'muted' }, 'type these into daybook on your phone'),
      h('p', { className: 'pairing' }, h('span', {}, 'address'), h('b', {}, info.addresses.join('  or  ') || 'no wi-fi found')),
      h('p', { className: 'pairing' }, h('span', {}, 'code'), h('b', {}, info.code)),
      h('p', { className: 'muted' }, 'stay running after closing, so the phone can sync'),
      segmented([[true, 'on'], [false, 'off']], info.background, (on) => window.shell.syncBackground(on))));
  } else {
    sync.append(
      h('p', { className: 'muted' }, peer() ? `linked to ${peer().address}` : 'not linked yet'),
      h('button', { className: 'chip', textContent: peer() ? 'change' : 'link your pc', onclick: () => pair(rerender) }));
  }

  view.append(h('div', { className: 'columns' },
    h('div', { className: 'stack' },
      block('theme', h('div', { className: 'themes' }, THEMES.map((id) => h('button', {
        className: 'theme', ariaPressed: String(data.theme === id), 'data-theme': id, onclick: (e) => spread(e, () => set({ theme: id })),
      },
      h('span', { className: 'sample' }, [1, 3, 5, 7, 9].map((i) => h('i', { style: `background:var(--c${i})` }))),
      h('span', {}, id))))),
      block('animations', segmented([[false, 'full'], [true, 'calm']], data.calm, (calm) => set({ calm })),
        h('p', { className: 'muted' }, data.calm ? 'quiet and gentle, with soft fades' : 'springy, with things flowing into place')),
      block('second device', segmented([[false, 'off'], [true, 'on']], data.second, (second) => set({ second })), sync)),
    block('sections', h('p', { className: 'muted' }, 'untick to hide, arrows to reorder'),
      rows(base), own.length ? [h('hr'), rows(own)] : null)),
  h('p', { className: 'notice' }, `your journal is saved only in app files on this ${isPC ? 'computer' : 'phone'}, not in an online database or account. ${
    isPC ? 'if those files are deleted' : 'if you delete the app'}, everything is permanently lost, and reinstalling won't bring it back.`));
  return {};
}
