import {
  AUTH_SESSION_COOKIE_MAX_AGE_SECONDS,
  AUTH_SESSION_COOKIE_NAME,
} from './auth-session-constants';

/**
 * Legacy: Clears session marker cookie.
 * DEPRECATED: Use auth.logout() from useAuth() hook instead.
 * Kept for backward compatibility during transition period.
 */
export function clearClientAuthSession() {
  if (typeof document === 'undefined') return;

  document.cookie = `${AUTH_SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}

/**
 * Legacy: Sets session marker cookie.
 * DEPRECATED: This is now handled automatically by AuthContext.
 * Kept for reference - shows how session marker was previously set.
 */
function setSessionCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = `${AUTH_SESSION_COOKIE_NAME}=1; Path=/; Max-Age=${AUTH_SESSION_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
}

/**
 * Legacy: Gets client auth session from localStorage.
 * DEPRECATED: Use auth.user and auth.isAuthenticated from useAuth() hook instead.
 * Kept for backward compatibility - returns null since we moved to auth context.
 */
export function getClientAuthSession() {
  // No longer using localStorage - use useAuth() hook instead
  return null;
}

/**
 * Legacy: Gets auth event name.
 * DEPRECATED: Not needed with auth context.
 * Kept for reference.
 */
export function getClientAuthEventName() {
  return 'phasmida:auth-changed';
}

/**
 * Legacy: Gets session cookie name.
 * Used by middleware to check if user is authenticated.
 */
export function getClientAuthCookieName() {
  return AUTH_SESSION_COOKIE_NAME;
}

/**
 * MIGRATION NOTE:
 * 
 * Old Flow (localStorage-based, DEPRECATED):
 *   - saveClientAuthSession() → saved to localStorage
 *   - getClientAuthSession() → read from localStorage
 *   - clearClientAuthSession() → cleared from localStorage
 * 
 * New Flow (auth context, CURRENT):
 *   - useAuth().login(token, user) → saved to sessionStorage + context
 *   - useAuth() hook → read from context
 *   - useAuth().logout() → cleared from sessionStorage + context
 * 
 * These legacy functions are kept for reference and to support
 * the middleware which still uses the session marker cookie.
 */


