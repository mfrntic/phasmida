import { useEffect, useRef } from 'react';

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
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    // Check for proxy or direct connection
    const apiBase = process.env.NEXT_PUBLIC_API_URL || '';
    if (apiBase && apiBase.startsWith('http')) {
      const url = new URL(apiBase);
      return `${protocol}//${url.host}/ws/portal?token=${encodeURIComponent(token)}`;
    }
    return `${protocol}//${host}/ws/portal?token=${encodeURIComponent(token)}`;
  };

  const calculateBackoff = () => {
    const jitter = Math.random() * 100;
    const delay = Math.min(baseReconnectDelayMs * Math.pow(2, reconnectAttemptsRef.current), 30000);
    return delay + jitter;
  };

  const connect = () => {
    if (!enabled || !token) return;

    const wsUrl = getWsUrl();
    if (!wsUrl) return;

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
          onMessage?.(message);
        } catch (err) {
          console.warn('[PortalWS] Failed to parse message:', err);
        }
      };

      socketRef.current.onerror = (event) => {
        console.warn('[PortalWS] WebSocket error:', event);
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
      disconnect();
      return;
    }

    connect();

    return () => {
      // Don't fully disconnect on unmount; just cleanup timeouts
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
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
    isConnected: socketRef.current !== null && socketRef.current.readyState === WebSocket.OPEN,
    send: sendMessage,
    disconnect,
  };
}
