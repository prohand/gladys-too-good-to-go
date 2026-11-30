import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMoney,
  formatPickupWindow,
  parseItem,
  parseItems,
  parseMoney,
} from '../src/tgtg/items.js';
import { rawItem } from './helpers.js';

test('parseItem reads the fields the Home Assistant integration exposes', () => {
  const raw = { ...rawItem(42, { available: 3 }), sold_out_at: '2026-11-30T16:00:00Z' };
  assert.deepEqual(parseItem(raw), {
    id: '42',
    displayName: 'Store 42 - Surprise Bag',
    storeName: 'Store 42',
    itemsAvailable: 3,
    price: { amount: 3.99, currency: 'EUR' },
    value: { amount: 12, currency: 'EUR' },
    pickupStart: '2026-11-30T17:00:00Z',
    pickupEnd: '2026-11-30T17:30:00Z',
    soldOutAt: '2026-11-30T16:00:00Z',
    url: 'https://share.toogoodtogo.com/item/42',
  });
});

test('parseItem reads the newer price fields, and survives missing ones', () => {
  const item = parseItem({
    item: {
      item_id: 7,
      price_including_taxes: { code: 'GBP', minor_units: 350, decimals: 2 },
    },
    store: { store_name: 'Bakery' },
  });
  assert.equal(item.id, '7');
  assert.equal(item.displayName, 'Bakery');
  assert.deepEqual(item.price, { amount: 3.5, currency: 'GBP' });
  assert.equal(item.value, null);
  assert.equal(item.itemsAvailable, 0);
  assert.equal(item.pickupStart, null);
});

test('parseItems drops the items without id and the duplicates', () => {
  const items = parseItems([rawItem(1), { item: {} }, rawItem(1), rawItem(2), null]);
  assert.deepEqual(
    items.map((item) => item.id),
    ['1', '2'],
  );
});

test('parseMoney handles the decimals of the currency', () => {
  assert.deepEqual(parseMoney({ code: 'JPY', minor_units: 500, decimals: 0 }), {
    amount: 500,
    currency: 'JPY',
  });
  assert.equal(parseMoney(null), null);
  assert.equal(parseMoney({ code: 'EUR' }), null);
});

test('formatPickupWindow writes the time only for today, in the configured zone', () => {
  const item = parseItem(rawItem(1));
  const today = new Date('2026-11-30T09:00:00Z');
  assert.equal(formatPickupWindow(item, 'Europe/Paris', today), '18:00–18:30');
  assert.equal(formatPickupWindow(item, 'UTC', today), '17:00–17:30');
  const yesterday = new Date('2026-11-29T09:00:00Z');
  assert.equal(formatPickupWindow(item, 'Europe/Paris', yesterday), '2026-11-30 18:00–18:30');
  assert.equal(formatPickupWindow({ pickupStart: null, pickupEnd: null }, 'UTC'), '-');
});

test('formatMoney follows the language', () => {
  const money = { amount: 3.99, currency: 'EUR' };
  assert.equal(formatMoney(money, 'en'), '€3.99');
  assert.match(formatMoney(money, 'fr'), /^3,99\s€$/);
  assert.equal(formatMoney(null), '');
  assert.equal(formatMoney({ amount: 2, currency: '??' }), '2.00 ??');
});
