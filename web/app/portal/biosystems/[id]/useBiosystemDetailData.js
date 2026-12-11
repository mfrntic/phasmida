'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePortalWebSocket } from '@/lib/use-portal-websocket';
import { usePortalPolling } from '@/lib/use-portal-polling';
import { mergeProbeReadings } from '../../utils/telemetry';

function extractErrorMessage(payload, fallback) {
  if (!payload) return fallback;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallback;
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function resolveEntityId(entity) {
  return entity?.id ?? entity?._id ?? null;
}

// Apply a partial device patch from a device_updated event. Capabilities are merged
// one level deep so e.g. { capabilities: { lighting: { brightnessMultiplier } } }
// keeps the rest of the lighting capability and the other capabilities intact.
function mergeDevicePatch(entry, patch) {
  const next = { ...entry, ...patch, id: entry.id };
  if (patch.capabilities && typeof patch.capabilities === 'object') {
    const capabilities = { ...(entry.capabilities || {}) };
    for (const [key, value] of Object.entries(patch.capabilities)) {
      capabilities[key] = value && typeof value === 'object' && !Array.isArray(value)
        ? { ...(capabilities[key] || {}), ...value }
        : value;
    }
    next.capabilities = capabilities;
  }
  return next;
}

export default function useBiosystemDetailData({ auth, authedFetch, coreApiBaseUrl, biosystemId }) {
  const [biosystem, setBiosystem] = useState(null);
  const [attachedDevices, setAttachedDevices] = useState([]);
  const [allDevices, setAllDevices] = useState([]);
  const [latestByDevice, setLatestByDevice] = useState({});
  const [lineageTree, setLineageTree] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [assignError, setAssignError] = useState('');
  const [isAssignMutating, setIsAssignMutating] = useState(false);

  const hasLoadedRef = useRef(false);

  const loadBiosystemAndDevices = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl || !biosystemId) return;

    // Only the first load replaces the page with a spinner. Background reloads
    // (live updates) refresh data in place so open panels keep their state.
    if (!hasLoadedRef.current) setIsLoading(true);
    setError('');

    try {
      const [bsResponse, devResponse, treeResponse] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
        authedFetch(`${coreApiBaseUrl}/biosystem/tree`),
      ]);

      const bsPayload = await parseJsonSafe(bsResponse);
      const devPayload = await parseJsonSafe(devResponse);
      const treePayload = await parseJsonSafe(treeResponse);

      if (!bsResponse.ok) {
        setBiosystem(null);
        setError(extractErrorMessage(bsPayload, 'Failed to load biosystem'));
        return;
      }

      setBiosystem(bsPayload ? { ...bsPayload, id: resolveEntityId(bsPayload) } : null);
      setLineageTree(treeResponse.ok && Array.isArray(treePayload) ? treePayload : []);

      const nextAllDevices = devResponse.ok && Array.isArray(devPayload)
        ? devPayload.map((device) => ({ ...device, id: resolveEntityId(device) }))
        : [];

      setAllDevices(nextAllDevices);

      const nextAttachedDevices = nextAllDevices.filter(
        (device) => String(device?.biosystem_id || '') === String(biosystemId || '')
      );
      setAttachedDevices(nextAttachedDevices);
      hasLoadedRef.current = true;

      // Show the page now; latest-per-probe lookups are slow on large telemetry
      // histories, so readings fill in when they arrive.
      setIsLoading(false);

      const latestEntries = await Promise.all(
        nextAttachedDevices.map(async (device) => {
          const deviceId = String(device?.id || '');
          if (!deviceId) return null;

          try {
            const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/telemetry/latest`);
            const payload = await parseJsonSafe(response);
            return [deviceId, response.ok && Array.isArray(payload) ? payload : []];
          } catch {
            return [deviceId, []];
          }
        })
      );

      setLatestByDevice(Object.fromEntries(latestEntries.filter(Boolean)));
    } catch {
      setError('Failed to load biosystem');
    } finally {
      setIsLoading(false);
    }
  }, [auth.user, authedFetch, biosystemId, coreApiBaseUrl]);

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => {
      void loadBiosystemAndDevices();
    });
  }, [auth.user, loadBiosystemAndDevices]);

  const handleWsMessage = useCallback((message) => {
    if (!message || !message.type) return;

    switch (message.type) {
      case 'telemetry_update': {
        const { deviceId, readings, reading } = message.payload || {};
        const incoming = Array.isArray(readings)
          ? readings
          : (reading && typeof reading === 'object' ? [reading] : []);

        if (!deviceId || incoming.length === 0) return;

        const isAttached = attachedDevices.some((device) => String(device?.id || '') === String(deviceId || ''));
        if (!isAttached) return;

        setLatestByDevice((prev) => ({
          ...prev,
          [deviceId]: mergeProbeReadings(prev[deviceId], incoming),
        }));
        break;
      }
      case 'device_updated': {
        const { deviceId, device } = message.payload || {};
        if (!deviceId) return;

        const patch = device && typeof device === 'object' ? device : {};

        // Patches that only touch connection state or capabilities are applied in
        // place; anything else (e.g. biosystem reassignment) needs a reload.
        const IN_PLACE_KEYS = new Set(['id', 'last_seen_at', 'online', 'capabilities', 'heater', 'accessoryPort', 'hardware_type']);
        const isInPlaceUpdate = Object.keys(patch).every((key) => IN_PLACE_KEYS.has(key));

        if (isInPlaceUpdate) {
          setAllDevices((prev) => prev.map((entry) => (
            String(entry?.id || '') === String(deviceId || '')
              ? mergeDevicePatch(entry, patch)
              : entry
          )));

          setAttachedDevices((prev) => prev.map((entry) => (
            String(entry?.id || '') === String(deviceId || '')
              ? mergeDevicePatch(entry, patch)
              : entry
          )));
          break;
        }

        void loadBiosystemAndDevices();
        break;
      }
      case 'biosystem_updated': {
        const { biosystemId: updatedBiosystemId, biosystem: updatedBiosystem } = message.payload || {};
        if (updatedBiosystemId && updatedBiosystemId !== biosystemId) return;

        if (updatedBiosystem && typeof updatedBiosystem === 'object') {
          setBiosystem((prev) => ({
            ...prev,
            ...updatedBiosystem,
            id: resolveEntityId(updatedBiosystem) || prev?.id || null,
          }));
          break;
        }

        void loadBiosystemAndDevices();
        break;
      }
      default:
        break;
    }
  }, [attachedDevices, biosystemId, loadBiosystemAndDevices]);

  usePortalWebSocket({
    enabled: !!auth.user && !!auth.token && !!biosystem,
    token: auth.token || '',
    onMessage: handleWsMessage,
    onConnect: () => {
      setWsConnected(true);
    },
    onDisconnect: () => {
      setWsConnected(false);
    },
    reconnectOnVisible: true,
    maxReconnectAttempts: 10,
  });

  usePortalPolling({
    enabled: !!auth.user && !!biosystem && !wsConnected,
    intervalMs: 30000,
    label: 'portal-biosystem-detail',
    run: useCallback(async () => {
      try {
        await loadBiosystemAndDevices();
      } finally {
        // no-op
      }
    }, [loadBiosystemAndDevices]),
    refreshOnVisible: true,
  });

  const assignDeviceToBiosystem = useCallback(async (deviceId) => {
    if (!auth.user || !coreApiBaseUrl || !biosystemId || !deviceId) return false;

    setIsAssignMutating(true);
    setAssignError('');
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}/devices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: deviceId }),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setAssignError(extractErrorMessage(payload, 'Failed to assign device to biosystem'));
        return false;
      }

      await loadBiosystemAndDevices();
      return true;
    } catch {
      setAssignError('Failed to assign device to biosystem');
      return false;
    } finally {
      setIsAssignMutating(false);
    }
  }, [auth.user, authedFetch, biosystemId, coreApiBaseUrl, loadBiosystemAndDevices]);

  const unassignDeviceFromBiosystem = useCallback(async (deviceId) => {
    if (!auth.user || !coreApiBaseUrl || !biosystemId || !deviceId) return false;

    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}/devices/${deviceId}`, {
        method: 'DELETE',
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to unassign device from biosystem'));
        return false;
      }

      await loadBiosystemAndDevices();
      return true;
    } catch {
      setError('Failed to unassign device from biosystem');
      return false;
    }
  }, [auth.user, authedFetch, biosystemId, coreApiBaseUrl, loadBiosystemAndDevices]);

  return {
    biosystem,
    setBiosystem,
    attachedDevices,
    allDevices,
    latestByDevice,
    lineageTree,
    wsConnected,
    isLoading,
    error,
    setError,
    loadBiosystemAndDevices,
    assignDeviceToBiosystem,
    unassignDeviceFromBiosystem,
    assignError,
    clearAssignError: () => setAssignError(''),
    isAssignMutating,
  };
}
