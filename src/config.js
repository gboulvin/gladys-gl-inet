// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  host: '', // address of the router on the home network, e.g. 192.168.8.1
  username: 'root',
  password: '',
  // Seconds between two reads of the router. Gladys polls at most once a
  // minute: slower intervals are applied by skipping polls (see createPoller
  // in src/devices/index.js).
  poll_frequency: 60,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const poll = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    host: String(raw.host ?? DEFAULT_CONFIG.host).trim(),
    username: String(raw.username ?? '').trim() || DEFAULT_CONFIG.username,
    password: String(raw.password ?? DEFAULT_CONFIG.password),
    // Force the type (a form sends strings) and keep the manifest bounds.
    poll_frequency: Number.isFinite(poll) ? Math.min(Math.max(poll, 60), 3600) : 60,
  };
}

/** The router cannot be reached until an address and a password are given. */
export function isConfigured(config) {
  return config.host !== '' && config.password !== '';
}
