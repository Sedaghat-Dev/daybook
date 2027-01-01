// The lock: Daybook asks the phone or Windows whether it is really you, with whatever they already
// use (a fingerprint, the screen lock, Windows Hello). It keeps no password of its own.
import logoSvg from './assets/logo.svg?raw';
import { t } from './i18n.js';
import { phone } from './phone.js';
import { h } from './ui.js';

const shell = phone
  ? { available: async () => (await phone.lockAvailable()).ok, unlock: async (title) => (await phone.unlock({ title })).ok }
  : window.shell?.unlock
    ? { available: () => window.shell.lockAvailable(), unlock: (why) => window.shell.unlock(why) }
    : null;

export const guarded = !!shell;
export const canLock = () => shell.available();
export const verify = () => shell.unlock(t('unlock daybook')).catch(() => false);

let cover = null;
let asking = false;
let then;
export const locked = () => !!cover;

async function ask() {
  if (asking || !cover) return;
  asking = true;
  const ok = await verify();
  asking = false;
  if (!ok) return;
  const done = cover;
  cover = null;
  done.close();
  done.remove();
  then?.();
}

// Covers everything, pop-ups included. With `away` it only covers, and asks once looked at again.
export function lock(after, away = false) {
  // the system's own "is it you" screen can hide the app for a moment
  if (asking) return;
  if (!cover) {
    then = after;
    cover = h('dialog', { className: 'lockscreen' },
      h('span', { className: 'logo', innerHTML: logoSvg.replace('viewBox="0 0 96 96"', 'viewBox="19 19 58 58"'), ariaHidden: 'true' }),
      h('button', { type: 'button', className: 'solid', textContent: t('unlock'), onclick: ask }));
    cover.addEventListener('cancel', (e) => e.preventDefault());
    // it doesn't go away by being dismissed
    const box = cover;
    box.addEventListener('close', () => { if (cover === box) box.showModal(); });
    document.body.append(cover);
    cover.showModal();
    window.shell?.ready();
  }
  if (!away) setTimeout(ask, 350);
}
