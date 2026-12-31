// Theme, which sections show and in what order, the second device, and motion.
import { t } from '../i18n.js';
import { data, save } from '../store.js';
import { h, segmented } from '../ui.js';
import { isPC, pair, peer } from '../sync.js';
import { spread } from '../motion.js';
import { phone } from '../phone.js';
import { applyReminder } from '../reminder.js';
import { timeFields } from '../timePicker.js';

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
      h('button', { className: 'quiet', textContent: '↑', ariaLabel: t('move {name} up', { name }), disabled: i === 0, onclick: () => move(list, i, -1) }),
      h('button', { className: 'quiet', textContent: '↓', ariaLabel: t('move {name} down', { name }), disabled: i === list.length - 1, onclick: () => move(list, i, 1) }))));

  const block = (title, ...kids) => h('section', { className: 'block' }, h('h3', {}, title), ...kids);

  // the PC shows what the phone needs; the phone shows what it is linked to
  const sync = h('div', { className: 'stack' });
  if (!data.second) {
    sync.append(h('p', { className: 'muted' }, t(isPC ? 'turn on to sync with your phone' : 'turn on to sync with your pc')));
  } else if (isPC) {
    window.shell.syncInfo().then((info) => sync.replaceChildren(
      h('p', { className: 'muted' }, t('type these into daybook on your phone')),
      h('p', { className: 'pairing' }, h('span', {}, t('address')), h('b', { dir: 'auto' }, info.addresses.join('  |  ') || t('no wi-fi found'))),
      h('p', { className: 'pairing' }, h('span', {}, t('code')), h('b', { dir: 'ltr' }, info.code)),
      h('p', { className: 'muted' }, t('stay running after closing, so the phone can sync')),
      segmented([[true, t('on')], [false, t('off')]], info.background, (on) => window.shell.syncBackground(on))));
  } else {
    sync.append(
      h('p', { className: 'muted' }, peer() ? t('linked to {address}', { address: peer().address }) : t('not linked yet')),
      h('button', { className: 'chip', textContent: t(peer() ? 'change' : 'link your pc'), onclick: () => pair(rerender) }));
  }

  // only the phone can remind
  const reminder = () => {
    const denied = h('p', { className: 'muted', hidden: true }, t('allow notifications for daybook in your phone’s settings'));
    return block(t('evening reminder'),
      segmented([[false, t('off')], [true, t('on')]], data.reminder, async (on) => {
        if (on && !(await phone.allowNotifications()).granted) {
          denied.hidden = false;
          return view.querySelector('.reminder .chip').click();
        }
        if (on !== data.reminder) set({ reminder: on });
      }),
      data.reminder
        ? timeFields([{
          name: 'remind me at', value: data.reminderTime, start: '21:00',
          onPick: (time) => { data.reminderTime = time; save(); applyReminder(); },
        }])
        : h('p', { className: 'muted' }, t('one quiet note a day, at the time you choose')),
      denied);
  };

  view.append(h('div', { className: 'columns' },
    h('div', { className: 'stack' },
      block(t('theme'), h('div', { className: 'themes' }, THEMES.map((id) => h('button', {
        className: 'theme', ariaPressed: String(data.theme === id), 'data-theme': id, onclick: (e) => spread(e, () => set({ theme: id })),
      },
      h('span', { className: 'sample' }, [1, 3, 5, 7, 9].map((i) => h('i', { style: `background:var(--c${i})` }))),
      h('span', {}, t(id)))))),
      // each language is named in itself, so it can be found from the other
      block('language · زبان', segmented([['en', 'English'], ['fa', 'فارسی']], data.lang, (lang) => set({ lang }))),
      block(t('animations'), segmented([[false, t('full')], [true, t('calm')]], data.calm, (calm) => set({ calm })),
        h('p', { className: 'muted' }, t(data.calm ? 'quiet and gentle, with soft fades' : 'springy, with things flowing into place'))),
      block(t('second device'), segmented([[false, t('off')], [true, t('on')]], data.second, (second) => set({ second })), sync),
      phone ? Object.assign(reminder(), { className: 'block reminder' }) : null),
    block(t('sections'), h('p', { className: 'muted' }, t('untick to hide, arrows to reorder')),
      rows(base), own.length ? [h('hr'), rows(own)] : null)),
  h('p', { className: 'notice' }, t(isPC
    ? 'your journal is saved only in app files on this computer, not in an online database or account. if those files are deleted, everything is permanently lost, and reinstalling won’t bring it back.'
    : 'your journal is saved only in app files on this phone, not in an online database or account. if you delete the app, everything is permanently lost, and reinstalling won’t bring it back.')));
  return {};
}
