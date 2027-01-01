// The lock: a PIN or a password of Daybook's own, kept only as a salted hash on this device. The
// phone can also take a fingerprint. Only a forgotten one is answered by the device's own sign-in
// (the screen lock, Windows Hello). `data.lock` is false, { kind, salt, hash, finger }, or `true`
// from 1.14 and 1.15, which asked the device each time.
import logoSvg from './assets/logo.svg?raw';
import { t } from './i18n.js';
import { phone } from './phone.js';
import { data, save } from './store.js';
import { h, popup, segmented } from './ui.js';

const device = phone
  ? { available: async () => (await phone.lockAvailable()).ok, unlock: async (title) => (await phone.unlock({ title })).ok }
  : window.shell?.unlock
    ? { available: () => window.shell.lockAvailable(), unlock: (why) => window.shell.unlock(why) }
    : null;

let changed = () => {};
export const onLockChange = (redraw) => { changed = redraw; };

// the system's own screens can hide the app for a moment; that must not lock it again
let asking = false;
async function system(question) {
  asking = true;
  try { return await question(); } catch { return false; } finally { asking = false; }
}
const canDevice = async () => !!device && device.available().catch(() => false);
const deviceVerify = () => system(() => device.unlock(t('unlock daybook')));

export const canFinger = async () => !!phone && phone.fingerprintAvailable().then((r) => r.ok).catch(() => false);
export const finger = () => system(async () => (await phone.unlock({
  title: t('unlock daybook'), finger: true, cancel: t(data.lock?.kind === 'password' ? 'use password' : 'use PIN'),
})).ok);

// Persian and Arabic digits count as the same digits
const plain = (text) => text.normalize().replace(/[۰-۹٠-٩]/g, (d) => d.charCodeAt(0) & 15);
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

async function digest(code, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(plain(code)), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', iterations: 150000, salt: Uint8Array.from(atob(salt), (c) => c.charCodeAt(0)),
  }, key, 256));
}

// null when it is right, or else what to say. Five misses in a row buy a half-minute wait.
async function wrong(code) {
  if (Date.now() < Number(localStorage.getItem('lockWait'))) return t('too many tries. wait half a minute');
  if (await digest(code, data.lock.salt) === data.lock.hash) {
    localStorage.removeItem('lockTries');
    return null;
  }
  const misses = Number(localStorage.getItem('lockTries')) + 1;
  localStorage.setItem('lockTries', misses % 5);
  if (misses < 5) return t('that’s not it');
  localStorage.setItem('lockWait', Date.now() + 30000);
  return t('too many tries. wait half a minute');
}

const input = (kind, name) => h('input', {
  type: 'password', className: 'code', inputMode: kind === 'pin' ? 'numeric' : 'text', autocomplete: 'off',
  maxLength: kind === 'pin' ? 8 : 64, placeholder: name, ariaLabel: name,
});
const problem = () => h('p', { className: 'muted', role: 'alert' });
const form = (onsubmit, ...kids) => h('form', {
  className: 'codeform', onsubmit: (e) => { e.preventDefault(); onsubmit(); },
}, ...kids);

// Asks for the current one before anything about the lock changes.
export function allow() {
  if (!data.lock) return Promise.resolve(true);
  if (data.lock === true) return deviceVerify();
  return new Promise((resolve) => {
    let ok = false;
    const { kind } = data.lock;
    const code = input(kind, t(kind === 'pin' ? 'PIN' : 'password'));
    code.autofocus = true;
    const error = problem();
    const close = popup(t('lock'), form(async () => {
      error.textContent = await wrong(code.value) ?? '';
      if (error.textContent) { code.value = ''; return; }
      ok = true;
      close();
    }, code, error, h('button', { className: 'solid', textContent: t('unlock') })),
    { footer: false, onClose: () => { resolve(ok); if (!ok) changed(); } });
  });
}

// Choosing a new one.
export async function setup() {
  const recoverable = await canDevice();
  let kind = data.lock?.kind ?? 'pin';
  const fields = h('div', { className: 'codefields' });
  const error = problem();
  let code;
  let again;
  const draw = () => {
    code = input(kind, t(kind === 'pin' ? 'PIN' : 'password'));
    again = input(kind, t('type it again'));
    code.autofocus = true;
    error.textContent = '';
    fields.replaceChildren(h('p', { className: 'muted' }, t(kind === 'pin' ? '4 to 8 digits' : 'at least 4 characters')), code, again);
  };
  draw();
  const why = recoverable
    ? (phone ? 'forgot it? your phone’s screen lock lets you set a new one' : 'forgot it? windows hello lets you set a new one')
    : (phone ? 'without a screen lock on this phone, a forgotten one can’t be reset' : 'without windows hello on this computer, a forgotten one can’t be reset');
  const close = popup(t('set a PIN or password'), form(async () => {
    const value = plain(code.value);
    if (kind === 'pin' ? !/^\d{4,8}$/.test(value) : value.length < 4) error.textContent = t(kind === 'pin' ? '4 to 8 digits' : 'at least 4 characters');
    else if (value !== plain(again.value)) error.textContent = t('the two don’t match');
    else {
      const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      data.lock = { kind, salt, hash: await digest(value, salt), finger: !!data.lock?.finger };
      localStorage.removeItem('lockTries');
      localStorage.removeItem('lockWait');
      save();
      close();
    }
  }, segmented([['pin', t('PIN')], ['password', t('password')]], kind, (next) => { kind = next; draw(); code.focus(); }),
  fields, error, h('p', { className: 'muted' }, t(why)), h('button', { className: 'solid', textContent: t('save') })),
  { footer: false, onClose: () => changed() });
}

let cover = null;
let then;
export const locked = () => !!cover;

function open() {
  const done = cover;
  cover = null;
  done.close();
  done.remove();
  then?.();
}

// 1.14 and 1.15: the device says who it is, and then Daybook asks for a PIN of its own
async function legacy() {
  if (asking || !cover || !(await deviceVerify())) return;
  open();
  setup();
}

async function byFinger() {
  if (asking || !cover) return;
  if (await finger()) open();
}

function face() {
  const logo = h('span', { className: 'logo', innerHTML: logoSvg.replace('viewBox="0 0 96 96"', 'viewBox="19 19 58 58"'), ariaHidden: 'true' });
  if (data.lock === true) {
    return [logo, h('button', { type: 'button', className: 'solid', textContent: t('unlock'), onclick: legacy })];
  }
  const { kind } = data.lock;
  const code = input(kind, t(kind === 'pin' ? 'PIN' : 'password'));
  const error = problem();
  return [logo,
    form(async () => {
      if (!code.value) return code.focus();
      const said = await wrong(code.value);
      code.value = '';
      error.textContent = said ?? '';
      if (said === null && cover) open();
    }, code, h('button', { className: 'solid', textContent: t('unlock') })),
    error,
    phone && data.lock.finger ? h('button', { type: 'button', className: 'chip', textContent: t('use fingerprint'), onclick: byFinger }) : null,
    h('button', {
      type: 'button', className: 'quiet forgot', textContent: t('forgot it?'),
      onclick: async () => {
        if (!(await canDevice())) {
          error.textContent = t(phone ? 'set a screen lock on your phone first' : 'set up windows hello first');
          return;
        }
        if (asking || !cover || !(await deviceVerify())) return;
        data.lock = false;
        save();
        open();
        setup();
      },
    })];
}

// Covers everything, pop-ups included. With `away` it only covers, and asks once looked at again.
export function lock(after, away = false) {
  if (asking) return;
  if (!cover) {
    then = after;
    cover = h('dialog', { className: 'lockscreen' }, h('div', { className: 'lockbox' }, face()));
    cover.addEventListener('cancel', (e) => e.preventDefault());
    // it doesn't go away by being dismissed
    const box = cover;
    box.addEventListener('close', () => { if (cover === box) box.showModal(); });
    document.body.append(cover);
    cover.showModal();
    window.shell?.ready();
  }
  if (away) return;
  setTimeout(() => {
    if (!cover) return;
    if (data.lock === true) legacy();
    else if (phone && data.lock.finger) byFinger();
    else cover.querySelector('input')?.focus();
  }, 350);
}
