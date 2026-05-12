'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiActivity, FiArrowLeft, FiThermometer } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import { isOnline, relativeTime } from '../utils';
import BiosystemDetailsForm from './BiosystemDetailsForm';
import RgbLightPanel from '../../devices/[id]/components/RgbLightPanel';
import Spinner from '../../components/Spinner';
import useBiosystemDetailData from './useBiosystemDetailData';
import ActiveProbeMetricsSection from './ActiveProbeMetricsSection';
import CombinedTelemetrySection from './CombinedTelemetrySection';
import AttachedDevicesSection from './AttachedDevicesSection';
import AssignDeviceModal from './AssignDeviceModal';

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

function mergeCombinedChartPoints(existingPoints, incomingPoints, fromIso) {
  const fromMs = new Date(fromIso).getTime();
  const merged = new Map();

  for (const point of existingPoints || []) {
    const timestampMs = new Date(point.timestamp).getTime();
    if (!Number.isFinite(timestampMs) || timestampMs < fromMs) continue;
    merged.set(point.timestamp, point);
  }

  for (const point of incomingPoints || []) {
    const timestampMs = new Date(point.timestamp).getTime();
    if (!Number.isFinite(timestampMs) || timestampMs < fromMs) continue;
    merged.set(point.timestamp, point);
  }

  return Array.from(merged.values()).sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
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
  const [combinedChartPoints, setCombinedChartPoints] = useState([]);
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [hasLoadedChartOnce, setHasLoadedChartOnce] = useState(false);
  const chartFetchKeyRef = useRef('');
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignDeviceId, setAssignDeviceId] = useState('');
  const {
    biosystem,
    setBiosystem,
    attachedDevices,
    allDevices,
    latestByDevice,
    isLoading,
    error,
    assignDeviceToBiosystem,
    assignError,
    clearAssignError,
    isAssignMutating,
  } = useBiosystemDetailData({
    auth,
    authedFetch,
    coreApiBaseUrl,
    biosystemId,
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

  async function handleAssignDevice() {
    if (!assignDeviceId) return;
    const success = await assignDeviceToBiosystem(assignDeviceId);
    if (!success) return;

    setShowAssignModal(false);
    setAssignDeviceId('');
  }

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

  const rangeConfig = useMemo(
    () => RANGES.find((entry) => entry.key === range) || RANGES[3],
    [range]
  );

  const devicesWithActiveProbes = useMemo(() => {
    return attachedDevices
      .map((device) => ({
        deviceId: device.id,
        activeProbeKeys: (latestByDevice[device.id] || [])
          .filter((reading) => isOnline(reading?.timestamp))
          .map((reading) => reading?.probe ?? '__legacy')
          .sort(),
      }))
      .filter((entry) => entry.activeProbeKeys.length > 0);
  }, [attachedDevices, latestByDevice]);

  const chartFetchKey = useMemo(() => {
    const probesKey = devicesWithActiveProbes
      .map((entry) => `${entry.deviceId}:${entry.activeProbeKeys.join(',')}`)
      .sort()
      .join('|');
    return `${range}|${probesKey}`;
  }, [devicesWithActiveProbes, range]);

  useEffect(() => {
    if (!coreApiBaseUrl || attachedDevices.length === 0) return;
    const fromIso = new Date(Date.now() - rangeConfig.hours * 60 * 60 * 1000).toISOString();

    if (devicesWithActiveProbes.length === 0) {
      chartFetchKeyRef.current = chartFetchKey;
      return;
    }

    if (chartFetchKeyRef.current === chartFetchKey) return;

    chartFetchKeyRef.current = chartFetchKey;
    let cancelled = false;
    const shouldShowLoader = !hasLoadedChartOnce;

    (async () => {
      if (shouldShowLoader) {
        setIsLoadingChart(true);
      }
      try {
        const seriesList = await Promise.all(
          devicesWithActiveProbes.map(async ({ deviceId, activeProbeKeys }) => {
            try {
              const baseUrl = `${coreApiBaseUrl}/devices/${deviceId}/telemetry?from=${encodeURIComponent(fromIso)}&limit=5000`;
              const records = await fetchAllTelemetryPages(authedFetch, baseUrl);
              return buildChartPoints(records, new Set(activeProbeKeys));
            } catch {
              return [];
            }
          })
        );

        if (!cancelled) {
          setCombinedChartPoints(buildCombinedChartPoints(seriesList));
          setHasLoadedChartOnce(true);
        }
      } finally {
        if (!cancelled && shouldShowLoader) {
          setIsLoadingChart(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attachedDevices.length, authedFetch, chartFetchKey, coreApiBaseUrl, devicesWithActiveProbes, hasLoadedChartOnce, rangeConfig.hours]);

  useEffect(() => {
    if (devicesWithActiveProbes.length === 0) return;
    const fromIso = new Date(Date.now() - rangeConfig.hours * 60 * 60 * 1000).toISOString();

    const incrementalSeriesList = devicesWithActiveProbes.map(({ deviceId, activeProbeKeys }) => {
      const activeProbeSet = new Set(activeProbeKeys);
      const readings = latestByDevice[deviceId] || [];

      return readings
        .filter((reading) => {
          if (!isOnline(reading?.timestamp)) return false;
          const probeKey = reading?.probe ?? '__legacy';
          return activeProbeSet.has(probeKey);
        })
        .map((reading) => ({
          timestamp: reading?.timestamp,
          ...extractNumericMeasurements(reading?.measurements),
        }))
        .filter((point) => point?.timestamp);
    });

    const incomingPoints = buildCombinedChartPoints(incrementalSeriesList);
    if (incomingPoints.length === 0) return;

    queueMicrotask(() => {
      setCombinedChartPoints((previous) => mergeCombinedChartPoints(previous, incomingPoints, fromIso));
    });
  }, [devicesWithActiveProbes, latestByDevice, rangeConfig.hours]);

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

      <ActiveProbeMetricsSection
        activeProbeEntries={activeProbeEntries}
        activeTargets={activeTargets}
        getMetricIcon={getMetricIcon}
        toMetricLabel={toMetricLabel}
        relativeTime={relativeTime}
      />

      <CombinedTelemetrySection
        activeProbeEntries={activeProbeEntries}
        lastActiveProbeReading={lastActiveProbeReading}
        ranges={RANGES}
        range={range}
        onChangeRange={setRange}
        isLoadingChart={isLoadingChart}
        visibleCombinedChartPoints={visibleCombinedChartPoints}
        activeTargets={activeTargets}
      />

      <AttachedDevicesSection
        attachedDevices={attachedDevices}
        biosystem={biosystem}
        onOpenAssignModal={() => {
          clearAssignError();
          setShowAssignModal(true);
        }}
        isOnline={isOnline}
        relativeTime={relativeTime}
      />

      <AssignDeviceModal
        show={showAssignModal}
        isAssignMutating={isAssignMutating}
        assignableDevices={assignableDevices}
        assignDeviceId={assignDeviceId}
        onAssignDeviceIdChange={setAssignDeviceId}
        onClose={() => {
          setShowAssignModal(false);
          clearAssignError();
        }}
        onAssign={() => {
          void handleAssignDevice();
        }}
        assignError={assignError}
      />

    </div>
  );
}
