// -----------------------------------------------------------------------------
// Device type: GL.iNet ROUTER.
//
// One router = one Gladys device, identified by the serial number (or the MAC
// address) the router reports, never by its IP address: the address can change,
// the external id never may. The router is polled over the local network. Each
// poll publishes the readings, and compares the connected clients with the
// previous poll to fire the `client_connected` / `client_disconnected` scene
// triggers.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
  DEVICE_TRANSPORTS,
} from '@gladysassistant/integration-sdk';
import { isConfigured } from '../config.js';
import { GlinetClient } from '../glinet.js';

const DEVICE_TYPE = 'router';

const logger = createLogger({ name: DEVICE_TYPE });

export const FEATURE = {
  CLIENTS: 'clients',
  CPU_TEMPERATURE: 'cpu-temperature',
  MEMORY_USAGE: 'memory-usage',
  UPTIME: 'uptime',
  WIFI_2G: 'wifi-2g',
  WIFI_5G: 'wifi-5g',
};

const WIFI_FEATURE_BY_BAND = { '2g': FEATURE.WIFI_2G, '5g': FEATURE.WIFI_5G };

// Scene trigger keys, as declared in the manifest `scene_triggers` field. Keys
// are forever: scenes store them.
export const CLIENT_CONNECTED_TRIGGER = 'client_connected';
export const CLIENT_DISCONNECTED_TRIGGER = 'client_disconnected';

// A router that reboots can bring back every client at once: the core admits
// 300 events a minute, so one poll fires a bounded number of them.
const MAX_EVENTS_PER_POLL = 20;
const HEARTBEAT_MS = 30 * 60 * 1000;
const MAX_CLIENTS = 1000;
const TEN_YEARS_S = 10 * 365 * 24 * 3600;

// What the integration knows about the router, shared by the poll, the scene
// actions and the widget.
const state = {
  client: null,
  info: null, // { id, name, model, firmware } from the last login
  status: null, // parsed system status of the last poll
  clients: null, // Map mac -> { mac, ip, name } of the last poll, null before the first
  online: null, // null before the first answer, then true / false
};

/** Forget everything (tests). */
export function resetRouterState() {
  Object.assign(state, { client: null, info: null, status: null, clients: null, online: null });
}

export const getRouterState = () => state;

/** The client for this configuration, kept while the settings stay the same. */
export function getClient(config) {
  if (!isConfigured(config)) throw new Error('Router address or password missing');
  if (!state.client || !state.client.matches(config)) {
    state.client = new GlinetClient(config);
    state.info = null;
    state.status = null;
    state.clients = null;
    state.online = null;
  }
  return state.client;
}

// Identity of the router from `system.get_info`.
export function parseInfo(raw) {
  const rawId = raw?.sn || raw?.mac || raw?.board_info?.mac;
  if (!rawId) throw new Error('The router reports neither a serial number nor a MAC address');
  const id = String(rawId)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const model = raw.model ? String(raw.model).toUpperCase() : '';
  return {
    id,
    model,
    name: model ? `GL.iNet ${model}` : 'GL.iNet router',
    firmware: raw.firmware_version ? String(raw.firmware_version) : '',
  };
}

function bandOf(iface) {
  const band = String(iface.band ?? '').toLowerCase();
  if (band.startsWith('2')) return '2g';
  if (band.startsWith('5')) return '5g';
  if (iface.name === 'wlan0') return '2g';
  if (iface.name === 'wlan1') return '5g';
  return null;
}

// Readings of `system.get_status`; a value the firmware does not report is null.
export function parseStatus(raw) {
  const system = raw?.system ?? {};
  const total = Number(system.memory_total);
  const free = Number(system.memory_free);
  const temperature = Number(system.cpu?.temperature);
  const uptime = Number(system.uptime);
  const wifi = {};
  for (const iface of raw?.wifi ?? []) {
    const band = iface.guest ? null : bandOf(iface);
    if (band && !wifi[band]) wifi[band] = { name: iface.name, enabled: Boolean(iface.enabled) };
  }
  return {
    memoryUsage: total > 0 && free >= 0 ? Math.round(((total - free) / total) * 1000) / 10 : null,
    temperature: Number.isFinite(temperature) ? temperature : null,
    uptime: Number.isFinite(uptime) ? Math.round(uptime) : null,
    wifi,
  };
}

// Clients of `clients.get_list` that are online now, keyed by MAC address.
export function parseClients(list) {
  const clients = new Map();
  for (const entry of list ?? []) {
    if (!entry?.mac || entry.online === false) continue;
    const mac = String(entry.mac).toLowerCase();
    clients.set(mac, {
      mac,
      ip: entry.ip ? String(entry.ip) : '',
      name: String(entry.alias || entry.name || mac),
    });
  }
  return clients;
}

/** Clients that appeared and disappeared between two polls. */
export function diffClients(previous, next) {
  return {
    connected: [...next.values()].filter((c) => !previous.has(c.mac)),
    disconnected: [...previous.values()].filter((c) => !next.has(c.mac)),
  };
}

/** Log in and read the identity of the router. */
export async function connect(config) {
  const client = getClient(config);
  state.info = parseInfo(await client.getInfo());
  return state.info;
}

function ids(gladys) {
  if (!state.info) throw new Error('The router has not been reached yet');
  return gladys.externalIds(DEVICE_TYPE, state.info.id);
}

// Tell Gladys when the router goes down or comes back, once per change.
async function setOnline(gladys, online, message) {
  if (state.online === online) return;
  state.online = online;
  try {
    if (state.info) {
      await gladys.publishTransports([
        {
          external_id: ids(gladys).device,
          transport: online ? DEVICE_TRANSPORTS.LOCAL : DEVICE_TRANSPORTS.UNREACHABLE,
        },
      ]);
    }
    await gladys.setConnectionStatus(
      online,
      online
        ? undefined
        : {
            en: `Router unreachable: ${message}`,
            fr: `Routeur injoignable : ${message}`,
            de: `Router nicht erreichbar: ${message}`,
            es: `Router inaccesible: ${message}`,
          },
    );
  } catch (err) {
    logger.error('Could not report the router connection status', err);
  }
}

export const router = {
  key: DEVICE_TYPE,

  // Scene triggers this device fires (checked against the manifest by the tests).
  sceneTriggers: [CLIENT_CONNECTED_TRIGGER, CLIENT_DISCONNECTED_TRIGGER],

  deviceExternalId(gladys) {
    return state.info ? ids(gladys).device : null;
  },

  // `info` is the identity read from the router (see connect()).
  buildDevice(gladys, config, info = state.info) {
    if (!info) throw new Error('The router has not been reached yet');
    const id = gladys.externalIds(DEVICE_TYPE, info.id);
    const sensor = (key, name, category, type, extra = {}) => ({
      name,
      external_id: id.feature(key),
      category,
      type,
      min: 0,
      max: 100,
      read_only: true,
      has_feedback: false,
      keep_history: true,
      ...extra,
    });
    const wifi = (key, name) => ({
      name,
      external_id: id.feature(key),
      category: DEVICE_FEATURE_CATEGORIES.SWITCH,
      type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
      min: 0,
      max: 1,
      read_only: false,
      has_feedback: true,
      keep_history: true,
    });
    return {
      name: info.name,
      external_id: id.device,
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: [
        sensor(
          FEATURE.CLIENTS,
          'Connected clients',
          DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
          DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
          { max: MAX_CLIENTS },
        ),
        sensor(
          FEATURE.CPU_TEMPERATURE,
          'CPU temperature',
          DEVICE_FEATURE_CATEGORIES.DEVICE_TEMPERATURE_SENSOR,
          DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
          { unit: DEVICE_FEATURE_UNITS.CELSIUS, min: -40, max: 150 },
        ),
        sensor(
          FEATURE.MEMORY_USAGE,
          'Memory usage',
          DEVICE_FEATURE_CATEGORIES.UNKNOWN,
          DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
          { unit: DEVICE_FEATURE_UNITS.PERCENT },
        ),
        sensor(
          FEATURE.UPTIME,
          'Uptime',
          DEVICE_FEATURE_CATEGORIES.DURATION,
          DEVICE_FEATURE_TYPES.DURATION.INTEGER,
          { unit: DEVICE_FEATURE_UNITS.SECONDS, max: TEN_YEARS_S },
        ),
        wifi(FEATURE.WIFI_2G, 'Wi-Fi 2.4 GHz'),
        wifi(FEATURE.WIFI_5G, 'Wi-Fi 5 GHz'),
      ],
    };
  },

  // Read the router, publish the readings and fire the client events.
  async onPoll(gladys, config) {
    let status;
    let clients;
    try {
      const client = getClient(config);
      if (!state.info) await connect(config);
      status = parseStatus(await client.getStatus());
      clients = parseClients(await client.getClients());
    } catch (err) {
      await setOnline(gladys, false, err.message);
      throw err;
    }
    state.status = status;
    await setOnline(gladys, true);

    const id = ids(gladys);
    const reading = (key, value) =>
      value === null ? [] : [{ device_feature_external_id: id.feature(key), state: value }];
    await gladys.publishChangedStates(
      [
        ...reading(FEATURE.CLIENTS, clients.size),
        ...reading(FEATURE.CPU_TEMPERATURE, status.temperature),
        ...reading(FEATURE.MEMORY_USAGE, status.memoryUsage),
        ...reading(FEATURE.UPTIME, status.uptime),
        ...Object.entries(WIFI_FEATURE_BY_BAND).flatMap(([band, key]) =>
          status.wifi[band] ? reading(key, status.wifi[band].enabled ? 1 : 0) : [],
        ),
      ],
      { heartbeat: HEARTBEAT_MS },
    );

    // No event on the first poll: every client already there is not "new".
    const previous = state.clients;
    state.clients = clients;
    if (previous) await fireClientEvents(gladys, id.device, diffClients(previous, clients));
    return { clients: clients.size };
  },

  async onSetValue(gladys, { feature, value, config }) {
    const band = Object.entries(WIFI_FEATURE_BY_BAND).find(([, key]) =>
      feature.external_id.endsWith(`:${key}`),
    )?.[0];
    if (!band) throw new Error(`Read-only feature: ${feature.external_id}`);
    await setWifi(config, band, value === 1);
    await gladys.publishState(feature.external_id, value === 1 ? 1 : 0);
  },

  // Manifest actions (buttons of the Configuration screen).
  actions: {
    async test_connection(gladys, { config }) {
      const info = await connect(config);
      return {
        en: `Connected to ${info.name} (firmware ${info.firmware || 'unknown'}).`,
        fr: `Connecté à ${info.name} (firmware ${info.firmware || 'inconnu'}).`,
        de: `Verbunden mit ${info.name} (Firmware ${info.firmware || 'unbekannt'}).`,
        es: `Conectado a ${info.name} (firmware ${info.firmware || 'desconocido'}).`,
      };
    },
  },
};

async function fireClientEvents(gladys, device, { connected, disconnected }) {
  const fire = (key, list) =>
    Promise.all(
      list
        .slice(0, MAX_EVENTS_PER_POLL)
        .map((c) =>
          gladys
            .publishSceneEvent(key, { device, name: c.name, mac: c.mac, ip: c.ip })
            .catch((err) => logger.error(`Scene event ${key} failed`, err)),
        ),
    );
  await fire(CLIENT_CONNECTED_TRIGGER, connected);
  await fire(CLIENT_DISCONNECTED_TRIGGER, disconnected);
}

/** Turn the Wi-Fi of a band ('2g' | '5g') on or off. */
export async function setWifi(config, band, enabled) {
  const client = getClient(config);
  if (!state.status) state.status = parseStatus(await client.getStatus());
  const iface = state.status.wifi[band];
  if (!iface) throw new Error(`No ${band === '2g' ? '2.4' : '5'} GHz Wi-Fi on this router`);
  await client.setWifiEnabled(iface.name, enabled);
  iface.enabled = enabled;
}

/** Restart the router. */
export async function rebootRouter(config) {
  await getClient(config).reboot();
  // The router is going away: the next poll fails until it is back, and the
  // client list will start over.
  state.clients = null;
}
