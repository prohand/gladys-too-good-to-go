// -----------------------------------------------------------------------------
// Too Good To Go items: from the raw API answer to what the integration shows.
//
// An "item" is a surprise bag offered by a store. The fields read here are the
// ones the Home Assistant integration exposes: bags available, price, value,
// pickup window, sold-out time, share link.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_UNITS } from '@gladysassistant/integration-sdk';
import { dateFormatter } from '../dateFormatter.js';

export const SHARE_URL = 'https://share.toogoodtogo.com/item/';

// Gladys has units for these currencies only; the others are published
// without a unit (the amount stays right).
const CURRENCY_UNITS = {
  EUR: DEVICE_FEATURE_UNITS.EURO,
  USD: DEVICE_FEATURE_UNITS.DOLLAR,
  CAD: DEVICE_FEATURE_UNITS.DOLLAR,
  AUD: DEVICE_FEATURE_UNITS.DOLLAR,
  NZD: DEVICE_FEATURE_UNITS.DOLLAR,
  GBP: DEVICE_FEATURE_UNITS.POUND_STERLING,
};

/** `{ code, minor_units, decimals }` → `{ amount, currency }`, or null. */
export function parseMoney(raw) {
  if (!raw || raw.minor_units === undefined || raw.minor_units === null) {
    return null;
  }
  const decimals = Number(raw.decimals ?? 2);
  const amount = Number(raw.minor_units) / 10 ** decimals;
  if (!Number.isFinite(amount)) {
    return null;
  }
  return { amount, currency: String(raw.code ?? '') };
}

/** The Gladys unit of a currency code, or undefined. */
export function currencyUnit(currency) {
  return CURRENCY_UNITS[currency];
}

/**
 * Normalize one raw item of the API.
 * @param {object} raw item of `item/v9/` (or the answer of `item/v9/<id>`)
 * @returns {object|null} null when it carries no item id
 */
export function parseItem(raw) {
  const itemId = raw?.item?.item_id;
  if (itemId === undefined || itemId === null || itemId === '') {
    return null;
  }
  const id = String(itemId);
  const storeName = String(raw.store?.store_name ?? '').trim();
  const itemName = String(raw.item?.name ?? '').trim();
  const displayName =
    String(raw.display_name ?? '').trim() ||
    [storeName, itemName].filter(Boolean).join(' - ') ||
    `Too Good To Go ${id}`;
  const available = Number(raw.items_available ?? 0);
  return {
    id,
    displayName,
    storeName: storeName || displayName,
    itemsAvailable: Number.isFinite(available) && available > 0 ? Math.floor(available) : 0,
    // The API renamed the price field over time: read both.
    price: parseMoney(raw.item?.item_price ?? raw.item?.price_including_taxes),
    value: parseMoney(raw.item?.item_value ?? raw.item?.value_including_taxes),
    pickupStart: raw.pickup_interval?.start ?? null,
    pickupEnd: raw.pickup_interval?.end ?? null,
    soldOutAt: raw.sold_out_at ?? null,
    url: `${SHARE_URL}${id}`,
  };
}

/** Parse a list of raw items, dropping the invalid ones and the duplicates. */
export function parseItems(rawItems) {
  const items = new Map();
  for (const raw of rawItems ?? []) {
    const item = parseItem(raw);
    if (item && !items.has(item.id)) {
      items.set(item.id, item);
    }
  }
  return [...items.values()];
}

function dateParts(date, timeZone) {
  const parts = dateFormatter('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return {
    day: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  };
}

/**
 * The pickup window as a short, language-neutral text: `18:00–18:30` today,
 * `2026-12-01 18:00–18:30` another day, `-` when unknown.
 * @param {object} item parsed item
 * @param {string} timeZone IANA time zone
 * @param {Date} [now]
 */
export function formatPickupWindow(item, timeZone, now = new Date()) {
  const start = item.pickupStart ? new Date(item.pickupStart) : null;
  const end = item.pickupEnd ? new Date(item.pickupEnd) : null;
  if (!start || Number.isNaN(start.getTime()) || !end || Number.isNaN(end.getTime())) {
    return '-';
  }
  const from = dateParts(start, timeZone);
  const to = dateParts(end, timeZone);
  const today = dateParts(now, timeZone).day;
  const window = `${from.time}–${to.time}`;
  return from.day === today ? window : `${from.day} ${window}`;
}

/**
 * A price for humans, e.g. `3,99 €` in French.
 * @param {{ amount: number, currency: string }|null} money
 * @param {string} [language]
 */
export function formatMoney(money, language = 'en') {
  if (!money) {
    return '';
  }
  try {
    return new Intl.NumberFormat(language, { style: 'currency', currency: money.currency }).format(
      money.amount,
    );
  } catch {
    return `${money.amount.toFixed(2)} ${money.currency}`.trim();
  }
}
