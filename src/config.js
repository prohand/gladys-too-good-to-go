// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined` or with numbers sent as
// strings.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  // E-mail address of the Too Good To Go account (the login e-mail goes there).
  email: '',
  // Extra item ids to follow besides the favorites, comma-separated.
  item_ids: '',
  // Seconds between two reads of the favorites. Too Good To Go blocks the
  // clients that poll too fast: two minutes is the floor of the manifest.
  poll_frequency: 300,
  // Time zone the pickup windows are written in (IANA name).
  time_zone: 'Europe/Paris',
};

// Keys stored with `setConfig`, OUTSIDE the config_schema: the session of the
// Too Good To Go account. Never shown in the UI, never logged.
export const SESSION_KEYS = {
  ACCESS_TOKEN: 'tgtg_access_token',
  REFRESH_TOKEN: 'tgtg_refresh_token',
  COOKIE: 'tgtg_cookie',
  ACCOUNT_EMAIL: 'tgtg_account_email',
};

const MIN_POLL_SECONDS = 120;
const MAX_POLL_SECONDS = 3600;

/**
 * Split the `item_ids` field: digits only, duplicates removed.
 * @param {unknown} raw comma, space or semicolon separated ids
 * @returns {string[]}
 */
export function parseItemIds(raw) {
  if (raw === undefined || raw === null) {
    return [];
  }
  const ids = String(raw)
    .split(/[\s,;]+/)
    .map((id) => id.trim())
    .filter((id) => /^\d+$/.test(id));
  return [...new Set(ids)];
}

/**
 * Whether the runtime knows the IANA time zone `zone`.
 * @param {string} zone
 */
export function isValidTimeZone(zone) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function clampPoll(raw) {
  const seconds = Number(raw ?? DEFAULT_CONFIG.poll_frequency);
  if (!Number.isFinite(seconds)) {
    return DEFAULT_CONFIG.poll_frequency;
  }
  return Math.min(MAX_POLL_SECONDS, Math.max(MIN_POLL_SECONDS, seconds));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const email = String(raw.email ?? DEFAULT_CONFIG.email).trim();
  const timeZone = String(raw.time_zone ?? '').trim() || DEFAULT_CONFIG.time_zone;
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    email,
    item_ids: String(raw.item_ids ?? DEFAULT_CONFIG.item_ids),
    itemIds: parseItemIds(raw.item_ids),
    poll_frequency: clampPoll(raw.poll_frequency),
    // An unknown zone would make every date format throw: fall back to UTC.
    time_zone: isValidTimeZone(timeZone) ? timeZone : 'UTC',
  };
}

/**
 * The stored session, or `null` when the account is not logged in (or was
 * logged in with another e-mail address than the configured one).
 * @param {Record<string, unknown>} config normalized config
 */
export function sessionFromConfig(config) {
  const accessToken = config[SESSION_KEYS.ACCESS_TOKEN];
  const refreshToken = config[SESSION_KEYS.REFRESH_TOKEN];
  if (!accessToken || !refreshToken) {
    return null;
  }
  const accountEmail = String(config[SESSION_KEYS.ACCOUNT_EMAIL] ?? '');
  if (accountEmail && config.email && accountEmail.toLowerCase() !== config.email.toLowerCase()) {
    return null;
  }
  return {
    accessToken: String(accessToken),
    refreshToken: String(refreshToken),
    cookie: String(config[SESSION_KEYS.COOKIE] ?? ''),
    email: accountEmail || config.email,
  };
}
