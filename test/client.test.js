import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TgtgClient, TGTG_ERRORS } from '../src/tgtg/client.js';
import { fakeTgtgApi, rawItem } from './helpers.js';

const json = (status, body, headers = {}) =>
  new Response(body === undefined ? '' : JSON.stringify(body), { status, headers });

function loggedInClient(api) {
  const client = new TgtgClient({ fetch: api.fetch });
  client.setSession({ accessToken: 'access-1', refreshToken: 'refresh-1', cookie: 'datadome=a' });
  return client;
}

test('startLogin sends the e-mail and resolves the polling id', async () => {
  const api = fakeTgtgApi();
  const client = new TgtgClient({ fetch: api.fetch });
  assert.equal(await client.startLogin('jane@example.com'), 'poll-1');
  assert.deepEqual(api.calls[0].body, { device_type: 'ANDROID', email: 'jane@example.com' });
  assert.equal(api.calls[0].headers.authorization, undefined, 'no token before the login');
});

test('startLogin reports an address without account, and a rate limit', async () => {
  const api = fakeTgtgApi();
  const client = new TgtgClient({ fetch: api.fetch });
  api.routes['auth/v5/authByEmail'] = () => json(200, { state: 'TERMS' });
  await assert.rejects(client.startLogin('x@y.z'), { code: TGTG_ERRORS.NO_ACCOUNT });
  api.routes['auth/v5/authByEmail'] = () => json(429, {});
  await assert.rejects(client.startLogin('x@y.z'), { code: TGTG_ERRORS.BLOCKED });
});

test('pollLogin waits on 202, then keeps the tokens and the cookies', async () => {
  const api = fakeTgtgApi();
  const client = new TgtgClient({ fetch: api.fetch });
  assert.equal(await client.pollLogin('jane@example.com', 'poll-1'), null);
  api.routes['auth/v5/authByRequestPollingId'] = () =>
    json(
      200,
      { access_token: 'a', refresh_token: 'r' },
      { 'set-cookie': 'datadome=cookie-1; Path=/; Secure' },
    );
  assert.deepEqual(await client.pollLogin('jane@example.com', 'poll-1'), {
    accessToken: 'a',
    refreshToken: 'r',
    cookie: 'datadome=cookie-1',
  });
});

test('loginWithPin refuses a wrong PIN code', async () => {
  const api = fakeTgtgApi();
  const client = new TgtgClient({ fetch: api.fetch });
  await assert.rejects(client.loginWithPin('jane@example.com', 'poll-1', '000000'), {
    code: TGTG_ERRORS.INVALID_PIN,
  });
  const session = await client.loginWithPin('jane@example.com', 'poll-1', '123456');
  assert.equal(session.accessToken, 'access-pin');
  assert.equal(api.calls.at(-1).body.request_pin, '123456');
});

test('authorized requests carry the token and the cookies', async () => {
  const api = fakeTgtgApi();
  api.favorites = [rawItem(1)];
  const client = loggedInClient(api);
  const items = await client.getFavorites();
  assert.equal(items.length, 1);
  const call = api.calls.at(-1);
  assert.equal(call.headers.authorization, 'Bearer access-1');
  assert.equal(call.headers.cookie, 'datadome=a');
  assert.match(call.headers['user-agent'], /^TGTG\//);
  assert.equal(call.body.favorites_only, true);
});

test('a 401 refreshes the tokens once, then retries', async () => {
  const api = fakeTgtgApi();
  const client = loggedInClient(api);
  api.routes['item/v9/'] = (_body, init) =>
    init.headers.authorization === 'Bearer access-2'
      ? json(200, { items: [rawItem(9)] })
      : json(401, {});
  const refreshed = [];
  const items = await client.getFavorites((session) => refreshed.push(session));
  assert.equal(items[0].item.item_id, '9');
  assert.equal(refreshed.length, 1);
  assert.equal(refreshed[0].refreshToken, 'refresh-2');
  assert.deepEqual(
    api.calls.map((call) => call.path),
    ['item/v9/', 'token/v1/refresh', 'item/v9/'],
  );
});

test('a refused refresh token ends the session', async () => {
  const api = fakeTgtgApi();
  const client = loggedInClient(api);
  api.routes['item/v9/'] = () => json(401, {});
  api.routes['token/v1/refresh'] = () => json(401, {});
  await assert.rejects(client.getFavorites(), { code: TGTG_ERRORS.UNAUTHORIZED });
});

test('403 and 429 are reported as blocked, other failures as unavailable', async () => {
  const api = fakeTgtgApi();
  const client = loggedInClient(api);
  api.routes['item/v9/'] = () => json(403, {});
  await assert.rejects(client.getFavorites(), { code: TGTG_ERRORS.BLOCKED });
  api.routes['item/v9/'] = () => json(500, {});
  await assert.rejects(client.getFavorites(), { code: TGTG_ERRORS.UNAVAILABLE });
  const offline = new TgtgClient({
    fetch: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  offline.setSession({ accessToken: 'a', refreshToken: 'r' });
  await assert.rejects(offline.getFavorites(), { code: TGTG_ERRORS.UNAVAILABLE });
});

test('getFavorites reads every page', async () => {
  const api = fakeTgtgApi();
  const client = loggedInClient(api);
  api.routes['item/v9/'] = (body) =>
    json(200, {
      items:
        body.page === 1
          ? Array.from({ length: 50 }, (_, i) => rawItem(i + 1))
          : [rawItem(51), rawItem(52)],
    });
  assert.equal((await client.getFavorites()).length, 52);
});

test('getItem reads one item by id', async () => {
  const api = fakeTgtgApi();
  api.items['777'] = rawItem(777, { available: 2 });
  const client = loggedInClient(api);
  assert.equal((await client.getItem('777')).items_available, 2);
  await assert.rejects(client.getItem('404'), { code: TGTG_ERRORS.UNAVAILABLE });
});

test('without a session, nothing is sent', async () => {
  const api = fakeTgtgApi();
  const client = new TgtgClient({ fetch: api.fetch });
  await assert.rejects(client.getFavorites(), { code: TGTG_ERRORS.UNAUTHORIZED });
  await assert.rejects(client.refresh(), { code: TGTG_ERRORS.UNAUTHORIZED });
  assert.equal(api.calls.length, 0);
  assert.equal(client.getSession(), null);
});
