// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen.
//
// Each handler is registered by index.js with `gladys.onAction(key, ...)`
// under the `key` declared in the manifest `actions` field. The resolved
// message is shown under the button; an expected failure (no e-mail, wrong
// PIN) resolves a message too, in the user's language, and only the
// unexpected ones throw.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { TGTG_ERRORS } from './tgtg/client.js';
import { MESSAGES, connectedMessage } from './messages.js';

const logger = createLogger({ name: 'actions' });

// The message of a failed read, from the error code.
function failureMessage(err) {
  if (err.code === TGTG_ERRORS.UNAUTHORIZED) {
    return MESSAGES.LOGGED_OUT;
  }
  if (err.code === TGTG_ERRORS.BLOCKED) {
    return MESSAGES.BLOCKED;
  }
  if (err.code === TGTG_ERRORS.UNAVAILABLE) {
    return MESSAGES.UNAVAILABLE;
  }
  throw err;
}

export const ACTIONS = {
  async send_login_email(service) {
    logger.info('Action send_login_email');
    try {
      const outcome = await service.sendLoginEmail();
      if (outcome === 'email_missing') {
        return MESSAGES.EMAIL_MISSING;
      }
      if (outcome === 'no_account') {
        return MESSAGES.NO_ACCOUNT;
      }
      return MESSAGES.EMAIL_SENT;
    } catch (err) {
      return failureMessage(err);
    }
  },

  async confirm_pin(service, fields) {
    logger.info('Action confirm_pin');
    try {
      const outcome = await service.confirmPin(fields.pin);
      if (outcome === 'no_pending_login') {
        return MESSAGES.NO_PENDING_LOGIN;
      }
      if (outcome === 'invalid_pin') {
        return MESSAGES.INVALID_PIN;
      }
      return connectedMessage(service.summary());
    } catch (err) {
      return failureMessage(err);
    }
  },

  async test_connection(service) {
    logger.info('Action test_connection');
    try {
      return connectedMessage(await service.refresh());
    } catch (err) {
      return failureMessage(err);
    }
  },

  async logout(service) {
    logger.info('Action logout');
    await service.logout();
    return MESSAGES.LOGGED_OUT_DONE;
  },
};
