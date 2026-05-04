'use client';

import { useMemo, useState } from 'react';
import styles from '../portal.module.css';
import { mockBiosystems, mockDevices, ENV_DEVICE_LABELS } from '../mock-data';
import DevicesHeader from './DevicesHeader';
import DevicesToolbar from './DevicesToolbar';
import DeviceTile from './DeviceTile';
import DeviceTable from './DeviceTable';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'online', label: 'Online' },
  { key: 'offline', label: 'Offline' },
  { key: 'unclaimed', label: 'Unclaimed' }
];

function isOnline(last_seen_at) {
  if (!last_seen_at) return false;
  return Date.now() - new Date(last_seen_at).getTime() < 5 * 60 * 1000;
}

function relativeTime(iso) {
  if (!iso) return 'never';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function deviceTypeBadgeClass(device_type) {
  if (device_type === 'ENV-PRO-01') return `${styles.deviceTypeBadge} ${styles.deviceTypeBadgePro}`;
  if (device_type === 'ENV-III-01') return `${styles.deviceTypeBadge} ${styles.deviceTypeBadgeIII}`;
  return `${styles.deviceTypeBadge} ${styles.deviceTypeBadgeDefault}`;
}

export default function PortalDevicesPage() {
  const [view, setView] = useState('grid');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const biosystemMap = useMemo(() => {
    const m = {};
    mockBiosystems.forEach((bs) => { m[bs.id] = bs; });
    return m;
  }, []);

  const filtered = useMemo(() => {
    return mockDevices.filter((d) => {
      const online = isOnline(d.last_seen_at);
      const unclaimed = !d.biosystem_id;
      if (filter === 'online' && !online) return false;
      if (filter === 'offline' && (online || unclaimed)) return false;
      if (filter === 'unclaimed' && !unclaimed) return false;
      if (query) {
        const q = query.toLowerCase();
        const label = (d.label || '').toLowerCase();
        const dt = (ENV_DEVICE_LABELS[d.device_type] || d.device_type).toLowerCase();
        const mac = (d.mac_address || '').toLowerCase();
        if (!label.includes(q) && !dt.includes(q) && !mac.includes(q)) return false;
      }
      return true;
    });
  }, [filter, query]);

  const onlineCount = mockDevices.filter((d) => isOnline(d.last_seen_at)).length;

  return (
    <div className={styles.devicesPage}>
      <DevicesHeader totalCount={mockDevices.length} onlineCount={onlineCount} />

      <DevicesToolbar
        filters={FILTERS}
        filter={filter}
        onFilterChange={setFilter}
        view={view}
        onViewChange={setView}
        query={query}
        onQueryChange={setQuery}
      />

      {filtered.length === 0 ? (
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
