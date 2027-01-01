// All data lives in one plain object, saved to a single file on this computer.
import { adopt, merge, snapshot, stamp } from '../shared/merge.js';
import { phone } from './phone.js';

const empty = () => ({
  version: 1,
  theme: 'linen',
  lang: 'en',    // 'en' or 'fa'
  rtl: false,     // lay Farsi out from the right
  calm: false,
  lock: false,            // or the PIN or password that opens it (see lock.js)
  reminder: false,        // the evening reminder
  reminderTime: '21:00',
  start: 'year',
  order: [],     // base section ids
  hidden: {},    // sectionId -> true
  year: {},      // date -> { v, note }
  journal: [],   // { id, date, text }
  sleep: {},     // date -> { bed, wake, q }
  shelf: [],     // { id, kind, title, verdict }
  moments: [],   // { id, date, text }
  sections: [],  // { id, name, fields, layout, scale }
  custom: {},    // sectionId -> date -> { v, done, num, note }
  stamps: {},    // record -> when it last changed, for syncing
});

const read = () => {
  if (window.disk) return window.disk.load();
  const saved = localStorage.getItem('journal');
  try {
    return JSON.parse(saved || 'null');
  } catch {
    // keep what can't be read aside, and fall back to the last copy
    localStorage.setItem('journal.broken', saved);
    localStorage.removeItem('journal');
    return null;
  }
};

// The phone keeps a copy a day of its own (the PC does this itself).
let copying;
const copy = () => {
  clearTimeout(copying);
  copying = null;
  const json = localStorage.getItem('journal');
  if (json && !json.includes('"stamps":{}')) phone.backup({ json }).catch(() => {});
};
if (phone) {
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && copying) copy(); });
}

export const data = { ...empty(), ...read() };
// nothing stored, or nothing readable: bring back the newest copy, if there is one
if (phone && !localStorage.getItem('journal')) {
  phone.latestBackup().then(({ json }) => {
    if (!json || localStorage.getItem('journal')) return;
    JSON.parse(json);
    localStorage.setItem('journal', json);
    location.reload();
  }).catch(() => {});
}
if (data.theme === 'bloom') data.theme = 'matcha';

// syncing is off until a second device is added; a phone that was already linked keeps it
data.second ??= !!globalThis.localStorage?.getItem('peer');

adopt(data);
let seen = snapshot(data);

function write() {
  if (window.disk) window.disk.save(data);
  else localStorage.setItem('journal', JSON.stringify(data));
  if (phone) {
    clearTimeout(copying);
    copying = setTimeout(copy, 2000);
  }
}

export function save() {
  seen = stamp(data, seen);
  write();
}

// Takes in what another device sent.
export function absorb(incoming) {
  save();
  merge(data, incoming);
  seen = snapshot(data);
  write();
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Removes everything kept for a day.
export function clearDay(table, date) {
  delete table[date];
  save();
}

// Writes a day's record, dropping it again once every value is cleared.
export function setDay(table, date, patch) {
  const next = { ...table[date], ...patch };
  const blank = Object.values(next).every((v) => v === undefined || v === null || v === '' || v === false);
  if (blank) delete table[date];
  else table[date] = next;
  save();
}
