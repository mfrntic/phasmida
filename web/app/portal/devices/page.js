'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../portal.module.css';
import { ENV_DEVICE_LABELS } from '../mock-data';
import { isOnline, relativeTime } from '../biosystems/utils';
import DevicesHeader from './DevicesHeader';
import DevicesToolbar from './DevicesToolbar';
import DeviceTile from './DeviceTile';
import DeviceTable from './DeviceTable';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'online', label: 'Online' },
  { key: 'offline', label: 'Offline' },
  { key: 'unclaimed', label: 'Unassigned' },
];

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

function deviceTypeBadgeClass(device_type) {
  if (device_type === 'ENV-PRO-01') return `${styles.deviceTypeBadge} ${styles.deviceTypeBadgePro}`;
  if (device_type === 'ENV-III-01') return `${styles.deviceTypeBadge} ${styles.deviceTypeBadgeIII}`;
  return `${styles.deviceTypeBadge} ${styles.deviceTypeBadgeDefault}`;
}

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
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return;

    setIsLoading(true);
    setError('');

    try {
      const [devResponse, bsResponse] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/devices/`),
        authedFetch(`${coreApiBaseUrl}/biosystem/`),
      ]);

      const devPayload = await parseJsonSafe(devResponse);
      const bsPayload = await parseJsonSafe(bsResponse);

      if (!devResponse.ok) {
        setDevices([]);
        setError(extractErrorMessage(devPayload, 'Failed to load devices'));
        return;
      }

      setDevices(Array.isArray(devPayload) ? devPayload : []);
      setBiosystems(bsResponse.ok && Array.isArray(bsPayload) ? bsPayload : []);
    } catch {
      setDevices([]);
      setBiosystems([]);
      setError('Failed to load devices');
    } finally {
      setIsLoading(false);
    }
  }, [auth.user, authedFetch, coreApiBaseUrl]);

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => {
      void loadData();
    });
  }, [auth.user, loadData]);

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
      if (filter === 'online' && !online) return false;
      if (filter === 'offline' && (online || unassigned)) return false;
      if (filter === 'unclaimed' && !unassigned) return false;
      if (query) {
        const q = query.toLowerCase();
        const label = (d.label || '').toLowerCase();
        const dt = (ENV_DEVICE_LABELS[d.device_type] || d.device_type || '').toLowerCase();
        const mac = (d.mac_address || '').toLowerCase();
        if (!label.includes(q) && !dt.includes(q) && !mac.includes(q)) return false;
      }
      return true;
    });
  }, [devices, filter, query]);

  const onlineCount = devices.filter((d) => isOnline(d.last_seen_at)).length;

  if (auth.isLoading) {
    return <p className={styles.message}>Loading...</p>;
  }

  return (
    <div className={styles.devicesPage}>
      <DevicesHeader totalCount={devices.length} onlineCount={onlineCount} />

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
              deviceTypeBadgeClass={deviceTypeBadgeClass}
              deviceLabels={ENV_DEVICE_LABELS}
            />
          ))}
        </div>
      ) : (
        <DeviceTable
          devices={filtered}
          biosystemMap={biosystemMap}
          isOnline={isOnline}
          relativeTime={relativeTime}
          deviceTypeBadgeClass={deviceTypeBadgeClass}
          deviceLabels={ENV_DEVICE_LABELS}
        />
      )}
    </div>
  );
}
