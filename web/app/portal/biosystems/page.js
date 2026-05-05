'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiGrid, FiList, FiPlus, FiSearch } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../portal.module.css';
import Spinner from '../components/Spinner';
import { FILTERS } from './constants';
import { isOnline } from './utils';
import BiosystemTile from './BiosystemTile';
import BiosystemTable from './BiosystemTable';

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
  return {
    ...raw,
    label: raw.label || raw.name || 'Untitled',
    targets: Array.isArray(raw.targets) ? raw.targets : [],
    device_count: typeof raw.device_count === 'number' ? raw.device_count : 0,
  };
}

export default function BiosystemsPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [view, setView] = useState('grid');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [biosystems, setBiosystems] = useState([]);
  const [devices, setDevices] = useState([]);
  const [probesByBiosystem, setProbesByBiosystem] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return;

    setIsLoading(true);
    setError('');

    try {
      const [bsResponse, devResponse] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/biosystem/`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
      ]);

      const bsPayload = await parseJsonSafe(bsResponse);
      const devPayload = await parseJsonSafe(devResponse);

      if (!bsResponse.ok) {
        setBiosystems([]);
        setError(extractErrorMessage(bsPayload, 'Failed to load biosystems'));
        return;
      }

      const allDevices = devResponse.ok && Array.isArray(devPayload) ? devPayload : [];
      setBiosystems(Array.isArray(bsPayload) ? bsPayload.map(normalizeBiosystem) : []);
      setDevices(allDevices);

      // Fetch probes for every device that belongs to a biosystem
      const devicesWithBiosystem = allDevices.filter((d) => d.biosystem_id);
      const probeEntries = await Promise.all(
        devicesWithBiosystem.map(async (d) => {
          try {
            const r = await authedFetch(`${coreApiBaseUrl}/devices/${d.id}/probes`);
            const p = await parseJsonSafe(r);
            return { biosystem_id: d.biosystem_id, probes: r.ok && Array.isArray(p) ? p : [] };
          } catch {
            return { biosystem_id: d.biosystem_id, probes: [] };
          }
        })
      );
      const pbsMap = {};
      probeEntries.forEach(({ biosystem_id, probes }) => {
        if (!pbsMap[biosystem_id]) pbsMap[biosystem_id] = [];
        pbsMap[biosystem_id].push(...probes);
      });
      setProbesByBiosystem(pbsMap);
    } catch {
      setBiosystems([]);
      setDevices([]);
      setError('Failed to load biosystems');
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

  const biosystemsWithStatus = useMemo(() => {
    const onlineMap = {};
    devices.forEach((d) => {
      if (d.biosystem_id && isOnline(d.last_seen_at)) {
        onlineMap[d.biosystem_id] = true;
      }
    });
    return biosystems.map((bs) => ({
      ...bs,
      _online: onlineMap[bs.id] ?? false,
      _probes: probesByBiosystem[bs.id] || [],
    }));
  }, [biosystems, devices, probesByBiosystem]);

  const filtered = useMemo(() => {
    return biosystemsWithStatus.filter((bs) => {
      const online = bs._online;
      if (filter === 'online' && !online) return false;
      if (filter === 'offline' && online) return false;
      if (query) {
        const q = query.toLowerCase();
        if (!bs.label.toLowerCase().includes(q) && !(bs.species || '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [biosystemsWithStatus, filter, query]);

  const onlineCount = biosystemsWithStatus.filter((bs) => bs._online).length;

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
            {biosystems.length} systems · {onlineCount} online. Tap a tile to open the live view.
          </p>
        </div>
        <button type="button" className={styles.primaryButton} disabled aria-disabled="true">
          <FiPlus aria-hidden="true" /> New Biosystem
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

      {error ? <p className={styles.message}>{error}</p> : null}

      {isLoading ? (
        <p className={styles.message}>Loading biosystems...</p>
      ) : filtered.length === 0 ? (
        <p className={styles.message}>No biosystems match your filters.</p>
      ) : view === 'grid' ? (
        <div className={styles.biosystemTiles}>
          {filtered.map((bs) => (
            <BiosystemTile key={bs.id} biosystem={bs} />
          ))}
        </div>
      ) : (
        <BiosystemTable biosystems={filtered} />
      )}
    </div>
  );
}
