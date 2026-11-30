// -----------------------------------------------------------------------------
// Device registry.
//
// The integration has one device type: the surprise bag of a followed store
// (src/devices/favorite.js). This module builds the payloads of the whole
// list, so index.js and the service never deal with a single device.
// -----------------------------------------------------------------------------

import { buildDevice, buildStates } from './favorite.js';

export { itemExternalIds, itemIdOf, FEATURES } from './favorite.js';

/**
 * The discovery payload: one device per followed item.
 * @param {object} gladys SDK client
 * @param {object[]} items parsed items
 */
export function buildDiscoveredDevices(gladys, items) {
  return items.map((item) => buildDevice(gladys, item));
}

/**
 * The states of every followed item.
 * @param {object} gladys SDK client
 * @param {object[]} items parsed items
 * @param {string} timeZone IANA time zone of the pickup windows
 * @param {Date} [now]
 */
export function buildAllStates(gladys, items, timeZone, now = new Date()) {
  return items.flatMap((item) => buildStates(gladys, item, timeZone, now));
}
