import { useEffect, useRef } from 'react';
import { getCoreApiBaseUrl } from './core-auth-api';

/**
 * Portal WebSocket Hook
 * Real-time updates for portal pages (alerts, telemetry, care log, etc.)
 *
 * @param {object} params
 * @param {boolean} params.enabled - Only connect when true
 * @param {string} params.token - JWT auth token (required if enabled)
 * @param {(message) => void} params.onMessage - Callback when message received
 * @param {() => void} [params.onConnect] - Callback when connected
 * @param {() => void} [params.onDisconnect] - Callback when disconnected
 * @param {boolean} [params.reconnectOnVisible=true] - Reconnect when tab becomes visible
 * @param {number} [params.maxReconnectAttempts=10] - Max reconnect attempts before giving up
 * @param {number} [params.baseReconnectDelayMs=1000] - Initial reconnect delay (exponential backoff)
 */
export function usePortalWebSocket({
  enabled,
  token,
  onMessage,
  onConnect,
  onDisconnect,
  reconnectOnVisible = true,
  maxReconnectAttempts = 10,
  baseReconnectDelayMs = 1000,
}) {
  const socketRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef(null);
  const isManualCloseRef = useRef(false);

  const getWsUrl = () => {
    if (typeof window === 'undefined') return null;
    const pageProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    // Use the same base URL source as other portal API calls.
    const apiBase = getCoreApiBaseUrl();
    if (apiBase && apiBase.startsWith('http')) {
      const url = new URL(apiBase);
      const protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${protocol}//${url.host}/ws/portal?token=${encodeURIComponent(token)}`;
    }
    return `${pageProtocol}//${host}/ws/portal?token=${encodeURIComponent(token)}`;
  };

  const calculateBackoff = () => {
    const jitter = Math.random() * 100;
    const delay = Math.min(baseReconnectDelayMs * Math.pow(2, reconnectAttemptsRef.current), 30000);
    return delay + jitter;
  };

  const connect = () => {
    if (!enabled || !token) {
      console.log('[PortalWS] Skip connect (disabled or missing token)', { enabled, hasToken: Boolean(token) });
      return;
    }

    const wsUrl = getWsUrl();
    if (!wsUrl) {
      console.log('[PortalWS] Skip connect (wsUrl unavailable)');
      return;
    }

    const safeUrl = wsUrl.split('?')[0];
    console.log('[PortalWS] Connecting...', { url: safeUrl });

    try {
      socketRef.current = new WebSocket(wsUrl);
      isManualCloseRef.current = false;

      socketRef.current.onopen = () => {
        reconnectAttemptsRef.current = 0;
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
        console.log('[PortalWS] Connected');
        onConnect?.();
      };

      socketRef.current.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          // console.log('[PortalWS] Message received', {
          //   type: message?.type || null,
          //   hasPayload: Boolean(message?.payload)
          // });
          onMessage?.(message);
        } catch (err) {
          console.warn('[PortalWS] Failed to parse message:', err);
        }
      };

      socketRef.current.onerror = (event) => {
        const readyState = socketRef.current ? socketRef.current.readyState : null;
        console.warn('[PortalWS] WebSocket error:', { event, readyState, url: safeUrl });
      };

      socketRef.current.onclose = (event) => {
        socketRef.current = null;
        console.log('[PortalWS] Disconnected:', { code: event.code, reason: event.reason });
        onDisconnect?.();

        // Attempt reconnect unless manually closed or max attempts reached
        if (!isManualCloseRef.current && reconnectAttemptsRef.current < maxReconnectAttempts) {
          reconnectAttemptsRef.current += 1;
          const delay = calculateBackoff();
          console.log(`[PortalWS] Reconnecting in ${Math.round(delay)}ms (attempt ${reconnectAttemptsRef.current}/${maxReconnectAttempts})`);
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, delay);
        } else if (reconnectAttemptsRef.current >= maxReconnectAttempts) {
          console.warn('[PortalWS] Max reconnection attempts reached');
        }
      };
    } catch (err) {
      console.error('[PortalWS] Failed to create WebSocket:', err);
      onDisconnect?.();
    }
  };

  const disconnect = () => {
    console.log('[PortalWS] Manual disconnect');
    isManualCloseRef.current = true;
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
  };

  const sendMessage = (data) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      try {
        socketRef.current.send(JSON.stringify(data));
      } catch (err) {
        console.warn('[PortalWS] Failed to send message:', err);
      }
    }
  };

  useEffect(() => {
    if (!enabled) {
      console.log('[PortalWS] Disabled, disconnecting');
      disconnect();
      return;
    }

    connect();

    return () => {
      console.log('[PortalWS] Cleanup, disconnecting');
      disconnect();
    };
  }, [enabled, token]);

  // Reconnect on tab visibility
  useEffect(() => {
    if (!enabled || !reconnectOnVisible) return;

    const handleVisibilityChange = () => {
      if (!document.hidden && socketRef.current === null && !isManualCloseRef.current) {
        console.log('[PortalWS] Tab became visible, attempting reconnect');
        connect();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, reconnectOnVisible]);

  return {
    send: sendMessage,
    disconnect,
  };
}
