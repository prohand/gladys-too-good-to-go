// -----------------------------------------------------------------------------
// Test helpers: a fake Too Good To Go API (no network) and item fixtures.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { TgtgClient } from '../src/tgtg/client.js';
import { registerHandlers } from '../src/app.js';
import { SESSION_KEYS } from '../src/config.js';

/** A raw item of `item/v9/`, as the API answers it. */
export function rawItem(
  id,
  { available = 0, name = `Store ${id}`, price = 399, value = 1200 } = {},
) {
  return {
    item: {
      item_id: String(id),
      name: 'Surprise Bag',
      item_price: { code: 'EUR', minor_units: price, decimals: 2 },
      item_value: { code: 'EUR', minor_units: value, decimals: 2 },
    },
    store: { store_id: `s${id}`, store_name: name },
    display_name: `${name} - Surprise Bag`,
    pickup_interval: { start: '2026-11-30T17:00:00Z', end: '2026-11-30T17:30:00Z' },
    items_available: available,
  };
}

const json = (status, body, headers = {}) =>
  new Response(body === undefined ? '' : JSON.stringify(body), { status, headers });

/**
 * A fake of the Too Good To Go API. `routes` maps an endpoint path (without
 * the base URL) to a handler `(body, request) => Response`; `calls` records
 * every request. Defaults: logins succeed, favorites come from `favorites`.
 */
export function fakeTgtgApi() {
  const api = {
    calls: [],
    favorites: [],
    items: {},
    pollAnswers: [],
    routes: {},
  };
  api.routes['auth/v5/authByEmail'] = () => json(200, { state: 'WAIT', polling_id: 'poll-1' });
  api.routes['auth/v5/authByRequestPollingId'] = () =>
    api.pollAnswers.length > 0 && api.pollAnswers.shift() === 'ok'
      ? json(200, { access_token: 'access-link', refresh_token: 'refresh-link' })
      : json(202);
  api.routes['auth/v5/authByRequestPin'] = (body) =>
    body.request_pin === '123456'
      ? json(200, { access_token: 'access-pin', refresh_token: 'refresh-pin' })
      : json(400, { errors: [{ code: 'INVALID_PIN' }] });
  api.routes['token/v1/refresh'] = () =>
    json(200, { access_token: 'access-2', refresh_token: 'refresh-2' });
  api.routes['item/v9/'] = () => json(200, { items: api.favorites });
  api.fetch = async (url, init) => {
    const path = String(url).replace('https://apptoogoodtogo.com/api/', '');
    const body = init.body ? JSON.parse(init.body) : null;
    api.calls.push({ path, body, headers: init.headers });
    const route =
      api.routes[path] ??
      (path.startsWith('item/v9/') && path !== 'item/v9/'
        ? () => {
            const id = path.slice('item/v9/'.length);
            return api.items[id] ? json(200, api.items[id]) : json(404, {});
          }
        : null);
    if (!route) {
      return json(404, {});
    }
    return route(body, init);
  };
  return api;
}

/** A logged-in config, as Gladys stores it. */
export const LOGGED_IN_CONFIG = {
  email: 'jane@example.com',
  [SESSION_KEYS.ACCESS_TOKEN]: 'access-1',
  [SESSION_KEYS.REFRESH_TOKEN]: 'refresh-1',
  [SESSION_KEYS.ACCOUNT_EMAIL]: 'jane@example.com',
};

/**
 * The integration wired to the SDK's fake Gladys and the fake API.
 * Call `service.stop()` at the end of the test (timers).
 */
export function setup({ config = LOGGED_IN_CONFIG, favorites = [], now } = {}) {
  const api = fakeTgtgApi();
  api.favorites = favorites;
  const gladys = createFakeGladys({ config });
  const client = new TgtgClient({ fetch: api.fetch });
  const service = registerHandlers(gladys, { client, ...(now ? { now } : {}) });
  return { api, gladys, client, service };
}

/** Let pending promise callbacks run. */
export const flush = () => new Promise((resolve) => setImmediate(resolve));
