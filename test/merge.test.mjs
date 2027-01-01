import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { content, merge, records } from '../shared/merge.js';

// the same cases are run against the Rust copy of the merge, in src-tauri/src/merge.rs
const cases = JSON.parse(readFileSync(new URL('./merge-cases.json', import.meta.url)));

for (const { name, mine, theirs, want } of cases) {
  test(name, () => {
    assert.deepEqual(content(merge(structuredClone(mine), structuredClone(theirs))), want);
    // whichever device does the merging, both end up with the same writing
    const other = merge(structuredClone(theirs), structuredClone(mine));
    assert.deepEqual(new Map([...records(other)].sort()), new Map([...records(want)].sort()));
    assert.deepEqual(other.stamps, want.stamps);
  });
}

test('settings never travel to the other device', () => {
  assert.deepEqual(content({ theme: 'clay', lock: true, reminder: true, year: {}, stamps: {} }), { year: {}, stamps: {} });
});
