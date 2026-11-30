import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { DEVICE_FEATURE_UNITS } from '@gladysassistant/integration-sdk';
import {
  buildAllStates,
  buildDiscoveredDevices,
  itemIdOf,
  FEATURES,
} from '../src/devices/index.js';
import { parseItems } from '../src/tgtg/items.js';
import { rawItem } from './helpers.js';

const items = parseItems([rawItem(1, { available: 2 }), rawItem(2)]);

test('every feature carries the columns Gladys stores NOT NULL', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, items)) {
    for (const feature of device.features) {
      assert.ok(feature.name, `${feature.external_id}: name`);
      assert.equal(typeof feature.read_only, 'boolean', `${feature.external_id}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${feature.external_id}: has_feedback`);
      assert.ok(Number.isFinite(feature.min), `${feature.external_id}: min`);
      assert.ok(Number.isFinite(feature.max), `${feature.external_id}: max`);
    }
  }
});

test('the fake Gladys accepts the devices and their states', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, items));
  await gladys.publishStates(buildAllStates(gladys, items, 'Europe/Paris'));
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.name, 'Store 1 - Surprise Bag');
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURES.ITEMS_AVAILABLE}`), 2);
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURES.PRICE}`), 3.99);
  assert.equal(gladys.fake.lastState(`${device.external_id}:${FEATURES.VALUE}`), 12);
});

test('the external ids are built from the item id, and read back', () => {
  const gladys = createFakeGladys();
  const [device] = buildDiscoveredDevices(gladys, items);
  assert.equal(device.external_id, gladys.externalIds('item', '1').device);
  assert.equal(itemIdOf(gladys, device.external_id), '1');
  assert.equal(itemIdOf(gladys, `${device.external_id}:price`), null);
  assert.equal(itemIdOf(gladys, 'ext:other:item:1'), null);
});

test('the price unit follows the currency, unknown currencies have none', () => {
  const gladys = createFakeGladys();
  const [euro, krone] = buildDiscoveredDevices(
    gladys,
    parseItems([
      rawItem(1),
      {
        ...rawItem(2),
        item: { item_id: '2', item_price: { code: 'DKK', minor_units: 3900, decimals: 2 } },
      },
    ]),
  );
  const priceOf = (device) => device.features.find((f) => f.external_id.endsWith(':price'));
  assert.equal(priceOf(euro).unit, DEVICE_FEATURE_UNITS.EURO);
  assert.equal(priceOf(krone).unit, undefined);
});

test('the devices are not polled by Gladys: the service refreshes them', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, items)) {
    assert.equal(device.should_poll, false);
    assert.equal(device.poll_frequency, undefined);
  }
});
