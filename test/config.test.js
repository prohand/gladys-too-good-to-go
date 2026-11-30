import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  SESSION_KEYS,
  normalizeConfig,
  parseItemIds,
  sessionFromConfig,
} from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  const config = normalizeConfig();
  for (const [key, value] of Object.entries(DEFAULT_CONFIG)) {
    assert.equal(config[key], value, key);
  }
  assert.deepEqual(config.itemIds, []);
});

test('normalizeConfig coerces the values coming from a form', () => {
  const config = normalizeConfig({ email: ' jane@example.com ', poll_frequency: '600' });
  assert.equal(config.email, 'jane@example.com');
  assert.equal(config.poll_frequency, 600);
});

test('the refresh interval stays between two minutes and one hour', () => {
  assert.equal(normalizeConfig({ poll_frequency: 10 }).poll_frequency, 120);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 300);
});

test('an unknown time zone falls back to UTC, an empty one to the default', () => {
  assert.equal(normalizeConfig({ time_zone: 'Mars/Olympus' }).time_zone, 'UTC');
  assert.equal(normalizeConfig({ time_zone: '' }).time_zone, DEFAULT_CONFIG.time_zone);
  assert.equal(normalizeConfig({ time_zone: 'America/Toronto' }).time_zone, 'America/Toronto');
});

test('parseItemIds keeps the numeric ids, once each', () => {
  assert.deepEqual(parseItemIds('123, 456;789 123 abc'), ['123', '456', '789']);
  assert.deepEqual(parseItemIds(''), []);
  assert.deepEqual(parseItemIds(undefined), []);
});

test('sessionFromConfig needs both tokens', () => {
  assert.equal(sessionFromConfig(normalizeConfig({ email: 'a@b.c' })), null);
  const session = sessionFromConfig(
    normalizeConfig({
      email: 'a@b.c',
      [SESSION_KEYS.ACCESS_TOKEN]: 'x',
      [SESSION_KEYS.REFRESH_TOKEN]: 'y',
      [SESSION_KEYS.COOKIE]: 'datadome=z',
    }),
  );
  assert.deepEqual(session, {
    accessToken: 'x',
    refreshToken: 'y',
    cookie: 'datadome=z',
    email: 'a@b.c',
  });
});

test('a session of another e-mail address is not reused', () => {
  const config = normalizeConfig({
    email: 'new@example.com',
    [SESSION_KEYS.ACCESS_TOKEN]: 'x',
    [SESSION_KEYS.REFRESH_TOKEN]: 'y',
    [SESSION_KEYS.ACCOUNT_EMAIL]: 'old@example.com',
  });
  assert.equal(sessionFromConfig(config), null);
});
