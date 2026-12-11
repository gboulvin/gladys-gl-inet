import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_BLUEPRINTS,
  buildDiscoveredDevices,
  createPoller,
  findBlueprintByDevice,
} from '../src/devices/index.js';
import {
  FEATURE,
  diffClients,
  parseClients,
  parseInfo,
  parseStatus,
  resetRouterState,
  router,
} from '../src/devices/router.js';
import { normalizeConfig } from '../src/config.js';
import { CONFIG, createFakeRouter } from '../fixtures/fakeRouter.js';

const config = normalizeConfig(CONFIG);
let fake;
let gladys;

beforeEach((t) => {
  resetRouterState();
  fake = createFakeRouter();
  t.mock.method(globalThis, 'fetch', fake.fetch);
  gladys = createFakeGladys();
});

const featureId = (key) => gladys.externalIds('router', 'abc123').feature(key);

test('Gladys accepts the discovery payload, built from the serial number of the router', async () => {
  const devices = await buildDiscoveredDevices(gladys, config);
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(devices[0].name, 'GL.iNet MT3000');
  assert.equal(devices[0].external_id, gladys.externalIds('router', 'abc123').device);
});

test('the external id does not depend on the address of the router', async () => {
  const [first] = await buildDiscoveredDevices(gladys, config);
  resetRouterState();
  const [second] = await buildDiscoveredDevices(gladys, { ...config, host: '10.0.0.1' });
  assert.equal(first.external_id, second.external_id);
});

test('the MAC address identifies a router that reports no serial number', () => {
  assert.equal(parseInfo({ mac: 'AA:BB:CC:DD:EE:FF' }).id, 'aabbccddeeff');
  assert.throws(() => parseInfo({}), /neither a serial number/);
});

test('every feature carries the columns Gladys needs to create it', async () => {
  const [device] = await buildDiscoveredDevices(gladys, config);
  for (const feature of device.features) {
    const where = feature.name;
    assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
    assert.ok(Number.isFinite(feature.min), `${where}: min`);
    assert.ok(Number.isFinite(feature.max), `${where}: max`);
    assert.ok(feature.min <= feature.max, `${where}: min <= max`);
    assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
    assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
  }
});

test('the router is polled once a minute, as Gladys requires', async () => {
  const [device] = await buildDiscoveredDevices(gladys, config);
  assert.equal(device.should_poll, true);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
});

test('parseStatus reads the figures and skips the guest Wi-Fi', () => {
  const status = parseStatus(fake.status);
  assert.equal(status.memoryUsage, 75);
  assert.equal(status.temperature, 52);
  assert.equal(status.uptime, 3600);
  assert.deepEqual(status.wifi, {
    '2g': { name: 'wlan0', enabled: true },
    '5g': { name: 'wlan1', enabled: false },
  });
});

test('parseStatus gives null for what the firmware does not report', () => {
  assert.deepEqual(parseStatus({}), {
    memoryUsage: null,
    temperature: null,
    uptime: null,
    wifi: {},
  });
});

test('parseStatus guesses the band from the interface name', () => {
  const { wifi } = parseStatus({ wifi: [{ name: 'wlan0' }, { name: 'wlan1' }] });
  assert.deepEqual(Object.keys(wifi), ['2g', '5g']);
});

test('parseClients keeps the online clients, keyed by lowercase MAC', () => {
  const clients = parseClients(fake.clients);
  assert.deepEqual([...clients.keys()], ['aa:bb:cc:00:00:01', 'aa:bb:cc:00:00:02']);
  assert.equal(clients.get('aa:bb:cc:00:00:02').name, 'Laptop');
});

test('diffClients lists who came and who left', () => {
  const before = parseClients([{ mac: 'a' }, { mac: 'b' }]);
  const after = parseClients([{ mac: 'b' }, { mac: 'c' }]);
  const { connected, disconnected } = diffClients(before, after);
  assert.deepEqual(
    connected.map((c) => c.mac),
    ['c'],
  );
  assert.deepEqual(
    disconnected.map((c) => c.mac),
    ['a'],
  );
});

test('a poll publishes the readings of the router', async () => {
  await buildDiscoveredDevices(gladys, config);
  await router.onPoll(gladys, config);
  assert.equal(gladys.fake.lastState(featureId(FEATURE.CLIENTS)), 2);
  assert.equal(gladys.fake.lastState(featureId(FEATURE.CPU_TEMPERATURE)), 52);
  assert.equal(gladys.fake.lastState(featureId(FEATURE.MEMORY_USAGE)), 75);
  assert.equal(gladys.fake.lastState(featureId(FEATURE.UPTIME)), 3600);
  assert.equal(gladys.fake.lastState(featureId(FEATURE.WIFI_2G)), 1);
  assert.equal(gladys.fake.lastState(featureId(FEATURE.WIFI_5G)), 0);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first poll fires no client event');
});

test('a client joining or leaving fires one event each, with its details', async () => {
  await router.onPoll(gladys, config);
  fake.clients.push({ mac: 'AA:BB:CC:00:00:09', ip: '192.168.8.50', name: 'tv', online: true });
  fake.clients.shift();
  await router.onPoll(gladys, config);
  const events = gladys.fake.sceneEvents;
  assert.deepEqual(events.map((e) => e.key).sort(), ['client_connected', 'client_disconnected']);
  const joined = events.find((e) => e.key === 'client_connected');
  assert.deepEqual(joined.data, {
    device: gladys.externalIds('router', 'abc123').device,
    name: 'tv',
    mac: 'aa:bb:cc:00:00:09',
    ip: '192.168.8.50',
  });
});

test('an unreachable router is reported once and the poll fails to be retried', async () => {
  await router.onPoll(gladys, config);
  fake.down = true;
  await assert.rejects(router.onPoll(gladys, config), /unreachable/);
  await assert.rejects(router.onPoll(gladys, config), /unreachable/);
  const down = gladys.fake.transports.filter((t) => t.transport === 'unreachable');
  assert.equal(down.length, 1, 'reported once, not at every poll');
  fake.down = false;
  await router.onPoll(gladys, config);
  assert.equal(gladys.fake.transports.at(-1).transport, 'local');
});

test('a Wi-Fi switch command reaches the router and publishes the new state', async () => {
  await router.onPoll(gladys, config);
  const feature = { external_id: featureId(FEATURE.WIFI_5G) };
  await router.onSetValue(gladys, { feature, value: 1, config });
  assert.equal(fake.status.wifi[1].enabled, true);
  assert.equal(gladys.fake.lastState(feature.external_id), 1);
});

test('a read-only feature refuses a command', async () => {
  await router.onPoll(gladys, config);
  await assert.rejects(
    router.onSetValue(gladys, {
      feature: { external_id: featureId(FEATURE.CLIENTS) },
      value: 1,
      config,
    }),
    /Read-only/,
  );
});

test('the poller reads at the refresh interval of the config', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const pollDevice = createPoller();
  await buildDiscoveredDevices(gladys, config);
  const device = { external_id: router.deviceExternalId(gladys) };
  const everyFiveMinutes = normalizeConfig({ ...CONFIG, poll_frequency: 300 });

  assert.equal(await pollDevice(gladys, device, everyFiveMinutes), true);
  for (let minute = 1; minute < 5; minute += 1) {
    t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
    assert.equal(await pollDevice(gladys, device, everyFiveMinutes), false);
  }
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES - 50);
  assert.equal(await pollDevice(gladys, device, everyFiveMinutes), true);
});

test('the poller retries a failed read at the next poll', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const pollDevice = createPoller();
  await buildDiscoveredDevices(gladys, config);
  const device = { external_id: router.deviceExternalId(gladys) };
  fake.down = true;
  await assert.rejects(pollDevice(gladys, device, config), /unreachable/);
  fake.down = false;
  t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(await pollDevice(gladys, device, config), true);
});

test('findBlueprintByDevice routes an external_id to the router, and ignores others', async () => {
  await buildDiscoveredDevices(gladys, config);
  const own = { external_id: router.deviceExternalId(gladys) };
  assert.equal(findBlueprintByDevice(gladys, own), router);
  assert.equal(findBlueprintByDevice(gladys, { external_id: 'other' }), undefined);
  assert.equal(DEVICE_BLUEPRINTS.length, 1);
});

test('the test_connection action reports the model and the firmware in four languages', async () => {
  const message = await router.actions.test_connection(gladys, { config });
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.match(message[lang], /MT3000/);
    assert.match(message[lang], /4\.6\.2/);
  }
});

test('a wrong password makes the connection test fail', async () => {
  await assert.rejects(
    router.actions.test_connection(gladys, { config: { ...config, password: 'nope' } }),
    /credentials/,
  );
});
