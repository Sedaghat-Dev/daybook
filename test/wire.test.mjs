import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seal, unseal } from '../shared/wire.js';

// sealed.json is also opened by the Rust side, so the two ends can't drift apart
const fixture = JSON.parse(readFileSync(new URL('./sealed.json', import.meta.url)));

test('what is sealed with the code opens with it', async () => {
  assert.deepEqual(await unseal(await seal(fixture.value, fixture.code), 'abcd efgh'), fixture.value);
  assert.deepEqual(await unseal(Buffer.from(fixture.sealed, 'base64'), fixture.code), fixture.value);
});

test('a wrong code opens nothing', async () => {
  await assert.rejects(unseal(await seal(fixture.value, fixture.code), 'ZZZZ-ZZZZ'));
});
