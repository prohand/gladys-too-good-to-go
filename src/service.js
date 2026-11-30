// -----------------------------------------------------------------------------
// The Too Good To Go service: session, login, refresh loop.
//
// One request reads every favorite of the account, so the service refreshes
// all the devices on its own timer (the `poll_frequency` of the config)
// instead of letting Gladys poll each device. After each read it:
//   - publishes the discovered devices when the list changed;
//   - publishes the changed states (bags available, prices, pickup window);
//   - fires the scene triggers of the transitions (bags back, sold out);
//   - nudges the dashboard widget.
// The last read stays in memory for the widget and the scene actions.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { SESSION_KEYS, sessionFromConfig } from './config.js';
import { TgtgClient, TgtgError, TGTG_ERRORS } from './tgtg/client.js';
import { formatPickupWindow, parseItem, parseItems } from './tgtg/items.js';
import {
  buildAllStates,
  buildDiscoveredDevices,
  itemExternalIds,
  itemIdOf,
} from './devices/index.js';
import { MESSAGES } from './messages.js';

const logger = createLogger({ name: 'tgtg' });

// Scene trigger keys, as declared in the manifest `scene_triggers`.
export const TRIGGERS = {
  BAGS_AVAILABLE: 'bags_available',
  BAGS_SOLD_OUT: 'bags_sold_out',
  LOGIN_REQUIRED: 'login_required',
};
export const SCENE_TRIGGER_KEYS = Object.values(TRIGGERS);

// Widget key, as declared in the manifest `widgets` (nudged after a change).
export const FAVORITES_WIDGET = 'favorites';

export const STATUS = {
  CONNECTED: 'connected',
  LOGGED_OUT: 'logged_out',
  LOGIN_PENDING: 'login_pending',
  SESSION_EXPIRED: 'session_expired',
  BLOCKED: 'blocked',
  UNAVAILABLE: 'unavailable',
};

const STATUS_MESSAGES = {
  [STATUS.LOGGED_OUT]: MESSAGES.LOGGED_OUT,
  [STATUS.LOGIN_PENDING]: MESSAGES.LOGIN_PENDING,
  [STATUS.SESSION_EXPIRED]: MESSAGES.SESSION_EXPIRED,
  [STATUS.BLOCKED]: MESSAGES.BLOCKED,
  [STATUS.UNAVAILABLE]: MESSAGES.UNAVAILABLE,
};

// The link of the login e-mail is checked every 5 s for 2 minutes, like the
// app does; the PIN code stays usable after that.
const LOGIN_POLL_DELAY_MS = 5_000;
const LOGIN_POLL_ATTEMPTS = 24;

export class TgtgService {
  /**
   * @param {object} gladys SDK client
   * @param {object} [options]
   * @param {TgtgClient} [options.client] injected in the tests
   * @param {() => Date} [options.now]
   */
  constructor(gladys, { client = new TgtgClient(), now = () => new Date() } = {}) {
    this.gladys = gladys;
    this.client = client;
    this.now = now;
    this.config = null;
    this.items = new Map();
    this.lastUpdate = null;
    this.status = STATUS.LOGGED_OUT;
    this.pendingLogin = null;
    this.refreshing = null;
    this.refreshTimer = null;
    this.loginTimer = null;
    this.publishedDevices = null;
    this.persistedCookie = null;
    this.loginRequiredFired = false;
  }

  // --- Lifecycle -------------------------------------------------------------

  /**
   * (Re)start with the config of Gladys: restore the session, read the
   * favorites, publish the devices, arm the refresh timer. Called on every
   * (re)connection to Gladys.
   */
  async start(config) {
    this.stopRefreshTimer();
    this.config = config;
    // The nudges and statuses sent while disconnected were lost: resend.
    this.publishedDevices = null;
    this.status = null;
    const session = sessionFromConfig(config);
    if (session) {
      this.client.setSession(session);
      this.persistedCookie = session.cookie;
      await this.refresh().catch(() => {});
    } else if (!this.client.getSession()) {
      await this.setStatus(this.pendingLogin ? STATUS.LOGIN_PENDING : STATUS.LOGGED_OUT);
      await this.publishDevices();
    } else {
      await this.refresh().catch(() => {});
    }
    this.scheduleRefresh();
  }

  /** Stop the timers (disconnection, shutdown). */
  stop() {
    this.stopRefreshTimer();
    this.stopLoginPolling();
  }

  /** The user saved the configuration form. */
  async updateConfig(config) {
    const previous = this.config ?? config;
    this.config = config;
    const session = this.client.getSession();
    // Another account: the stored session belongs to the previous address.
    if (
      session &&
      previous.email.toLowerCase() !== config.email.toLowerCase() &&
      config.email !== ''
    ) {
      logger.info('E-mail address changed: logging out of the previous account');
      await this.logout();
      return;
    }
    if (!this.client.getSession()) {
      await this.setStatus(this.pendingLogin ? STATUS.LOGIN_PENDING : STATUS.LOGGED_OUT);
      return;
    }
    const itemsChanged = previous.itemIds.join(',') !== config.itemIds.join(',');
    const zoneChanged = previous.time_zone !== config.time_zone;
    if (itemsChanged || zoneChanged) {
      await this.refresh().catch(() => {});
    }
    if (previous.poll_frequency !== config.poll_frequency || this.refreshTimer === null) {
      this.scheduleRefresh();
    }
  }

  scheduleRefresh() {
    this.stopRefreshTimer();
    const delay = (this.config?.poll_frequency ?? 300) * 1000;
    this.refreshTimer = setTimeout(async () => {
      this.refreshTimer = null;
      if (this.client.getSession()) {
        await this.refresh().catch(() => {});
      }
      this.scheduleRefresh();
    }, delay);
  }

  stopRefreshTimer() {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  // --- Status ----------------------------------------------------------------

  async setStatus(status) {
    if (this.status === status) {
      return;
    }
    this.status = status;
    try {
      if (status === STATUS.CONNECTED) {
        await this.gladys.setConnectionStatus(true);
      } else {
        await this.gladys.setConnectionStatus(false, STATUS_MESSAGES[status]);
      }
    } catch (err) {
      logger.warn(`Connection status not reported: ${err.message}`);
    }
    this.refreshWidget();
  }

  refreshWidget() {
    try {
      this.gladys.requestWidgetRefresh(FAVORITES_WIDGET);
    } catch (err) {
      logger.debug(`Widget nudge dropped: ${err.message}`);
    }
  }

  // --- Login -----------------------------------------------------------------

  /** Store the session, so a restart of the container keeps it. */
  async persistSession() {
    const session = this.client.getSession();
    await this.gladys.setConfig({
      [SESSION_KEYS.ACCESS_TOKEN]: session?.accessToken ?? '',
      [SESSION_KEYS.REFRESH_TOKEN]: session?.refreshToken ?? '',
      [SESSION_KEYS.COOKIE]: session?.cookie ?? '',
      [SESSION_KEYS.ACCOUNT_EMAIL]: session ? this.config.email : '',
    });
    this.persistedCookie = session?.cookie ?? '';
  }

  /**
   * Ask Too Good To Go to send the login e-mail, then watch for the click on
   * its link. Resolves an outcome: 'sent' | 'email_missing' | 'no_account'.
   */
  async sendLoginEmail() {
    const email = this.config?.email ?? '';
    if (!email) {
      return 'email_missing';
    }
    this.stopLoginPolling();
    try {
      const pollingId = await this.client.startLogin(email);
      this.pendingLogin = { email, pollingId, attempts: 0 };
    } catch (err) {
      if (err instanceof TgtgError && err.code === TGTG_ERRORS.NO_ACCOUNT) {
        return 'no_account';
      }
      throw err;
    }
    logger.info('Login e-mail sent');
    if (!this.client.getSession()) {
      await this.setStatus(STATUS.LOGIN_PENDING);
    }
    this.scheduleLoginPoll();
    return 'sent';
  }

  scheduleLoginPoll() {
    this.loginTimer = setTimeout(() => {
      this.loginTimer = null;
      this.pollLogin().catch((err) => logger.warn(`Login check failed: ${err.message}`));
    }, LOGIN_POLL_DELAY_MS);
  }

  stopLoginPolling() {
    if (this.loginTimer) {
      clearTimeout(this.loginTimer);
      this.loginTimer = null;
    }
  }

  /** One check of the login link; reschedules itself while waiting. */
  async pollLogin() {
    const pending = this.pendingLogin;
    if (!pending) {
      return;
    }
    pending.attempts += 1;
    const session = await this.client.pollLogin(pending.email, pending.pollingId);
    if (this.pendingLogin !== pending) {
      return; // logged in with the PIN meanwhile, or a new e-mail was sent
    }
    if (session) {
      await this.completeLogin();
    } else if (pending.attempts < LOGIN_POLL_ATTEMPTS) {
      this.scheduleLoginPoll();
    }
  }

  /**
   * Log in with the PIN code of the login e-mail. Resolves an outcome:
   * 'logged_in' | 'no_pending_login' | 'invalid_pin'.
   */
  async confirmPin(pin) {
    const pending = this.pendingLogin;
    const code = String(pin ?? '').trim();
    if (!pending) {
      return 'no_pending_login';
    }
    try {
      await this.client.loginWithPin(pending.email, pending.pollingId, code);
    } catch (err) {
      if (err instanceof TgtgError && err.code === TGTG_ERRORS.INVALID_PIN) {
        return 'invalid_pin';
      }
      throw err;
    }
    await this.completeLogin();
    return 'logged_in';
  }

  async completeLogin() {
    this.pendingLogin = null;
    this.stopLoginPolling();
    this.loginRequiredFired = false;
    logger.info('Logged in to Too Good To Go');
    await this.persistSession();
    await this.refresh().catch(() => {});
    this.scheduleRefresh();
  }

  /** Forget the session (the devices stay, they are no longer updated). */
  async logout() {
    this.pendingLogin = null;
    this.stopLoginPolling();
    this.client.clearSession();
    await this.persistSession();
    await this.setStatus(STATUS.LOGGED_OUT);
  }

  /** The stored session was refused: the user must log in again. */
  async sessionExpired() {
    logger.warn('Too Good To Go refused the session: a new login is required');
    this.client.clearSession();
    await this.persistSession().catch((err) => logger.warn(`Session not cleared: ${err.message}`));
    await this.setStatus(STATUS.SESSION_EXPIRED);
    if (!this.loginRequiredFired) {
      this.loginRequiredFired = true;
      await this.gladys
        .publishSceneEvent(TRIGGERS.LOGIN_REQUIRED, { reason: 'session_expired' })
        .catch((err) => logger.warn(`login_required not fired: ${err.message}`));
    }
  }

  // --- Refresh ---------------------------------------------------------------

  /**
   * Read every followed item and publish what changed. Concurrent calls share
   * the same read. Rejects with a TgtgError when the read failed (the status
   * shown in Gladys is updated first).
   * @param {{ publishDevices?: boolean }} [options] force the publication of
   * the device list (scan request)
   */
  refresh(options = {}) {
    if (!this.refreshing) {
      this.refreshing = this.doRefresh().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing.then(async (summary) => {
      if (options.publishDevices) {
        await this.publishDevices({ force: true });
      }
      return summary;
    });
  }

  async doRefresh() {
    if (!this.client.getSession()) {
      await this.setStatus(this.pendingLogin ? STATUS.LOGIN_PENDING : STATUS.LOGGED_OUT);
      throw new TgtgError('Not logged in', { code: TGTG_ERRORS.UNAUTHORIZED });
    }
    let items;
    try {
      items = await this.readItems();
    } catch (err) {
      await this.handleReadError(err);
      throw err;
    }
    const previous = this.items;
    this.items = new Map(items.map((item) => [item.id, item]));
    this.lastUpdate = this.now();
    await this.publishDevices();
    await this.publishStates();
    await this.fireTransitions(previous, items);
    await this.setStatus(STATUS.CONNECTED);
    if (this.client.getSession()?.cookie !== this.persistedCookie) {
      await this.persistSession().catch((err) => logger.warn(`Session not stored: ${err.message}`));
    }
    this.refreshWidget();
    return this.summary();
  }

  async readItems() {
    const onRefreshed = () => this.persistSession();
    const raw = await this.client.getFavorites(onRefreshed);
    const items = parseItems(raw);
    const known = new Set(items.map((item) => item.id));
    for (const itemId of this.config.itemIds) {
      if (known.has(itemId)) {
        continue;
      }
      try {
        const item = parseItem(await this.client.getItem(itemId, onRefreshed));
        if (item) {
          items.push(item);
          known.add(item.id);
        }
      } catch (err) {
        // A wrong id must not hide the favorites; a refused session must.
        if (err.code === TGTG_ERRORS.UNAUTHORIZED || err.code === TGTG_ERRORS.BLOCKED) {
          throw err;
        }
        logger.warn(`Item ${itemId} not read: ${err.message}`);
      }
    }
    return items;
  }

  async handleReadError(err) {
    logger.warn(`Favorites not read: ${err.message}`);
    if (err.code === TGTG_ERRORS.UNAUTHORIZED) {
      await this.sessionExpired();
    } else if (err.code === TGTG_ERRORS.BLOCKED) {
      await this.setStatus(STATUS.BLOCKED);
    } else {
      await this.setStatus(STATUS.UNAVAILABLE);
    }
  }

  /** Publish the device list, when it changed (or always, with `force`). */
  async publishDevices({ force = false } = {}) {
    const devices = buildDiscoveredDevices(this.gladys, [...this.items.values()]);
    const signature = JSON.stringify(devices);
    if (!force && signature === this.publishedDevices) {
      return;
    }
    await this.gladys.publishDiscoveredDevices(devices);
    this.publishedDevices = signature;
  }

  /** Publish the states that changed since the last publication. */
  async publishStates() {
    const states = buildAllStates(
      this.gladys,
      [...this.items.values()],
      this.config.time_zone,
      this.now(),
    );
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states);
    }
  }

  /**
   * Fire one event per transition: 0 → some bags, some bags → 0. The first
   * read after a start has nothing to compare with and fires nothing. A
   * refresh asked by a scene can fire them too: they only follow real
   * changes of the stores, so a scene cannot loop through them.
   */
  async fireTransitions(previous, items) {
    for (const item of items) {
      const before = previous.get(item.id);
      if (!before) {
        continue;
      }
      const device = itemExternalIds(this.gladys, item.id).device;
      let key = null;
      let data = null;
      if (before.itemsAvailable === 0 && item.itemsAvailable > 0) {
        key = TRIGGERS.BAGS_AVAILABLE;
        data = {
          device,
          store_name: item.displayName,
          items_available: item.itemsAvailable,
          price: item.price?.amount ?? null,
          currency: item.price?.currency ?? null,
          pickup_window: formatPickupWindow(item, this.config.time_zone, this.now()),
          item_url: item.url,
        };
      } else if (before.itemsAvailable > 0 && item.itemsAvailable === 0) {
        key = TRIGGERS.BAGS_SOLD_OUT;
        data = { device, store_name: item.displayName };
      }
      if (key) {
        logger.info(`${key}: ${item.displayName}`);
        await this.gladys
          .publishSceneEvent(key, data)
          .catch((err) => logger.warn(`${key} not fired: ${err.message}`));
      }
    }
  }

  /** Gladys created a device: send its states now, not at the next read. */
  async onDeviceCreated(device) {
    if (itemIdOf(this.gladys, device?.external_id) && this.items.size > 0) {
      await this.publishStates();
    }
  }

  // --- Reads for the widget and the scene actions -----------------------------

  /** The followed items, the ones with bags first. */
  listItems() {
    return [...this.items.values()].sort(
      (a, b) => b.itemsAvailable - a.itemsAvailable || a.displayName.localeCompare(b.displayName),
    );
  }

  /** The item of a device external id, or undefined. */
  itemOfDevice(externalId) {
    const itemId = itemIdOf(this.gladys, externalId);
    return itemId ? this.items.get(itemId) : undefined;
  }

  summary() {
    const items = [...this.items.values()];
    return {
      favorites: items.length,
      stores_with_bags: items.filter((item) => item.itemsAvailable > 0).length,
      total_bags: items.reduce((sum, item) => sum + item.itemsAvailable, 0),
    };
  }
}
