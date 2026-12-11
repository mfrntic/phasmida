import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeUpdate, firmwareErrorMessage, isActiveUpdate, updatePercent, updateTone } from '../lib/firmware-ota.js';

test('firmwareErrorMessage maps device rejection codes', () => {
  assert.match(firmwareErrorMessage({ code: 'target_mismatch' }), /different firmware target/);
  assert.match(firmwareErrorMessage({ code: 'signature_invalid', message: 'x' }), /signature/);
  assert.match(firmwareErrorMessage('clock_not_synced'), /clock/);
  assert.match(firmwareErrorMessage({ code: 'pending_verify' }), /confirming/);
});

test('firmwareErrorMessage handles download_http_<code> and unknown codes', () => {
  assert.match(firmwareErrorMessage({ code: 'download_http_404' }), /HTTP 404/);
  assert.equal(firmwareErrorMessage({ code: 'weird', message: 'Device says no' }), 'Device says no');
  assert.equal(firmwareErrorMessage({ code: 'weird' }), 'Update failed (weird).');
  assert.equal(firmwareErrorMessage(null), '');
});

test('describeUpdate shows phase and percent', () => {
  assert.equal(describeUpdate({ state: 'downloading', progress: { phase: 'downloading', percent: 40 } }), 'Downloading 40 %');
  assert.equal(describeUpdate({ state: 'downloading', progress: { phase: 'rebooting' } }), 'Rebooting…');
  assert.equal(describeUpdate({ state: 'queued' }), 'Waiting for device');
  assert.equal(describeUpdate({ state: 'cancelled', skipReason: 'release_revoked' }), 'Cancelled — release was revoked');
});

test('state helpers', () => {
  assert.equal(isActiveUpdate({ state: 'accepted' }), true);
  assert.equal(isActiveUpdate({ state: 'timeout' }), false);
  assert.equal(updateTone('rolled-back'), 'error');
  assert.equal(updatePercent({ state: 'downloading', progress: { phase: 'downloading', percent: 100 } }), 90);
  assert.equal(updatePercent({ state: 'success' }), 100);
});
