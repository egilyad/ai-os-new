import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAndroidPackageId, validateDeviceAction } from './policy.mjs';

const sessionId = '123e4567-e89b-42d3-a456-426614174000';
const nodes = [
  { ref: '@e1', role: 'text-field', label: 'Search', disabled: false },
  { ref: '@e2', role: 'text-field', label: 'Password', disabled: false },
  { ref: '@e3', role: 'button', label: 'Continue', disabled: false },
  { ref: '@e4', role: 'button', label: 'Disabled', disabled: true },
];

test('accepts Android package ids and rejects shell-like input', () => {
  assert.equal(assertAndroidPackageId('com.example.app'), 'com.example.app');
  assert.throws(() => assertAndroidPackageId('com.example.app; whoami'), /package id/);
  assert.throws(() => assertAndroidPackageId('../app'), /package id/);
});

test('only allows pressing a current, enabled accessibility ref', () => {
  assert.deepEqual(validateDeviceAction({ action: 'press', sessionId, ref: '@e3' }, sessionId, nodes), {
    action: 'press', ref: '@e3',
  });
  assert.throws(() => validateDeviceAction({ action: 'press', sessionId, ref: '@e99' }, sessionId, nodes), /stale/);
  assert.throws(() => validateDeviceAction({ action: 'press', sessionId, ref: '@e4' }, sessionId, nodes), /Disabled/);
});

test('allows filling only non-sensitive text fields', () => {
  assert.deepEqual(validateDeviceAction({ action: 'fill', sessionId, ref: '@e1', text: 'hello' }, sessionId, nodes), {
    action: 'fill', ref: '@e1', text: 'hello',
  });
  assert.throws(() => validateDeviceAction({ action: 'fill', sessionId, ref: '@e2', text: 'secret' }, sessionId, nodes), /non-sensitive/);
  assert.throws(() => validateDeviceAction({ action: 'fill', sessionId, ref: '@e3', text: 'hello' }, sessionId, nodes), /non-sensitive/);
  assert.throws(() => validateDeviceAction({ action: 'fill', sessionId, ref: '@e1', text: 'x'.repeat(1001) }, sessionId, nodes), /1000/);
});

test('binds actions to the active session and rejects unlisted operations', () => {
  assert.throws(() => validateDeviceAction({ action: 'back', sessionId: 'other' }, sessionId, nodes), /binding mismatch/);
  assert.deepEqual(validateDeviceAction({ action: 'scroll', sessionId, direction: 'down' }, sessionId, nodes), {
    action: 'scroll', direction: 'down',
  });
  assert.throws(() => validateDeviceAction({ action: 'shell', sessionId }, sessionId, nodes), /allowlisted/);
});
