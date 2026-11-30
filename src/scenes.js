// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`).
//
// Each handler is registered by index.js with `gladys.onSceneAction(key, ...)`.
// It receives the RESOLVED fields (a `"source": "devices"` field is the chosen
// device external_id) and resolves the declared `outputs`, scalars only.
// Throwing fails this action only: the scene logs it and continues.
//
// The scene TRIGGERS are fired by the service, after each read of the
// favorites (src/service.js).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { formatPickupWindow } from './tgtg/items.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read the favorites now, instead of waiting for the next refresh.
  async refresh_favorites(service) {
    logger.info('Scene action refresh_favorites');
    return service.refresh();
  },

  // The last known state of one followed store, without a request: the
  // following actions of the scene can use it in a message.
  async get_store_bags(service, fields) {
    logger.info(`Scene action get_store_bags <- ${fields.device}`);
    const item = service.itemOfDevice(fields.device);
    if (!item) {
      throw new Error(`Unknown or not yet read store: ${fields.device}`);
    }
    return {
      store_name: item.displayName,
      items_available: item.itemsAvailable,
      // Outputs are scalars: an unknown price reads 0, without a currency.
      price: item.price?.amount ?? 0,
      currency: item.price?.currency ?? '',
      pickup_window: formatPickupWindow(item, service.config.time_zone, service.now()),
      item_url: item.url,
    };
  },
};
