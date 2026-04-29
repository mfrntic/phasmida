'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { FiArrowRight, FiGrid, FiList, FiPlus, FiSearch } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import styles from '../portal.module.css';
import { mockTerraria } from '../mock-data';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'online', label: 'Online' },
  { key: 'offline', label: 'Offline' }
];

function relativeTime(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function inRange(value, target) {
  return value >= target.min && value <= target.max;
}

function rangePos(value, target) {
  const span = Math.max(target.max - target.min, 1);
  const visualMin = target.min - span * 0.25;
  const visualMax = target.max + span * 0.25;
  return Math.min(100, Math.max(0, ((value - visualMin) / (visualMax - visualMin)) * 100));
}

export default function PortalDevicesPage() {
  const [view, setView] = useState('grid');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    return mockTerraria.filter((d) => {
      if (filter !== 'all' && d.status !== filter) return false;
      if (query) {
        const q = query.toLowerCase();
        if (!d.label.toLowerCase().includes(q) && !d.species.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [filter, query]);

  const onlineCount = mockTerraria.filter((d) => d.status === 'online').length;

  return (
    <div className={styles.devicesPage}>
      <header className={styles.devicesHero}>
        <div>
          <p className={styles.dashEyebrow}>Smart Cloud · Devices</p>
          <h2 className={styles.dashTitle}>My terraria</h2>
          <p className={styles.dashSub}>
            {mockTerraria.length} devices · {onlineCount} online. Tap a tile to open the live view.
          </p>
        </div>
        <button type="button" className={styles.primaryButton}>
          <FiPlus aria-hidden="true" /> Pair new device
        </button>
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
            aria-label="Search devices"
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
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className={styles.message}>No devices match your filters.</p>
      ) : view === 'grid' ? (
        <div className={styles.deviceTiles}>
          {filtered.map((d) => (
            <DeviceTile key={d.id} device={d} />
          ))}
        </div>
      ) : (
        <DeviceTable devices={filtered} />
      )}
    </div>
  );
}

function DeviceTile({ device }) {
  const tempOk = inRange(device.current.temperature, device.targets.temperature);
  const humOk = inRange(device.current.humidity, device.targets.humidity);
  const tempPos = rangePos(device.current.temperature, device.targets.temperature);
  const humPos = rangePos(device.current.humidity, device.targets.humidity);
  const isOnline = device.status === 'online';

  return (
    <Link
      href={`/portal/devices/${device.id}`}
      className={`${styles.deviceTile} ${isOnline ? '' : styles.deviceTileOffline}`}
    >
      <header className={styles.tileCover}>
        <span className={`${styles.statusPill} ${isOnline ? styles.statusPillOnline : styles.statusPillOffline}`}>
          <span className={`${styles.statusDot} ${isOnline ? styles.statusOnline : styles.statusOffline}`} />
          {device.status}
        </span>
        <div className={styles.tileCoverText}>
          <p className={styles.tileSpecies}>{device.species}</p>
          <h3 className={styles.tileTitle}>{device.label}</h3>
        </div>
      </header>

      <div className={styles.tileBody}>
        <TileMetric
          label="Temperature"
          value={device.current.temperature}
          unit={device.targets.temperature.unit}
          ok={tempOk}
          pos={tempPos}
          accent="temp"
          target={device.targets.temperature}
        />
        <TileMetric
          label="Humidity"
          value={device.current.humidity}
          unit={device.targets.humidity.unit}
          ok={humOk}
          pos={humPos}
          accent="humidity"
          target={device.targets.humidity}
        />
      </div>

      <footer className={styles.tileFoot}>
        <div className={styles.tileMetaGroup}>
          <span className={styles.tileMeta}>{device.lighting.mode}</span>
          <span className={styles.dotSep}>·</span>
          <span className={styles.tileMeta}>
            <MdOutlineWaterDrop aria-hidden="true" />
            {device.fogger.on ? 'Fogger on' : 'Fogger idle'}
          </span>
        </div>
        <div className={styles.tileMetaGroup}>
          <span className={styles.tileMetaDim}>Last seen {relativeTime(device.last_seen_at)}</span>
          <span className={styles.tileOpen}>
            Open <FiArrowRight aria-hidden="true" />
          </span>
        </div>
      </footer>
    </Link>
  );
}

function TileMetric({ label, value, unit, ok, pos, accent, target }) {
  return (
    <div className={`${styles.tileMetric} ${ok ? '' : styles.tileMetricAlert} ${styles[`tileMetric_${accent}`]}`}>
      <p className={styles.tileMetricLabel}>{label}</p>
      <p className={styles.tileMetricValue}>
        {value}<span className={styles.tileMetricUnit}>{unit}</span>
      </p>
      <div className={styles.tileBar} aria-hidden="true">
        <div className={styles.tileBarTrack} />
        <div className={styles.tileBarTarget} />
        <div className={styles.tileBarDot} style={{ left: `${pos}%` }} />
      </div>
      <p className={styles.tileMetricRange}>
        Target {target.min}–{target.max}{unit}
      </p>
    </div>
  );
}

function DeviceTable({ devices }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Device</th>
            <th>Species</th>
            <th>Status</th>
            <th>Temp</th>
            <th>Humidity</th>
            <th>Lighting</th>
            <th>Last seen</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {devices.map((d) => {
            const tempOk = inRange(d.current.temperature, d.targets.temperature);
            const humOk = inRange(d.current.humidity, d.targets.humidity);
            return (
              <tr key={d.id}>
                <td><strong>{d.label}</strong><div className={styles.tableSub}>{d.device_type}</div></td>
                <td className={styles.italicSpecies}>{d.species}</td>
                <td>
                  <span className={`${styles.badge} ${d.status === 'online' ? styles.online : styles.offline}`}>
                    {d.status}
                  </span>
                </td>
                <td className={tempOk ? '' : styles.cellAlert}>
                  {d.current.temperature}{d.targets.temperature.unit}
                </td>
                <td className={humOk ? '' : styles.cellAlert}>
                  {d.current.humidity}{d.targets.humidity.unit}
                </td>
                <td>{d.lighting.mode}</td>
                <td>{relativeTime(d.last_seen_at)}</td>
                <td>
                  <Link href={`/portal/devices/${d.id}`} className={styles.linkChip}>
                    Open <FiArrowRight aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
