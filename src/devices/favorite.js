// -----------------------------------------------------------------------------
// Device: one surprise bag of a favorite store.
//
// Every item the integration follows (the favorites of the account, plus the
// extra item ids of the configuration) becomes one Gladys device, like the
// one sensor per favorite of the Home Assistant integration. Its external id
// is built from the Too Good To Go item id, which never changes.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { currencyUnit, formatPickupWindow } from '../tgtg/items.js';

// Device type in the external ids: `ext:<selector>:item:<item id>`.
export const DEVICE_TYPE = 'item';

// Feature keys, part of the external ids: never rename them.
export const FEATURES = {
  ITEMS_AVAILABLE: 'items_available',
  PRICE: 'price',
  VALUE: 'value',
  PICKUP_WINDOW: 'pickup_window',
};

// A store never offers that many bags; the bound only sizes the gauges.
const MAX_ITEMS = 100;
const MAX_PRICE = 1000;

/** External ids of the device of an item. */
export function itemExternalIds(gladys, itemId) {
  return gladys.externalIds(DEVICE_TYPE, itemId);
}

/** The item id of a device external id, or null when it is not one of ours. */
export function itemIdOf(gladys, externalId) {
  const prefix = gladys.externalId(`${DEVICE_TYPE}:`);
  if (typeof externalId !== 'string' || !externalId.startsWith(prefix)) {
    return null;
  }
  const rest = externalId.slice(prefix.length);
  return rest && !rest.includes(':') ? rest : null;
}

function moneyFeature(ids, key, name, money) {
  const feature = {
    name,
    external_id: ids.feature(key),
    category: DEVICE_FEATURE_CATEGORIES.CURRENCY,
    type: DEVICE_FEATURE_TYPES.CURRENCY.DECIMAL,
    min: 0,
    max: MAX_PRICE,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  };
  const unit = money && currencyUnit(money.currency);
  if (unit) {
    feature.unit = unit;
  }
  return feature;
}

/**
 * The discovery payload of one item.
 * @param {object} gladys SDK client
 * @param {object} item parsed item (src/tgtg/items.js)
 */
export function buildDevice(gladys, item) {
  const ids = itemExternalIds(gladys, item.id);
  return {
    name: item.displayName,
    external_id: ids.device,
    // The integration refreshes every item in one request on its own timer:
    // Gladys has nothing to poll.
    should_poll: false,
    features: [
      {
        name: 'Bags available',
        external_id: ids.feature(FEATURES.ITEMS_AVAILABLE),
        category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
        min: 0,
        max: MAX_ITEMS,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      moneyFeature(ids, FEATURES.PRICE, 'Price', item.price),
      moneyFeature(ids, FEATURES.VALUE, 'Original value', item.value ?? item.price),
      {
        name: 'Pickup window',
        external_id: ids.feature(FEATURES.PICKUP_WINDOW),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
        keep_history: false,
      },
    ],
  };
}

/**
 * The states of one item, in the `publishStates` format.
 * @param {object} gladys SDK client
 * @param {object} item parsed item
 * @param {string} timeZone IANA time zone of the pickup window
 * @param {Date} [now]
 */
export function buildStates(gladys, item, timeZone, now = new Date()) {
  const ids = itemExternalIds(gladys, item.id);
  const states = [
    {
      device_feature_external_id: ids.feature(FEATURES.ITEMS_AVAILABLE),
      state: item.itemsAvailable,
    },
    {
      device_feature_external_id: ids.feature(FEATURES.PICKUP_WINDOW),
      text: formatPickupWindow(item, timeZone, now),
    },
  ];
  if (item.price) {
    states.push({
      device_feature_external_id: ids.feature(FEATURES.PRICE),
      state: item.price.amount,
    });
  }
  if (item.value) {
    states.push({
      device_feature_external_id: ids.feature(FEATURES.VALUE),
      state: item.value.amount,
    });
  }
  return states;
}
