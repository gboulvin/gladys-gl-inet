import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { resetRouterState, router } from '../src/devices/router.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { normalizeConfig } from '../src/config.js';
import { CONFIG, createFakeRouter } from '../fixtures/fakeRouter.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig(CONFIG);
const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

let fake;
let gladys;
beforeEach((t) => {
  resetRouterState();
  fake = createFakeRouter();
  t.mock.method(globalThis, 'fetch', fake.fetch);
  gladys = createFakeGladys();
});

const assertOutputsDeclared = (action, outputs) => {
  const declared = keysOf(declarationOf('scene_actions', action).outputs);
  for (const key of Object.keys(outputs)) {
    assert.ok(declared.includes(key), `output "${key}" is not declared, the core would drop it`);
  }
};

test('refresh reads the router and returns the client count', async () => {
  const outputs = await SCENE_ACTIONS.refresh(gladys, { fields: {}, config });
  assert.deepEqual(outputs, { clients: 2 });
  assertOutputsDeclared('refresh', outputs);
});

test('set_wifi switches the chosen band', async () => {
  const outputs = await SCENE_ACTIONS.set_wifi(gladys, {
    fields: { band: '5g', enabled: true },
    config,
  });
  assert.deepEqual(outputs, { enabled: true });
  assert.equal(fake.status.wifi[1].enabled, true);
  await SCENE_ACTIONS.set_wifi(gladys, { fields: { band: '2g', enabled: false }, config });
  assert.equal(fake.status.wifi[0].enabled, false);
  assertOutputsDeclared('set_wifi', outputs);
});

test('set_wifi fails on a band the router does not have', async () => {
  fake.status.wifi = [];
  await assert.rejects(
    SCENE_ACTIONS.set_wifi(gladys, { fields: { band: '5g', enabled: true }, config }),
    /No 5 GHz/,
  );
});

test('reboot asks the router to restart', async () => {
  const outputs = await SCENE_ACTIONS.reboot(gladys, { fields: {}, config });
  assert.deepEqual(outputs, { rebooted: true });
  assert.ok(fake.requests.some((r) => r.params?.[2] === 'reboot'));
  assertOutputsDeclared('reboot', outputs);
});

test('client events only carry keys the triggers declare', async () => {
  await router.onPoll(gladys, config);
  fake.clients.push({ mac: 'AA:BB:CC:00:00:09', ip: '1.2.3.4', name: 'tv', online: true });
  fake.clients.shift();
  await router.onPoll(gladys, config);
  assert.equal(gladys.fake.sceneEvents.length, 2);
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = declarationOf('scene_triggers', key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `data.${name} is not declared, the core would drop it`);
      assert.equal(typeof value, 'string');
    }
  }
});

test('every manifest text is available in en, fr, de and es', () => {
  const missing = [];
  const walk = (node, path) => {
    if (Array.isArray(node)) node.forEach((item, i) => walk(item, `${path}[${i}]`));
    else if (node && typeof node === 'object') {
      if ('en' in node) {
        for (const lang of ['fr', 'de', 'es']) if (!node[lang]) missing.push(`${path}.${lang}`);
      } else {
        for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`);
      }
    }
  };
  walk(manifest, 'manifest');
  assert.deepEqual(missing, []);
});
