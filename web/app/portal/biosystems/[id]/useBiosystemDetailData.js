'use client';

import { useCallback, useEffect, useState } from 'react';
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

export default function useBiosystemDetailData({ auth, authedFetch, coreApiBaseUrl, biosystemId }) {
  const [biosystem, setBiosystem] = useState(null);
  const [attachedDevices, setAttachedDevices] = useState([]);
  const [allDevices, setAllDevices] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [latestByDevice, setLatestByDevice] = useState({});
  const [lineageTree, setLineageTree] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [assignError, setAssignError] = useState('');
  const [isAssignMutating, setIsAssignMutating] = useState(false);

  const loadBiosystemAndDevices = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl || !biosystemId) return;

    setIsLoading(true);
    setError('');

    try {
      const encodedBiosystemId = encodeURIComponent(String(biosystemId));
      const [bsResponse, devResponse, alertsResponse, treeResponse] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
        authedFetch(`${coreApiBaseUrl}/biosystem/${encodedBiosystemId}/alerts?resolved=false&limit=200`),
        authedFetch(`${coreApiBaseUrl}/biosystem/tree`),
      ]);

      const bsPayload = await parseJsonSafe(bsResponse);
      const devPayload = await parseJsonSafe(devResponse);
      const alertsPayload = await parseJsonSafe(alertsResponse);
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

      if (alertsResponse.ok && Array.isArray(alertsPayload?.alerts)) {
        const attachedDeviceIds = new Set(
          nextAttachedDevices.map((device) => String(device?.id || '')).filter(Boolean)
        );

        const nextAlerts = alertsPayload.alerts
          .filter((alert) => attachedDeviceIds.has(String(alert?.deviceId || '')))
          .map((alert) => ({
            ...alert,
            id: alert?._id ?? alert?.id,
          }));

        setAlerts(nextAlerts);
      } else {
        setAlerts([]);
      }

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

    const matchesId = (a, b) => String(a || '') === String(b || '');

    switch (message.type) {
      case 'alert_dismissed': {
        const { alertId } = message.payload || {};
        if (!alertId) return;
        setAlerts((prev) => prev.filter((alert) => !matchesId(alert.id, alertId) && !matchesId(alert._id, alertId)));
        break;
      }
      case 'alert_resolved': {
        const { alertId, deviceId, type } = message.payload || {};
        setAlerts((prev) => prev.filter((alert) => {
          if (alertId && (matchesId(alert.id, alertId) || matchesId(alert._id, alertId))) {
            return false;
          }

          if (type === 'device-offline' && deviceId) {
            if (String(alert.type || '') === 'device-offline' && matchesId(alert.deviceId, deviceId)) {
              return false;
            }
          }

          return true;
        }));
        break;
      }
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

        const maybePartialUpdate =
          Object.prototype.hasOwnProperty.call(patch, 'last_seen_at') ||
          Object.prototype.hasOwnProperty.call(patch, 'online') ||
          Object.keys(patch).length === 0;

        if (maybePartialUpdate) {
          setAllDevices((prev) => prev.map((entry) => (
            String(entry?.id || '') === String(deviceId || '')
              ? { ...entry, ...patch, id: entry.id }
              : entry
          )));

          setAttachedDevices((prev) => prev.map((entry) => (
            String(entry?.id || '') === String(deviceId || '')
              ? { ...entry, ...patch, id: entry.id }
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
    alerts,
    setAlerts,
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
