// -----------------------------------------------------------------------------
// Local client of the GL.iNet router API (firmware 4.x, JSON-RPC on /rpc).
//
// Login: `challenge` returns { alg, salt, nonce }; the password is hashed with
// crypt(3) (see crypt.js), then `login` takes md5/sha256/sha512 of
// "username:cipher:nonce" and returns a session id (`sid`). Every later request
// is a `call` carrying that sid; the session is renewed when the router refuses
// it. Nothing leaves the home network, and the password is never logged.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';
import { cryptPassword } from './crypt.js';

const REQUEST_TIMEOUT_MS = 10_000;
// JSON-RPC code the router uses for an expired or unknown session.
const ACCESS_DENIED = -32000;

const LOGIN_HASH = { 1: 'md5', 5: 'sha256', 6: 'sha512' };

export class GlinetError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'GlinetError';
    this.code = code;
  }
}

/**
 * Base URL of the router from what the user typed ("192.168.8.1",
 * "http://router.lan/"). Only http(s) is accepted.
 */
export function baseUrl(host) {
  const trimmed = String(host ?? '').trim();
  if (!trimmed) throw new GlinetError('The router address is missing');
  const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new GlinetError('The router address must be http or https');
  }
  return `${url.protocol}//${url.host}`;
}

export class GlinetClient {
  constructor({ host, username, password }, { fetchImpl = globalThis.fetch } = {}) {
    this.base = baseUrl(host);
    this.username = username || 'root';
    this.password = password ?? '';
    this.fetch = fetchImpl;
    this.sid = null;
    this.nextId = 1;
  }

  /** Same router and credentials: the client can be kept. */
  matches({ host, username, password }) {
    return (
      baseUrl(host) === this.base &&
      (username || 'root') === this.username &&
      (password ?? '') === this.password
    );
  }

  async rpc(method, params) {
    let response;
    try {
      response = await this.fetch(`${this.base}/rpc`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: this.nextId++, method, params }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new GlinetError(`Router unreachable: ${err.message}`);
    }
    if (!response.ok) throw new GlinetError(`Router answered HTTP ${response.status}`);
    const body = await response.json();
    if (body.error) {
      throw new GlinetError(body.error.message ?? 'Router error', body.error.code);
    }
    return body.result;
  }

  async login() {
    const { alg, salt, nonce } = await this.rpc('challenge', { username: this.username });
    const hashName = LOGIN_HASH[Number(alg)];
    if (!hashName) throw new GlinetError(`Unsupported password algorithm: ${alg}`);
    const cipher = cryptPassword(alg, this.password, salt);
    const hash = createHash(hashName).update(`${this.username}:${cipher}:${nonce}`).digest('hex');
    try {
      const result = await this.rpc('login', { username: this.username, hash });
      this.sid = result.sid;
    } catch (err) {
      this.sid = null;
      // A refused login is a wrong user or password, said clearly to the user.
      if (err.code !== undefined) throw new GlinetError('Login refused: check the credentials');
      throw err;
    }
  }

  /** Call `module.func(params)` on the router, logging in when needed. */
  async call(module, func, params = {}) {
    if (!this.sid) await this.login();
    try {
      return await this.rpc('call', [this.sid, module, func, params]);
    } catch (err) {
      if (err.code !== ACCESS_DENIED) throw err;
      await this.login();
      return this.rpc('call', [this.sid, module, func, params]);
    }
  }

  getInfo() {
    return this.call('system', 'get_info');
  }

  getStatus() {
    return this.call('system', 'get_status');
  }

  async getClients() {
    const result = await this.call('clients', 'get_list');
    return result?.clients ?? [];
  }

  setWifiEnabled(ifaceName, enabled) {
    return this.call('wifi', 'set_config', { iface_name: ifaceName, enabled });
  }

  reboot() {
    return this.call('system', 'reboot');
  }
}
