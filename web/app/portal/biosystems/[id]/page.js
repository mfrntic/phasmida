'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiActivity, FiArrowLeft, FiLink2, FiSlash, FiThermometer, FiX } from 'react-icons/fi';
import { MdOutlineSensors, MdOutlineWaterDrop } from 'react-icons/md';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalWebSocket } from '@/lib/use-portal-websocket';
import { usePortalPolling } from '@/lib/use-portal-polling';
import styles from '../../portal.module.css';
import DeviceTile from '../../devices/DeviceTile';
import MetricCard from '../../components/MetricCard';
import TelemetryChart from '../../components/TelemetryChart';
import { isOnline, relativeTime } from '../utils';
import { mergeProbeReadings } from '../../utils/telemetry';
import BiosystemDetailsForm from './BiosystemDetailsForm';
import RgbLightPanel from '../../devices/[id]/components/RgbLightPanel';
import Spinner from '../../components/Spinner';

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

const METRIC_ICONS = {
  temperature: FiThermometer,
  humidity: MdOutlineWaterDrop,
};

const METRIC_PRIORITY = ['temperature', 'humidity', 'pressure', 'iaq', 'co2', 'tvoc', 'light', 'illuminance'];

function getMetricIcon(metric) {
  return METRIC_ICONS[metric] ?? FiActivity;
}

function toMetricLabel(metric) {
  return String(metric || '')
    .replace(/[_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function normalizeMetricKey(metric) {
  if (typeof metric !== 'string') return '';
  return metric.replace(/[\s_.-]+/g, '').toLowerCase();
}

function compareMetricKeys(a, b) {
  const na = normalizeMetricKey(a);
  const nb = normalizeMetricKey(b);
  const ia = METRIC_PRIORITY.indexOf(na);
  const ib = METRIC_PRIORITY.indexOf(nb);
  const ra = ia === -1 ? Number.MAX_SAFE_INTEGER : ia;
  const rb = ib === -1 ? Number.MAX_SAFE_INTEGER : ib;
  if (ra !== rb) return ra - rb;
  return na.localeCompare(nb);
}

function isHiddenSoilAuxMetric(metric) {
  const normalized = normalizeMetricKey(metric);
  return normalized === 'soilmoistureraw' || normalized === 'soilmoisturedry';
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
    let response;
    let payload;
    try {
      response = await authedFetch(url);
      payload = await response.json();
    } catch {
      break;
    }

    if (!response.ok || !Array.isArray(payload?.data)) break;
    allRecords.push(...payload.data);
    cursor = payload.nextCursor ?? null;
  } while (cursor);

  return allRecords;
}

function buildChartPoints(records, allowedProbes) {
  if (!Array.isArray(records)) return [];

  return records
    .filter((record) => {
      if (!record?.timestamp) return false;
      if (!allowedProbes || allowedProbes.size === 0) return true;
      const probeKey = record?.probe ?? record?.meta?.probe ?? '__legacy';
      return allowedProbes.has(probeKey);
    })
    .map((record) => ({
      timestamp: record.timestamp,
      ...extractNumericMeasurements(record.measurements),
    }))
    .filter((point) => Object.keys(point).length > 1)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
}

function buildTargets(biosystem) {
  if (!biosystem || !Array.isArray(biosystem.targets) || biosystem.targets.length === 0) {
    return DEFAULT_TARGETS;
  }

  const result = {};
  for (const target of biosystem.targets) {
    if (!target.metric) continue;
    result[target.metric.toLowerCase()] = {
      min: target.min ?? null,
      max: target.max ?? null,
      unit: target.unit ?? '',
      ...(target.unitFactor != null && { unitFactor: target.unitFactor }),
      ...(target.precision != null && { precision: target.precision }),
    };
  }

  for (const [metric, defaults] of Object.entries(DEFAULT_TARGETS)) {
    if (!result[metric]) result[metric] = defaults;
  }

  return result;
}

function buildCombinedChartPoints(seriesList) {
  const grouped = new Map();

  for (const points of seriesList) {
    for (const point of points) {
      if (!point?.timestamp) continue;

      const bucket = grouped.get(point.timestamp) ?? {
        timestamp: point.timestamp,
        temperatureSum: 0,
        temperatureCount: 0,
        humiditySum: 0,
        humidityCount: 0,
      };

      if (typeof point.temperature === 'number') {
        bucket.temperatureSum += point.temperature;
        bucket.temperatureCount += 1;
      }

      if (typeof point.humidity === 'number') {
        bucket.humiditySum += point.humidity;
        bucket.humidityCount += 1;
      }

      grouped.set(point.timestamp, bucket);
    }
  }

  return Array.from(grouped.values())
    .map((bucket) => ({
      timestamp: bucket.timestamp,
      ...(bucket.temperatureCount > 0
        ? { temperature: Number((bucket.temperatureSum / bucket.temperatureCount).toFixed(2)) }
        : {}),
      ...(bucket.humidityCount > 0
        ? { humidity: Number((bucket.humiditySum / bucket.humidityCount).toFixed(2)) }
        : {}),
    }))
    .filter((point) => typeof point.temperature === 'number' || typeof point.humidity === 'number')
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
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

export default function BiosystemDetailPage() {
  const params = useParams();
  const biosystemId = params?.id;
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [range, setRange] = useState(
    () => (typeof window !== 'undefined' && localStorage.getItem('portal_chart_range')) || '24h'
  );
  useEffect(() => {
    localStorage.setItem('portal_chart_range', range);
  }, [range]);
  const [biosystem, setBiosystem] = useState(null);
  const [attachedDevices, setAttachedDevices] = useState([]);
  const [allDevices, setAllDevices] = useState([]);
  const [latestByDevice, setLatestByDevice] = useState({});
  const [combinedChartPoints, setCombinedChartPoints] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [error, setError] = useState('');
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignDeviceId, setAssignDeviceId] = useState('');
  const [assignError, setAssignError] = useState('');
  const [isAssignMutating, setIsAssignMutating] = useState(false);
  const [unassigningDeviceId, setUnassigningDeviceId] = useState('');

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
      setAllDevices(allDevices);
      const nextAttachedDevices = allDevices.filter((d) => d.biosystem_id === biosystemId);
      setAttachedDevices(nextAttachedDevices);

      const latestEntries = await Promise.all(
        nextAttachedDevices.map(async (device) => {
          try {
            const response = await authedFetch(`${coreApiBaseUrl}/devices/${device.id}/telemetry/latest`);
            const payload = await parseJsonSafe(response);
            return [device.id, response.ok && Array.isArray(payload) ? payload : []];
          } catch {
            return [device.id, []];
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

  const handleWsMessage = useCallback((message) => {
    if (!message || !message.type) return;

    switch (message.type) {
      case 'telemetry_update': {
        const { deviceId, readings, reading } = message.payload || {};
        const incoming = Array.isArray(readings)
          ? readings
          : (reading && typeof reading === 'object' ? [reading] : []);

        if (!deviceId || incoming.length === 0) return;

        const isAttached = attachedDevices.some((device) => device?.id === deviceId);
        if (!isAttached) return;

        setLatestByDevice((prev) => ({
          ...prev,
          [deviceId]: mergeProbeReadings(prev[deviceId], incoming),
        }));
        break;
      }
      case 'device_updated': {
        const { deviceId, device } = message.payload || {};
        if (!deviceId) return;

        const patch = device && typeof device === 'object' ? device : {};

        // High-frequency updates (last_seen, online) should only patch local device state.
        const maybePartialUpdate =
          Object.prototype.hasOwnProperty.call(patch, 'last_seen_at') ||
          Object.prototype.hasOwnProperty.call(patch, 'online') ||
          Object.keys(patch).length === 0;

        if (maybePartialUpdate) {
          setAllDevices((prev) => prev.map((entry) => (
            entry?.id === deviceId
              ? { ...entry, ...patch, id: entry.id }
              : entry
          )));

          setAttachedDevices((prev) => prev.map((entry) => (
            entry?.id === deviceId
              ? { ...entry, ...patch, id: entry.id }
              : entry
          )));
          break;
        }

        // Structural updates (assignment/capabilities changes) still require canonical reload.
        void loadBiosystemAndDevices();
        break;
      }
      case 'biosystem_updated': {
        const { biosystemId: updatedBiosystemId, biosystem: updatedBiosystem } = message.payload || {};
        if (updatedBiosystemId && updatedBiosystemId !== biosystemId) return;

        if (updatedBiosystem && typeof updatedBiosystem === 'object') {
          setBiosystem((prev) => ({ ...prev, ...updatedBiosystem }));
          break;
        }

        void loadBiosystemAndDevices();
        break;
      }
      default:
        break;
    }
  }, [attachedDevices, biosystemId, loadBiosystemAndDevices]);

  usePortalWebSocket({
    enabled: !!auth.user && !!auth.token && !!biosystem,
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

  usePortalPolling({
    enabled: !!auth.user && !!biosystem && !wsConnected,
    intervalMs: 30000,
    label: 'portal-biosystem-detail',
    run: useCallback(async () => {
      try {
        await loadBiosystemAndDevices();
      } finally {
        // no-op
      }
    }, [loadBiosystemAndDevices]),
    refreshOnVisible: true,
  });

  const activeTargets = useMemo(() => buildTargets(biosystem), [biosystem]);

  const assignableDevices = useMemo(() => {
    return allDevices.filter((device) => {
      if (!device) return false;
      if (device.biosystem_id) return false;
      if (!device.claimed_at) return false;
      return device.status === 'active';
    });
  }, [allDevices]);

  useEffect(() => {
    if (!showAssignModal) return;

    queueMicrotask(() => {
      if (assignableDevices.length === 0) {
        setAssignDeviceId('');
        return;
      }

      const hasCurrentSelection = assignableDevices.some((device) => device.id === assignDeviceId);
      if (!hasCurrentSelection) {
        setAssignDeviceId(assignableDevices[0].id);
      }
    });
  }, [assignDeviceId, assignableDevices, showAssignModal]);

  const handleAssignDevice = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl || !biosystemId || !assignDeviceId) return;

    setIsAssignMutating(true);
    setAssignError('');
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}/devices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: assignDeviceId }),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setAssignError(extractErrorMessage(payload, 'Failed to assign device to biosystem'));
        return;
      }

      setShowAssignModal(false);
      setAssignDeviceId('');
      await loadBiosystemAndDevices();
    } catch {
      setAssignError('Failed to assign device to biosystem');
    } finally {
      setIsAssignMutating(false);
    }
  }, [assignDeviceId, auth.user, authedFetch, biosystemId, coreApiBaseUrl, loadBiosystemAndDevices]);

  const handleUnassignDevice = useCallback(async (deviceId) => {
    if (!auth.user || !coreApiBaseUrl || !biosystemId || !deviceId) return;

    setUnassigningDeviceId(deviceId);
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}/devices/${deviceId}`, {
        method: 'DELETE',
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to unassign device from biosystem'));
        return;
      }

      await loadBiosystemAndDevices();
    } catch {
      setError('Failed to unassign device from biosystem');
    } finally {
      setUnassigningDeviceId('');
    }
  }, [auth.user, authedFetch, biosystemId, coreApiBaseUrl, loadBiosystemAndDevices]);

  const activeProbeEntries = useMemo(() => {
    return attachedDevices.flatMap((device) => {
      const readings = latestByDevice[device.id] || [];
      const targetKeys = Object.keys(activeTargets).sort(compareMetricKeys);

      return readings
        .filter((reading) => isOnline(reading?.timestamp))
        .map((reading, index) => {
          const metrics = extractNumericMeasurements(reading?.measurements);
          const measuredKeys = Object.keys(metrics).sort(compareMetricKeys);
          const measuredKeysLower = measuredKeys.map((key) => normalizeMetricKey(key));
          const orderedKeys = [
            ...targetKeys
              .filter((key) => measuredKeysLower.includes(normalizeMetricKey(key)))
              .map((key) => measuredKeys[measuredKeysLower.indexOf(normalizeMetricKey(key))]),
            ...measuredKeys.filter((key) => !targetKeys.some((targetKey) => normalizeMetricKey(targetKey) === normalizeMetricKey(key))),
          ];

          return {
            key: `${device.id}:${reading?.probe ?? reading?.sensorType ?? '__legacy'}`,
            probeKey: reading?.probe ?? '__legacy',
            probeLabel: reading?.probe || reading?.sensorType || `Probe ${index + 1}`,
            timestamp: reading?.timestamp || null,
            device,
            metrics,
            orderedKeys,
          };
        });
    });
  }, [activeTargets, attachedDevices, latestByDevice]);

  const lastActiveProbeReading = useMemo(() => {
    const timestamps = activeProbeEntries
      .map((entry) => (entry.timestamp ? new Date(entry.timestamp).getTime() : Number.NaN))
      .filter((value) => Number.isFinite(value));

    if (timestamps.length === 0) return null;
    return new Date(Math.max(...timestamps)).toISOString();
  }, [activeProbeEntries]);

  const visibleCombinedChartPoints = activeProbeEntries.length > 0 ? combinedChartPoints : [];

  useEffect(() => {
    if (!coreApiBaseUrl || attachedDevices.length === 0) return;

    const devicesWithActiveProbes = attachedDevices
      .map((device) => ({
        deviceId: device.id,
        activeProbeKeys: (latestByDevice[device.id] || [])
          .filter((reading) => isOnline(reading?.timestamp))
          .map((reading) => reading?.probe ?? '__legacy'),
      }))
      .filter((entry) => entry.activeProbeKeys.length > 0);

    if (devicesWithActiveProbes.length === 0) return;

    const rangeConfig = RANGES.find((entry) => entry.key === range) || RANGES[3];
    const from = new Date(Date.now() - rangeConfig.hours * 60 * 60 * 1000).toISOString();
    let cancelled = false;

    (async () => {
      setIsLoadingChart(true);
      try {
        const seriesList = await Promise.all(
          devicesWithActiveProbes.map(async ({ deviceId, activeProbeKeys }) => {
            try {
              const baseUrl = `${coreApiBaseUrl}/devices/${deviceId}/telemetry?from=${encodeURIComponent(from)}&limit=5000`;
              const records = await fetchAllTelemetryPages(authedFetch, baseUrl);
              return buildChartPoints(records, new Set(activeProbeKeys));
            } catch {
              return [];
            }
          })
        );

        if (!cancelled) {
          setCombinedChartPoints(buildCombinedChartPoints(seriesList));
        }
      } finally {
        if (!cancelled) {
          setIsLoadingChart(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attachedDevices, authedFetch, coreApiBaseUrl, latestByDevice, range]);

  if (auth.isLoading || isLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}><Spinner /> Loading biosystem...</div>;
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

  const speciesBadges = String(biosystem.species || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const parenMatch = part.match(/^([^()]+)\(([^)]+)\)$/);
      if (parenMatch) {
        return {
          key: part,
          latin: parenMatch[1].trim(),
          common: parenMatch[2].trim(),
        };
      }

      const dashParts = part.split(' - ').map((p) => p.trim()).filter(Boolean);
      if (dashParts.length === 2) {
        return {
          key: part,
          latin: dashParts[0],
          common: dashParts[1],
        };
      }

      return {
        key: part,
        latin: part,
        common: '',
      };
    });

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/biosystems" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to biosystems
      </Link>

      <section className={`${styles.activeHeader} ${styles.biosystemHeader}`}>
        <div>
          <h3 className={styles.activeTitle}>{biosystem.label || biosystem.name}</h3>
          {biosystem.description ? (
            <p className={styles.activeSub}>{biosystem.description}</p>
          ) : null}
        </div>
        {speciesBadges.length > 0 ? (
          <div className={styles.activeChips}>
            {speciesBadges.map((species) => (
              <span key={species.key} className={styles.activeSpeciesBadge}>
                <span className={styles.speciesLatin}>{species.latin}</span>
                {species.common ? <span className={styles.speciesCommon}>{species.common}</span> : null}
              </span>
            ))}
          </div>
        ) : null}
      </section>

      {error ? <p className={styles.message}>{error}</p> : null}

      <BiosystemDetailsForm
        biosystem={biosystem}
        onSaved={(updated) => setBiosystem((prev) => ({ ...prev, ...updated }))}
      />

      {attachedDevices
        .filter((d) => d?.capabilities?.lighting?.rgbStatus === 'enabled')
        .map((d) => (
          <RgbLightPanel
            key={d.id}
            deviceId={d.id}
            authedFetch={authedFetch}
            coreApiBaseUrl={coreApiBaseUrl}
          />
        ))}

      <section className={styles.attachedDevicesSection}>
        <h2 className={styles.attachedDevicesTitle}>Active Probe Metrics</h2>
        {activeProbeEntries.length === 0 ? (
          <div className={styles.noDataState}>
            <p className={styles.noDataStateTitle}>No active probes</p>
            <p className={styles.noDataStateSub}>Active probes will appear here as soon as fresh telemetry arrives.</p>
          </div>
        ) : (
          <div className={styles.probeStack}>
            {activeProbeEntries.map((entry) => (
              <section key={entry.key} className={styles.probeBlock}>
                <div className={styles.probeBlockHeader}>
                  <span className={styles.probeBlockTitle}>
                    <MdOutlineSensors aria-hidden="true" /> {entry.probeLabel}
                  </span>
                  <span className={styles.probeBlockTime}>
                    {entry.device.label || entry.device.device_type}
                    {entry.timestamp ? ` · ${relativeTime(entry.timestamp)}` : ''}
                  </span>
                </div>
                {entry.orderedKeys.length === 0 ? (
                  <p className={styles.message}>No numeric readings.</p>
                ) : (
                  <div className={styles.biosystemMetricsRow}>
                    {entry.orderedKeys.map((metric) => (
                      <MetricCard
                        key={`${entry.key}:${metric}`}
                        icon={getMetricIcon(metric)}
                        metricKey={metric}
                        label={toMetricLabel(metric)}
                        value={entry.metrics[metric]}
                        unit={activeTargets?.[metric.toLowerCase()]?.unit ?? ''}
                        unitFactor={activeTargets?.[metric.toLowerCase()]?.unitFactor ?? 1}
                        target={activeTargets?.[metric.toLowerCase()]}
                        format={activeTargets?.[metric.toLowerCase()]?.precision ?? 1}
                      />
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </section>

      <section className={styles.attachedDevicesSection}>
        <h2 className={styles.attachedDevicesTitle}>Temperature & Humidity Trend</h2>
        <article className={styles.chartCard}>
          <header className={styles.chartHead}>
            <div>
              <p className={styles.panelTitle}>Combined active probe telemetry</p>
              <p className={styles.chartSub}>
                {activeProbeEntries.length} active {activeProbeEntries.length === 1 ? 'probe' : 'probes'}
                {lastActiveProbeReading ? ` · Last reading ${new Date(lastActiveProbeReading).toLocaleString('hr-HR')}` : ''}
              </p>
            </div>
            <div className={styles.rangeRow} role="tablist" aria-label="Time range">
              {RANGES.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  role="tab"
                  aria-selected={range === option.key}
                  onClick={() => setRange(option.key)}
                  className={`${styles.rangeButton} ${range === option.key ? styles.rangeButtonActive : ''}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </header>
          {isLoadingChart ? (
            <p className={styles.message}>Loading telemetry...</p>
          ) : visibleCombinedChartPoints.length === 0 ? (
            <p className={styles.message}>No temperature or humidity telemetry in the selected range.</p>
          ) : (
            <TelemetryChart points={visibleCombinedChartPoints} targets={activeTargets} height={320} />
          )}
        </article>
      </section>

      <section className={styles.attachedDevicesSection}>
        <div className={styles.attachedDevicesHeader}>
          <h2 className={styles.attachedDevicesTitle}>Attached Devices</h2>
          <div className={styles.attachedDevicesActions}>
            <button
              type="button"
              className={styles.bsPrimaryBtn}
              onClick={() => {
                setAssignError('');
                setShowAssignModal(true);
              }}
            >
              <FiLink2 size={14} aria-hidden="true" />
              <span>Add Device</span>
            </button>
          </div>
        </div>
        {attachedDevices.length === 0 ? (
          <div className={styles.noDataState}>
            <p className={styles.noDataStateTitle}>No devices assigned</p>
            <p className={styles.noDataStateSub}>Pair a device and assign it to this biosystem.</p>
          </div>
        ) : (
          <div className={styles.deviceTiles}>
            {attachedDevices.map((d) => (
              <div key={d.id} className={styles.attachedDeviceCard}>
                <DeviceTile
                  device={d}
                  biosystemMap={{ [biosystem.id]: biosystem }}
                  isOnline={isOnline}
                  relativeTime={relativeTime}
                />
                
              </div>
            ))}
          </div>
        )}
      </section>

      {showAssignModal ? (
        <div
          className={styles.deviceModalOverlay}
          onClick={(event) => {
            if (event.target === event.currentTarget && !isAssignMutating) {
              setShowAssignModal(false);
              setAssignError('');
            }
          }}
        >
          <div
            className={styles.deviceConfirmModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-device-title"
            aria-describedby="assign-device-description"
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}>
                  <FiLink2 size={16} aria-hidden="true" />
                </span>
                <div>
                  <p id="assign-device-title" className={styles.panelTitle}>Assign Device</p>
                  <p className={styles.deviceConfirmModalKicker}>Attach an active claimed device</p>
                </div>
              </div>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={() => {
                  setShowAssignModal(false);
                  setAssignError('');
                }}
                aria-label="Close dialog"
                disabled={isAssignMutating}
              >
                <FiX aria-hidden="true" />
              </button>
            </header>

            <div className={styles.deviceConfirmModalBody}>
              {assignableDevices.length === 0 ? (
                <p id="assign-device-description" className={styles.deviceConfirmModalText}>
                  There are no eligible devices to assign. Claim a device first, and ensure it is active and not already assigned to another biosystem.
                </p>
              ) : (
                <>
                  <p id="assign-device-description" className={styles.deviceConfirmModalText}>
                    Select one of your unassigned active devices and attach it to this biosystem.
                  </p>
                  <label className={styles.bsField}>
                    <span className={styles.bsLabel}>Available device</span>
                    <select
                      className={styles.bsSelect}
                      value={assignDeviceId}
                      onChange={(event) => setAssignDeviceId(event.target.value)}
                      disabled={isAssignMutating}
                    >
                      {assignableDevices.map((device) => (
                        <option key={device.id} value={device.id}>
                          {device.label || device.device_type} ({device.device_type})
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              {assignError ? <p className={styles.message}>{assignError}</p> : null}

              <div className={styles.deviceConfirmModalActions}>
                <button
                  type="button"
                  className={styles.ghostButton}
                  onClick={() => {
                    setShowAssignModal(false);
                    setAssignError('');
                  }}
                  disabled={isAssignMutating}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.ghostButton}
                  onClick={() => {
                    void handleAssignDevice();
                  }}
                  disabled={isAssignMutating || assignableDevices.length === 0 || !assignDeviceId}
                >
                  <FiLink2 size={14} aria-hidden="true" />
                  <span>{isAssignMutating ? 'Assigning...' : 'Assign Device'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

    </div>
  );
}
