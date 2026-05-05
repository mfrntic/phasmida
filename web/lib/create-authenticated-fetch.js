/**
 * Creates a fetch wrapper that automatically adds Authorization header with Bearer token.
 * Usage: const authedFetch = createAuthenticatedFetch(token);
 *        const response = await authedFetch('/api/endpoint');
 */
export function createAuthenticatedFetch(token) {
  return async function authenticatedFetch(url, options = {}) {
    const headers = {
      ...options.headers,
    };

    const hasBody = options.body !== undefined && options.body !== null;
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (hasBody && !isFormData && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    return fetch(url, {
      ...options,
      headers,
    });
  };
}

/**
 * Helper: Extract token from object and create authenticated fetch.
 * Useful in server components where you have token from getTokenFromRequest()
 */
export async function fetchWithAuth(url, token, options = {}) {
  const authedFetch = createAuthenticatedFetch(token);
  return authedFetch(url, options);
}
