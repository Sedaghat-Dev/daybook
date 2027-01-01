// Theme, which sections show and in what order, the second device, and motion.
import { t } from '../i18n.js';
import { data, save } from '../store.js';
import { h, popup, segmented } from '../ui.js';
import { isPC, pair, peer } from '../sync.js';
import { spread } from '../motion.js';
import { phone } from '../phone.js';
import { applyReminder, remind } from '../reminder.js';
import { pretty, timeFields } from '../timePicker.js';

const THEMES = ['linen', 'matcha', 'graphite', 'clay', 'slate', 'walnut'];

// What Windows last said, so a redraw is complete at once instead of filling in a moment later.
let linked = null;
let muted = false;
const askLink = () => window.shell.syncInfo().then((info) => {
  const news = JSON.stringify(info) !== JSON.stringify(linked);
  linked = info;
  return news;
});
if (isPC && data.second) askLink();

// Base sections in the saved order; ones not yet listed keep their place at the end.
export function ordered(base) {
  const at = (id) => { const i = data.order.indexOf(id); return i < 0 ? base.length : i; };
  return [...base].sort((a, b) => at(a[0]) - at(b[0]));
}

export function settings(view, rerender, base, own) {
  const set = (patch) => {
    Object.assign(data, patch);
    save();
    // the button under the pointer is a new one after the redraw; it must not grow into its hover again
    const root = document.documentElement;
    root.setAttribute('data-redraw', '');
    rerender();
    setTimeout(() => root.removeAttribute('data-redraw'), 200);
  };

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
    const show = (info) => sync.replaceChildren(
      h('p', { className: 'muted' }, t('type these into daybook on your phone')),
      h('p', { className: 'pairing' }, h('span', {}, t('address')), h('b', { dir: 'auto' }, info.addresses.join('  |  ') || t('no wi-fi found'))),
      h('p', { className: 'pairing' }, h('span', {}, t('code')), h('b', { dir: 'ltr' }, info.code)));
    if (linked) show(linked);
    askLink().then((news) => { if (news) show(linked); });
  } else {
    sync.append(
      h('p', { className: 'muted' }, peer() ? t('linked to {address}', { address: peer().address }) : t('not linked yet')),
      h('button', { className: 'chip', textContent: t(peer() ? 'change' : 'link your pc'), onclick: () => pair(rerender) }));
  }

  // the two languages, and for Farsi a small button that turns the layout around
  const languages = () => {
    const row = segmented([['en', 'English'], ['fa', 'فارسی']], data.lang, (lang) => set({ lang }));
    if (data.lang === 'fa') {
      const name = t(data.rtl ? 'align to the left' : 'align to the right');
      row.append(h('button', {
        type: 'button', className: 'chip align', ariaLabel: name, title: name, ariaPressed: String(!!data.rtl),
        innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M10 12h10M7 18h13"/></svg>',
        onclick: () => set({ rtl: !data.rtl }),
      }));
    }
    return row;
  };

  // the time is chosen in a pop-up, so the page never grows
  const pickTime = () => {
    const wheels = timeFields([{
      name: 'remind me at', value: data.reminderTime, start: '21:00',
      onPick: (time) => { data.reminderTime = time; save(); applyReminder(); },
    }]);
    wheels.classList.add('solo');
    popup(t('evening reminder'), wheels, { onClose: rerender });
    wheels.querySelector('.timefield').click(); // opens its wheels, now that they are on screen
  };

  const reminder = () => {
    const denied = h('p', { className: 'muted', hidden: !(!phone && data.reminder && muted) }, t(phone ? 'allow notifications for daybook in your phone’s settings' : 'notifications are turned off in windows settings, so this can’t show'));
    if (!phone && data.reminder) window.shell.reminderAllowed?.().then((allowed) => { muted = !allowed; denied.hidden = allowed; });
    const choice = segmented([[false, t('off')], [true, t('on')]], data.reminder, async (on) => {
      // Android asks first; Windows has its own switch in its settings
      if (on && phone && !(await phone.allowNotifications()).granted) {
        denied.hidden = false;
        return view.querySelector('.reminder .chip').click();
      }
      if (on !== data.reminder) {
        set({ reminder: on });
        if (on) pickTime();
      }
    });
    if (data.reminder) {
      choice.append(h('button', {
        type: 'button', className: 'chip when', textContent: pretty(data.reminderTime),
        ariaLabel: `${t('remind me at')} ${pretty(data.reminderTime)}`, onclick: pickTime,
      }));
    }
    return block(t('evening reminder'), choice,
      data.reminder ? null : h('p', { className: 'muted' }, t('one quiet note a day, at the time you choose')),
      denied);
  };

  view.classList.add('settings');
  view.append(h('div', { className: 'columns' },
    h('div', { className: 'stack' },
      block(t('theme'), h('div', { className: 'themes' }, THEMES.map((id) => h('button', {
        className: 'theme', ariaPressed: String(data.theme === id), 'data-theme': id, onclick: (e) => spread(e, () => set({ theme: id })),
      },
      h('span', { className: 'sample' }, [1, 3, 5, 7, 9].map((i) => h('i', { style: `background:var(--c${i})` }))),
      h('span', {}, t(id)))))),
      // each language is named in itself, so it can be found from the other
      block('language · زبان', languages()),
      block(t('animations'), segmented([[false, t('full')], [true, t('calm')]], data.calm, (calm) => set({ calm })),
        h('p', { className: 'muted' }, t(data.calm ? 'quiet and gentle, with soft fades' : 'springy, with things flowing into place'))),
      remind ? Object.assign(reminder(), { className: 'block reminder' }) : null),
    h('div', { className: 'stack' },
      block(t('second device'), segmented([[false, t('off')], [true, t('on')]], data.second, (second) => set({ second })), sync),
      block(t('sections'), h('p', { className: 'muted' }, t('untick to hide, arrows to reorder')),
        rows(base), own.length ? [h('hr'), rows(own)] : null))),
  h('p', { className: 'notice' }, t(isPC
    ? 'your journal is saved only in app files on this computer, not in an online database or account. if those files are deleted, everything is permanently lost, and reinstalling won’t bring it back.'
    : 'your journal is saved only in app files on this phone, not in an online database or account. if you delete the app, everything is permanently lost, and reinstalling won’t bring it back.')));
  return {};
}
