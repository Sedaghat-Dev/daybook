import { test } from 'node:test';
import assert from 'node:assert/strict';

// a stand-in for the PC's journal file
let file = null;
globalThis.window = { disk: { load: () => structuredClone(file), save: (data) => { file = structuredClone(data); } } };
const { data, save, setDay, absorb } = await import('../src/store.js');

test('a day is written to the file and marked as changed', () => {
  setDay(data.year, '2027-01-01', { r: 3, note: 'walk' });
  assert.deepEqual(file.year['2027-01-01'], { r: 3, note: 'walk' });
  assert.ok(file.stamps['year/2027-01-01'] > 1);
});

test('clearing a day removes it but remembers when', () => {
  setDay(data.year, '2027-01-01', { r: undefined, note: '' });
  assert.equal(file.year['2027-01-01'], undefined);
  assert.ok(file.stamps['year/2027-01-01'] > 1);
});

test('writing from the other device is saved beside this one’s', () => {
  data.journal.push({ id: 'mine', date: '2027-01-02', text: 'here' });
  save();
  absorb({ journal: [{ id: 'theirs', date: '2027-01-02', text: 'there' }], stamps: { 'journal/theirs': Date.now() } });
  assert.deepEqual(file.journal.map((e) => e.id).sort(), ['mine', 'theirs']);
});
