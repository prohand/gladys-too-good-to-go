import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SESSION_KEYS } from '../src/config.js';
import { STATUS, TRIGGERS } from '../src/service.js';
import { FEATURES } from '../src/devices/index.js';
import { LOGGED_IN_CONFIG, flush, rawItem, setup } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declaredKeysOf = (key) => {
  const trigger = manifest.scene_triggers.find((entry) => entry.key === key);
  return [...(trigger.fields ?? []), ...(trigger.variables ?? [])].map((entry) => entry.key);
};

const json = (status, body) => new Response(JSON.stringify(body), { status });

test('a stored session reads the favorites and publishes devices and states', async (t) => {
  const { gladys, service } = setup({ favorites: [rawItem(1, { available: 2 }), rawItem(2)] });
  t.after(() => service.stop());
  await gladys.connect();

  assert.equal(gladys.fake.discoveredDevices.length, 2);
  const device = gladys.externalIds('item', '1').device;
  assert.equal(gladys.fake.lastState(`${device}:${FEATURES.ITEMS_AVAILABLE}`), 2);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(service.status, STATUS.CONNECTED);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first read fires nothing');
  assert.ok(gladys.fake.widgetRefreshes.includes('favorites'));
});

test('without a session, the status asks to log in and no request is sent', async (t) => {
  const { api, gladys, service } = setup({ config: { email: 'jane@example.com' } });
  t.after(() => service.stop());
  await gladys.connect();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /Not logged in/);
  assert.equal(api.calls.length, 0);
});

test('bags back in a store fire bags_available, an empty store bags_sold_out', async (t) => {
  const { api, gladys, service } = setup({ favorites: [rawItem(1), rawItem(2, { available: 4 })] });
  t.after(() => service.stop());
  await gladys.connect();

  api.favorites = [rawItem(1, { available: 3 }), rawItem(2, { available: 0 })];
  await service.refresh();

  const events = gladys.fake.sceneEvents;
  assert.deepEqual(
    events.map((event) => event.key),
    [TRIGGERS.BAGS_AVAILABLE, TRIGGERS.BAGS_SOLD_OUT],
  );
  const [available, soldOut] = events;
  assert.equal(available.data.device, gladys.externalIds('item', '1').device);
  assert.equal(available.data.items_available, 3);
  assert.equal(available.data.price, 3.99);
  assert.equal(available.data.item_url, 'https://share.toogoodtogo.com/item/1');
  assert.equal(soldOut.data.store_name, 'Store 2 - Surprise Bag');

  // The core keeps only the declared keys: every key sent must be declared.
  for (const event of events) {
    const declared = declaredKeysOf(event.key);
    for (const [key, value] of Object.entries(event.data)) {
      assert.ok(declared.includes(key), `${event.key}: data.${key} is not declared`);
      assert.ok(value === null || typeof value !== 'object', `data.${key} must be a primitive`);
    }
  }

  // No change, no event.
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 2);
});

test('more bags in a store that had some fire nothing', async (t) => {
  const { api, gladys, service } = setup({ favorites: [rawItem(1, { available: 1 })] });
  t.after(() => service.stop());
  await gladys.connect();
  api.favorites = [rawItem(1, { available: 5 })];
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0);
  assert.equal(
    gladys.fake.lastState(`${gladys.externalIds('item', '1').device}:${FEATURES.ITEMS_AVAILABLE}`),
    5,
  );
});

test('only the changed states are published again', async (t) => {
  const { api, gladys, service } = setup({ favorites: [rawItem(1, { available: 1 })] });
  t.after(() => service.stop());
  await gladys.connect();
  const before = gladys.fake.states.length;
  await service.refresh();
  assert.equal(gladys.fake.states.length, before, 'nothing changed');
  api.favorites = [rawItem(1, { available: 0 })];
  await service.refresh();
  assert.equal(gladys.fake.states.length, before + 1, 'only the bag count changed');
});

test('a refused session fires login_required once and clears the stored tokens', async (t) => {
  const { api, gladys, service } = setup({ favorites: [rawItem(1)] });
  t.after(() => service.stop());
  await gladys.connect();

  api.routes['item/v9/'] = () => json(401, {});
  api.routes['token/v1/refresh'] = () => json(401, {});
  await assert.rejects(service.refresh());

  assert.equal(service.status, STATUS.SESSION_EXPIRED);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    [TRIGGERS.LOGIN_REQUIRED],
  );
  assert.deepEqual(gladys.fake.sceneEvents[0].data, { reason: 'session_expired' });
  assert.equal(gladys.fake.config[SESSION_KEYS.ACCESS_TOKEN], '');
  assert.equal(gladys.fake.config[SESSION_KEYS.REFRESH_TOKEN], '');
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /expired/);

  // Logged out now: the next refresh sends nothing and fires nothing more.
  const calls = api.calls.length;
  await assert.rejects(service.refresh());
  assert.equal(api.calls.length, calls);
  assert.equal(gladys.fake.sceneEvents.length, 1);
});

test('a rotated token is stored for the next start', async (t) => {
  const { api, gladys, service } = setup({ favorites: [rawItem(1)] });
  t.after(() => service.stop());
  api.routes['item/v9/'] = (_body, init) =>
    init.headers.authorization === 'Bearer access-1'
      ? json(401, {})
      : json(200, { items: api.favorites });
  await gladys.connect();
  assert.equal(gladys.fake.config[SESSION_KEYS.ACCESS_TOKEN], 'access-2');
  assert.equal(gladys.fake.config[SESSION_KEYS.REFRESH_TOKEN], 'refresh-2');
  assert.equal(service.status, STATUS.CONNECTED);
});

test('a blocked or unreachable API keeps the session and says so', async (t) => {
  const { api, gladys, service } = setup({ favorites: [rawItem(1)] });
  t.after(() => service.stop());
  await gladys.connect();

  api.routes['item/v9/'] = () => json(403, {});
  await assert.rejects(service.refresh());
  assert.equal(service.status, STATUS.BLOCKED);
  assert.match(gladys.fake.connectionStatus.message.en, /limiting/);

  api.routes['item/v9/'] = () => json(503, {});
  await assert.rejects(service.refresh());
  assert.equal(service.status, STATUS.UNAVAILABLE);
  assert.ok(service.client.getSession(), 'the session is kept');
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('the extra item ids are read besides the favorites; a wrong one is skipped', async (t) => {
  const { api, gladys, service } = setup({
    config: { ...LOGGED_IN_CONFIG, item_ids: '1, 555, 404' },
    favorites: [rawItem(1)],
  });
  t.after(() => service.stop());
  api.items['555'] = rawItem(555, { available: 1 });
  await gladys.connect();
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.name),
    ['Store 1 - Surprise Bag', 'Store 555 - Surprise Bag'],
  );
  assert.ok(!api.calls.some((call) => call.path === 'item/v9/1'), 'a favorite is not read twice');
});

test('the refresh timer reads the favorites at the configured interval', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { api, gladys, service } = setup({
    config: { ...LOGGED_IN_CONFIG, poll_frequency: 600 },
    favorites: [rawItem(1)],
  });
  t.after(() => service.stop());
  await gladys.connect();
  const reads = () => api.calls.filter((call) => call.path === 'item/v9/').length;
  assert.equal(reads(), 1);
  t.mock.timers.tick(599_000);
  await flush();
  assert.equal(reads(), 1);
  t.mock.timers.tick(1_000);
  await flush();
  await flush();
  assert.equal(reads(), 2);
});

test('login: e-mail, then PIN code, then the favorites', async (t) => {
  const { api, gladys, service } = setup({
    config: { email: 'jane@example.com' },
    favorites: [rawItem(1, { available: 1 })],
  });
  t.after(() => service.stop());
  await gladys.connect();

  const sent = await gladys.fake.action('send_login_email', {});
  assert.equal(sent.success, true);
  assert.match(sent.data.message.en, /E-mail sent/);
  assert.equal(service.status, STATUS.LOGIN_PENDING);

  const wrong = await gladys.fake.action('confirm_pin', { pin: '000000' });
  assert.match(wrong.data.message.en, /wrong or expired/);

  const right = await gladys.fake.action('confirm_pin', { pin: ' 123456 ' });
  assert.match(right.data.message.en, /Connected: 1 followed store/);
  assert.equal(gladys.fake.config[SESSION_KEYS.ACCESS_TOKEN], 'access-pin');
  assert.equal(gladys.fake.config[SESSION_KEYS.ACCOUNT_EMAIL], 'jane@example.com');
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.ok(api.calls.some((call) => call.path === 'auth/v5/authByRequestPin'));
});

test('login: clicking the link of the e-mail is detected by polling', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { api, gladys, service } = setup({
    config: { email: 'jane@example.com' },
    favorites: [rawItem(1)],
  });
  t.after(() => service.stop());
  await gladys.connect();
  api.pollAnswers = ['wait', 'ok'];
  await gladys.fake.action('send_login_email', {});

  t.mock.timers.tick(5_000);
  await flush();
  assert.equal(service.client.getSession(), null, 'still waiting');
  t.mock.timers.tick(5_000);
  for (let i = 0; i < 5; i += 1) {
    await flush();
  }
  assert.equal(gladys.fake.config[SESSION_KEYS.ACCESS_TOKEN], 'access-link');
  assert.equal(service.status, STATUS.CONNECTED);
});

test('login actions explain what is missing', async (t) => {
  const { api, gladys, service } = setup({ config: {} });
  t.after(() => service.stop());
  await gladys.connect();
  assert.match(
    (await gladys.fake.action('send_login_email', {})).data.message.en,
    /Enter the e-mail/,
  );
  assert.match((await gladys.fake.action('confirm_pin', { pin: '1' })).data.message.en, /No login/);
  assert.match((await gladys.fake.action('test_connection', {})).data.message.en, /Not logged in/);

  await gladys.fake.configUpdated({ email: 'nobody@example.com' });
  api.routes['auth/v5/authByEmail'] = () => json(200, { state: 'TERMS' });
  assert.match(
    (await gladys.fake.action('send_login_email', {})).data.message.en,
    /no Too Good To Go/,
  );
});

test('test_connection reads the favorites and sums them up', async (t) => {
  const { gladys, service } = setup({
    favorites: [rawItem(1, { available: 2 }), rawItem(2, { available: 1 }), rawItem(3)],
  });
  t.after(() => service.stop());
  await gladys.connect();
  const answer = await gladys.fake.action('test_connection', {});
  assert.equal(
    answer.data.message.en,
    'Connected: 3 followed store(s), 2 with bags (3 bag(s) in total).',
  );
  for (const lang of ['fr', 'de', 'es']) {
    assert.ok(answer.data.message[lang], `message in ${lang}`);
  }
});

test('logout forgets the session; a new e-mail address does too', async (t) => {
  const { gladys, service } = setup({ favorites: [rawItem(1)] });
  t.after(() => service.stop());
  await gladys.connect();
  assert.match((await gladys.fake.action('logout', {})).data.message.en, /Logged out/);
  assert.equal(gladys.fake.config[SESSION_KEYS.REFRESH_TOKEN], '');
  assert.equal(service.status, STATUS.LOGGED_OUT);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'a logout asked by the user fires nothing');

  const other = setup({ favorites: [rawItem(1)] });
  t.after(() => other.service.stop());
  await other.gladys.connect();
  await other.gladys.fake.configUpdated({ ...other.gladys.fake.config, email: 'john@example.com' });
  assert.equal(other.service.client.getSession(), null);
  assert.equal(other.service.status, STATUS.LOGGED_OUT);
});

test('the scan request publishes the list even when unchanged', async (t) => {
  const { gladys, service } = setup({ favorites: [rawItem(1)] });
  t.after(() => service.stop());
  await gladys.connect();
  const publications = () =>
    gladys.fake.requests.filter((r) => r.path === '/discovered_device').length;
  const before = publications();
  await service.refresh();
  assert.equal(publications(), before, 'an unchanged list is not published again');
  await gladys.fake.scanRequest();
  assert.equal(publications(), before + 1);
});

test('a created device gets its states again at once', async (t) => {
  const { gladys, service } = setup({ favorites: [rawItem(1, { available: 2 })] });
  t.after(() => service.stop());
  await gladys.connect();
  const [device] = gladys.fake.discoveredDevices;
  const before = gladys.fake.states.length;
  await gladys.fake.deviceCreated(device);
  assert.ok(gladys.fake.states.length > before);
});
