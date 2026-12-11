import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { GlinetClient, GlinetError, baseUrl } from '../src/glinet.js';
import { cryptPassword } from '../src/crypt.js';

// A fake router: answers the JSON-RPC calls without any network.
function fakeRouter({ alg = 1, password = 'pw', expireOnce = false } = {}) {
  const requests = [];
  let expire = expireOnce;
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push({ url, body });
    const reply = (result) => ({ ok: true, json: async () => ({ id: body.id, result }) });
    const fail = (code, message) => ({
      ok: true,
      json: async () => ({ id: body.id, error: { code, message } }),
    });
    if (body.method === 'challenge') return reply({ alg, salt: 'abcdefgh', nonce: 'n0nce' });
    if (body.method === 'login') {
      const hashName = { 1: 'md5', 5: 'sha256', 6: 'sha512' }[alg];
      const cipher = cryptPassword(alg, password, 'abcdefgh');
      const expected = createHash(hashName).update(`root:${cipher}:n0nce`).digest('hex');
      return body.params.hash === expected
        ? reply({ sid: 'sid-1' })
        : fail(-32000, 'Access denied');
    }
    if (expire) {
      expire = false;
      return fail(-32000, 'Access denied');
    }
    const [sid, module, func] = body.params;
    assert.equal(sid, 'sid-1');
    return reply({ called: `${module}.${func}` });
  };
  return { fetchImpl, requests };
}

const credentials = { host: '192.168.8.1', username: 'root', password: 'pw' };

test('baseUrl accepts a bare address or an http(s) URL and refuses other schemes', () => {
  assert.equal(baseUrl('192.168.8.1'), 'http://192.168.8.1');
  assert.equal(baseUrl(' http://router.lan/ '), 'http://router.lan');
  assert.equal(baseUrl('https://router.lan:8443/x'), 'https://router.lan:8443');
  assert.throws(() => baseUrl('file:///etc/passwd'), GlinetError);
  assert.throws(() => baseUrl(''), GlinetError);
});

for (const alg of [1, 5, 6]) {
  test(`login works with the crypt algorithm ${alg}, then calls carry the session`, async () => {
    const { fetchImpl, requests } = fakeRouter({ alg });
    const client = new GlinetClient(credentials, { fetchImpl });
    assert.deepEqual(await client.getInfo(), { called: 'system.get_info' });
    assert.deepEqual(await client.getStatus(), { called: 'system.get_status' });
    assert.equal(requests.filter((r) => r.body.method === 'login').length, 1, 'one login');
    assert.equal(requests[0].url, 'http://192.168.8.1/rpc');
  });
}

test('a wrong password is reported as refused credentials, without leaking it', async () => {
  const { fetchImpl } = fakeRouter({ password: 'other' });
  const client = new GlinetClient(credentials, { fetchImpl });
  await assert.rejects(client.getInfo(), (err) => {
    assert.match(err.message, /credentials/);
    assert.ok(!err.message.includes('pw'));
    return true;
  });
});

test('an expired session is renewed once', async () => {
  const { fetchImpl, requests } = fakeRouter({ expireOnce: true });
  const client = new GlinetClient(credentials, { fetchImpl });
  await client.getInfo(); // login + call, the call is refused once
  assert.equal(requests.filter((r) => r.body.method === 'login').length, 2);
});

test('an unreachable router raises a readable error', async () => {
  const client = new GlinetClient(credentials, {
    fetchImpl: async () => {
      throw new Error('connect ECONNREFUSED');
    },
  });
  await assert.rejects(client.getInfo(), /Router unreachable/);
});

test('matches tells whether the credentials changed', () => {
  const client = new GlinetClient(credentials, { fetchImpl: async () => {} });
  assert.equal(client.matches({ ...credentials }), true);
  assert.equal(client.matches({ ...credentials, password: 'other' }), false);
  assert.equal(client.matches({ ...credentials, host: '10.0.0.1' }), false);
});

test('the commands send the expected calls', async () => {
  const { fetchImpl, requests } = fakeRouter();
  const client = new GlinetClient(credentials, { fetchImpl });
  await client.setWifiEnabled('wlan1', false);
  await client.reboot();
  const calls = requests.filter((r) => r.body.method === 'call').map((r) => r.body.params.slice(1));
  assert.deepEqual(calls, [
    ['wifi', 'set_config', { iface_name: 'wlan1', enabled: false }],
    ['system', 'reboot', {}],
  ]);
});
