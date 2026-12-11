// A fake GL.iNet router for the tests: a `fetch` replacement that answers the
// JSON-RPC protocol without any network. The data can be changed between polls.
import { createHash } from 'node:crypto';
import { cryptPassword } from '../src/crypt.js';

export function createFakeRouter({ password = 'pw' } = {}) {
  const router = {
    requests: [],
    down: false,
    info: { model: 'mt3000', sn: 'ABC123', firmware_version: '4.6.2' },
    status: {
      system: {
        uptime: 3600.4,
        memory_total: 500,
        memory_free: 125,
        cpu: { temperature: 52 },
      },
      wifi: [
        { name: 'wlan0', band: '2g', enabled: true, guest: false },
        { name: 'wlan1', band: '5g', enabled: false, guest: false },
        { name: 'wlan2', band: '2g', enabled: true, guest: true },
      ],
    },
    clients: [
      { mac: 'AA:BB:CC:00:00:01', ip: '192.168.8.10', name: 'phone', online: true },
      { mac: 'AA:BB:CC:00:00:02', ip: '192.168.8.11', alias: 'Laptop', online: true },
      { mac: 'AA:BB:CC:00:00:03', ip: '192.168.8.12', name: 'old', online: false },
    ],
  };

  router.fetch = async (url, init) => {
    if (router.down) throw new Error('connect ECONNREFUSED');
    const body = JSON.parse(init.body);
    router.requests.push(body);
    const reply = (result) => ({ ok: true, json: async () => ({ id: body.id, result }) });
    if (body.method === 'challenge') return reply({ alg: 1, salt: 'abcdefgh', nonce: 'n' });
    if (body.method === 'login') {
      const cipher = cryptPassword(1, password, 'abcdefgh');
      const hash = createHash('md5').update(`root:${cipher}:n`).digest('hex');
      if (body.params.hash !== hash) {
        return { ok: true, json: async () => ({ error: { code: -32000, message: 'denied' } }) };
      }
      return reply({ sid: 'sid' });
    }
    const [, module, func, params] = body.params;
    if (module === 'system' && func === 'get_info') return reply(router.info);
    if (module === 'system' && func === 'get_status') return reply(router.status);
    if (module === 'clients' && func === 'get_list') return reply({ clients: router.clients });
    if (module === 'wifi' && func === 'set_config') {
      const iface = router.status.wifi.find((w) => w.name === params.iface_name);
      iface.enabled = params.enabled;
      return reply({});
    }
    if (module === 'system' && func === 'reboot') return reply({});
    throw new Error(`Unexpected call ${module}.${func}`);
  };
  return router;
}

export const CONFIG = { host: '192.168.8.1', username: 'root', password: 'pw', poll_frequency: 60 };
