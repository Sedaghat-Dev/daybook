// All data lives in one plain object, saved to a single file on this computer.
import { adopt, merge, snapshot, stamp } from '../shared/merge.js';

const empty = () => ({
  version: 1,
  theme: 'linen',
  lang: 'en',    // 'en' or 'fa'
  calm: false,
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
  return JSON.parse(localStorage.getItem('journal') || 'null');
};

export const data = { ...empty(), ...read() };
if (data.theme === 'bloom') data.theme = 'matcha';

// syncing is off until a second device is added; a phone that was already linked keeps it
data.second ??= !!globalThis.localStorage?.getItem('peer');

adopt(data);
let seen = snapshot(data);

function write() {
  if (window.disk) window.disk.save(data);
  else localStorage.setItem('journal', JSON.stringify(data));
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

// Writes a day's record, dropping it again once every value is cleared.
export function setDay(table, date, patch) {
  const next = { ...table[date], ...patch };
  const blank = Object.values(next).every((v) => v === undefined || v === null || v === '' || v === false);
  if (blank) delete table[date];
  else table[date] = next;
  save();
}
