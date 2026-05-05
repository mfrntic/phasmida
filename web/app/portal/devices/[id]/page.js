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
import { ENV_DEVICE_LABELS } from '../../mock-data';

const RANGES = [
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

function deviceTypeBadgeClass(device_type, stylesObj) {
  if (device_type === 'ENV-PRO-01') return `${stylesObj.deviceTypeBadge} ${stylesObj.deviceTypeBadgePro}`;
  if (device_type === 'ENV-III-01') return `${stylesObj.deviceTypeBadge} ${stylesObj.deviceTypeBadgeIII}`;
  return `${stylesObj.deviceTypeBadge} ${stylesObj.deviceTypeBadgeDefault}`;
}

function sensorTypeBadgeClass(sensorType, stylesObj) {
  if (sensorType === 'env-pro') return `${stylesObj.deviceTypeBadge} ${stylesObj.deviceTypeBadgePro}`;
  if (sensorType === 'env-iii') return `${stylesObj.deviceTypeBadge} ${stylesObj.deviceTypeBadgeIII}`;
  return `${stylesObj.deviceTypeBadge} ${stylesObj.deviceTypeBadgeDefault}`;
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

function buildChartPoints(records) {
  if (!Array.isArray(records)) return [];
  return records
    .filter((r) => r?.timestamp)
    .map((r) => ({
      timestamp: r.timestamp,
      temperature: r.measurements?.temperature ?? null,
      humidity: r.measurements?.humidity ?? null,
    }))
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

  const [range, setRange] = useState('24h');
  const [device, setDevice] = useState(null);
  const [biosystem, setBiosystem] = useState(null);
  const [latestReadings, setLatestReadings] = useState([]);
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

      const [bsResponse, latestResponse] = await Promise.all([
        found.biosystem_id
          ? authedFetch(`${coreApiBaseUrl}/biosystem/${found.biosystem_id}`)
          : Promise.resolve(null),
        authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/telemetry/latest`),
      ]);

      if (bsResponse) {
        const bsPayload = await parseJsonSafe(bsResponse);
        setBiosystem(bsResponse.ok ? bsPayload : null);
      } else {
        setBiosystem(null);
      }

      const latestPayload = await parseJsonSafe(latestResponse);
      setLatestReadings(latestResponse.ok && Array.isArray(latestPayload) ? latestPayload : []);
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
              const url = `${coreApiBaseUrl}/devices/${deviceId}/telemetry?from=${encodeURIComponent(from)}&limit=1000${probeParam}`;
              const r = await authedFetch(url);
              const p = await parseJsonSafe(r);
              const data = r.ok && Array.isArray(p?.data) ? buildChartPoints(p.data) : [];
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
    if (latestReadings.length > 0) {
      setActiveProbeKey((prev) => {
        const keys = latestReadings.map((p) => p.probe ?? '__legacy');
        return keys.includes(prev) ? prev : keys[0];
      });
    }
  }, [latestReadings]);

  const online = useMemo(() => isOnline(device?.last_seen_at), [device]);
  const targets = useMemo(() => buildTargets(biosystem), [biosystem]);

  const probeTabItems = useMemo(
    () =>
      latestReadings.map((p) => ({
        key: p.probe ?? '__legacy',
        label: p.probe || p.sensorType || 'Sensor',
      })),
    [latestReadings]
  );

  const activeProbeEntry = useMemo(
    () => latestReadings.find((p) => (p.probe ?? '__legacy') === activeProbeKey) ?? null,
    [latestReadings, activeProbeKey]
  );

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

  const displayName = ENV_DEVICE_LABELS[device.device_type] || device.device_type;
  const badgeClass = deviceTypeBadgeClass(device.device_type, styles);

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

      <div className={showDetails ? styles.detailsOpen : styles.detailsClosed}>
        <DeviceInfoCard device={device} displayName={displayName} biosystem={biosystem} />
      </div>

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