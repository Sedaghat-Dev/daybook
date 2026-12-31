// How the app moves. "full" is lively: things spring and cascade into place. "calm" holds
// everything still and only lets it fade, slowly.
import { data } from './store.js';

const SPRING = 'cubic-bezier(.3,1.18,.5,1)';
const GLIDE = 'cubic-bezier(.2,.8,.2,1)';

const play = (el, frames, ms, delay = 0, easing = SPRING) => el?.animate(frames, { duration: ms, delay, easing, fill: 'backwards' });
const small = (scale, extra = '') => [{ opacity: 0, transform: `scale(${scale}) ${extra}` }, { opacity: 1, transform: 'none' }];
// sideways movement runs the other way in a right-to-left language
const mirror = () => (document.documentElement.dir === 'rtl' ? -1 : 1);
const from = (x, y) => [{ opacity: 0, transform: `translate(${x * mirror()}px, ${y}px)` }, { opacity: 1, transform: 'none' }];

// things slide in from just past the edges, which would flash a scroll bar on a page that fits
function still(main) {
  const view = main.querySelector('.view');
  if (!view || view.scrollHeight > view.clientHeight) return () => {};
  view.style.overflow = 'hidden';
  return () => Promise.allSettled(view.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => { view.style.overflow = ''; });
}

// calm: everything floats up a finger's width and settles, one piece after another, with no bounce
function settle(main, side) {
  const done = still(main);
  const rise = (el, delay, far = 14) => play(el, from(0, far), 520, delay, GLIDE);
  play(side.querySelector('[aria-current="page"]'), small(.94), 420, 0, GLIDE);
  rise(document.querySelector('header h1'), 0, 8);
  rise(main.querySelector('.fab'), 120, 8);
  main.querySelectorAll('.welcome > *, .card, .block, .shelves h3, .empty > *, .stack.narrow > *, .calhead, .columns > form > *, .preview-card')
    .forEach((el, i) => rise(el, 40 + Math.min(i, 10) * 45));
  main.querySelectorAll('.month').forEach((month, i) => rise(month, 80 + i * 26, 10));
  play(main.querySelector('.yeargrid'), [{ opacity: 0 }, { opacity: 1 }], 420, 40, GLIDE);
  done();
}

// a section arriving
export function enter(main, side, strip, opening = false) {
  if (data.calm) return settle(main, side);
  const done = still(main);
  play(side.querySelector('[aria-current="page"]'), small(.9), 420);
  play(document.querySelector('header h1'), from(-14, 0), 420);
  play(main.querySelector('.fab'), small(.7), 420, 140);

  // day tiles arrive as a wave running from the top left corner
  const months = main.querySelectorAll('.month');
  const cells = months.length ? [] : [...main.querySelectorAll('.cell')];
  // behind the opening the grid comes in as one piece: hundreds of tiles at once would stutter
  if (months.length && opening) play(main.querySelector('.gridbox'), from(0, 16), 600, 100, GLIDE);
  else if (months.length) {
    // the year flows in month by month: a dozen things moving stays smooth on any theme
    play(main.querySelector('.yeargrid'), [{ opacity: 0 }, { opacity: 1 }], 300, 0, GLIDE);
    months.forEach((month, i) => play(month, from(0, 20), 440, i * 24));
  } else if (cells.length) {
    const origin = cells[0].getBoundingClientRect();
    cells.map((cell) => [cell, cell.getBoundingClientRect()]).forEach(([cell, at]) => {
      play(cell, small(.5), 360, (at.x - origin.x + at.y - origin.y) * .9);
    });
  }
  main.querySelectorAll('.welcome > *, .card, .block, .shelves h3, .empty > *, .stack.narrow > *, .calhead')
    .forEach((el, i) => play(el, from(0, 20), 440, 40 + Math.min(i, 12) * 42));

  play(strip.firstElementChild, [{ clipPath: mirror() > 0 ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0)' }], 900, 0, GLIDE);

  done();
}

// what a section shows right now, to tell what is new after it redraws
export const glance = (main) => ({
  cells: [...main.querySelectorAll('.cell')].map((c) => c.style.background),
  cards: new Set([...main.querySelectorAll('.card')].map((c) => c.textContent)),
});

// a day just colored blooms, and a new card drops in
export function changed(main, before) {
  if (data.calm) return;
  const cells = [...main.querySelectorAll('.cell')];
  if (cells.length === before.cells.length) {
    cells.forEach((cell, i) => {
      if (cell.style.background === before.cells[i]) return;
      play(cell, [{ transform: 'scale(1)' }, { transform: 'scale(1.8)', offset: .45 }, { transform: 'scale(1)' }], 520);
    });
  }
  main.querySelectorAll('.card').forEach((card) => {
    if (!before.cards.has(card.textContent)) play(card, small(.9, 'translateY(-12px)'), 440);
  });
}

// a new theme spreads out in a circle from the swatch that was pressed
export function spread(event, apply) {
  if (data.calm || !document.startViewTransition) return apply();
  const root = document.documentElement;
  root.style.setProperty('--x', `${event.clientX}px`);
  root.style.setProperty('--y', `${event.clientY}px`);
  document.startViewTransition(apply);
}
