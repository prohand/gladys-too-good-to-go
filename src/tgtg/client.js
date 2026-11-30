// -----------------------------------------------------------------------------
// Too Good To Go cloud API client.
//
// Too Good To Go has no public API: this client speaks the API of the mobile
// app, like the Home Assistant integration (through the `tgtg` Python
// library) does. Only what the integration needs is implemented: the login by
// e-mail (link or PIN code), the token refresh, the favorites and single items.
//
// `fetch` is injected so the tests never touch the network. Tokens and
// cookies are never logged.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto';

export const BASE_URL = 'https://apptoogoodtogo.com/api/';

export const ENDPOINTS = {
  AUTH_BY_EMAIL: 'auth/v5/authByEmail',
  AUTH_BY_POLLING_ID: 'auth/v5/authByRequestPollingId',
  AUTH_BY_PIN: 'auth/v5/authByRequestPin',
  REFRESH: 'token/v1/refresh',
  ITEMS: 'item/v9/',
};

// The API answers the mobile app: it expects its user agent.
const APP_VERSION = '24.11.0';
const USER_AGENT = `TGTG/${APP_VERSION} Dalvik/2.1.0 (Linux; U; Android 9; Nexus 5 Build/M4B30Z)`;
const DEVICE_TYPE = 'ANDROID';
const REQUEST_TIMEOUT_MS = 20_000;
const FAVORITES_PAGE_SIZE = 50;
const FAVORITES_MAX_PAGES = 4;

/** An error answered by (or on the way to) the Too Good To Go API. */
export class TgtgError extends Error {
  /**
   * @param {string} message
   * @param {{ status?: number, code?: string }} [details]
   */
  constructor(message, { status, code } = {}) {
    super(message);
    this.name = 'TgtgError';
    this.status = status;
    this.code = code;
  }
}

/** Error codes the rest of the integration branches on. */
export const TGTG_ERRORS = {
  // The e-mail address has no Too Good To Go account.
  NO_ACCOUNT: 'NO_ACCOUNT',
  // The session is refused: the user must log in again.
  UNAUTHORIZED: 'UNAUTHORIZED',
  // Too many requests, or the anti-bot protection blocked the client.
  BLOCKED: 'BLOCKED',
  // The PIN code is wrong or expired.
  INVALID_PIN: 'INVALID_PIN',
  // Network failure, timeout, unexpected answer.
  UNAVAILABLE: 'UNAVAILABLE',
};

/** Parse a `name=value; name2=value2` header into a Map. */
function parseCookieHeader(header) {
  const jar = new Map();
  for (const part of String(header ?? '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0) {
      jar.set(part.slice(0, index).trim(), part.slice(index + 1).trim());
    }
  }
  return jar;
}

/** Read the `Set-Cookie` headers of a response (name=value only). */
function setCookiesOf(response) {
  const headers = response.headers;
  if (!headers) {
    return [];
  }
  const raw =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : [headers.get?.('set-cookie')].filter(Boolean);
  return raw.map((cookie) => cookie.split(';')[0]).filter((pair) => pair.includes('='));
}

export class TgtgClient {
  /**
   * @param {object} options
   * @param {typeof fetch} [options.fetch] injected in the tests
   * @param {string} [options.language] Accept-Language of the requests
   */
  constructor({ fetch: fetchImpl = globalThis.fetch, language = 'en-GB' } = {}) {
    this.fetch = fetchImpl;
    this.language = language;
    this.correlationId = randomUUID();
    this.accessToken = null;
    this.refreshToken = null;
    this.cookies = new Map();
  }

  /** Restore a stored session (tokens and cookies). */
  setSession({ accessToken, refreshToken, cookie } = {}) {
    this.accessToken = accessToken || null;
    this.refreshToken = refreshToken || null;
    this.cookies = parseCookieHeader(cookie);
  }

  /** The session to store, `null` when logged out. */
  getSession() {
    if (!this.accessToken || !this.refreshToken) {
      return null;
    }
    return {
      accessToken: this.accessToken,
      refreshToken: this.refreshToken,
      cookie: this.cookieHeader(),
    };
  }

  clearSession() {
    this.setSession({});
  }

  cookieHeader() {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  /**
   * POST a JSON body to the API.
   * @returns {Promise<{ status: number, body: any }>}
   */
  async post(path, body, { auth = true } = {}) {
    const headers = {
      accept: 'application/json',
      'accept-language': this.language,
      'content-type': 'application/json; charset=utf-8',
      'user-agent': USER_AGENT,
      'x-correlation-id': this.correlationId,
    };
    if (this.cookies.size > 0) {
      headers.cookie = this.cookieHeader();
    }
    if (auth && this.accessToken) {
      headers.authorization = `Bearer ${this.accessToken}`;
    }
    let response;
    try {
      response = await this.fetch(new URL(path, BASE_URL), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new TgtgError(`Too Good To Go is unreachable: ${err.message}`, {
        code: TGTG_ERRORS.UNAVAILABLE,
      });
    }
    for (const pair of setCookiesOf(response)) {
      const [name, ...value] = pair.split('=');
      this.cookies.set(name.trim(), value.join('=').trim());
    }
    const text = await response.text();
    let parsed = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }
    return { status: response.status, body: parsed };
  }

  /** Turn a non-2xx answer into a TgtgError. */
  static failure(path, status) {
    if (status === 401) {
      return new TgtgError('Too Good To Go refused the session', {
        status,
        code: TGTG_ERRORS.UNAUTHORIZED,
      });
    }
    if (status === 403 || status === 429) {
      return new TgtgError(`Too Good To Go blocked the request (HTTP ${status})`, {
        status,
        code: TGTG_ERRORS.BLOCKED,
      });
    }
    return new TgtgError(`Too Good To Go answered HTTP ${status} on ${path}`, {
      status,
      code: TGTG_ERRORS.UNAVAILABLE,
    });
  }

  /**
   * Ask Too Good To Go to send the login e-mail (a link and a PIN code).
   * @param {string} email
   * @returns {Promise<string>} the polling id of the login request
   */
  async startLogin(email) {
    const { status, body } = await this.post(
      ENDPOINTS.AUTH_BY_EMAIL,
      { device_type: DEVICE_TYPE, email },
      { auth: false },
    );
    if (status !== 200) {
      throw TgtgClient.failure(ENDPOINTS.AUTH_BY_EMAIL, status);
    }
    if (body?.state === 'TERMS') {
      throw new TgtgError('This e-mail address has no Too Good To Go account', {
        status,
        code: TGTG_ERRORS.NO_ACCOUNT,
      });
    }
    if (body?.state !== 'WAIT' || !body.polling_id) {
      throw new TgtgError('Unexpected answer to the login request', {
        status,
        code: TGTG_ERRORS.UNAVAILABLE,
      });
    }
    return body.polling_id;
  }

  /** Keep the tokens of a successful login or refresh. */
  acceptTokens(body) {
    if (!body?.access_token || !body?.refresh_token) {
      throw new TgtgError('The answer carries no tokens', { code: TGTG_ERRORS.UNAVAILABLE });
    }
    this.accessToken = body.access_token;
    this.refreshToken = body.refresh_token;
    return this.getSession();
  }

  /**
   * Check whether the user clicked the link of the login e-mail.
   * @returns {Promise<object|null>} the session, or `null` while still waiting
   */
  async pollLogin(email, pollingId) {
    const { status, body } = await this.post(
      ENDPOINTS.AUTH_BY_POLLING_ID,
      { device_type: DEVICE_TYPE, email, request_polling_id: pollingId },
      { auth: false },
    );
    if (status === 202) {
      return null;
    }
    if (status !== 200) {
      throw TgtgClient.failure(ENDPOINTS.AUTH_BY_POLLING_ID, status);
    }
    return this.acceptTokens(body);
  }

  /**
   * Log in with the PIN code of the login e-mail.
   * @returns {Promise<object>} the session
   */
  async loginWithPin(email, pollingId, pin) {
    const { status, body } = await this.post(
      ENDPOINTS.AUTH_BY_PIN,
      { device_type: DEVICE_TYPE, email, request_pin: pin, request_polling_id: pollingId },
      { auth: false },
    );
    if (status === 400 || status === 401 || status === 404) {
      throw new TgtgError('The PIN code is wrong or expired', {
        status,
        code: TGTG_ERRORS.INVALID_PIN,
      });
    }
    if (status !== 200) {
      throw TgtgClient.failure(ENDPOINTS.AUTH_BY_PIN, status);
    }
    return this.acceptTokens(body);
  }

  /**
   * Exchange the refresh token for new tokens.
   * @returns {Promise<object>} the new session
   */
  async refresh() {
    if (!this.refreshToken) {
      throw new TgtgError('Not logged in', { code: TGTG_ERRORS.UNAUTHORIZED });
    }
    const { status, body } = await this.post(
      ENDPOINTS.REFRESH,
      { refresh_token: this.refreshToken },
      { auth: false },
    );
    // A refused refresh token means the session is over (logged out from the
    // app, expired): only a new login brings it back.
    if (status === 400 || status === 401) {
      throw new TgtgError('Too Good To Go refused the session', {
        status,
        code: TGTG_ERRORS.UNAUTHORIZED,
      });
    }
    if (status !== 200) {
      throw TgtgClient.failure(ENDPOINTS.REFRESH, status);
    }
    return this.acceptTokens(body);
  }

  /**
   * POST with the access token; on a 401, refresh the tokens once and retry.
   * `onRefreshed` receives the new session, to store it.
   */
  async authorizedPost(path, body, onRefreshed) {
    if (!this.accessToken) {
      throw new TgtgError('Not logged in', { code: TGTG_ERRORS.UNAUTHORIZED });
    }
    let answer = await this.post(path, body);
    if (answer.status === 401) {
      const session = await this.refresh();
      await onRefreshed?.(session);
      answer = await this.post(path, body);
    }
    if (answer.status !== 200) {
      throw TgtgClient.failure(path, answer.status);
    }
    return answer.body;
  }

  /**
   * The favorites of the account, every page.
   * @returns {Promise<object[]>} raw items
   */
  async getFavorites(onRefreshed) {
    const items = [];
    for (let page = 1; page <= FAVORITES_MAX_PAGES; page += 1) {
      const body = await this.authorizedPost(
        ENDPOINTS.ITEMS,
        {
          // Favorites are returned whatever the distance; the API still wants
          // an origin.
          origin: { latitude: 0, longitude: 0 },
          radius: 21,
          page_size: FAVORITES_PAGE_SIZE,
          page,
          discover: false,
          favorites_only: true,
          item_categories: [],
          diet_categories: [],
          pickup_earliest: null,
          pickup_latest: null,
          search_phrase: null,
          with_stock_only: false,
          hidden_only: false,
          we_care_only: false,
        },
        onRefreshed,
      );
      const pageItems = Array.isArray(body?.items) ? body.items : [];
      items.push(...pageItems);
      if (pageItems.length < FAVORITES_PAGE_SIZE) {
        break;
      }
    }
    return items;
  }

  /**
   * One item, favorite or not.
   * @param {string} itemId
   * @returns {Promise<object>} the raw item
   */
  async getItem(itemId, onRefreshed) {
    return this.authorizedPost(
      `${ENDPOINTS.ITEMS}${encodeURIComponent(itemId)}`,
      { origin: null },
      onRefreshed,
    );
  }
}
