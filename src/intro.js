// The opening: the logo appears, its tiles burst outward as it turns into a sync button,
// and the app fades in behind it. Only position and opacity ever animate, which keeps it smooth.
import { t } from './i18n.js';
import { data } from './store.js';
import { h } from './ui.js';
import { syncNow } from './sync.js';

// the logo's nine tiles, colored from the theme's own scale
const TILES = [0, 3, 5, 3, 5, 7, 5, 7, 9];

export function intro(opened) {
  const calm = data.calm;
  const screen = document.getElementById('intro');
  const behind = ['side', 'main', 'progress'].map((id) => document.getElementById(id));
  behind.forEach((el) => { el.inert = true; });

  const card = h('span', { className: 'intro-card' });
  const tiles = TILES.map((c) => h('i', { style: `background:var(--c${c})` }));
  const mark = h('span', { className: 'intro-tiles', ariaHidden: 'true' }, tiles);
  const word = h('span', {}, t('sync'));
  const button = h('button', { type: 'button', className: 'intro-button', ariaLabel: t('sync'), disabled: true }, word);
  // with no second device there is nothing to sync, so the logo simply opens the app
  screen.append(card, data.second ? button : '', mark);

  // calm is a little quicker, drifts the tiles instead of throwing them, and never bounces
  // the phone's is quicker still
  const pace = (ms) => ms * (calm ? .75 : 1) * (window.shell ? 1 : .72);
  const run = (el, frames, { duration, delay = 0, easing }) => el.animate(frames,
    { fill: 'both', duration: pace(duration), delay: pace(delay), ...easing && { easing } });
  const GLIDE = 'cubic-bezier(.22,.7,.2,1)';
  const SPRING = calm ? GLIDE : 'cubic-bezier(.3,1.35,.5,1)';
  let leaving = false;

  // appear, rest, draw in like a breath, then burst: one timeline, so there are no seams
  const BURST = 1500;
  const TOTAL = BURST + 700;
  const at = (ms) => ms / TOTAL;
  const breathe = [
    { opacity: 0, transform: 'scale(.8)', offset: 0, easing: GLIDE },
    { opacity: 1, transform: 'scale(1)', offset: at(600), easing: 'linear' },
    { opacity: 1, transform: 'scale(1)', offset: at(BURST - 320), easing: 'ease-in-out' },
    { opacity: 1, transform: 'scale(.88)', offset: at(BURST), easing: GLIDE },
  ];

  function play() {
    run(card, [...breathe, { opacity: 0, transform: 'scale(1.5,.55)', offset: at(BURST + 260) }, { opacity: 0, transform: 'scale(1.5,.55)', offset: 1 }], { duration: TOTAL });
    run(mark, [...breathe, { opacity: 1, transform: 'scale(1)', offset: 1 }], { duration: TOTAL });
    tiles.forEach((tile, i) => {
      const x = (i % 3) - 1;
      const y = Math.floor(i / 3) - 1;
      run(tile, [
        { opacity: 1, transform: 'translate(0,0) scale(1)' },
        { opacity: 0, transform: `translate(${x * (calm ? 14 : 38)}px,${y * (calm ? 14 : 38)}px) scale(${calm ? .8 : .45}) rotate(${calm ? 0 : (x - y) * 20}deg)` },
      ], { duration: 700, delay: BURST, easing: GLIDE });
    });
    if (!data.second) return setTimeout(() => leave(false), pace(BURST + 250));
    run(button, [{ opacity: 0, transform: 'scale(.55,1)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 650, delay: BURST, easing: SPRING });
    run(word, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 420, delay: BURST + 220, easing: GLIDE });
    setTimeout(() => {
      if (leaving) return;
      button.disabled = false;
      button.focus({ preventScroll: true });
    }, pace(BURST + 650));
  }

  async function leave(sync) {
    if (leaving) return;
    leaving = true;
    button.disabled = true;
    if (data.second) {
      run(mark, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 });
      run(card, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 });
      await run(button, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.07)', offset: .3 }, { opacity: 0, transform: 'scale(.6)' }],
        { duration: 480, easing: 'ease-in-out' }).finished;
    }
    opened?.();
    await run(screen, [{ opacity: 1 }, { opacity: 0 }], { duration: 1200, easing: 'ease-in-out' }).finished;
    screen.remove();
    behind.forEach((el) => { el.inert = false; });
    dispatchEvent(new Event('opened'));
    if (sync) syncNow();
  }

  button.onclick = () => leave(true);
  // anywhere else skips syncing
  screen.onclick = (e) => { if (e.target === screen) leave(false); };
  screen.onkeydown = (e) => { if (e.key === 'Escape') leave(false); };

  // hold the start until the fonts are in and the window is really on screen
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  Promise.race([document.fonts.ready, pause(1500)]).then(async () => {
    window.shell?.ready();
    await pause(250);
    play();
  });
}
