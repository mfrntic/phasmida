import {
  AUTH_SESSION_COOKIE_MAX_AGE_SECONDS,
  AUTH_SESSION_COOKIE_NAME,
  AUTH_SESSION_EVENT,
  AUTH_SESSION_STORAGE_KEY,
} from './auth-session-constants';

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function pickDisplayName({ payload, email }) {
  const candidates = [
    payload?.user?.username,
    payload?.user?.name,
    payload?.username,
    payload?.name,
    payload?.data?.user?.username,
    payload?.data?.user?.name,
    payload?.data?.username,
    payload?.data?.name,
    email,
  ];

  const best = candidates.find((item) => typeof item === 'string' && item.trim().length > 0);
  if (!best) return 'User';
  return best.trim();
}

function buildSession(input) {
  const displayName = pickDisplayName(input);
  const email = typeof input.email === 'string' ? input.email.trim() : '';

  return {
    displayName,
    email,
    updatedAt: new Date().toISOString(),
  };
}

function emitAuthChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_SESSION_EVENT));
  }
}

function setSessionCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = `${AUTH_SESSION_COOKIE_NAME}=1; Path=/; Max-Age=${AUTH_SESSION_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
}

function clearSessionCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = `${AUTH_SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function saveClientAuthSession(input) {
  if (typeof window === 'undefined') return null;

  const session = buildSession(input);
  window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
  setSessionCookie();
  emitAuthChanged();
  return session;
}

export function clearClientAuthSession() {
  if (typeof window === 'undefined') return;

  window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  clearSessionCookie();
  emitAuthChanged();
}

export function getClientAuthSession() {
  if (typeof window === 'undefined') return null;

  const raw = window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
  if (!raw) return null;

  const parsed = safeJsonParse(raw);
  if (!parsed || typeof parsed.displayName !== 'string') return null;
  return parsed;
}

export function getClientAuthEventName() {
  return AUTH_SESSION_EVENT;
}

export function getClientAuthCookieName() {
  return AUTH_SESSION_COOKIE_NAME;
}

