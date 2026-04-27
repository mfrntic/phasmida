import { mapAuthError } from './auth-error-model.js';

const coreApiBaseUrl = process.env.NEXT_PUBLIC_CORE_API_BASE_URL;
const smartCloudAppUrl = process.env.NEXT_PUBLIC_SMART_CLOUD_APP_URL;
const coreApiHealthPath = process.env.NEXT_PUBLIC_CORE_API_HEALTH_PATH || '/health';

export const CORE_API_UNAVAILABLE_MESSAGE = 'Smart Cloud is currently unavailable. Please try again in a few minutes.';

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function buildCoreApiUrl(pathname) {
  return `${coreApiBaseUrl}${pathname}`;
}

async function postToCoreAuth(pathname, body, flow) {
  if (!coreApiBaseUrl) {
    throw new Error('NEXT_PUBLIC_CORE_API_BASE_URL is not configured');
  }

  const response = await fetch(buildCoreApiUrl(pathname), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
    credentials: 'include',
  });

  const payload = await parseJsonSafe(response);

  if (!response.ok) {
    const mappedError = mapAuthError(flow, response.status);
    return {
      ok: false,
      status: response.status,
      error: mappedError,
      payload,
    };
  }

  return {
    ok: true,
    status: response.status,
    payload,
  };
}

export async function registerWithCoreApi(email, password) {
  return postToCoreAuth('/auth/register', { email, password }, 'register');
}

export async function loginWithCoreApi(email, password) {
  return postToCoreAuth('/auth/login', { email, password }, 'login');
}

export async function verifyEmailWithCoreApi(token) {
  if (!coreApiBaseUrl) {
    throw new Error('NEXT_PUBLIC_CORE_API_BASE_URL is not configured');
  }

  const response = await fetch(`${buildCoreApiUrl('/auth/verify-email')}?token=${encodeURIComponent(token)}`, {
    method: 'GET',
    credentials: 'include',
  });

  const payload = await parseJsonSafe(response);

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: mapAuthError('verify-email', response.status),
      payload,
    };
  }

  return {
    ok: true,
    status: response.status,
    payload,
  };
}

export async function checkCoreApiAvailability(timeoutMs = 4000) {
  if (!coreApiBaseUrl) {
    return false;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildCoreApiUrl(coreApiHealthPath), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function getCoreApiBaseUrl() {
  return coreApiBaseUrl || '';
}

export function getSmartCloudAppUrl() {
  return smartCloudAppUrl || '/';
}
