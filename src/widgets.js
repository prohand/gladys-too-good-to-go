// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the followed stores at a glance.
//
// The content is declarative (`value`, `card-list`, `status`, `button`...):
// the core renders it with its own theme. It is built from the last read of
// the service, never from a request, so it answers at once; the service
// nudges it (`requestWidgetRefresh`) after every read and status change.
//
// Each entry of WIDGETS is keyed by the widget `key` and exposes:
//   - get(service, { settings, language }): the content (onWidgetGet);
//   - action(service, { actionKey }): a tapped button (onWidgetAction).
// -----------------------------------------------------------------------------

import {
  createLogger,
  WIDGET_BUTTON_STYLES,
  WIDGET_CARD_LIST_DISPLAYS,
  WIDGET_COLORS,
  WIDGET_TEXT_VARIANTS,
} from '@gladysassistant/integration-sdk';
import { FAVORITES_WIDGET, STATUS } from './service.js';
import { ACTIONS } from './actions.js';
import { formatMoney, formatPickupWindow } from './tgtg/items.js';
import { dateFormatter } from './dateFormatter.js';

const logger = createLogger({ name: 'widgets' });

export { FAVORITES_WIDGET };

// Keys of the `button` actions the content declares.
const WIDGET_ACTIONS = { REFRESH: 'refresh' };

// The card list shows 8 rows at most.
const MAX_ROWS = 8;

const STATUS_ROWS = {
  [STATUS.CONNECTED]: {
    value: { en: 'Connected', fr: 'Connecté', de: 'Verbunden', es: 'Conectado' },
    color: WIDGET_COLORS.SUCCESS,
  },
  [STATUS.LOGGED_OUT]: {
    value: { en: 'Not logged in', fr: 'Non connecté', de: 'Nicht angemeldet', es: 'Sin sesión' },
    color: WIDGET_COLORS.WARNING,
  },
  [STATUS.LOGIN_PENDING]: {
    value: {
      en: 'Login pending',
      fr: 'Connexion en attente',
      de: 'Anmeldung ausstehend',
      es: 'Inicio pendiente',
    },
    color: WIDGET_COLORS.INFO,
  },
  [STATUS.SESSION_EXPIRED]: {
    value: {
      en: 'Session expired',
      fr: 'Session expirée',
      de: 'Sitzung abgelaufen',
      es: 'Sesión caducada',
    },
    color: WIDGET_COLORS.DANGER,
  },
  [STATUS.BLOCKED]: {
    value: { en: 'Rate limited', fr: 'Requêtes limitées', de: 'Begrenzt', es: 'Limitado' },
    color: WIDGET_COLORS.WARNING,
  },
  [STATUS.UNAVAILABLE]: {
    value: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
    color: WIDGET_COLORS.DANGER,
  },
};

function badgeOf(item) {
  const n = item.itemsAvailable;
  if (n === 0) {
    return {
      text: { en: 'Sold out', fr: 'Épuisé', de: 'Ausverkauft', es: 'Agotado' },
      color: WIDGET_COLORS.NEUTRAL,
    };
  }
  return {
    text: { en: `${n} left`, fr: `${n} dispo.`, de: `${n} übrig`, es: `${n} disponibles` },
    color: WIDGET_COLORS.SUCCESS,
  };
}

function rowOf(item, { language, timeZone, now }) {
  const subtitle = [formatPickupWindow(item, timeZone, now), formatMoney(item.price, language)]
    .filter((part) => part && part !== '-')
    .join(' · ');
  const row = {
    title: item.displayName.slice(0, 60),
    badge: badgeOf(item),
    links: [
      {
        url: item.url,
        label: {
          en: 'Open in the app',
          fr: "Ouvrir dans l'appli",
          de: 'In der App öffnen',
          es: 'Abrir en la app',
        },
      },
    ],
  };
  if (subtitle) {
    row.subtitle = subtitle;
  }
  return row;
}

function timeOf(date, timeZone) {
  return dateFormatter('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export const WIDGETS = {
  [FAVORITES_WIDGET]: {
    async get(service, { settings = {}, language = 'en' } = {}) {
      logger.debug(`onWidgetGet <- ${FAVORITES_WIDGET}`);
      const timeZone = service.config?.time_zone ?? 'UTC';
      const now = service.now();
      const onlyAvailable = settings.only_available === true || settings.only_available === 'true';
      const summary = service.summary();
      const items = service
        .listItems()
        .filter((item) => !onlyAvailable || item.itemsAvailable > 0)
        .slice(0, MAX_ROWS);

      const components = [
        {
          type: 'value',
          label: {
            en: 'Stores with bags',
            fr: 'Magasins avec paniers',
            de: 'Geschäfte mit Tüten',
            es: 'Tiendas con packs',
          },
          icon: 'shopping-bag',
          value: summary.stores_with_bags,
          color: summary.stores_with_bags > 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
        },
        {
          type: 'value',
          label: {
            en: 'Bags available',
            fr: 'Paniers disponibles',
            de: 'Verfügbare Tüten',
            es: 'Packs disponibles',
          },
          icon: 'package',
          value: summary.total_bags,
        },
      ];

      if (items.length > 0) {
        components.push({
          type: 'card-list',
          display: WIDGET_CARD_LIST_DISPLAYS.LIST,
          items: items.map((item) => rowOf(item, { language, timeZone, now })),
        });
      } else {
        components.push({
          type: 'text',
          variant: WIDGET_TEXT_VARIANTS.CAPTION,
          text:
            summary.favorites > 0
              ? {
                  en: 'No bag available right now.',
                  fr: 'Aucun panier disponible pour le moment.',
                  de: 'Gerade keine Tüte verfügbar.',
                  es: 'Ningún pack disponible ahora mismo.',
                }
              : {
                  en: 'No favorite store yet.',
                  fr: 'Aucun magasin favori pour le moment.',
                  de: 'Noch kein Lieblingsgeschäft.',
                  es: 'Aún no hay tiendas favoritas.',
                },
        });
      }

      const statusItems = [
        {
          label: { en: 'Account', fr: 'Compte', de: 'Konto', es: 'Cuenta' },
          icon: 'user',
          ...(STATUS_ROWS[service.status] ?? STATUS_ROWS[STATUS.LOGGED_OUT]),
        },
      ];
      if (service.lastUpdate) {
        statusItems.push({
          label: {
            en: 'Last update',
            fr: 'Dernière mise à jour',
            de: 'Letzte Aktualisierung',
            es: 'Última actualización',
          },
          icon: 'clock',
          value: timeOf(service.lastUpdate, timeZone),
          color: WIDGET_COLORS.NEUTRAL,
        });
      }
      components.push({ type: 'status', items: statusItems });

      components.push({
        type: 'button',
        label: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
        icon: 'refresh-cw',
        style: WIDGET_BUTTON_STYLES.SECONDARY,
        action: { key: WIDGET_ACTIONS.REFRESH },
      });

      // The service nudges the widget after every read: the TTL is a safety net.
      return { ttl_seconds: 300, components };
    },

    // Resolve the toast (≤ 200 characters). After a successful action the
    // core drops the cached content and every open dashboard refetches it.
    async action(service, { actionKey }) {
      logger.info(`onWidgetAction <- ${FAVORITES_WIDGET}.${actionKey}`);
      if (actionKey === WIDGET_ACTIONS.REFRESH) {
        return ACTIONS.test_connection(service);
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};
