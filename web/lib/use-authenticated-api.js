'use client';

/**
 * Example usage of useAuth() hook in a client component
 * This demonstrates how to:
 * 1. Get the JWT token from auth context
 * 2. Use the token to fetch data with Bearer authentication
 * 3. Handle token expiration
 */

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/use-auth';
import { createAuthenticatedFetch } from '@/lib/create-authenticated-fetch';

export function useAuthenticatedApi() {
  const { token } = useAuth();
  const [authedFetch, setAuthedFetch] = useState(null);

  useEffect(() => {
    if (token) {
      setAuthedFetch(() => createAuthenticatedFetch(token));
    } else {
      setAuthedFetch(null);
    }
  }, [token]);

  return authedFetch;
}

/**
 * Example: Using authedFetch in a component
 * 
 * function MyComponent() {
 *   const authedFetch = useAuthenticatedApi();
 *   const [data, setData] = useState(null);
 *   
 *   useEffect(() => {
 *     if (!authedFetch) return;
 *     
 *     authedFetch('/api/v1/devices').then(r => r.json()).then(setData);
 *   }, [authedFetch]);
 *   
 *   return <div>{JSON.stringify(data)}</div>;
 * }
 */
