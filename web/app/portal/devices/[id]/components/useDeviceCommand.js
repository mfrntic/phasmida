'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const ACK_POLL_INTERVAL_MS = 600;
const DEFAULT_ACK_TIMEOUT_MS = 12000;
const DEFAULT_TTL_MS = 30000;

function buildCmdId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Dispatches a device command and polls GET /devices/:id/commands/:cmdId until
 * the device acks it. Same flow as DeviceTimezonePanel, shared for config
 * commands (set-heater, set-accessory-port).
 *
 * send(params) resolves to { status: 'ok' | 'rejected' | 'error' | 'timeout' | 'failed', result, error }.
 */
export default function useDeviceCommand({ deviceId, authedFetch, coreApiBaseUrl, commandType, ackTimeoutMs = DEFAULT_ACK_TIMEOUT_MS, simulate = null }) {
  const [pending, setPending] = useState(false);
  const timerRef = useRef(null);
  const resolveRef = useRef(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    clearTimer();
    resolveRef.current = null;
  }, [clearTimer]);

  const canSend = Boolean(deviceId) && Boolean(coreApiBaseUrl) && typeof authedFetch === 'function';

  const send = useCallback(async (params) => {
    // Dev mock: pretend the device acked after a short delay.
    if (typeof simulate === 'function') {
      setPending(true);
      await new Promise((resolve) => { timerRef.current = setTimeout(resolve, 700); });
      setPending(false);
      return simulate(params);
    }
    if (!canSend) return { status: 'failed', error: { message: 'Device is not available.' } };

    clearTimer();
    setPending(true);
    const cmdId = buildCmdId(commandType);

    let response;
    let payload;
    try {
      response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/${commandType}`, {
        method: 'POST',
        body: JSON.stringify({ cmdId, issuedAt: Date.now(), ttlMs: DEFAULT_TTL_MS, type: commandType, params }),
      });
      payload = await response.json().catch(() => null);
    } catch (err) {
      setPending(false);
      return { status: 'failed', error: { message: err?.message || 'Failed to send command.' } };
    }

    if (!response.ok) {
      setPending(false);
      return {
        status: 'failed',
        error: {
          code: payload?.error?.code || null,
          message: payload?.error?.message || payload?.message || `Request failed (${response.status}).`,
        },
      };
    }

    const ackCmdId = payload?.cmdId || cmdId;
    const deadline = Date.now() + ackTimeoutMs;

    return new Promise((resolve) => {
      resolveRef.current = resolve;

      const finish = (outcome) => {
        clearTimer();
        setPending(false);
        if (resolveRef.current) {
          resolveRef.current(outcome);
          resolveRef.current = null;
        }
      };

      const tick = async () => {
        let entry = null;
        try {
          const res = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/${ackCmdId}`);
          entry = res.ok ? await res.json().catch(() => null) : null;
        } catch {
          entry = null;
        }

        const status = entry?.status;
        if (status && status !== 'sent') {
          const ok = status === 'ok' || status === 'success';
          finish({ status: ok ? 'ok' : (status === 'rejected' ? 'rejected' : 'error'), result: entry?.result ?? null, error: entry?.error ?? null });
          return;
        }
        if (Date.now() >= deadline) {
          finish({ status: 'timeout' });
          return;
        }
        timerRef.current = setTimeout(() => { void tick(); }, ACK_POLL_INTERVAL_MS);
      };

      timerRef.current = setTimeout(() => { void tick(); }, ACK_POLL_INTERVAL_MS);
    });
  }, [ackTimeoutMs, authedFetch, canSend, clearTimer, commandType, coreApiBaseUrl, deviceId, simulate]);

  return { send, pending, canSend };
}
