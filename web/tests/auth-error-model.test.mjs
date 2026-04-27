import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapAuthError } from '../lib/auth-error-model.js';

test('mapAuthError maps login 401', () => {
  const result = mapAuthError('login', 401);
  assert.equal(result.code, 'INVALID_CREDENTIALS');
});

test('mapAuthError maps login 403', () => {
  const result = mapAuthError('login', 403);
  assert.equal(result.code, 'EMAIL_NOT_VERIFIED');
});

test('mapAuthError maps register 409', () => {
  const result = mapAuthError('register', 409);
  assert.equal(result.code, 'EMAIL_ALREADY_REGISTERED');
});

test('mapAuthError maps verify failure to VERIFY_FAILED', () => {
  const result = mapAuthError('verify-email', 400);
  assert.equal(result.code, 'VERIFY_FAILED');
});
