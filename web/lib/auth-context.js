'use client';

import { createContext, useCallback, useEffect, useState } from 'react';
import { AUTH_SESSION_COOKIE_NAME, AUTH_SESSION_COOKIE_MAX_AGE_SECONDS } from './auth-session-constants';

const AuthContext = createContext();

function setSessionMarkerCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = `${AUTH_SESSION_COOKIE_NAME}=1; Path=/; Max-Age=${AUTH_SESSION_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
}

function clearSessionMarkerCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = `${AUTH_SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function AuthProvider({ children }) {
  const [state, setState] = useState(() => {
    if (typeof window === 'undefined') {
      return {
        token: null,
        user: null,
        isLoading: true,
        isAuthenticated: false,
      };
    }

    try {
      const stored = sessionStorage.getItem('phasmida.auth.token');
      const storedUser = sessionStorage.getItem('phasmida.auth.user');

      if (stored && storedUser) {
        return {
          token: stored,
          user: JSON.parse(storedUser),
          isLoading: false,
          isAuthenticated: true,
        };
      }
    } catch (error) {
      console.error('Failed to restore auth session:', error);
    }

    // sessionStorage prazan ili neispravan – obriši zaostali cookie da proxy
    // ne redirecta /login → /portal u beskonačnoj petlji.
    clearSessionMarkerCookie();

    return {
      token: null,
      user: null,
      isLoading: false,
      isAuthenticated: false,
    };
  });

  // Keep middleware marker cookie aligned with auth state.
  useEffect(() => {
    if (state.isAuthenticated) {
      setSessionMarkerCookie();
    }
  }, [state.isAuthenticated]);

  const login = useCallback((token, user) => {
    try {
      sessionStorage.setItem('phasmida.auth.token', token);
      sessionStorage.setItem('phasmida.auth.user', JSON.stringify(user));
      setSessionMarkerCookie();

      setState({
        token,
        user,
        isLoading: false,
        isAuthenticated: true,
      });
    } catch (error) {
      console.error('Failed to save auth session:', error);
      throw error;
    }
  }, []);

  const logout = useCallback(() => {
    try {
      sessionStorage.removeItem('phasmida.auth.token');
      sessionStorage.removeItem('phasmida.auth.user');
      clearSessionMarkerCookie();

      setState({
        token: null,
        user: null,
        isLoading: false,
        isAuthenticated: false,
      });
    } catch (error) {
      console.error('Failed to clear auth session:', error);
      throw error;
    }
  }, []);

  const updateUser = useCallback((user) => {
    try {
      sessionStorage.setItem('phasmida.auth.user', JSON.stringify(user));

      setState((prev) => ({
        ...prev,
        user,
      }));
    } catch (error) {
      console.error('Failed to update user:', error);
      throw error;
    }
  }, []);

  const value = {
    ...state,
    login,
    logout,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthContext;
