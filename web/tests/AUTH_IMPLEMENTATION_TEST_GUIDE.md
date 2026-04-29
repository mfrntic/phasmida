/**
 * AUTH IMPLEMENTATION TEST GUIDE
 * 
 * This document describes the login flow and how to test it.
 * 
 * FLOW:
 * 1. User visits /login and enters email + password
 * 2. Frontend calls POST /auth/login to Core API
 * 3. Core API returns: { access_token, user, expires_in, token_type }
 * 4. Frontend stores token in sessionStorage via auth.login(token, user)
 * 5. Frontend sets session marker cookie (middleware reads this)
 * 6. Frontend redirects to /admin
 * 7. Middleware checks for session cookie - allows /admin access
 * 8. Admin page can use useAuth() hook to get token
 * 9. Admin page can use token to call APIs with Authorization: Bearer header
 * 
 * TESTING CHECKLIST:
 * 
 * [ ] 1. Login with valid credentials
 *     - Check sessionStorage for 'phasmida.auth.token' and 'phasmida.auth.user'
 *     - Check cookies for 'phasmida_auth_session'
 *     - Should redirect to /admin
 * 
 * [ ] 2. Admin page loads with authenticated state
 *     - useAuth() should return token, user, isAuthenticated=true
 *     - Header should show user email
 *     - "Sign Out" button should be visible
 * 
 * [ ] 3. Token is sent in Authorization header
 *     - Open browser DevTools → Network tab
 *     - Make an API call from admin page (fetch with createAuthenticatedFetch)
 *     - Check request headers: Authorization: Bearer <token>
 * 
 * [ ] 4. Logout clears session
 *     - Click "Sign Out" in Header
 *     - sessionStorage should be cleared
 *     - Cookies should be cleared
 *     - Should redirect to home page
 *     - Header should show "Sign In" button
 * 
 * [ ] 5. Page refresh persists session (within browser lifetime)
 *     - Login to /admin
 *     - Refresh the page
 *     - Auth state should be restored from sessionStorage
 *     - Should remain on /admin, not redirect to /login
 * 
 * [ ] 6. Closing browser tab clears session
 *     - Login to /admin
 *     - Close the browser tab/window
 *     - Open new tab and navigate to /admin
 *     - Should redirect to /login (sessionStorage cleared on tab close)
 * 
 * [ ] 7. Token expiration handling (if implemented)
 *     - Make request with expired token
 *     - API should return 401
 *     - Frontend should redirect to /login
 *     - Should show error message
 * 
 * IMPLEMENTATION DETAILS:
 * 
 * Token Storage (sessionStorage):
 *   - Key: 'phasmida.auth.token' → JWT access token
 *   - Key: 'phasmida.auth.user' → JSON user object { id, email, role }
 * 
 * Session Marker (Cookie):
 *   - Key: 'phasmida_auth_session' → Value: "1" (just a marker)
 *   - Used by middleware to check if user should have /admin access
 *   - Not used to verify JWT (just for middleware routing)
 * 
 * Authorization Header:
 *   - Pattern: Authorization: Bearer <access_token>
 *   - Sent automatically by createAuthenticatedFetch() wrapper
 *   - Backend validates JWT against JWT_SECRET
 * 
 * API ROUTES:
 * 
 * POST /auth/login (Core API)
 *   Request: { email, password }
 *   Response: { access_token, token_type, expires_in, user }
 * 
 * GET /api/internal/auth/verify (NextJS - demo)
 *   Request: Headers { Authorization: Bearer <token> }
 *   Response: { ok: true, message: "..." }
 * 
 * KNOWN LIMITATIONS:
 * 
 * 1. Token is client-side only
 *    - Server components cannot access token from sessionStorage
 *    - Future: Implement token forwarding via cookies or headers
 * 
 * 2. No automatic token refresh
 *    - If token expires during session, user must login again
 *    - Future: Implement refresh token endpoint
 * 
 * 3. No logout on other tabs
 *    - Logout on one tab doesn't affect other tabs
 *    - Future: Implement BroadcastChannel or localStorage sync
 * 
 * NEXT STEPS:
 * 
 * 1. Test login manually in browser
 * 2. Verify sessionStorage contents in DevTools
 * 3. Test API requests with Authorization header
 * 4. Implement 401 error handling (redirect to login on expired token)
 * 5. Add optional: token refresh logic
 * 6. Add optional: logout sync across browser tabs
 */

// EXAMPLE: How to use auth in a component
// 
// import { useAuth } from '@/lib/use-auth';
// import { createAuthenticatedFetch } from '@/lib/create-authenticated-fetch';
// 
// export function MyComponent() {
//   const auth = useAuth();
//   const [data, setData] = useState(null);
//   
//   useEffect(() => {
//     if (!auth.token) return;
//     
//     const authedFetch = createAuthenticatedFetch(auth.token);
//     authedFetch('/api/internal/auth/verify')
//       .then(r => r.json())
//       .then(setData);
//   }, [auth.token]);
//   
//   if (!auth.isAuthenticated) return <p>Not authenticated</p>;
//   return <div>{JSON.stringify(data)}</div>;
// }
