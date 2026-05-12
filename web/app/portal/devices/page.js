'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalWebSocket } from '@/lib/use-portal-websocket';
import styles from '../portal.module.css';
import { isOnline, relativeTime } from '../biosystems/utils';
import { extractErrorMessage, parseJsonSafe } from '../utils/api';
import DevicesHeader from './DevicesHeader';
import Spinner from '../components/Spinner';
import DevicesToolbar from './DevicesToolbar';
import DeviceTile from './DeviceTile';
import DeviceTable from './DeviceTable';
import ClaimDeviceModal from '../components/ClaimDeviceModal';
import { usePortalPolling } from '@/lib/use-portal-polling';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'online', label: 'Online' },
  { key: 'offline', label: 'Offline' },
  { key: 'unclaimed', label: 'Unassigned' },
  { key: 'rgb-enabled', label: 'RGB Enabled' },
];

export default function PortalDevicesPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [view, setView] = useState('grid');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [devices, setDevices] = useState([]);
  const [biosystems, setBiosystems] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isClaimMutating, setIsClaimMutating] = useState(false);
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const inFlightRef = useRef(false);
  const fallbackPollTimeoutRef = useRef(null);

  const loadData = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    try {
      const [devResponse, bsResponse] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/devices/`),
        authedFetch(`${coreApiBaseUrl}/biosystem/`),
      ]);

      const devPayload = await parseJsonSafe(devResponse);
      const bsPayload = await parseJsonSafe(bsResponse);

      if (!devResponse.ok) {
        setError(extractErrorMessage(devPayload, 'Failed to load devices'));
        return;
      }

      setDevices(Array.isArray(devPayload) ? devPayload : []);
      setBiosystems(bsResponse.ok && Array.isArray(bsPayload) ? bsPayload : []);
      setError('');
    } catch {
      setError('Failed to load devices');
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
    if (['device_updated', 'biosystem_updated'].includes(message.type)) {
      void loadData();
    }
  }, [loadData]);

  const { isConnected } = usePortalWebSocket({
    enabled: !!auth.user && !!auth.token && devices.length > 0,
    token: auth.token || '',
    onMessage: handleWsMessage,
    onConnect: () => {
      setWsConnected(true);
      if (fallbackPollTimeoutRef.current) {
        clearTimeout(fallbackPollTimeoutRef.current);
        fallbackPollTimeoutRef.current = null;
      }
    },
    onDisconnect: () => {
      setWsConnected(false);
      if (auth.user && devices.length > 0) {
        fallbackPollTimeoutRef.current = setTimeout(() => {
          setIsRefreshing(true);
          void loadData().finally(() => setIsRefreshing(false));
          fallbackPollTimeoutRef.current = setInterval(() => {
            void loadData();
          }, 30000);
        }, 5000);
      }
    },
    reconnectOnVisible: true,
    maxReconnectAttempts: 10,
  });

  // Fallback polling (disabled if WS is connected)
  usePortalPolling({
    enabled: !!auth.user && devices.length > 0 && !wsConnected,
    intervalMs: 30000,
    run: useCallback(async () => {
      try {
        await loadData();
      } finally {
        // no-op
      }
    }, [loadData]),
    refreshOnVisible: true,
  });

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (fallbackPollTimeoutRef.current) {
        clearTimeout(fallbackPollTimeoutRef.current);
      }
    };
  }, []);

  const handleClaim = useCallback(async (pairing_code) => {
    if (!coreApiBaseUrl) return;

    setIsClaimMutating(true);
    setClaimError('');
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairing_code }),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setClaimError(extractErrorMessage(payload, 'Failed to claim device'));
        return;
      }

      setShowClaimModal(false);
      await loadData();
    } catch {
      setClaimError('Failed to claim device');
    } finally {
      setIsClaimMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, loadData]);

  const biosystemMap = useMemo(() => {
    const map = {};
    biosystems.forEach((bs) => {
      map[bs.id] = { ...bs, label: bs.label || bs.name || 'Untitled' };
    });
    return map;
  }, [biosystems]);

  const filtered = useMemo(() => {
    return devices.filter((d) => {
      const online = isOnline(d.last_seen_at);
      const unassigned = !d.biosystem_id;
      const rgbEnabled = d?.capabilities?.lighting?.rgbStatus === 'enabled';
      if (filter === 'online' && !online) return false;
      if (filter === 'offline' && (online || unassigned)) return false;
      if (filter === 'unclaimed' && !unassigned) return false;
      if (filter === 'rgb-enabled' && !rgbEnabled) return false;
      if (query) {
        const q = query.toLowerCase();
        const label = (d.label || '').toLowerCase();
        const dt = (d.device_type || '').toLowerCase();
        const mac = (d.mac_address || '').toLowerCase();
        if (!label.includes(q) && !dt.includes(q) && !mac.includes(q)) return false;
      }
      return true;
    });
  }, [devices, filter, query]);

  const onlineCount = devices.filter((d) => isOnline(d.last_seen_at)).length;

  if (auth.isLoading) {
    return <Spinner />;
  }

  return (
    <div className={styles.devicesPage}>
      <DevicesHeader
        totalCount={devices.length}
        onlineCount={onlineCount}
        onPairClick={() => {
          setClaimError('');
          setShowClaimModal(true);
        }}
      />

      <DevicesToolbar
        filters={FILTERS}
        filter={filter}
        onFilterChange={setFilter}
        view={view}
        onViewChange={setView}
        query={query}
        onQueryChange={setQuery}
      />

      {error ? <p className={styles.message}>{error}</p> : null}

      {isLoading ? (
        <p className={styles.message}>Loading devices...</p>
      ) : filtered.length === 0 ? (
        <p className={styles.message}>No devices match your filters.</p>
      ) : view === 'grid' ? (
        <div className={styles.deviceTiles}>
          {filtered.map((d) => (
            <DeviceTile
              key={d.id}
              device={d}
              biosystemMap={biosystemMap}
              isOnline={isOnline}
              relativeTime={relativeTime}

            />
          ))}
        </div>
      ) : (
        <DeviceTable
          devices={filtered}
          biosystemMap={biosystemMap}
          isOnline={isOnline}
          relativeTime={relativeTime}

        />
      )}

      <ClaimDeviceModal
        isOpen={showClaimModal}
        onClose={() => {
          if (isClaimMutating) return;
          setShowClaimModal(false);
          setClaimError('');
        }}
        onSubmit={(pairingCode) => {
          void handleClaim(pairingCode);
        }}
        isSubmitting={isClaimMutating}
        error={claimError}
        initialPairingCode=""
        pairingCodePreview=""
      />
    </div>
  );
}
