// Two-way merge of journal data. Every record (a day, an entry, a section) carries the time it
// last changed; the newer side wins, and a deletion is just a newer change with no record left.
const LISTS = ['journal', 'shelf', 'moments', 'sections'];
const DAYS = ['year', 'sleep'];

export function records(d) {
  const out = new Map();
  for (const table of DAYS) for (const [date, rec] of Object.entries(d[table] ?? {})) out.set(`${table}/${date}`, rec);
  for (const list of LISTS) for (const item of d[list] ?? []) out.set(`${list}/${item.id}`, item);
  for (const [id, days] of Object.entries(d.custom ?? {})) {
    for (const [date, rec] of Object.entries(days)) out.set(`custom/${id}/${date}`, rec);
  }
  return out;
}

export const snapshot = (d) => new Map([...records(d)].map(([k, v]) => [k, JSON.stringify(v)]));

// Marks everything that differs from `before` as changed now. Returns the new snapshot.
export function stamp(d, before, now = Date.now()) {
  d.stamps ??= {};
  const after = snapshot(d);
  for (const [k, v] of after) if (before.get(k) !== v) d.stamps[k] = now;
  for (const k of before.keys()) if (!after.has(k)) d.stamps[k] = now;
  return after;
}

// Records from before syncing existed count as older than any later edit.
export function adopt(d) {
  d.stamps ??= {};
  for (const k of records(d).keys()) d.stamps[k] ??= 1;
}

function put(d, key, value) {
  const [table, a, b] = key.split('/');
  if (LISTS.includes(table)) {
    d[table] ??= [];
    const at = d[table].findIndex((x) => x.id === a);
    if (value === undefined) { if (at >= 0) d[table].splice(at, 1); }
    // update in place, so an open pop-up keeps hold of the same object
    else if (at >= 0) Object.assign(d[table][at], value);
    else d[table].push({ ...value });
    return;
  }
  const days = table === 'custom' ? ((d.custom ??= {})[a] ??= {}) : (d[table] ??= {});
  const date = table === 'custom' ? b : a;
  if (value === undefined) delete days[date];
  else days[date] = value;
}

// Brings `other` into `mine` (changed in place) and returns it.
export function merge(mine, other) {
  adopt(mine);
  adopt(other);
  const here = records(mine);
  const there = records(other);
  for (const [k, theirs] of Object.entries(other.stamps)) {
    const ours = mine.stamps[k] ?? 0;
    const a = JSON.stringify(here.get(k)) ?? '';
    const b = JSON.stringify(there.get(k)) ?? '';
    // on a tie, both sides pick the same one
    if (theirs > ours || (theirs === ours && b > a)) {
      put(mine, k, there.get(k));
      mine.stamps[k] = theirs;
    }
  }
  return mine;
}

// What travels between devices: the writing, never the per-device settings.
export const content = (d) => Object.fromEntries(
  [...DAYS, ...LISTS, 'custom', 'stamps'].filter((k) => d[k] !== undefined).map((k) => [k, d[k]]));
