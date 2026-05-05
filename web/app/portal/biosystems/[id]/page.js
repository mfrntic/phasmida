'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiArrowLeft, FiArrowRight } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import ProbeTabs from '../../components/ProbeTabs';
import ProbeTabPanel from '../../components/ProbeTabPanel';
import { isOnline, relativeTime } from '../utils';

const RANGES = [
  { key: '1h', label: '1h', hours: 1 },
  { key: '3h', label: '3h', hours: 3 },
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

function extractNumericMeasurements(measurements) {
  if (!measurements || typeof measurements !== 'object') return {};

  const result = {};
  for (const [metric, rawValue] of Object.entries(measurements)) {
    if (typeof rawValue === 'number') {
      result[metric] = rawValue;
      continue;
    }

    if (rawValue && typeof rawValue === 'object' && typeof rawValue.value === 'number') {
      result[metric] = rawValue.value;
    }
  }

  return result;
}

async function fetchAllTelemetryPages(authedFetch, baseUrl) {
  const allRecords = [];
  let cursor = null;
  do {
    const url = cursor ? `${baseUrl}&before=${encodeURIComponent(cursor)}` : baseUrl;
    let r, p;
    try {
      r = await authedFetch(url);
      p = await r.json();
    } catch {
      break;
    }
    if (!r.ok || !Array.isArray(p?.data)) break;
    allRecords.push(...p.data);
    cursor = p.nextCursor ?? null;
  } while (cursor);
  return allRecords;
}

function buildTargets(biosystem) {
  if (!biosystem || !Array.isArray(biosystem.targets) || biosystem.targets.length === 0) {
    return DEFAULT_TARGETS;
  }
  const result = {};
  for (const t of biosystem.targets) {
    if (!t.metric) continue;
    result[t.metric] = {
      min: t.min ?? null,
      max: t.max ?? null,
      unit: t.unit ?? '',
      ...(t.unitFactor != null && { unitFactor: t.unitFactor }),
      ...(t.precision != null && { precision: t.precision }),
    };
  }
  // Merge in any DEFAULT_TARGETS entries that weren't explicitly configured
  for (const [metric, defaults] of Object.entries(DEFAULT_TARGETS)) {
    if (!result[metric]) result[metric] = defaults;
  }
  return result;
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
      const existing = bucket.get(ts) || { timestamp: ts };
      Object.assign(existing, extractNumericMeasurements(record?.measurements));
      bucket.set(ts, existing);
    });
  });

  return Array.from(bucket.values())
    .filter((p) => Object.keys(p).length > 1)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
}

export default function BiosystemDetailPage() {
  const params = useParams();
  const biosystemId = params?.id;
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [range, setRange] = useState(
    () => (typeof window !== 'undefined' && localStorage.getItem('portal_chart_range')) || '24h'
  );
  useEffect(() => { localStorage.setItem('portal_chart_range', range); }, [range]);
  const [biosystem, setBiosystem] = useState(null);
  const [attachedDevices, setAttachedDevices] = useState([]);
  const [latestByDevice, setLatestByDevice] = useState({});
  const [probesByDevice, setProbesByDevice] = useState({});
  const [telemetryByProbeKey, setTelemetryByProbeKey] = useState({});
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

      // Fetch latest telemetry and probes per attached device in parallel
      const [latestEntries, probeEntries] = await Promise.all([
        Promise.all(
          attached.map(async (d) => {
            try {
              const r = await authedFetch(`${coreApiBaseUrl}/devices/${d.id}/telemetry/latest`);
              const p = await parseJsonSafe(r);
              return [d.id, r.ok && Array.isArray(p) ? p : []];
            } catch {
              return [d.id, []];
            }
          })
        ),
        Promise.all(
          attached.map(async (d) => {
            try {
              const r = await authedFetch(`${coreApiBaseUrl}/devices/${d.id}/probes`);
              const p = await parseJsonSafe(r);
              return [d.id, r.ok && Array.isArray(p) ? p : []];
            } catch {
              return [d.id, []];
            }
          })
        ),
      ]);
      setLatestByDevice(Object.fromEntries(latestEntries));
      setProbesByDevice(Object.fromEntries(probeEntries));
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

  // Fetch chart telemetry per probe whenever range or latestByDevice changes
  useEffect(() => {
    if (!coreApiBaseUrl || attachedDevices.length === 0) return;

    // Collect all (device, probe) pairs from latest readings
    const pairs = [];
    attachedDevices.forEach((d) => {
      const readings = latestByDevice[d.id];
      if (Array.isArray(readings) && readings.length > 0) {
        readings.forEach((probeEntry) => {
          pairs.push({ deviceId: d.id, probe: probeEntry.probe ?? null, sensorType: probeEntry.sensorType });
        });
      }
    });

    if (pairs.length === 0) return;

    let cancelled = false;
    const cfg = RANGES.find((r) => r.key === range) || RANGES[1];
    const from = new Date(Date.now() - cfg.hours * 60 * 60 * 1000).toISOString();

    (async () => {
      setIsLoadingChart(true);
      try {
        const entries = await Promise.all(
          pairs.map(async ({ deviceId, probe }) => {
            const probeKey = `${deviceId}:${probe ?? '__legacy'}`;
            try {
              const probeParam = probe != null ? `&probe=${encodeURIComponent(probe)}` : '';
              const baseUrl = `${coreApiBaseUrl}/devices/${deviceId}/telemetry?from=${encodeURIComponent(from)}&limit=5000${probeParam}`;
              const records = await fetchAllTelemetryPages(authedFetch, baseUrl);
              const data = records
                .filter((rec) => rec?.timestamp)
                .map((rec) => ({
                  timestamp: rec.timestamp,
                  ...extractNumericMeasurements(rec.measurements),
                }))
                .filter((point) => Object.keys(point).length > 1)
                .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
              return [probeKey, data];
            } catch {
              return [`${deviceId}:${probe ?? '__legacy'}`, []];
            }
          })
        );
        if (!cancelled) setTelemetryByProbeKey(Object.fromEntries(entries));
      } finally {
        if (!cancelled) setIsLoadingChart(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attachedDevices, authedFetch, coreApiBaseUrl, latestByDevice, range]);

  const targets = useMemo(() => buildTargets(biosystem), [biosystem]);
  const { latestTimestamp } = useMemo(
    () => aggregateLatest(latestByDevice),
    [latestByDevice]
  );
  const isSystemOnline = attachedDevices.some((d) => isOnline(d.last_seen_at));

  // Flat list of all probes across all devices, for per-probe tab render
  const allProbes = useMemo(() => {
    const result = [];
    attachedDevices.forEach((d) => {
      const readings = latestByDevice[d.id];
      if (Array.isArray(readings)) {
        readings.forEach((probeEntry) => {
          result.push({ deviceId: d.id, deviceLabel: d.label || d.device_type, ...probeEntry });
        });
      }
    });
    return result;
  }, [attachedDevices, latestByDevice]);

  const [activeProbeKey, setActiveProbeKey] = useState(null);

  // Auto-select first probe when allProbes loads
  useEffect(() => {
    if (allProbes.length > 0) {
      setActiveProbeKey((prev) => {
        const keys = allProbes.map((p) => `${p.deviceId}:${p.probe ?? '__legacy'}`);
        return keys.includes(prev) ? prev : keys[0];
      });
    }
  }, [allProbes]);

  const probeTabItems = useMemo(
    () =>
      allProbes.map((p) => ({
        key: `${p.deviceId}:${p.probe ?? '__legacy'}`,
        label: p.probe || p.sensorType || 'Sensor',
      })),
    [allProbes]
  );

  const activeProbeEntry = useMemo(
    () => allProbes.find((p) => `${p.deviceId}:${p.probe ?? '__legacy'}` === activeProbeKey) ?? null,
    [allProbes, activeProbeKey]
  );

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

      {allProbes.length > 0 ? (
        <>
          <ProbeTabs
            probes={probeTabItems}
            activeKey={activeProbeKey}
            onChange={setActiveProbeKey}
          />
          {activeProbeEntry ? (
            <ProbeTabPanel
              probeLabel={activeProbeEntry.probe || 'Sensor'}
              measurements={activeProbeEntry.measurements || {}}
              targets={targets}
              chartPoints={telemetryByProbeKey[activeProbeKey] || []}
              isLoadingChart={isLoadingChart}
              range={range}
              onRangeChange={setRange}
              chartHeight={300}
            />
          ) : null}
        </>
      ) : (
        <div className={styles.biosystemMetricsRow}>
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}>Temperature</p>
            <p className={styles.miniValue}>—</p>
            <p className={styles.miniMeta}>No reading yet</p>
          </article>
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}>Humidity</p>
            <p className={styles.miniValue}>—</p>
            <p className={styles.miniMeta}>No reading yet</p>
          </article>
        </div>
      )}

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
                      {(probesByDevice[d.id] || []).length > 0 ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                          {(probesByDevice[d.id] || []).map((probe) => (
                            <span
                              key={probe.probe ?? '__legacy'}
                              className={`${styles.deviceTypeBadge} ${probe.sensorType === 'env-pro' ? styles.deviceTypeBadgePro : probe.sensorType === 'env-iii' ? styles.deviceTypeBadgeIII : styles.deviceTypeBadgeDefault}`}
                            >
                              {probe.probe || probe.sensorType}
                            </span>
                          ))}
                        </div>
                      ) : null}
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
