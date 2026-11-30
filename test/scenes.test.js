import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rawItem, setup } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const outputKeysOf = (key) =>
  manifest.scene_actions.find((entry) => entry.key === key).outputs.map((output) => output.key);

function assertDeclaredOutputs(key, data) {
  const declared = outputKeysOf(key);
  for (const [name, value] of Object.entries(data)) {
    assert.ok(declared.includes(name), `${key}: output ${name} is not declared`);
    assert.ok(value !== null && typeof value !== 'object', `${key}: ${name} must be a scalar`);
  }
  for (const name of declared) {
    assert.ok(name in data, `${key}: declared output ${name} is never set`);
  }
}

test('refresh_favorites reads the favorites and resolves the counts', async (t) => {
  const { api, gladys, service } = setup({ favorites: [rawItem(1)] });
  t.after(() => service.stop());
  await gladys.connect();
  api.favorites = [rawItem(1, { available: 2 }), rawItem(2, { available: 1 })];

  const ack = await gladys.fake.sceneAction('refresh_favorites', {});
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, { favorites: 2, stores_with_bags: 2, total_bags: 3 });
  assertDeclaredOutputs('refresh_favorites', ack.data.outputs);
});

test('refresh_favorites fails when not logged in, the scene carries on', async (t) => {
  const { gladys, service } = setup({ config: { email: 'jane@example.com' } });
  t.after(() => service.stop());
  await gladys.connect();
  const ack = await gladys.fake.sceneAction('refresh_favorites', {});
  assert.equal(ack.success, false);
});

test('get_store_bags resolves the last known state of a store, without request', async (t) => {
  const { api, gladys, service } = setup({ favorites: [rawItem(1, { available: 2 })] });
  t.after(() => service.stop());
  await gladys.connect();
  const calls = api.calls.length;

  const device = gladys.externalIds('item', '1').device;
  const ack = await gladys.fake.sceneAction('get_store_bags', { device });
  assert.equal(ack.success, true);
  assert.equal(ack.data.outputs.store_name, 'Store 1 - Surprise Bag');
  assert.equal(ack.data.outputs.items_available, 2);
  assert.equal(ack.data.outputs.price, 3.99);
  assert.equal(ack.data.outputs.currency, 'EUR');
  assert.equal(ack.data.outputs.item_url, 'https://share.toogoodtogo.com/item/1');
  assertDeclaredOutputs('get_store_bags', ack.data.outputs);
  assert.equal(api.calls.length, calls);
});

test('get_store_bags fails on an unknown store', async (t) => {
  const { gladys, service } = setup({ favorites: [rawItem(1)] });
  t.after(() => service.stop());
  await gladys.connect();
  const ack = await gladys.fake.sceneAction('get_store_bags', {
    device: gladys.externalIds('item', '999').device,
  });
  assert.equal(ack.success, false);
  assert.match(ack.error, /Unknown/);
});
