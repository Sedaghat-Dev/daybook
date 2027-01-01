import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/500.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/fraunces/400.css';
import '@fontsource/jost/300.css';
import '@fontsource/jost/400.css';
import '@fontsource/newsreader/400.css';
import '@fontsource/vazirmatn/400.css';
import '@fontsource/vazirmatn/500.css';
import './style.css';
import { isRtl, t } from './i18n.js';
import logoSvg from './assets/logo.svg?raw';
import { watchSpelling } from './spell.js';

import { Capacitor } from '@capacitor/core';
import { phone } from './phone.js';
import { clearSearch } from './search.js';
import { titleMenu } from './titlemenu.js';
import { applyReminder } from './reminder.js';
import { App } from '@capacitor/app';
import { data } from './store.js';
import { intro } from './intro.js';
import { enter, glance, changed } from './motion.js';
import { status, syncNow, watchSync } from './sync.js';
import { h, hideTip, yearSwitch } from './ui.js';
import { showYear, thisYear } from './dates.js';
import { lock, locked, onLockChange } from './lock.js';
import { ribbon } from './ribbon.js';
import { year } from './sections/year.js';
import { journal, moments, shelf } from './sections/writing.js';
import { sleep } from './sections/sleep.js';
import { lab, customSection } from './sections/custom.js';
import { settings, ordered, fold } from './sections/settings.js';

const BASE = [
  ['year', 'year', year],
  ['sleep', 'sleep', sleep],
  ['journal', 'journal', journal],
  ['shelf', 'shelf', shelf],
  ['moments', 'good moments', moments],
];

let current = 'year';
const side = document.getElementById('side');
const main = document.getElementById('main');
const strip = document.getElementById('progress');
const head = document.getElementById('head');
const narrow = matchMedia('(max-width: 640px)');

function go(id) {
  if (id !== current) {
    clearSearch();
    fold();
  }
  current = id;
  render();
  enter(main, side, strip);
}

const link = (id, name, more = '') => h('button', {
  className: `nav ${more}`, textContent: name, ariaCurrent: id === current ? 'page' : 'false', onclick: () => go(id),
});

const mark = logoSvg.replace('viewBox="0 0 96 96"', 'viewBox="19 19 58 58"');
const syncLabel = h('small', { ariaLive: 'polite' });
// the phone's round sync button, and the word on what it is doing
const syncDot = document.getElementById('syncdot');
const syncToast = document.getElementById('synctoast');
syncDot.onclick = syncNow;
// on the phone, lab and settings are round buttons beside it
const dots = { lab: document.getElementById('labdot'), settings: document.getElementById('setdot') };
for (const [id, button] of Object.entries(dots)) button.onclick = () => go(id);

// the buttons written into the page itself, renamed when the language changes
const labelled = ['#labdot', '#setdot', '#syncdot', '[data-do="minimize"]', '[data-do="maximize"]', '[data-do="close"]']
  .map((s) => [document.querySelector(s), document.querySelector(s).ariaLabel]);

let drawn = null;
let dressed = null;
function render() {
  hideTip();
  const before = drawn && glance(main);
  const was = drawn;
  // slate is gone; a journal that still names it moves to linen
  if (data.theme === 'slate') data.theme = 'linen';
  document.documentElement.dataset.theme = data.theme;
  document.documentElement.lang = data.lang;
  document.documentElement.dir = isRtl() ? 'rtl' : 'ltr';
  for (const [el, name] of labelled) el.ariaLabel = t(name);
  // the window, its icons and the phone's bars only need telling when the theme is another one
  if (data.theme !== dressed) {
    dressed = data.theme;
    window.shell?.theme(data.theme);
    phone?.setTheme({ name: data.theme });
  }
  applyReminder();
  phone?.privacy({ on: !!data.lock });
  window.shell?.syncEnabled(data.second);
  syncDot.hidden = !data.second;
  if (!data.second) syncToast.textContent = '';
  document.documentElement.toggleAttribute('data-calm', data.calm);

  const base = ordered(BASE).map(([id, name, draw]) => [id, t(name), draw]);
  const own = data.sections.map((s) => [s.id, s.name, customSection(s)]);
  const shown = [...base, ...own].filter(([id]) => !data.hidden[id]);
  const tools = [['lab', t('lab'), lab], ['settings', t('settings'), (v, r) => settings(v, r, base, own)]];
  const all = [...shown, ...tools];
  // a hidden or deleted section falls back to the first one on show
  const [id, name, draw] = all.find(([x]) => x === current) ?? all[0];
  current = id;

  const links = (list, more) => list.filter(([x]) => !data.hidden[x]).map(([x, n]) => link(x, n, more));
  for (const [x, button] of Object.entries(dots)) button.ariaCurrent = x === id ? 'page' : 'false';
  const swiped = side.scrollLeft;
  side.replaceChildren(
    h('div', { className: 'brand' }, h('span', { className: 'logo', innerHTML: mark, ariaHidden: 'true' }), 'daybook'),
    ...links(base),
    h('hr'),
    h('div', { className: 'own' }, links(own)),
    ...(data.second ? [h('button', { className: 'nav sync', onclick: syncNow }, h('span', {}, t('sync')), syncLabel)] : []),
    ...links(tools, 'tool'));
  // the phone's row of tabs stays where it was swiped to, with the open one in sight
  side.scrollLeft = swiped;
  const open = side.querySelector('[aria-current="page"]');
  if (open) {
    const [tab, row] = [open.getBoundingClientRect(), side.getBoundingClientRect()];
    side.scrollLeft += Math.min(0, tab.left - row.left) + Math.max(0, tab.right - row.right);
  }

  const scroll = main.querySelector('.view')?.scrollTop ?? 0;
  const view = h('div', { className: 'view' });
  const actions = draw(view, render, go);
  const yearly = id === 'year' || id === 'sleep' || data.sections.some((s) => s.id === id);
  const header = h('header', {}, h('h1', {}, name), yearly ? yearSwitch(render) : null);
  const add = actions.add ? h('button', {
    className: `fab${actions.addLabel === '+' ? ' plus' : ''}`, textContent: actions.addLabel, ariaLabel: t(actions.addLabel === '+' ? 'add' : 'log today'),
    onclick: (e) => actions.add(e.currentTarget),
  }) : null;
  view.classList.toggle('has-fab', !!add);
  // on a phone the title sits in the top row, beside the round buttons
  head.replaceChildren(...narrow.matches ? [header] : []);
  main.replaceChildren(...[narrow.matches ? null : header, view, add].filter(Boolean));
  view.scrollTop = scroll;
  ribbon(strip, render);
  drawn = id;
  if (was === id) changed(main, before);
}

if (window.shell) {
  const controls = document.getElementById('controls');
  controls.hidden = false;
  for (const button of controls.children) button.onclick = () => window.shell.window(button.dataset.do);
  titleMenu();
}

// Android's back button closes the pop-up first, and leaves the app otherwise
if (Capacitor.isNativePlatform()) {
  App.addListener('backButton', () => {
    const open = [...document.querySelectorAll('dialog')].at(-1);
    if (open && !locked()) open.dispatchEvent(new Event('cancel', { cancelable: true }));
    else App.exitApp();
  });
}

render();
narrow.onchange = () => { if (!document.querySelector('dialog')) render(); };
watchSpelling();
watchSync({
  onStatus: () => {
    syncLabel.textContent = status;
    syncToast.textContent = status;
    syncDot.classList.toggle('busy', status === t('syncing…'));
  },
  // don't redraw under someone who is typing in a pop-up; closing it redraws anyway
  onData: () => { if (!document.querySelector('dialog')) render(); },
});
// the first section arrives as the opening fades away
const open = () => intro(() => enter(main, side, strip, true));
onLockChange(render);
if (data.lock) lock(open);
else open();
// leaving it locks it again
document.addEventListener('visibilitychange', () => {
  if (data.lock) lock(render, document.visibilityState === 'hidden');
});
// roll "today" over when the app is left open past midnight
let day = new Date().toDateString();
let calendarYear = thisYear();
setInterval(() => {
  if (day !== new Date().toDateString() && !document.querySelector('dialog')) {
    day = new Date().toDateString();
    // a new year takes over by itself
    if (calendarYear !== thisYear()) showYear(calendarYear = thisYear());
    render();
  }
}, 60000);
