import assert from 'node:assert/strict';
import { after, test } from 'node:test';

const originalBaseUrl = process.env.NEXT_PUBLIC_CORE_API_BASE_URL;
const originalFetch = global.fetch;

async function loadCoreAuthModule() {
  const cacheBuster = `v=${Date.now()}-${Math.random()}`;
  return import(`../lib/core-auth-api.js?${cacheBuster}`);
}

test('checkCoreApiAvailability returns false when base URL is missing', async () => {
  delete process.env.NEXT_PUBLIC_CORE_API_BASE_URL;

  const module = await loadCoreAuthModule();
  const available = await module.checkCoreApiAvailability();

  assert.equal(available, false);
});

test('checkCoreApiAvailability uses health endpoint and returns true for ok response', async () => {
  process.env.NEXT_PUBLIC_CORE_API_BASE_URL = 'https://api.phasmida.eu';

  let requestedUrl = '';
  global.fetch = async (url) => {
    requestedUrl = url;
    return { ok: true };
  };

  const module = await loadCoreAuthModule();
  const available = await module.checkCoreApiAvailability();

  assert.equal(available, true);
  assert.equal(requestedUrl, 'https://api.phasmida.eu/health');
});

test('checkCoreApiAvailability returns false on network error', async () => {
  process.env.NEXT_PUBLIC_CORE_API_BASE_URL = 'https://api.phasmida.eu';

  global.fetch = async () => {
    throw new Error('network down');
  };

  const module = await loadCoreAuthModule();
  const available = await module.checkCoreApiAvailability();

  assert.equal(available, false);
});

after(() => {
  if (typeof originalBaseUrl === 'undefined') {
    delete process.env.NEXT_PUBLIC_CORE_API_BASE_URL;
  } else {
    process.env.NEXT_PUBLIC_CORE_API_BASE_URL = originalBaseUrl;
  }

  global.fetch = originalFetch;
});
