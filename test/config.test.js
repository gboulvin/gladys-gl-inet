import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, isConfigured, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps the user values and trims the address', () => {
  const config = normalizeConfig({ host: ' 192.168.8.1 ', username: 'admin', password: 'pw' });
  assert.equal(config.host, '192.168.8.1');
  assert.equal(config.username, 'admin');
  assert.equal(config.password, 'pw');
});

test('an empty username falls back to root', () => {
  assert.equal(normalizeConfig({ username: '  ' }).username, 'root');
});

test('poll_frequency is coerced to a number and kept within the manifest bounds', () => {
  assert.equal(normalizeConfig({ poll_frequency: '300' }).poll_frequency, 300);
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 60);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 60);
});

test('the router is configured once it has an address and a password', () => {
  assert.equal(isConfigured(normalizeConfig()), false);
  assert.equal(isConfigured(normalizeConfig({ host: '192.168.8.1' })), false);
  assert.equal(isConfigured(normalizeConfig({ host: '192.168.8.1', password: 'x' })), true);
});
