// Theme, which sections show and in what order, the second device, and motion.
import { t } from '../i18n.js';
import { data, save } from '../store.js';
import { h, popup, segmented } from '../ui.js';
import { isPC, pair, peer } from '../sync.js';
import { spread } from '../motion.js';
import { phone } from '../phone.js';
import { applyReminder, remind } from '../reminder.js';
import { pretty, timeFields } from '../timePicker.js';
import { allow, canFinger, finger, setup } from '../lock.js';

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

// On the phone the list of sections is folded away until asked for, and folds again on leaving.
let unfolded = false;
export const fold = () => { unfolded = false; };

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

  const group = (label, ...kids) => h('section', { className: 'block' },
    label ? h('h2', { className: 'grouplabel' }, label) : null, h('div', { className: 'card-set' }, ...kids));
  const item = (title, note, control, ...under) => h('div', { className: 'item' },
    h('div', { className: 'words' }, h('h3', {}, title), note ? h('p', { className: 'muted' }, note) : null),
    control ? h('div', { className: 'control' }, control) : null,
    ...under);
  // a name and its value, lined up under the setting they belong to
  const fact = (name, value) => h('div', { className: 'fact' }, h('span', {}, name), value);

  // the PC shows what the phone needs; the phone shows what it is linked to
  const sync = h('div', { className: 'facts' });
  if (data.second && isPC) {
    const show = (info) => sync.replaceChildren(
      fact(t('address'), h('b', { dir: 'auto' }, info.addresses.join('  |  ') || t('no wi-fi found'))),
      fact(t('code'), h('b', { dir: 'ltr' }, info.code)));
    if (linked) show(linked);
    askLink().then((news) => { if (news) show(linked); });
  } else if (data.second) {
    sync.append(fact(peer() ? t('linked to {address}', { address: peer().address }) : t('not linked yet'),
      h('button', { className: 'chip', textContent: t(peer() ? 'change' : 'link your pc'), onclick: () => pair(rerender) })));
  }
  const syncNote = !data.second ? t(isPC ? 'turn on to sync with your phone' : 'turn on to sync with your pc')
    : isPC ? t('type these into daybook on your phone') : null;

  // the two languages, and for Farsi a small button that turns the layout around
  const languages = () => {
    const row = segmented([['en', 'English'], ['fa', 'فارسی']], data.lang, (lang) => set({ lang }));
    if (data.lang === 'fa') {
      const name = t(data.rtl ? 'align to the left' : 'align to the right');
      return [h('button', {
        type: 'button', className: 'chip align', ariaLabel: name, title: name, ariaPressed: String(!!data.rtl),
        innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M10 12h10M7 18h13"/></svg>',
        onclick: () => set({ rtl: !data.rtl }),
      }), row];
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
    return Object.assign(item(t('evening reminder'), t('one quiet note a day, at the time you choose'), choice,
      data.reminder ? h('div', { className: 'facts' }, fact(t('remind me at'), h('button', {
        type: 'button', className: 'chip when', textContent: pretty(data.reminderTime), onclick: pickTime,
      }))) : null,
      denied), { className: 'item reminder' });
  };

  const sections = () => {
    const kids = [...rows(base)];
    if (own.length) kids.push(h('hr'), ...rows(own));
    const about = t('untick to hide, arrows to reorder');
    if (!matchMedia('(max-width: 640px)').matches) return group(t('sections'), h('p', { className: 'muted lead' }, about), ...kids);

    const body = h('div', { hidden: !unfolded }, ...kids);
    const head = h('button', {
      type: 'button', className: 'fold item', ariaExpanded: String(unfolded),
      onclick: () => {
        unfolded = !unfolded;
        head.setAttribute('aria-expanded', String(unfolded));
        body.hidden = !unfolded;
        if (!unfolded) return;
        body.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
        body.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      },
    }, h('span', { className: 'words' }, h('h3', {}, t('sections')), h('p', { className: 'muted' }, about)), h('i', { ariaHidden: 'true' }));
    return group(null, head, body);
  };

  // anything about the lock asks for the current one first, so nobody else can change it
  const lockBlock = () => {
    const choice = segmented([[false, t('off')], [true, t('on')]], !!data.lock, async (on) => {
      if (on === !!data.lock) return;
      if (on) setup();
      else if (await allow()) set({ lock: false });
      else rerender();
    });
    const change = (name, label, then) => fact(name, h('button', {
      type: 'button', className: 'chip', textContent: label, onclick: async () => { if (await allow()) then(); },
    }));
    const refused = h('p', { className: 'muted', hidden: true }, t('add a fingerprint in your phone’s settings first'));
    const own = typeof data.lock === 'object';
    const print = own && data.lock.finger;
    return item(t('lock'), t('a PIN or password of its own'), choice, !data.lock ? null : h('div', { className: 'facts' },
      own ? change(t(data.lock.kind === 'pin' ? 'PIN' : 'password'), t('change'), setup) : change(t('PIN or password'), t('set'), setup),
      own && phone ? fact(t('fingerprint'), h('button', {
        type: 'button', className: 'chip', textContent: t(print ? 'remove' : 'add'),
        onclick: async () => {
          if (print) return set({ lock: { ...data.lock, finger: false } });
          if (!(await canFinger())) { refused.hidden = false; return; }
          if (await allow() && await finger()) set({ lock: { ...data.lock, finger: true } });
        },
      })) : null,
      refused));
  };

  view.classList.add('settings');
  view.append(h('div', { className: 'columns' },
    h('div', { className: 'stack' },
      group(t('appearance'),
        h('div', { className: 'item wide' }, h('h3', {}, t('theme')), h('div', { className: 'themes' }, THEMES.map((id) => h('button', {
          className: 'theme', ariaPressed: String(data.theme === id), 'data-theme': id, onclick: (e) => spread(e, () => set({ theme: id })),
        },
        h('span', { className: 'sample' }, [1, 3, 5, 7, 9].map((i) => h('i', { style: `background:var(--c${i})` }))),
        h('span', {}, t(id)))))),
        // each language is named in itself, so it can be found from the other
        item('language · زبان', null, languages()),
        item(t('animations'), t(data.calm ? 'quiet and gentle, with soft fades' : 'springy, with things flowing into place'),
          segmented([[false, t('full')], [true, t('calm')]], data.calm, (calm) => set({ calm })))),
      Object.assign(group(t('devices'), item(t('second device'), syncNote,
        segmented([[false, t('off')], [true, t('on')]], data.second, (second) => set({ second })), data.second ? sync : null)), { className: 'block devices' })),
    h('div', { className: 'stack' },
      group(t('privacy and reminders'), lockBlock(), remind ? reminder() : null),
      Object.assign(sections(), { className: 'block sections' }))),
  h('p', { className: 'notice' },
    h('span', {
      ariaHidden: 'true',
      innerHTML: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    }),
    h('span', {}, t(isPC
      ? 'your journal is saved only on this computer, with a spare copy in your documents folder, not in an online database or account. if both are deleted, everything is permanently lost.'
      : 'your journal is saved only in app files on this phone, not in an online database or account. if you delete the app, everything is permanently lost, and reinstalling won’t bring it back.'))));
  return {};
}
