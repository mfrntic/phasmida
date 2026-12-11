'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FiGitBranch, FiGrid, FiList, FiMove, FiSearch } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalWebSocket } from '@/lib/use-portal-websocket';
import styles from '../portal.module.css';
import Spinner from '../components/Spinner';
import PrimaryActionButton from '../components/PrimaryActionButton';
import { FILTERS } from './constants';
import { isDeviceOnline, isOnline } from './utils';
import BiosystemTile from './BiosystemTile';
import BiosystemTable from './BiosystemTable';
import { usePortalPolling } from '@/lib/use-portal-polling';
import { useBiosystemGridDensity } from '@/lib/use-biosystem-grid-density';

function extractErrorMessage(payload, fallbackMessage) {
  if (!payload) return fallbackMessage;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallbackMessage;
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function normalizeBiosystem(raw) {
  const biosystemId = raw?.id ?? raw?._id ?? null;
  const orderIndex = Number.isInteger(raw.order_index) && raw.order_index >= 0
    ? raw.order_index
    : null;

  return {
    ...raw,
    id: biosystemId,
    label: raw.label || raw.name || 'Untitled',
    targets: Array.isArray(raw.targets) ? raw.targets : [],
    device_count: typeof raw.device_count === 'number' ? raw.device_count : 0,
    order_index: orderIndex,
  };
}

function pickLatestIso(a, b) {
  if (!a) return b || null;
  if (!b) return a || null;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  return ta >= tb ? a : b;
}

function createdAtMs(value) {
  const ts = value ? new Date(value).getTime() : Number.NaN;
  return Number.isFinite(ts) ? ts : 0;
}

function compareBiosystemOrder(a, b) {
  const ai = Number.isInteger(a.order_index) && a.order_index >= 0 ? a.order_index : null;
  const bi = Number.isInteger(b.order_index) && b.order_index >= 0 ? b.order_index : null;

  if (ai != null && bi != null) {
    if (ai !== bi) return ai - bi;
    return createdAtMs(a.created_at) - createdAtMs(b.created_at);
  }
  if (ai != null) return -1;
  if (bi != null) return 1;
  return createdAtMs(a.created_at) - createdAtMs(b.created_at);
}

function moveById(list, sourceId, targetId) {
  const sourceIndex = list.findIndex((item) => item.id === sourceId);
  const targetIndex = list.findIndex((item) => item.id === targetId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return null;

  const next = [...list];
  const [moved] = next.splice(sourceIndex, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

function withSequentialOrder(list) {
  return list.map((item, index) => ({
    ...item,
    order_index: index,
  }));
}

function buildLineageTree(items) {
  const byId = new Map();
  const roots = [];

  items.forEach((item) => {
    byId.set(String(item.id), { ...item, children: [] });
  });

  byId.forEach((node) => {
    if (!node.parent_id) {
      roots.push(node);
      return;
    }

    const parent = byId.get(String(node.parent_id));
    if (!parent) {
      roots.push(node);
      return;
    }
    parent.children.push(node);
  });

  const sortTree = (nodes) => {
    nodes.sort(compareBiosystemOrder);
    nodes.forEach((node) => sortTree(node.children));
  };
  sortTree(roots);

  return roots;
}

function buildFilteredLineageTree(items, predicate) {
  const byId = new Map();
  const roots = [];

  items.forEach((item) => {
    byId.set(String(item.id), { ...item, children: [] });
  });

  byId.forEach((node) => {
    if (!node.parent_id) {
      roots.push(node);
      return;
    }

    const parent = byId.get(String(node.parent_id));
    if (!parent) {
      roots.push(node);
      return;
    }
    parent.children.push(node);
  });

  const sortTree = (nodes) => {
    nodes.sort(compareBiosystemOrder);
    nodes.forEach((node) => sortTree(node.children));
  };
  sortTree(roots);

  const pruneTree = (node) => {
    const keptChildren = node.children.map(pruneTree).filter(Boolean);
    const selfMatches = predicate(node);

    if (!selfMatches && keptChildren.length === 0) return null;

    return {
      ...node,
      children: keptChildren,
    };
  };

  return roots.map(pruneTree).filter(Boolean);
}

// A probe counts only while it reports: the API's is_active flag (server
// received_at) wins; fall back to our own 5-minute window on last_seen_at.
// Latest numeric value per metric from probes that are reporting right now.
function extractLiveValues(latestEntries) {
  const values = {};
  latestEntries.forEach((entry) => {
    const reporting = isProbeReporting({ ...entry, last_seen_at: entry?.received_at || entry?.timestamp || entry?.last_seen_at });
    if (!reporting || !entry?.measurements || typeof entry.measurements !== 'object') return;
    Object.entries(entry.measurements).forEach(([metric, raw]) => {
      const key = metric.toLowerCase();
      const value = typeof raw === 'number' ? raw : (typeof raw?.value === 'number' ? raw.value : null);
      if (value != null && values[key] === undefined) values[key] = value;
    });
  });
  return values;
}

function isProbeReporting(entry) {
  if (typeof entry?.is_active === 'boolean') {
    return entry.is_active && isOnline(entry?.last_seen_at);
  }
  return isOnline(entry?.last_seen_at);
}

export default function BiosystemsPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const router = useRouter();

  const [view, setView] = useState('grid');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [biosystems, setBiosystems] = useState([]);
  const [devices, setDevices] = useState([]);
  const [probesByBiosystem, setProbesByBiosystem] = useState({});
  // Live readings load after the list is shown, so they never block it.
  const [liveByBiosystem, setLiveByBiosystem] = useState({});
  const [isLiveLoaded, setIsLiveLoaded] = useState(false);
  const [availableSensorTypesByBiosystem, setAvailableSensorTypesByBiosystem] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const inFlightRef = useRef(false);
  const reorderInFlightRef = useRef(false);
  const { gridDensity, setGridDensity } = useBiosystemGridDensity();

  const saveOrder = useCallback(async (nextItems, previousItems) => {
    if (!coreApiBaseUrl) return;

    const previousOrderMap = new Map(
      previousItems.map((item) => [item.id, Number.isInteger(item.order_index) ? item.order_index : null])
    );

    const changedItems = nextItems.filter((item) => {
      const before = previousOrderMap.get(item.id) ?? null;
      return before !== item.order_index;
    });

    if (changedItems.length === 0) return;

    setIsSavingOrder(true);
    reorderInFlightRef.current = true;

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/biosystem/reorder`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: changedItems.map((item) => ({
            id: item.id,
            order_index: item.order_index,
          })),
        }),
      });

      if (!response.ok) {
        const payload = await parseJsonSafe(response);
        throw new Error(extractErrorMessage(payload, 'Failed to save biosystem order'));
      }

      setError('');
    } catch (saveError) {
      setBiosystems(previousItems);
      setError(saveError instanceof Error ? saveError.message : 'Failed to save biosystem order');
    } finally {
      setIsSavingOrder(false);
      reorderInFlightRef.current = false;
    }
  }, [authedFetch, coreApiBaseUrl]);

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
        setError(extractErrorMessage(bsPayload, 'Failed to load biosystems'));
        return;
      }

      const allDevices = devResponse.ok && Array.isArray(devPayload) ? devPayload : [];
      const normalizedBiosystems = Array.isArray(bsPayload)
        ? bsPayload.map(normalizeBiosystem).sort(compareBiosystemOrder)
        : [];
      const labelById = new Map(normalizedBiosystems.map((item) => [String(item.id), item.label || item.name || 'Untitled']));
      const enrichedBiosystems = normalizedBiosystems.map((item) => ({
        ...item,
        _parent_label: item.parent_id ? (labelById.get(String(item.parent_id)) || null) : null,
        _child_count: typeof item.child_count === 'number' ? item.child_count : 0,
      }));
      setBiosystems(enrichedBiosystems);
      setDevices(allDevices);
      // Show the list now; per-device probe lookups below are slow on large
      // telemetry histories and only add probe chips, so they load in the background.
      setIsLoading(false);

      // Fetch probes for every live (non-revoked) device that belongs to a biosystem
      const devicesWithBiosystem = allDevices.filter((d) => d.biosystem_id && d.status !== 'revoked');
      const probeEntries = await Promise.all(
        devicesWithBiosystem.map(async (d) => {
          try {
            const [probesResponse, latestResponse] = await Promise.all([
              authedFetch(`${coreApiBaseUrl}/devices/${d.id}/telemetry/probes`),
              authedFetch(`${coreApiBaseUrl}/devices/${d.id}/telemetry/latest`),
            ]);
            const probesPayload = await parseJsonSafe(probesResponse);
            const latestPayload = await parseJsonSafe(latestResponse);

            const latestSensorTypes = latestResponse.ok && Array.isArray(latestPayload)
              ? [...new Set(latestPayload.map((entry) => entry?.sensorType).filter(Boolean))]
              : [];

            const sensorByProbe = {};
            if (latestResponse.ok && Array.isArray(latestPayload)) {
              latestPayload.forEach((entry) => {
                const key = entry?.probe ?? '__legacy';
                if (!sensorByProbe[key] && entry?.sensorType) sensorByProbe[key] = entry.sensorType;
              });
            }

            const latestProbeEntries = latestResponse.ok && Array.isArray(latestPayload)
              ? latestPayload
                .filter((entry) => entry?.probe)
                .map((entry) => ({
                  probe: entry.probe,
                  sensorType: entry.sensorType || null,
                  last_seen_at: entry.received_at || entry.timestamp || entry.last_seen_at || null,
                  is_active: entry.is_active,
                  deviceLabel: d.label,
                  deviceId: d.id,
                  deviceMac: d.mac_address,
                }))
              : [];

            const enriched = probesResponse.ok && Array.isArray(probesPayload)
              ? probesPayload.map((probe) => ({
                  ...probe,
                  sensorType: probe.sensorType || sensorByProbe[probe.probe ?? '__legacy'] || null,
                  deviceLabel: d.label,
                  deviceId: d.id,
                  deviceMac: d.mac_address,
                }))
              : [];

            // Merge by probe name so we keep canonical /probes data, but don't lose probe names
            // that exist only in telemetry/latest for this device.
            const mergedByProbe = new Map();
            [...enriched, ...latestProbeEntries].forEach((entry) => {
              const key = entry?.probe || `__legacy_${entry?.deviceId || d.id}`;
              if (!mergedByProbe.has(key)) {
                mergedByProbe.set(key, entry);
                return;
              }
              const existing = mergedByProbe.get(key);
              mergedByProbe.set(key, {
                ...existing,
                ...entry,
                sensorType: existing?.sensorType || entry?.sensorType || null,
                probe: existing?.probe || entry?.probe || null,
                // Inactive if either source says so (server clock decides).
                is_active: existing?.is_active === false || entry?.is_active === false
                  ? false
                  : (existing?.is_active ?? entry?.is_active),
              });
            });

            // Only probes that reported recently are shown; unplugged sensors
            // stay in telemetry history but not on the list.
            return {
              biosystem_id: d.biosystem_id,
              probes: [...mergedByProbe.values()].filter(isProbeReporting),
              sensorTypes: latestSensorTypes,
              live: latestResponse.ok && Array.isArray(latestPayload) ? extractLiveValues(latestPayload) : {},
            };
          } catch {
            return { biosystem_id: d.biosystem_id, probes: [], sensorTypes: [], live: {} };
          }
        })
      );
      const pbsMap = {};
      const sensorTypesMap = {};
      const liveMap = {};
      probeEntries.forEach(({ biosystem_id, probes, sensorTypes, live }) => {
        liveMap[biosystem_id] = { ...(live || {}), ...(liveMap[biosystem_id] || {}) };
        if (!pbsMap[biosystem_id]) pbsMap[biosystem_id] = [];
        pbsMap[biosystem_id].push(...probes);

        if (!sensorTypesMap[biosystem_id]) sensorTypesMap[biosystem_id] = new Set();
        sensorTypes.forEach((type) => {
          sensorTypesMap[biosystem_id].add(type);
        });
      });
      setProbesByBiosystem(pbsMap);
      setLiveByBiosystem(liveMap);
      setIsLiveLoaded(true);
      setAvailableSensorTypesByBiosystem(
        Object.fromEntries(
          Object.entries(sensorTypesMap).map(([biosystemId, set]) => [biosystemId, [...set]])
        )
      );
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

  // WebSocket for real-time updates
  const handleWsMessage = useCallback((message) => {
    if (!message || !message.type) return;
    if (reorderInFlightRef.current) return;
    // For biosystems page, refresh if biosystem/device changed
    if (['biosystem_updated', 'device_updated'].includes(message.type)) {
      void loadData();
    }
  }, [loadData]);

  usePortalWebSocket({
    enabled: !!auth.user && !!auth.token && biosystems.length > 0,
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

  // Fallback polling (disabled if WS is connected)
  usePortalPolling({
    enabled: !!auth.user && biosystems.length > 0 && !wsConnected,
    intervalMs: 30000,
    label: 'portal-biosystems',
    run: useCallback(async () => {
      try {
        if (reorderInFlightRef.current) return;
        await loadData();
      } finally {
        // no-op
      }
    }, [loadData]),
    refreshOnVisible: true,
  });

  const biosystemsWithStatus = useMemo(() => {
    const onlineMap = {};
    const lastSeenMap = {};
    const deviceCountMap = {};
    const devicesOnlineMap = {};
    devices.forEach((d) => {
      if (!d.biosystem_id) return;
      if (d.status !== 'revoked') {
        deviceCountMap[d.biosystem_id] = (deviceCountMap[d.biosystem_id] || 0) + 1;
        if (isDeviceOnline(d)) {
          devicesOnlineMap[d.biosystem_id] = (devicesOnlineMap[d.biosystem_id] || 0) + 1;
        }
      }
      if (isDeviceOnline(d)) onlineMap[d.biosystem_id] = true;
      if (d.last_seen_at) {
        lastSeenMap[d.biosystem_id] = pickLatestIso(lastSeenMap[d.biosystem_id], d.last_seen_at);
      }
    });
    return biosystems.map((bs) => ({
      ...bs,
      device_count: deviceCountMap[bs.id] ?? bs.device_count ?? 0,
      _devices_online: devicesOnlineMap[bs.id] ?? 0,
      _online: onlineMap[bs.id] ?? false,
      _last_seen_at: lastSeenMap[bs.id] || null,
      _activity_at: pickLatestIso(bs.updated_at, lastSeenMap[bs.id] || null),
      _probes: probesByBiosystem[bs.id] || [],
      _live: liveByBiosystem[bs.id] || {},
      _liveLoaded: isLiveLoaded,
      _available_probe_types: availableSensorTypesByBiosystem[bs.id] || [],
    }));
  }, [biosystems, devices, probesByBiosystem, availableSensorTypesByBiosystem, liveByBiosystem, isLiveLoaded]);

  const matchesFilter = useCallback((bs) => {
      const online = bs._online;
      if (filter === 'online' && !online) return false;
      if (filter === 'offline' && online) return false;
      if (query) {
        const q = query.toLowerCase();
        if (!bs.label.toLowerCase().includes(q) && !(bs.species || '').toLowerCase().includes(q)) return false;
      }
      return true;
  }, [filter, query]);

  const filtered = useMemo(() => {
    return biosystemsWithStatus.filter(matchesFilter);
  }, [biosystemsWithStatus, matchesFilter]);

  const rootBiosystems = useMemo(() => {
    return biosystems.filter((bs) => !bs.parent_id).sort(compareBiosystemOrder);
  }, [biosystems]);

  const gridTree = useMemo(() => {
    return buildFilteredLineageTree(biosystemsWithStatus, matchesFilter);
  }, [biosystemsWithStatus, matchesFilter]);

  const lineageTree = useMemo(() => buildLineageTree(filtered), [filtered]);

  const onlineCount = biosystemsWithStatus.filter((bs) => bs._online).length;
  const hasLineageRelations = biosystemsWithStatus.some((bs) => !!bs.parent_id);
  const canReorder = view === 'grid' && filter === 'all' && !query.trim();

  const handleDragStart = useCallback((biosystemId) => (event) => {
    if (!canReorder || isSavingOrder) return;
    setDraggingId(biosystemId);
    setDragOverId(null);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', biosystemId);
  }, [canReorder, isSavingOrder]);

  const handleDragOver = useCallback((biosystemId) => (event) => {
    if (!canReorder || isSavingOrder) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (biosystemId !== draggingId) setDragOverId(biosystemId);
  }, [canReorder, draggingId, isSavingOrder]);

  const resetDragState = useCallback(() => {
    setDraggingId(null);
    setDragOverId(null);
  }, []);

  const handleDrop = useCallback((targetId) => async (event) => {
    if (!canReorder || isSavingOrder) return;
    event.preventDefault();

    const sourceId = draggingId || event.dataTransfer.getData('text/plain');
    if (!sourceId || sourceId === targetId) {
      resetDragState();
      return;
    }

    const previousItems = rootBiosystems;
    const moved = moveById(previousItems, sourceId, targetId);
    if (!moved) {
      resetDragState();
      return;
    }

    const nextItems = withSequentialOrder(moved);
    setBiosystems((current) => {
      const nextOrderById = new Map(nextItems.map((item) => [item.id, item.order_index]));
      return current.map((item) => (
        nextOrderById.has(item.id)
          ? { ...item, order_index: nextOrderById.get(item.id) }
          : item
      ));
    });
    resetDragState();
    await saveOrder(nextItems, previousItems);
  }, [canReorder, draggingId, isSavingOrder, resetDragState, rootBiosystems, saveOrder]);

  const biosystemTilesClassName = [
    styles.biosystemTiles,
    gridDensity === '1' ? styles.biosystemTilesSingleColumn : styles.biosystemTilesTwoColumn,
  ].join(' ');

  if (auth.isLoading) {
    return <Spinner />;
  }

  return (
    <div className={styles.devicesPage}>
      <header className={styles.devicesHero}>
        <div>
          <p className={styles.dashEyebrow}>Smart Cloud · Biosystems</p>
          <h2 className={styles.dashTitle}>My Biosystems</h2>
          <p className={styles.dashSub}>
            {biosystems.length} systems · {onlineCount} online. Tap a tile to open the live view. Sensors can be attached later.
          </p>
        </div>
        <PrimaryActionButton onClick={() => router.push('/portal/biosystems/new')}>New Biosystem</PrimaryActionButton>
      </header>

      <div className={styles.devicesToolbar}>
        <div className={styles.searchWrap}>
          <FiSearch aria-hidden="true" className={styles.searchIcon} />
          <input
            type="search"
            placeholder="Search by name or species…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={styles.searchInput}
            aria-label="Search biosystems"
          />
        </div>

        <div className={styles.filterChips} role="tablist" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`${styles.filterChip} ${filter === f.key ? styles.filterChipActive : ''}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className={styles.toolbarTrailingControls}>
          {view === 'grid' ? (
            <div className={styles.viewToggle} role="group" aria-label="Grid density">
              <button
                type="button"
                aria-pressed={gridDensity === '1'}
                className={`${styles.viewToggleButton} ${styles.viewToggleButtonText} ${gridDensity === '1' ? styles.viewToggleActive : ''}`}
                onClick={() => setGridDensity('1')}
                title="One biosystem per row"
              >
                1-up
              </button>
              <button
                type="button"
                aria-pressed={gridDensity === '2'}
                className={`${styles.viewToggleButton} ${styles.viewToggleButtonText} ${gridDensity === '2' ? styles.viewToggleActive : ''}`}
                onClick={() => setGridDensity('2')}
                title="Two biosystems per row"
              >
                2-up
              </button>
            </div>
          ) : null}

          <div className={styles.viewToggle} role="group" aria-label="View mode">
            <button
              type="button"
              aria-pressed={view === 'grid'}
              className={`${styles.viewToggleButton} ${view === 'grid' ? styles.viewToggleActive : ''}`}
              onClick={() => setView('grid')}
              title="Grid view"
            >
              <FiGrid aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={view === 'table'}
              className={`${styles.viewToggleButton} ${view === 'table' ? styles.viewToggleActive : ''}`}
              onClick={() => setView('table')}
              title="Table view"
            >
              <FiList aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={view === 'lineage'}
              className={`${styles.viewToggleButton} ${view === 'lineage' ? styles.viewToggleActive : ''}`}
              onClick={() => setView('lineage')}
              title="Lineage view"
            >
              <FiGitBranch aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {canReorder ? (
        <p className={styles.biosystemOrderHint}>
          {isSavingOrder ? 'Saving order…' : 'Drag and drop biosystem cards to set dashboard order.'}
        </p>
      ) : null}

      {!canReorder ? (
        <p className={styles.biosystemOrderHintMuted}>
          {hasLineageRelations
            ? 'Drag and drop reorders only root biosystems. Use derive/parent controls for lineage placement.'
            : 'Clear filters and search to reorder biosystems.'}
        </p>
      ) : null}

      {error ? <p className={styles.message}>{error}</p> : null}

      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}><Spinner /> Loading biosystems...</div>
      ) : ((view === 'grid' && gridTree.length === 0) || (view !== 'grid' && filtered.length === 0)) ? (
        <p className={styles.message}>No biosystems match your filters.</p>
      ) : view === 'grid' ? (
        <div className={biosystemTilesClassName}>
          {gridTree.map((bs, index) => {
            const isDragging = draggingId === bs.id;
            const isDropTarget = dragOverId === bs.id;
            const tileKey = bs.id ?? bs._id ?? `biosystem-grid-${index}`;

            return (
              <div
                key={tileKey}
                className={[
                  styles.biosystemTileDraggableWrap,
                  canReorder ? styles.biosystemTileDraggableWrapEnabled : '',
                  isDragging ? styles.biosystemTileDragging : '',
                  isDropTarget ? styles.biosystemTileDropTarget : '',
                ].join(' ').trim()}
                draggable={canReorder && !isSavingOrder}
                onDragStart={handleDragStart(bs.id)}
                onDragOver={handleDragOver(bs.id)}
                onDrop={handleDrop(bs.id)}
                onDragEnd={resetDragState}
              >
                {canReorder ? (
                  <span className={styles.biosystemTileDragHandle} aria-hidden="true">
                    <FiMove />
                  </span>
                ) : null}
                <BiosystemTile biosystem={bs} tileIndex={index} gridDensity={gridDensity} derivedChildren={bs.children} />
              </div>
            );
          })}
        </div>
      ) : view === 'lineage' ? (
        <div className={styles.tableWrap}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {lineageTree.map((node, index) => (
              <LineageNode key={node.id ?? node._id ?? `lineage-root-${index}`} node={node} depth={0} />
            ))}
          </ul>
        </div>
      ) : (
        <BiosystemTable biosystems={filtered} />
      )}
    </div>
  );
}

function LineageNode({ node, depth }) {
  return (
    <li>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '10px 12px',
          marginLeft: `${Math.max(0, depth) * 18}px`,
          borderBottom: '1px solid var(--line-soft)',
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '999px',
              background: node._online ? 'var(--ok)' : 'var(--text-dim)',
              flexShrink: 0,
            }}
          />
          <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {node.label}
          </span>
          <span style={{ color: 'var(--text-dim)', fontSize: '0.82rem' }}>
            {node._child_count > 0 ? `${node._child_count} derived` : 'leaf'}
          </span>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <a href={`/portal/biosystems/new?deriveFrom=${encodeURIComponent(node.id)}`} style={{ color: 'var(--brand)', fontWeight: 600 }}>
            Derive
          </a>
          <a href={`/portal/biosystems/${node.id}`} style={{ color: 'var(--brand)', fontWeight: 600 }}>
            Open
          </a>
        </div>
      </div>
      {Array.isArray(node.children) && node.children.length > 0 ? (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {node.children.map((child, index) => (
            <LineageNode key={child.id ?? child._id ?? `${node.id ?? 'node'}-child-${index}`} node={child} depth={depth + 1} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
