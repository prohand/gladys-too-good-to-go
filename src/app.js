// -----------------------------------------------------------------------------
// SDK wiring, kept out of index.js so the tests run it against the SDK's fake
// Gladys (`createFakeGladys()`) with an injected Too Good To Go client.
// -----------------------------------------------------------------------------

import { logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { TgtgService } from './service.js';
import { ACTIONS } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS } from './widgets.js';

/**
 * Register every handler on `gladys` (before connect()).
 * @param {object} gladys SDK client, real or fake
 * @param {object} [options] passed to the service (injected client, clock)
 * @returns {TgtgService}
 */
export function registerHandlers(gladys, options = {}) {
  const service = new TgtgService(gladys, options);

  // Discovery screen: read the favorites now and publish the list.
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> publishing the followed stores');
    try {
      await service.refresh({ publishDevices: true });
    } catch {
      // Not logged in or unreachable: publish what is known.
      await service.publishDevices({ force: true });
    }
  });

  // A created device gets its states at once, not at the next read.
  gladys.onDeviceCreated((device) => service.onDeviceCreated(device));

  // Configuration screen buttons (manifest `actions`).
  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(service, fields ?? {}));
  }

  // Scene actions (manifest `scene_actions`).
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(service, fields ?? {}));
  }

  // Dashboard widgets (manifest `widgets`).
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(service, request));
    gladys.onWidgetAction(key, (actionKey, params, extra) =>
      widget.action(service, { actionKey, params, ...extra }),
    );
  }

  gladys.onConfigUpdated(async (config) => {
    logger.info('onConfigUpdated -> new configuration received');
    await service.updateConfig(normalizeConfig(config));
  });

  // Every (re)connection: fetch the config, restore the session, read the
  // favorites and re-send what was lost while disconnected.
  gladys.on('connected', async () => {
    try {
      await service.start(normalizeConfig(await gladys.getConfig()));
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys
        .setConnectionStatus(false, {
          en: 'Initialization failed, check the integration logs.',
          fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
          de: 'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Logs der Integration.',
          es: 'La inicialización ha fallado, consulte los registros de la integración.',
        })
        .catch(() => {});
    }
  });

  gladys.on('disconnected', () => service.stopRefreshTimer());

  return service;
}
