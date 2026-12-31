// The top bar: the year as a ribbon, one sliver a day in that day's color. Tap or slide along it
// to open a day.
import { isRtl, t } from './i18n.js';
import { ALL, label, todayKey } from './dates.js';
import { h } from './ui.js';
import { dayColor, openDay } from './sections/year.js';

export function ribbon(el, rerender) {
  const today = todayKey();
  const share = 100 / ALL.length;
  // passed days without a color show faintly; days still to come are bare
  const stops = ALL.map((k, i) => `${dayColor(k) || (k <= today ? 'var(--line)' : 'transparent')} ${i * share}% ${(i + 1) * share}%`);
  const days = h('i', { style: `background:linear-gradient(to ${isRtl() ? 'left' : 'right'}, ${stops.join(', ')})` });
  const now = ALL.indexOf(today);
  el.replaceChildren(days, ...now < 0 ? [] : [h('b', { style: `inset-inline-start:${(now + .5) * share}%` })]);
  el.setAttribute('aria-label', t('{passed} of {total} days of 2027 have passed', { passed: ALL.filter((k) => k <= today).length, total: ALL.length }));

  const dayAt = (x) => {
    const box = el.getBoundingClientRect();
    const along = (x - box.left) / box.width;
    return ALL[Math.max(0, Math.min(ALL.length - 1, Math.floor((isRtl() ? 1 - along : along) * ALL.length)))];
  };

  // the date under the pointer
  let tip = null;
  const hide = () => { tip?.remove(); tip = null; };
  const show = (x) => {
    const k = dayAt(x);
    tip ??= document.body.appendChild(h('div', { className: 'tip brief', role: 'tooltip' }));
    const color = dayColor(k);
    tip.replaceChildren(h('div', { className: 'tipdate' }, color ? h('i', { className: 'dot', style: `background:${color}` }) : '', label(k)));
    const box = el.getBoundingClientRect();
    tip.style.left = `${Math.min(Math.max(8, x - tip.offsetWidth / 2), innerWidth - tip.offsetWidth - 8)}px`;
    tip.style.top = `${box.bottom + 8}px`;
  };

  let from = null;
  el.onpointerdown = (e) => {
    if (e.button !== 0) return;
    from = e.clientX;
    el.setPointerCapture(e.pointerId);
    show(e.clientX);
  };
  el.onpointermove = (e) => {
    // on the PC a sideways pull moves the window, as the rest of the top row does
    if (from !== null && window.shell && Math.abs(e.clientX - from) > 4) {
      from = null;
      hide();
      return window.shell.window('drag');
    }
    if (e.pointerType !== 'touch' || from !== null) show(e.clientX);
  };
  el.onpointerup = (e) => {
    if (from === null) return;
    from = null;
    hide();
    openDay(dayAt(e.clientX), el, rerender);
  };
  el.onpointerleave = hide;
  el.onpointercancel = () => { from = null; hide(); };
}
