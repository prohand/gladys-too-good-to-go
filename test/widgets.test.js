import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { FAVORITES_WIDGET } from '../src/widgets.js';
import { rawItem, setup } from './helpers.js';

const getContent = async (gladys, settings = {}, language = 'en') => {
  const ack = await gladys.fake.widgetGet(FAVORITES_WIDGET, {
    settings,
    language,
    units: 'metric',
  });
  assert.equal(ack.success, true, ack.error);
  return ack.data.content;
};

const many = Array.from({ length: 12 }, (_, i) => rawItem(i + 1, { available: i % 3 }));

test('the favorites content is rendered exactly as sent', async (t) => {
  const { gladys, service } = setup({ favorites: many });
  t.after(() => service.stop());
  await gladys.connect();
  for (const language of ['en', 'fr', 'de', 'es']) {
    const content = await getContent(gladys, {}, language);
    // [] = nothing the core would drop, truncate or trim to the content budget.
    assert.deepEqual(validateWidgetContent(content), []);
  }
});

test('the stores with bags come first, with their count', async (t) => {
  const { gladys, service } = setup({ favorites: many });
  t.after(() => service.stop());
  await gladys.connect();
  const content = await getContent(gladys);
  const [stores, bags] = content.components.filter((c) => c.type === 'value');
  assert.equal(stores.value, 8);
  assert.equal(bags.value, 12);
  const list = content.components.find((c) => c.type === 'card-list');
  assert.equal(list.items.length, 8);
  assert.equal(list.items[0].badge.text.en, '2 left');
  assert.equal(list.items[0].links[0].url, 'https://share.toogoodtogo.com/item/12');
  assert.match(list.items[0].subtitle, /18:00–18:30 · €3\.99|2026-11-30 18:00–18:30 · €3\.99/);
});

test('only_available hides the sold-out stores', async (t) => {
  const { gladys, service } = setup({ favorites: [rawItem(1), rawItem(2, { available: 1 })] });
  t.after(() => service.stop());
  await gladys.connect();
  const list = (await getContent(gladys, { only_available: true })).components.find(
    (c) => c.type === 'card-list',
  );
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].title, 'Store 2 - Surprise Bag');
});

test('the empty and logged-out states are valid contents', async (t) => {
  const { gladys, service } = setup({ config: { email: 'jane@example.com' } });
  t.after(() => service.stop());
  await gladys.connect();
  const content = await getContent(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value.en, 'Not logged in');
  assert.ok(content.components.some((c) => c.type === 'text'));

  const sold = setup({ favorites: [rawItem(1)] });
  t.after(() => sold.service.stop());
  await sold.gladys.connect();
  const caption = (await getContent(sold.gladys, { only_available: true })).components.find(
    (c) => c.type === 'text',
  );
  assert.match(caption.text.en, /No bag available/);
});

test('the refresh button reads the favorites and answers a short toast', async (t) => {
  const { api, gladys, service } = setup({ favorites: [rawItem(1)] });
  t.after(() => service.stop());
  await gladys.connect();
  const button = (await getContent(gladys)).components.find((c) => c.type === 'button');
  const reads = api.calls.length;
  const ack = await gladys.fake.widgetAction(FAVORITES_WIDGET, button.action.key, {}, {});
  assert.equal(ack.success, true);
  assert.ok(api.calls.length > reads);
  for (const text of Object.values(ack.data.message)) {
    assert.ok(text.length <= 200, 'toasts are capped at 200 characters');
  }
});

test('an unknown widget action fails, so the user sees the error', async (t) => {
  const { gladys, service } = setup({ favorites: [rawItem(1)] });
  t.after(() => service.stop());
  await gladys.connect();
  const ack = await gladys.fake.widgetAction(FAVORITES_WIDGET, 'unknown', {}, {});
  assert.equal(ack.success, false);
  assert.match(ack.error, /Unknown widget action/);
});
