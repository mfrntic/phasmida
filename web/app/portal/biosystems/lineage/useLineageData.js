'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalWebSocket } from '@/lib/use-portal-websocket';
import { usePortalPolling } from '@/lib/use-portal-polling';
import {
  buildLineageForest,
  flattenForest,
  isIsoOnline,
  pickLatestIso,
  reduceLatestEntriesToMetrics,
} from './buildTree';

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function normalize(raw) {
  return {
    id: raw.id,
    label: raw.label || raw.name || 'Untitled',
    species: raw.species || null,
    biosystem_type: raw.biosystem_type || null,
    hero_image_url: raw.hero_image_url || null,
    parent_id: raw.parent_id ?? null,
    child_count: typeof raw.child_count === 'number' ? raw.child_count : 0,
    device_count: typeof raw.device_count === 'number' ? raw.device_count : 0,
    order_index: Number.isInteger(raw.order_index) && raw.order_index >= 0 ? raw.order_index : null,
    created_at: raw.created_at || null,
    updated_at: raw.updated_at || null,
    targets: Array.isArray(raw.targets) ? raw.targets : [],
  };
}

/**
 * Loads everything the lineage map needs: biosystems (with parent_id +
 * counts), device online status, and latest telemetry metrics — then merges
 * them into enriched nodes and a forest. Live-refreshes via WS + polling.
 */
export function useLineageData() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [nodes, setNodes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const inFlightRef = useRef(false);

  const loadData = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    try {
      const [bsResponse, devResponse] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/biosystem/`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
      ]);

      const bsPayload = await parseJsonSafe(bsResponse);
      const devPayload = await parseJsonSafe(devResponse);

      if (!bsResponse.ok) {
        setError(bsPayload?.error?.message || bsPayload?.message || 'Failed to load biosystems');
        return;
      }

      const biosystems = Array.isArray(bsPayload) ? bsPayload.map(normalize) : [];
      const allDevices = devResponse.ok && Array.isArray(devPayload) ? devPayload : [];

      // Online status + last activity per biosystem from device fleet.
      const onlineMap = {};
      const lastSeenMap = {};
      allDevices.forEach((d) => {
        if (!d.biosystem_id) return;
        if (isIsoOnline(d.last_seen_at)) onlineMap[d.biosystem_id] = true;
        if (d.last_seen_at) {
          lastSeenMap[d.biosystem_id] = pickLatestIso(lastSeenMap[d.biosystem_id], d.last_seen_at);
        }
      });

      // Latest telemetry metrics per biosystem (temp/humidity etc.).
      const devicesWithBiosystem = allDevices.filter((d) => d.biosystem_id);
      const metricsByBiosystem = {};
      await Promise.all(
        devicesWithBiosystem.map(async (d) => {
          try {
            const latestResponse = await authedFetch(
              `${coreApiBaseUrl}/devices/${d.id}/telemetry/latest?includeUnits=true`
            );
            if (!latestResponse.ok) return;
            const latestPayload = await parseJsonSafe(latestResponse);
            if (!Array.isArray(latestPayload)) return;
            if (!metricsByBiosystem[d.biosystem_id]) metricsByBiosystem[d.biosystem_id] = {};
            reduceLatestEntriesToMetrics(latestPayload, metricsByBiosystem[d.biosystem_id]);
          } catch {
            // best-effort: a single device failure must not break the map
          }
        })
      );

      const labelById = new Map(biosystems.map((b) => [String(b.id), b.label]));
      const enriched = biosystems.map((b) => ({
        ...b,
        _online: onlineMap[b.id] ?? false,
        _last_seen_at: lastSeenMap[b.id] || null,
        _activity_at: pickLatestIso(b.updated_at, lastSeenMap[b.id] || null),
        _parent_label: b.parent_id ? labelById.get(String(b.parent_id)) || null : null,
        _metrics: metricsByBiosystem[b.id] || {},
      }));

      setNodes(enriched);
      setError('');
    } catch {
      setError('Failed to load biosystems');
    } finally {
      inFlightRef.current = false;
    }
  }, [auth.user, authedFetch, coreApiBaseUrl]);

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => {
      setIsLoading(true);
      void loadData().finally(() => setIsLoading(false));
    });
  }, [auth.user, loadData]);

  const handleWsMessage = useCallback((message) => {
    if (!message || !message.type) return;
    if (['biosystem_updated', 'device_updated'].includes(message.type)) {
      void loadData();
    }
  }, [loadData]);

  usePortalWebSocket({
    enabled: !!auth.user && !!auth.token && nodes.length > 0,
    token: auth.token || '',
    onMessage: handleWsMessage,
    onConnect: () => setWsConnected(true),
    onDisconnect: () => setWsConnected(false),
    reconnectOnVisible: true,
    maxReconnectAttempts: 10,
  });

  usePortalPolling({
    enabled: !!auth.user && nodes.length > 0 && !wsConnected,
    intervalMs: 30000,
    label: 'portal-lineage',
    run: loadData,
    refreshOnVisible: true,
  });

  const forest = useMemo(() => buildLineageForest(nodes), [nodes]);
  const ordered = useMemo(() => flattenForest(forest), [forest]);

  const stats = useMemo(() => {
    const total = nodes.length;
    const online = nodes.filter((n) => n._online).length;
    const roots = nodes.filter((n) => !n.parent_id).length;
    const maxDepth = ordered.reduce((max, n) => Math.max(max, n.depth || 0), 0);
    return { total, online, roots, maxDepth };
  }, [nodes, ordered]);

  return {
    nodes,
    forest,
    ordered,
    stats,
    isLoading,
    error,
    reload: loadData,
  };
}
