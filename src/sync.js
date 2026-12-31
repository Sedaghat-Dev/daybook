// The phone always makes the connection; the PC waits for it. Pressing sync on the PC
// asks an open phone app to connect, which it notices within a few seconds.
import { t } from './i18n.js';
import { content } from '../shared/merge.js';
import { seal, unseal } from '../shared/wire.js';
import { data, absorb } from './store.js';
import { h, popup, field } from './ui.js';

export const isPC = !!window.shell;
const PORT = Number(localStorage.getItem('sync-port')) || 47127;

export const peer = () => JSON.parse(localStorage.getItem('peer') || 'null');
export const setPeer = (value) => localStorage.setItem('peer', JSON.stringify(value));

export let status = '';
let changed = () => {};
let render = () => {};
let clear;
let waiting;

function say(text, lasts) {
  status = text;
  clearTimeout(clear);
  if (lasts) clear = setTimeout(() => say(''), lasts);
  changed();
}

const hello = async (address, ms = 1500) => {
  try {
    const answer = await fetch(`http://${address}:${PORT}/hello`, { signal: AbortSignal.timeout(ms) }).then((r) => r.json());
    return answer.app === 'tessera' ? answer : null;
  } catch { return null; }
};

// The PC's address can change, so look around the same network if it stopped answering.
async function findPC(last) {
  if (await hello(last)) return last;
  const net = last.match(/^(\d+\.\d+\.\d+)\.\d+$/)?.[1];
  if (!net) return null;
  const all = await Promise.all(Array.from({ length: 254 }, (_, i) => hello(`${net}.${i + 1}`, 2500).then((a) => a && `${net}.${i + 1}`)));
  return all.find(Boolean) ?? null;
}

let busy = false;
async function connect() {
  const saved = peer();
  if (!saved) return pair();
  if (busy) return;
  busy = true;
  say(t('syncing…'));
  try {
    const address = await findPC(saved.address);
    if (!address) return say(t('can’t find your pc'), 6000);
    const reply = await fetch(`http://${address}:${PORT}/sync`, {
      method: 'POST', body: await seal(content(data), saved.code), signal: AbortSignal.timeout(20000),
    });
    if (reply.status === 403) return say(t('wrong code'), 6000);
    if (!reply.ok) throw new Error(String(reply.status));
    absorb(await unseal(await reply.arrayBuffer(), saved.code));
    setPeer({ ...saved, address });
    say(t('synced'), 4000);
    render();
  } catch {
    say(t('sync failed'), 6000);
  } finally {
    busy = false;
  }
}

export function pair(done) {
  const saved = peer() ?? { address: '', code: '' };
  const address = h('input', { value: saved.address, inputMode: 'decimal', dir: 'ltr', placeholder: '192.168.1.20', autofocus: true });
  const code = h('input', { value: saved.code, autocapitalize: 'characters', dir: 'ltr', placeholder: 'ABCD-EFGH' });
  popup(t('link your pc'), h('div', { className: 'stack' },
    h('p', { className: 'muted' }, t('both are in daybook’s settings on your pc')),
    field(t('address'), address), field(t('code'), code)), {
    onClose: () => {
      if (address.value.trim() && code.value.trim()) {
        setPeer({ address: address.value.trim(), code: code.value.trim() });
        connect();
      }
      done?.();
    },
  });
}

export function syncNow() {
  if (!data.second) return;
  if (!isPC) return connect();
  window.shell.syncRequest();
  say(t('waiting for your phone…'));
  clearTimeout(waiting);
  waiting = setTimeout(() => say(t('open daybook on your phone'), 6000), 12000);
}

export function watchSync({ onStatus, onData }) {
  changed = onStatus;
  render = onData;
  if (isPC) {
    window.shell.onSynced((incoming) => {
      clearTimeout(waiting);
      absorb(incoming);
      say(t('synced'), 4000);
      render();
    });
    return;
  }
  setInterval(async () => {
    const saved = peer();
    if (data.second && saved && !busy && document.visibilityState === 'visible' && (await hello(saved.address))?.wants) connect();
  }, 4000);
}
