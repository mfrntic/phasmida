'use client';

/**
 * Hook for handling 401 (Unauthorized) responses with automatic redirect to login.
 * 
 * Usage:
 * const authedFetch = useAuthenticatedFetch();
 * const response = await authedFetch('/api/data');
 * // If response is 401, automatically redirects to login
 */

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './use-auth';
import { createAuthenticatedFetch } from './create-authenticated-fetch';

export function useAuthenticatedFetch() {
  const router = useRouter();
  const auth = useAuth();

  return useCallback(
    async (url, options = {}) => {
      if (!auth.token) {
        return new Response(JSON.stringify({ error: 'No token' }), { status: 401 });
      }

      const authedFetch = createAuthenticatedFetch(auth.token);
      const response = await authedFetch(url, options);

      // Handle token expiration
      if (response.status === 401) {
        // Token expired or invalid
        auth.logout();
        router.push('/login?expired=true');
        return response;
      }

      return response;
    },
    [auth.token, auth.logout, router]
  );
}
