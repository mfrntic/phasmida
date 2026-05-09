import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, '..');
const PORT = 3100;
const FALLBACK_BASE_URL = 'http://127.0.0.1:3000';
const TEST_BASE_URL = `http://127.0.0.1:${PORT}`;
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const RUN_ID = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;

let serverProcess;
let baseUrl = TEST_BASE_URL;
let shouldStopServer = false;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(`${baseUrl}/api/v1/health`);
      if (response.ok) {
        return;
      }
    } catch {
      // Server is not ready yet.
    }
    await wait(500);
  }
  throw new Error('Timed out waiting for Next.js server to become ready');
}

async function isHealthy(url) {
  try {
    const response = await fetch(`${url}/api/v1/health`);
    return response.ok;
  } catch {
    return false;
  }
}

before(async () => {
  const seed = spawnSync('node', ['scripts/seed.js'], {
    cwd: WEB_DIR,
    env: process.env,
    encoding: 'utf8',
  });

  if (seed.status !== 0) {
    throw new Error(
      `Seeding failed with code ${seed.status}\nSTDOUT:\n${seed.stdout}\nSTDERR:\n${seed.stderr}`
    );
  }

  // Reuse an already-running local dev server to avoid Next.js single-dev lock conflicts.
  if (await isHealthy(FALLBACK_BASE_URL)) {
    baseUrl = FALLBACK_BASE_URL;
    return;
  }

  serverProcess = spawn(npmCommand, ['run', 'dev'], {
    cwd: WEB_DIR,
    env: {
      ...process.env,
      PORT: String(PORT),
    },
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  shouldStopServer = true;

  let startupLog = '';
  serverProcess.stdout.on('data', (chunk) => {
    startupLog += chunk.toString();
  });
  serverProcess.stderr.on('data', (chunk) => {
    startupLog += chunk.toString();
  });

  try {
    await waitForServer();
  } catch (error) {
    throw new Error(`${error.message}\nServer output:\n${startupLog}`);
  }
});

after(() => {
  if (shouldStopServer && serverProcess && !serverProcess.killed) {
    serverProcess.kill();
  }
});

async function postJson(pathname, body, ip = '10.0.0.1') {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: JSON.stringify(body),
  });

  const payload = await response.json();
  return { response, payload };
}

test('GET /api/v1/health returns healthy status', async () => {
  const response = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(response.status, 200);

  const payload = await response.json();
  assert.equal(payload.status, 'healthy');
  assert.equal(payload.services.mongodb, 'ok');
});

test('GET /api/v1/blog/posts returns success with data', async () => {
  const response = await fetch(`${baseUrl}/api/v1/blog/posts`);
  assert.equal(response.status, 200);

  const payload = await response.json();
  assert.equal(payload.status, 'success');
  assert.ok(Array.isArray(payload.data));
  assert.ok(payload.data.length > 0);
});

test('GET /api/v1/blog/posts/[slug] resolves async params and returns a post', async () => {
  const response = await fetch(
    `${baseUrl}/api/v1/blog/posts/getting-started-cultivation?locale=en`
  );
  assert.equal(response.status, 200);

  const payload = await response.json();
  assert.equal(payload.status, 'success');
  assert.equal(payload.data.slug, 'getting-started-cultivation');
  assert.equal(payload.data.locale, 'en');
});

test('GET /api/v1/products returns success with data', async () => {
  const response = await fetch(`${baseUrl}/api/v1/products`);
  assert.equal(response.status, 200);

  const payload = await response.json();
  assert.equal(payload.status, 'success');
  assert.ok(Array.isArray(payload.data));
  assert.ok(payload.data.length > 0);
});

test('GET /api/v1/products/[id] resolves async params and returns a product', async () => {
  const productsResponse = await fetch(`${baseUrl}/api/v1/products`);
  assert.equal(productsResponse.status, 200);

  const productsPayload = await productsResponse.json();
  const firstProduct = productsPayload.data[0];
  assert.ok(firstProduct?._id);

  const response = await fetch(`${baseUrl}/api/v1/products/${firstProduct._id}?locale=en`);
  assert.equal(response.status, 200);

  const payload = await response.json();
  assert.equal(payload.status, 'success');
  assert.equal(payload.data._id, firstProduct._id);
});

test('GET /api/v1/blog/posts?search=... returns 200', async () => {
  const response = await fetch(`${baseUrl}/api/v1/blog/posts?search=cultivation`);
  assert.equal(response.status, 200);

  const payload = await response.json();
  assert.equal(payload.status, 'success');
  assert.ok(Array.isArray(payload.data));
});

test('GET /api/v1/blog/posts/[slug] returns 404 for unknown slug', async () => {
  const response = await fetch(`${baseUrl}/api/v1/blog/posts/does-not-exist?locale=en`);
  assert.equal(response.status, 404);

  const payload = await response.json();
  assert.equal(payload.status, 'error');
  assert.equal(payload.error.code, 'NOT_FOUND');
});

test('GET /api/v1/blog/posts/[slug] returns 400 for invalid locale', async () => {
  const response = await fetch(
    `${baseUrl}/api/v1/blog/posts/getting-started-cultivation?locale=de`
  );
  assert.equal(response.status, 400);

  const payload = await response.json();
  assert.equal(payload.status, 'error');
  assert.equal(payload.error.code, 'INVALID_LOCALE');
});

test('GET /api/v1/products/[id] returns 400 for invalid ObjectId', async () => {
  const response = await fetch(`${baseUrl}/api/v1/products/not-a-valid-object-id?locale=en`);
  assert.equal(response.status, 400);

  const payload = await response.json();
  assert.equal(payload.status, 'error');
  assert.equal(payload.error.code, 'INVALID_ID');
});

test('POST /api/v1/forms/waitlist creates a submission', async () => {
  const { response, payload } = await postJson(
    '/api/v1/forms/waitlist',
    {
      email: `waitlist-user-${RUN_ID}@example.com`,
      fullName: 'Waitlist User',
      country: 'Croatia',
      locale: 'en',
      interestKey: 'topic:smart-cloud',
      interestLabel: 'Smart Cloud',
      source: 'homepage',
      consent: true,
    },
    `10.0.1.${(Number(RUN_ID.split('-')[1]) % 200) + 1}`
  );

  assert.equal(response.status, 201);
  assert.equal(payload.status, 'success');
  assert.equal(typeof payload.data.id, 'string');
  assert.equal(typeof payload.data.queuePosition, 'number');
  assert.equal(payload.data.interestKey, 'topic:smart-cloud');
  assert.equal(payload.data.tier, 'standard');
  assert.equal(response.headers.get('x-ratelimit-limit'), '10');
});

test('POST /api/v1/forms/waitlist accepts a founder tier reservation', async () => {
  const { response, payload } = await postJson(
    '/api/v1/forms/waitlist',
    {
      email: `founder-${RUN_ID}@example.com`,
      fullName: 'Founder Backer',
      country: 'Croatia',
      locale: 'en',
      interestKey: 'product:phsm-001',
      interestLabel: 'Phasmida Camera',
      productRef: 'PHSM-001',
      tier: 'founder',
      source: 'product-landing',
      consent: true,
    },
    '10.0.1.21'
  );

  assert.equal(response.status, 201);
  assert.equal(payload.status, 'success');
  assert.equal(payload.data.tier, 'founder');
});

test('POST /api/v1/forms/waitlist allows same email for a different interest', async () => {
  const email = `multi-interest-${RUN_ID}@example.com`;

  const first = await postJson(
    '/api/v1/forms/waitlist',
    {
      email,
      fullName: 'Multi Interest',
      country: 'Croatia',
      locale: 'en',
      interestKey: 'topic:smart-cloud',
      interestLabel: 'Smart Cloud',
      source: 'multi-interest-test',
      consent: true,
    },
    '10.0.1.11'
  );

  assert.equal(first.response.status, 201);
  assert.equal(first.payload.status, 'success');

  const second = await postJson(
    '/api/v1/forms/waitlist',
    {
      email,
      fullName: 'Multi Interest',
      country: 'Croatia',
      locale: 'en',
      interestKey: 'topic:pro-keeper',
      interestLabel: 'Pro Keeper subscription',
      source: 'multi-interest-test',
      consent: true,
    },
    '10.0.1.12'
  );

  assert.equal(second.response.status, 201);
  assert.equal(second.payload.status, 'success');
  assert.equal(second.payload.data.interestKey, 'topic:pro-keeper');
});

test('GET /api/v1/forms/waitlist/status returns queue position for email + interest', async () => {
  const email = `status-check-${RUN_ID}@example.com`;

  const created = await postJson(
    '/api/v1/forms/waitlist',
    {
      email,
      fullName: 'Status Check',
      country: 'Croatia',
      locale: 'en',
      interestKey: 'topic:general',
      interestLabel: 'General Phasmida updates',
      source: 'status-test',
      consent: true,
    },
    '10.0.1.13'
  );

  assert.equal(created.response.status, 201);

  const response = await fetch(
    `${baseUrl}/api/v1/forms/waitlist/status?email=${encodeURIComponent(email)}&interestKey=topic:general`
  );
  assert.equal(response.status, 200);

  const payload = await response.json();
  assert.equal(payload.status, 'success');
  assert.equal(payload.data.email, email);
  assert.equal(payload.data.interestKey, 'topic:general');
  assert.equal(typeof payload.data.queuePosition, 'number');
});

test('POST /api/v1/forms/contact rejects invalid payload with field errors', async () => {
  const { response, payload } = await postJson(
    '/api/v1/forms/contact',
    {
      name: 'A',
      email: 'invalid-email',
      subject: 'Hi',
      message: 'short',
      locale: 'en',
    },
    '10.0.1.2'
  );

  assert.equal(response.status, 400);
  assert.equal(payload.status, 'error');
  assert.equal(payload.error.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(payload.error.details) && payload.error.details.length > 0);
});

test('POST /api/v1/forms/newsletter blocks duplicate subscription in 24h', async () => {
  const email = `newsletter-${RUN_ID}@example.com`;

  const { response: res1, payload: pay1 } = await postJson(
    '/api/v1/forms/newsletter',
    {
      email,
      locale: 'en',
      consent: true,
    },
    '10.0.2.1'
  );

  assert.equal(res1.status, 201);
  assert.equal(pay1.status, 'success');

  const { response: res2, payload: pay2 } = await postJson(
    '/api/v1/forms/newsletter',
    {
      email,
      locale: 'en',
      consent: true,
    },
    '10.0.2.1'
  );

  assert.equal(res2.status, 409);
  assert.equal(pay2.status, 'error');
  assert.equal(pay2.error.code, 'DUPLICATE_SUBMISSION');
});

test('POST /api/v1/forms/waitlist enforces per-IP rate limit at 10/min', async () => {
  const ip = `10.0.4.${(Number(RUN_ID.split('-')[1]) % 200) + 1}`;

  for (let i = 0; i < 10; i += 1) {
    const { response } = await postJson(
      '/api/v1/forms/waitlist',
      {
        email: `rate-limit-${RUN_ID}-${i}@example.com`,
        fullName: `Rate Limit ${i}`,
        country: 'Croatia',
        locale: 'en',
        interestKey: `topic:rate-test-${i}`,
        interestLabel: `Rate Test ${i}`,
        source: 'rate-test',
        consent: true,
      },
      ip
    );
    assert.equal(response.status, 201);
  }

  const limited = await postJson(
    '/api/v1/forms/waitlist',
    {
      email: `rate-limit-${RUN_ID}-over@example.com`,
      fullName: 'Rate Limit Over',
      country: 'Croatia',
      locale: 'en',
      interestKey: 'topic:rate-test-over',
      interestLabel: 'Rate Test Over',
      source: 'rate-test',
      consent: true,
    },
    ip
  );

  assert.equal(limited.response.status, 429);
  assert.equal(limited.payload.status, 'error');
  assert.equal(limited.payload.error.code, 'RATE_LIMITED');
  assert.ok(Number(limited.response.headers.get('retry-after')) >= 1);
});
