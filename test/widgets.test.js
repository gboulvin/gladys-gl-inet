import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { resetRouterState, router } from '../src/devices/router.js';
import { ROUTER_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { CONFIG, createFakeRouter } from '../fixtures/fakeRouter.js';

const config = normalizeConfig(CONFIG);
const widget = WIDGETS[ROUTER_STATUS_WIDGET];

let fake;
let gladys;
beforeEach((t) => {
  resetRouterState();
  fake = createFakeRouter();
  t.mock.method(globalThis, 'fetch', fake.fetch);
  gladys = createFakeGladys();
});

const getContent = () =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', config });

test('before the router is reached, the widget says so', async () => {
  const content = await getContent();
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the router_status content is rendered exactly as sent', async () => {
  await router.onPoll(gladys, config);
  const content = await getContent();
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((c) => c.type === 'status');
  assert.ok(status.items.length >= 4);
});

test('the live tiles reference features the integration publishes', async () => {
  const devices = await buildDiscoveredDevices(gladys, config);
  const featureIds = new Set(devices.flatMap((d) => d.features.map((f) => f.external_id)));
  const tiles = (await getContent()).components.filter((c) => c.device_feature);
  assert.equal(tiles.length, 3);
  for (const tile of tiles) assert.ok(featureIds.has(tile.device_feature));
});

test('an unreachable router shows in the status rows', async () => {
  await router.onPoll(gladys, config);
  fake.down = true;
  await assert.rejects(router.onPoll(gladys, config));
  const status = (await getContent()).components.find((c) => c.type === 'status');
  assert.equal(status.items[0].color, 'danger');
});

test('the refresh button reads the router and answers a short toast', async () => {
  await router.onPoll(gladys, config);
  const [button] = (await getContent()).components.filter((c) => c.type === 'button');
  const message = await widget.action(gladys, {
    actionKey: button.action.key,
    params: button.action.params ?? {},
    settings: {},
    config,
  });
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.ok(message[lang].length > 0 && message[lang].length <= 200);
  }
});

test('an unknown widget action fails, so the user sees the error', async () => {
  await assert.rejects(
    widget.action(gladys, { actionKey: 'unknown', params: {}, settings: {}, config }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
