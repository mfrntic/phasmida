'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiArrowLeft, FiMoreHorizontal, FiWifiOff } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import ProbeTabs from '../../components/ProbeTabs';
import ProbeTabPanel from '../../components/ProbeTabPanel';
import DeviceInfoCard from '../../components/DeviceInfoCard';
import Collapsible from '../../components/Collapsible';

const DEFAULT_PROBE_INACTIVE_MINUTES = 10;

function getProbeInactiveMinutes() {
  const raw = process.env.NEXT_PUBLIC_PROBE_INACTIVE_MINUTES;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_PROBE_INACTIVE_MINUTES;
  return parsed;
}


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

function isOnline(last_seen_at) {
  if (!last_seen_at) return false;
  return Date.now() - new Date(last_seen_at).getTime() < 5 * 60 * 1000;
}

function isActiveWithin(lastSeenAt, minutes) {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < minutes * 60 * 1000;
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

function formatAbsoluteTime(iso) {
  if (!iso) return 'never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'never';
  return date.toLocaleString('hr-HR');
}

function normalizeMetricKey(metric) {
  if (typeof metric !== 'string') return '';
  return metric.replace(/[\s_.-]+/g, '').toLowerCase();
}

function isHiddenSoilAuxMetric(metric) {
  const normalized = normalizeMetricKey(metric);
  return normalized === 'soilmoistureraw' || normalized === 'soilmoisturedry';
}
 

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
    if (isHiddenSoilAuxMetric(metric)) continue;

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

function buildChartPoints(records) {
  if (!Array.isArray(records)) return [];
  return records
    .filter((r) => r?.timestamp)
    .map((r) => ({
      timestamp: r.timestamp,
      ...extractNumericMeasurements(r.measurements),
    }))
    .filter((point) => Object.keys(point).length > 1)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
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

export default function PhysicalDeviceDetailPage() {
  const params = useParams();
  const deviceId = params?.id;
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [range, setRange] = useState(
    () => (typeof window !== 'undefined' && localStorage.getItem('portal_chart_range')) || '24h'
  );
  useEffect(() => { localStorage.setItem('portal_chart_range', range); }, [range]);
  const [device, setDevice] = useState(null);
  const [biosystem, setBiosystem] = useState(null);
  const [latestReadings, setLatestReadings] = useState([]);
  const [probeLastSeenByKey, setProbeLastSeenByKey] = useState({});
  const [telemetryByProbe, setTelemetryByProbe] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [error, setError] = useState('');
  const [activeProbeKey, setActiveProbeKey] = useState(null);
  const [showDetails, setShowDetails] = useState(false);

  const loadData = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl || !deviceId) return;

    setIsLoading(true);
    setError('');

    try {
      const devResponse = await authedFetch(`${coreApiBaseUrl}/devices/`);
      const devPayload = await parseJsonSafe(devResponse);

      if (!devResponse.ok) {
        setError(extractErrorMessage(devPayload, 'Failed to load device'));
        return;
      }

      const found = (Array.isArray(devPayload) ? devPayload : []).find((d) => d.id === deviceId) || null;
      if (!found) {
        setDevice(null);
        setError('Device not found');
        return;
      }

      setDevice(found);

      const [bsResponse, latestResponse, probesResponse] = await Promise.all([
        found.biosystem_id
          ? authedFetch(`${coreApiBaseUrl}/biosystem/${found.biosystem_id}`)
          : Promise.resolve(null),
        authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/telemetry/latest`),
        authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/telemetry/probes`),
      ]);

      if (bsResponse) {
        const bsPayload = await parseJsonSafe(bsResponse);
        setBiosystem(bsResponse.ok ? bsPayload : null);
      } else {
        setBiosystem(null);
      }

      const latestPayload = await parseJsonSafe(latestResponse);
      const latest = latestResponse.ok && Array.isArray(latestPayload) ? latestPayload : [];
      setLatestReadings(latest);

      const probesPayload = await parseJsonSafe(probesResponse);
      const probeLastSeen = {};

      if (probesResponse.ok && Array.isArray(probesPayload)) {
        for (const probeEntry of probesPayload) {
          const probeKey = probeEntry?.probe ?? '__legacy';
          probeLastSeen[probeKey] = probeEntry?.last_seen_at || null;
        }
      }

      for (const latestEntry of latest) {
        const probeKey = latestEntry?.probe ?? '__legacy';
        if (probeLastSeen[probeKey]) continue;
        probeLastSeen[probeKey] = latestEntry?.received_at || latestEntry?.timestamp || null;
      }

      setProbeLastSeenByKey(probeLastSeen);
    } catch {
      setError('Failed to load device');
    } finally {
      setIsLoading(false);
    }
  }, [auth.user, authedFetch, coreApiBaseUrl, deviceId]);

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => {
      void loadData();
    });
  }, [auth.user, loadData]);

  // Per-probe chart telemetry — refetched on range change
  useEffect(() => {
    if (!coreApiBaseUrl || !deviceId || latestReadings.length === 0) return;

    let cancelled = false;
    const cfg = RANGES.find((r) => r.key === range) || RANGES[1];
    const from = new Date(Date.now() - cfg.hours * 60 * 60 * 1000).toISOString();

    (async () => {
      setIsLoadingChart(true);
      try {
        const entries = await Promise.all(
          latestReadings.map(async (probeEntry) => {
            const probeKey = probeEntry.probe ?? '__legacy';
            try {
              const probeParam = probeEntry.probe != null
                ? `&probe=${encodeURIComponent(probeEntry.probe)}`
                : '';
              const baseUrl = `${coreApiBaseUrl}/devices/${deviceId}/telemetry?from=${encodeURIComponent(from)}&limit=5000${probeParam}`;
              const records = await fetchAllTelemetryPages(authedFetch, baseUrl);
              const data = buildChartPoints(records);
              return [probeKey, data];
            } catch {
              return [probeKey, []];
            }
          })
        );
        if (!cancelled) setTelemetryByProbe(Object.fromEntries(entries));
      } finally {
        if (!cancelled) setIsLoadingChart(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authedFetch, coreApiBaseUrl, deviceId, latestReadings, range]);

  // Auto-select first probe when latestReadings loads
  useEffect(() => {
    const set_key = async () => {
      if (latestReadings.length > 0) {
        setActiveProbeKey((prev) => {
          const keys = latestReadings.map((p) => p.probe ?? '__legacy');
          return keys.includes(prev) ? prev : keys[0];
        });
      }
    };
    set_key();
  }, [latestReadings]);

  const online = useMemo(() => isOnline(device?.last_seen_at), [device]);
  const targets = useMemo(() => buildTargets(biosystem), [biosystem]);
  const probeInactiveMinutes = useMemo(() => getProbeInactiveMinutes(), []);

  const probeTabItems = useMemo(
    () =>
      latestReadings.map((p) => ({
        key: p.probe ?? '__legacy',
        label: p.probe || p.sensorType || 'Sensor',
        lastSeenAt: probeLastSeenByKey[p.probe ?? '__legacy'] || null,
        isActive: isActiveWithin(probeLastSeenByKey[p.probe ?? '__legacy'] || null, probeInactiveMinutes),
      })),
    [latestReadings, probeLastSeenByKey, probeInactiveMinutes]
  );

  const activeProbeEntry = useMemo(
    () => latestReadings.find((p) => (p.probe ?? '__legacy') === activeProbeKey) ?? null,
    [latestReadings, activeProbeKey]
  );

  const activeProbeLastSeenAt = useMemo(() => {
    if (!activeProbeEntry) return null;
    return probeLastSeenByKey[activeProbeEntry.probe ?? '__legacy'] || null;
  }, [activeProbeEntry, probeLastSeenByKey]);

  if (auth.isLoading || isLoading) {
    return <p className={styles.message}>Loading device...</p>;
  }

  if (!device) {
    return (
      <>
        <h2 className={styles.heading}>Device not found</h2>
        {error ? <p className={styles.subheading}>{error}</p> : null}
        <Link href="/portal/devices" className={styles.linkChip}>
          <FiArrowLeft aria-hidden="true" /> Back to devices
        </Link>
      </>
    );
  }

  const displayName = device.device_type;
  const badgeClass = `${styles.deviceTypeBadge} ${styles.deviceTypeBadgeDefault}`;

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/devices" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to devices
      </Link>

      <section className={styles.activeHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {biosystem ? (
            <Link href={`/portal/biosystems/${biosystem.id}`}>
              <span className={`${badgeClass} ${styles.deviceTypeBadgeLg}`}>{biosystem.label || biosystem.name}</span>
            </Link>
          ) : (
            <span className={`${badgeClass} ${styles.deviceTypeBadgeLg}`}>{displayName}</span>
          )}
          <span className={styles.activeSub}>Last seen {relativeTime(device.last_seen_at)}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className={`${styles.statusPill} ${online ? styles.statusPillOnline : styles.statusPillOffline}`}>
            <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
            {online ? 'Online' : 'Offline'}
          </span>
          <button
            className={`${styles.detailsToggle}${showDetails ? ` ${styles.detailsToggleActive}` : ''}`}
            onClick={() => setShowDetails((v) => !v)}
            aria-label="Toggle device details"
            aria-expanded={showDetails}
          >
            <FiMoreHorizontal size={14} aria-hidden="true" />
          </button>
        </div>
      </section>

      <Collapsible open={showDetails}>
        <div style={{ marginBottom: 16 }}>
          <DeviceInfoCard device={device} displayName={displayName} biosystem={biosystem} />
        </div>
      </Collapsible>

      {error ? <p className={styles.message}>{error}</p> : null}

      {latestReadings.length > 0 ? (
        <>
          <ProbeTabs
            probes={probeTabItems}
            activeKey={activeProbeKey}
            onChange={setActiveProbeKey}
          />
          {activeProbeEntry ? (
            <ProbeTabPanel
              probeLabel={activeProbeEntry.probe || 'Sensor'}
              probeLastSeenRelative={relativeTime(activeProbeLastSeenAt)}
              probeLastSeenAbsolute={formatAbsoluteTime(activeProbeLastSeenAt)}
              measurements={activeProbeEntry.measurements || {}}
              targets={targets}
              chartPoints={telemetryByProbe[activeProbeKey] || []}
              isLoadingChart={isLoadingChart}
              range={range}
              onRangeChange={setRange}
              chartHeight={260}
            />
          ) : null}
        </>
      ) : (
        <div className={styles.noDataState}>
          <FiWifiOff size={32} aria-hidden="true" style={{ color: 'var(--portal-text-dim)', marginBottom: '8px' }} />
          <p className={styles.noDataStateTitle}>{online ? 'No readings yet' : 'Device is offline'}</p>
          <p className={styles.noDataStateSub}>
            {online
              ? 'The device is online but has not sent any readings yet.'
              : 'No telemetry readings available for this device.'}
          </p>
        </div>
      )}
    </div>
  );
}