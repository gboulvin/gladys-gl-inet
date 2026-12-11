// -----------------------------------------------------------------------------
// Dashboard widgets. The manifest `widgets` field declares the identity of the
// widget; at runtime the integration returns a DECLARATIVE content (`value`,
// `status`, `button`...) that the core renders with its own theme and
// translations. No HTML, no CSS.
//
// Each entry of WIDGETS is keyed by the widget `key` and exposes:
//   - get(gladys, { settings, language, units, config }): the content;
//   - action(gladys, { actionKey, params, settings, config }) (optional): a
//     tapped `button` carrying an `action`.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEATURE, getRouterState, router } from './devices/router.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const ROUTER_STATUS_WIDGET = 'router_status';

// Keys of the `button` actions the router_status content declares.
const ACTIONS = { REFRESH: 'refresh' };

const label = {
  clients: {
    en: 'Connected clients',
    fr: 'Clients connectés',
    de: 'Verbundene Clients',
    es: 'Clientes conectados',
  },
  memory: { en: 'Memory', fr: 'Mémoire', de: 'Speicher', es: 'Memoria' },
  temperature: {
    en: 'CPU temperature',
    fr: 'Température CPU',
    de: 'CPU-Temperatur',
    es: 'Temperatura CPU',
  },
  connection: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
  model: { en: 'Model', fr: 'Modèle', de: 'Modell', es: 'Modelo' },
  firmware: { en: 'Firmware', fr: 'Firmware', de: 'Firmware', es: 'Firmware' },
  refresh: { en: 'Refresh', fr: 'Rafraîchir', de: 'Aktualisieren', es: 'Actualizar' },
  notConnected: {
    en: 'Router not reached yet: check the configuration.',
    fr: 'Routeur pas encore joint : vérifiez la configuration.',
    de: 'Router noch nicht erreicht: Konfiguration prüfen.',
    es: 'Router aún sin alcanzar: revise la configuración.',
  },
};

const ONLINE = {
  [true]: {
    value: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
    color: WIDGET_COLORS.SUCCESS,
  },
  [false]: {
    value: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
    color: WIDGET_COLORS.DANGER,
  },
};

const wifiRow = (name, iface) => ({
  label: name,
  icon: 'wifi',
  value: iface.enabled
    ? { en: 'On', fr: 'Activé', de: 'An', es: 'Activado' }
    : { en: 'Off', fr: 'Désactivé', de: 'Aus', es: 'Desactivado' },
  color: iface.enabled ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
});

export const WIDGETS = {
  [ROUTER_STATUS_WIDGET]: {
    async get(gladys, { config }) {
      logger.debug(`onWidgetGet <- ${ROUTER_STATUS_WIDGET}`);
      const { info, status, online } = getRouterState();
      if (!info) {
        return {
          ttl_seconds: 60,
          components: [{ type: 'text', text: label.notConnected }],
        };
      }
      const feature = (key) =>
        router.buildDevice(gladys, config).features.find((f) => f.external_id.endsWith(`:${key}`))
          .external_id;
      const rows = [
        { label: label.connection, icon: 'activity', ...ONLINE[online !== false] },
        { label: label.model, icon: 'server', value: info.model || info.name, color: 'neutral' },
      ];
      if (info.firmware) {
        rows.push({
          label: label.firmware,
          icon: 'cpu',
          value: info.firmware,
          color: WIDGET_COLORS.NEUTRAL,
        });
      }
      if (status?.wifi['2g']) rows.push(wifiRow('Wi-Fi 2.4 GHz', status.wifi['2g']));
      if (status?.wifi['5g']) rows.push(wifiRow('Wi-Fi 5 GHz', status.wifi['5g']));
      return {
        // The tiles are live; the rows follow the polls, hence a short TTL.
        ttl_seconds: 60,
        components: [
          {
            type: 'value',
            label: label.clients,
            icon: 'users',
            device_feature: feature(FEATURE.CLIENTS),
          },
          {
            type: 'value',
            label: label.memory,
            icon: 'cpu',
            device_feature: feature(FEATURE.MEMORY_USAGE),
          },
          {
            type: 'value',
            label: label.temperature,
            icon: 'thermometer',
            device_feature: feature(FEATURE.CPU_TEMPERATURE),
          },
          { type: 'status', items: rows },
          {
            type: 'button',
            label: label.refresh,
            icon: 'refresh-cw',
            style: 'secondary',
            action: { key: ACTIONS.REFRESH },
          },
        ],
      };
    },

    async action(gladys, { actionKey, config }) {
      logger.info(`onWidgetAction <- ${ROUTER_STATUS_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        const { clients } = await router.onPoll(gladys, config);
        return {
          en: `Router read: ${clients} client(s) connected.`,
          fr: `Routeur lu : ${clients} client(s) connecté(s).`,
          de: `Router gelesen: ${clients} Client(s) verbunden.`,
          es: `Router leído: ${clients} cliente(s) conectado(s).`,
        };
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget NOW instead of waiting
 * for the content TTL (rate-limited core-side, dropped while disconnected).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
