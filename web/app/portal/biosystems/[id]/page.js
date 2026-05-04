'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiArrowLeft, FiArrowRight } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import MetricCard from '../../components/MetricCard';
import TelemetryChart from '../../components/TelemetryChart';
import { isOnline, relativeTime } from '../utils';

const RANGES = [
  { key: '6h', label: '6h', hours: 6 },
  { key: '24h', label: '24h', hours: 24 },
  { key: '7d', label: '7d', hours: 24 * 7 },
];

const DEFAULT_TARGETS = {
  temperature: { min: 20, max: 30, unit: '°C' },
  humidity: { min: 40, max: 80, unit: '%' },
};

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

function buildTargets(biosystem) {
  if (!biosystem || !Array.isArray(biosystem.targets)) return DEFAULT_TARGETS;
  const tempTarget = biosystem.targets.find((t) => t.metric === 'temperature');
  const humTarget = biosystem.targets.find((t) => t.metric === 'humidity');
  return {
    temperature: tempTarget
      ? { min: tempTarget.min, max: tempTarget.max, unit: tempTarget.unit || '°C' }
      : DEFAULT_TARGETS.temperature,
    humidity: humTarget
      ? { min: humTarget.min, max: humTarget.max, unit: humTarget.unit || '%' }
      : DEFAULT_TARGETS.humidity,
  };
}

function aggregateLatest(latestByDevice) {
  let temperature = null;
  let humidity = null;
  let latestTimestamp = null;

  Object.values(latestByDevice).forEach((readings) => {
    if (!Array.isArray(readings)) return;
    readings.forEach((reading) => {
      const ts = reading?.timestamp ? new Date(reading.timestamp).getTime() : 0;
      if (ts > (latestTimestamp || 0)) latestTimestamp = ts;
      const m = reading?.measurements || {};
      if (typeof m.temperature === 'number' && temperature === null) temperature = m.temperature;
      if (typeof m.humidity === 'number' && humidity === null) humidity = m.humidity;
    });
  });

  return { temperature, humidity, latestTimestamp };
}

function buildChartPoints(telemetryByDevice) {
  const bucket = new Map();

  Object.values(telemetryByDevice).forEach((records) => {
    if (!Array.isArray(records)) return;
    records.forEach((record) => {
      const ts = record?.timestamp;
      if (!ts) return;
      const m = record?.measurements || {};
      const existing = bucket.get(ts) || { timestamp: ts };
      if (typeof m.temperature === 'number') existing.temperature = m.temperature;
      if (typeof m.humidity === 'number') existing.humidity = m.humidity;
      bucket.set(ts, existing);
    });
  });

  return Array.from(bucket.values())
    .filter((p) => p.temperature !== undefined || p.humidity !== undefined)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
}

export default function BiosystemDetailPage() {
  const params = useParams();
  const biosystemId = params?.id;
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [range, setRange] = useState('24h');
  const [biosystem, setBiosystem] = useState(null);
  const [attachedDevices, setAttachedDevices] = useState([]);
  const [latestByDevice, setLatestByDevice] = useState({});
  const [telemetryByDevice, setTelemetryByDevice] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [error, setError] = useState('');

  const loadBiosystemAndDevices = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl || !biosystemId) return;

    setIsLoading(true);
    setError('');

    try {
      const [bsResponse, devResponse] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
      ]);

      const bsPayload = await parseJsonSafe(bsResponse);
      const devPayload = await parseJsonSafe(devResponse);

      if (!bsResponse.ok) {
        setBiosystem(null);
        setError(extractErrorMessage(bsPayload, 'Failed to load biosystem'));
        return;
      }

      setBiosystem(bsPayload);
      const allDevices = devResponse.ok && Array.isArray(devPayload) ? devPayload : [];
      const attached = allDevices.filter((d) => d.biosystem_id === biosystemId);
      setAttachedDevices(attached);

      // Fetch latest per attached device in parallel
      const latestEntries = await Promise.all(
        attached.map(async (d) => {
          try {
            const r = await authedFetch(`${coreApiBaseUrl}/devices/${d.id}/telemetry/latest`);
            const p = await parseJsonSafe(r);
            return [d.id, r.ok && Array.isArray(p) ? p : []];
          } catch {
            return [d.id, []];
          }
        })
      );
      setLatestByDevice(Object.fromEntries(latestEntries));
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

  // Fetch chart telemetry whenever range or attached devices change
  useEffect(() => {
    if (!coreApiBaseUrl || attachedDevices.length === 0) {
      return;
    }

    let cancelled = false;
    const cfg = RANGES.find((r) => r.key === range) || RANGES[1];
    const from = new Date(Date.now() - cfg.hours * 60 * 60 * 1000).toISOString();

    (async () => {
      setIsLoadingChart(true);
      try {
        const entries = await Promise.all(
          attachedDevices.map(async (d) => {
            try {
              const url = `${coreApiBaseUrl}/devices/${d.id}/telemetry/?from=${encodeURIComponent(from)}&limit=1000`;
              const r = await authedFetch(url);
              const p = await parseJsonSafe(r);
              const data = r.ok && Array.isArray(p?.data) ? p.data : [];
              return [d.id, data];
            } catch {
              return [d.id, []];
            }
          })
        );
        if (!cancelled) setTelemetryByDevice(Object.fromEntries(entries));
      } finally {
        if (!cancelled) setIsLoadingChart(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attachedDevices, authedFetch, coreApiBaseUrl, range]);

  const targets = useMemo(() => buildTargets(biosystem), [biosystem]);
  const { temperature, humidity, latestTimestamp } = useMemo(
    () => aggregateLatest(latestByDevice),
    [latestByDevice]
  );
  const chartPoints = useMemo(() => buildChartPoints(telemetryByDevice), [telemetryByDevice]);
  const isSystemOnline = attachedDevices.some((d) => isOnline(d.last_seen_at));

  if (auth.isLoading || isLoading) {
    return <p className={styles.message}>Loading biosystem...</p>;
  }

  if (!biosystem) {
    return (
      <>
        <h2 className={styles.heading}>Biosystem not found</h2>
        {error ? <p className={styles.subheading}>{error}</p> : null}
        <Link href="/portal/biosystems" className={styles.linkChip}>
          <FiArrowLeft aria-hidden="true" /> Back to biosystems
        </Link>
      </>
    );
  }

  const lastSeenLabel = latestTimestamp
    ? new Date(latestTimestamp).toLocaleString('hr-HR')
    : '—';

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/biosystems" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to biosystems
      </Link>

      <section className={styles.activeHeader}>
        <div>
          <h3 className={styles.activeTitle}>{biosystem.label || biosystem.name}</h3>
          <p className={styles.activeSub}>
            {biosystem.species ? (
              <>
                <span className={styles.italicSpecies}>{biosystem.species}</span>
                <span className={styles.dotSep}>·</span>
              </>
            ) : null}
            <span>Last reading {lastSeenLabel}</span>
          </p>
        </div>
        <span className={`${styles.statusPill} ${isSystemOnline ? styles.statusPillOnline : styles.statusPillOffline}`}>
          <span className={`${styles.statusDot} ${isSystemOnline ? styles.statusOnline : styles.statusOffline}`} />
          {isSystemOnline ? 'Online' : 'Offline'}
        </span>
      </section>

      {error ? <p className={styles.message}>{error}</p> : null}

      <div className={styles.biosystemMetricsRow}>
        {temperature !== null ? (
          <MetricCard
            kind="temperature"
            label="Temperature"
            value={temperature}
            unit={targets.temperature.unit}
            target={targets.temperature}
          />
        ) : (
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}>Temperature</p>
            <p className={styles.miniValue}>—</p>
            <p className={styles.miniMeta}>No reading yet</p>
          </article>
        )}
        {humidity !== null ? (
          <MetricCard
            kind="humidity"
            label="Humidity"
            value={humidity}
            unit={targets.humidity.unit}
            target={targets.humidity}
          />
        ) : (
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}>Humidity</p>
            <p className={styles.miniValue}>—</p>
            <p className={styles.miniMeta}>No reading yet</p>
          </article>
        )}
      </div>

      <article className={styles.chartCard}>
        <header className={styles.chartHead}>
          <div>
            <p className={styles.panelTitle}>Telemetry</p>
            <p className={styles.chartSub}>Temperature and humidity · target ranges shaded</p>
          </div>
          <div className={styles.rangeRow} role="tablist" aria-label="Time range">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                role="tab"
                aria-selected={range === r.key}
                onClick={() => setRange(r.key)}
                className={`${styles.rangeButton} ${range === r.key ? styles.rangeButtonActive : ''}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </header>
        {isLoadingChart ? (
          <p className={styles.message}>Loading telemetry...</p>
        ) : chartPoints.length === 0 ? (
          <p className={styles.message}>No telemetry in selected range.</p>
        ) : (
          <TelemetryChart points={chartPoints} targets={targets} height={340} />
        )}
      </article>

      <section className={styles.attachedDevicesSection}>
        <p className={styles.attachedDevicesTitle}>Attached Devices</p>
        {attachedDevices.length === 0 ? (
          <div className={styles.noDataState}>
            <p className={styles.noDataStateTitle}>No devices assigned</p>
            <p className={styles.noDataStateSub}>Pair a device and assign it to this biosystem.</p>
          </div>
        ) : (
          <div className={styles.attachedDevicesList}>
            {attachedDevices.map((d) => {
              const dOnline = isOnline(d.last_seen_at);
              const displayName = d.label || d.device_type;
              return (
                <Link key={d.id} href={`/portal/devices/${d.id}`} className={styles.attachedDeviceRow}>
                  <div className={styles.attachedDeviceInfo}>
                    <span className={`${styles.deviceTypeBadge} ${styles.deviceTypeBadgeDefault}`}>
                      {d.device_type}
                    </span>
                    <div>
                      <p className={styles.attachedDeviceName}>{displayName}</p>
                      {d.mac_address ? (
                        <p className={styles.attachedDeviceMac}>{d.mac_address}</p>
                      ) : (
                        <p className={styles.attachedDeviceMac}>Last seen {relativeTime(d.last_seen_at)}</p>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span className={`${styles.statusPill} ${dOnline ? styles.statusPillOnline : styles.statusPillOffline}`}>
                      <span className={`${styles.statusDot} ${dOnline ? styles.statusOnline : styles.statusOffline}`} />
                      {dOnline ? 'Online' : 'Offline'}
                    </span>
                    <FiArrowRight aria-hidden="true" style={{ color: 'var(--portal-text-dim)' }} />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
