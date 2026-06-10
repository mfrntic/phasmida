'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiActivity, FiAlertTriangle, FiArrowLeft, FiGitBranch, FiInfo, FiThermometer, FiTrash2 } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import { isDeviceOnline, isOnline, relativeTime } from '../utils';
import { extractErrorMessage, parseJsonSafe } from '../../utils/api';
import BiosystemDetailsForm from './BiosystemDetailsForm';
import LightingControlTabs from '../../devices/[id]/components/LightingControlTabs';
import Spinner from '../../components/Spinner';
import useBiosystemDetailData from './useBiosystemDetailData';
import ActiveProbeMetricsSection from './ActiveProbeMetricsSection';
import CombinedTelemetrySection from './CombinedTelemetrySection';
import AttachedDevicesSection from './AttachedDevicesSection';
import AssignDeviceModal from './AssignDeviceModal';
import AlertsPanel from '../../components/AlertsPanel';
import PortalModalShell from '../../components/PortalModalShell';
import SectionHeaderRow from '../../components/SectionHeaderRow';
import DerivedBiosystemsList from '../DerivedBiosystemsList';
import { useIncrementalChartData } from '../../utils/useIncrementalChartData';
import { toMetricLabel } from '../../utils/metrics';

const RANGES = [
  { key: '1h', label: '1h', hours: 1, targetPoints: 120 },
  { key: '3h', label: '3h', hours: 3, targetPoints: 240 },
  { key: '6h', label: '6h', hours: 6, targetPoints: 360 },
  { key: '24h', label: '24h', hours: 24, targetPoints: 720 },
  { key: '7d', label: '7d', hours: 24 * 7, targetPoints: 1000 },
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

function collectDescendantIds(nodes, targetId) {
  if (!Array.isArray(nodes)) return new Set();

  const findNode = (items) => {
    for (const item of items) {
      if (String(item?.id || '') === String(targetId || '')) return item;
      const found = findNode(item?.children || []);
      if (found) return found;
    }
    return null;
  };

  const root = findNode(nodes);
  const ids = new Set();
  if (!root) return ids;

  const walk = (item) => {
    const children = Array.isArray(item?.children) ? item.children : [];
    children.forEach((child) => {
      ids.add(String(child.id));
      walk(child);
    });
  };

  walk(root);
  return ids;
}

function flattenTreeOptions(nodes, options = []) {
  if (!Array.isArray(nodes)) return options;
  nodes.forEach((node, index) => {
    const nodeId = String(node?.id ?? node?._id ?? '').trim();
    if (nodeId) {
      options.push({ id: nodeId, label: node.label || node.name || 'Untitled' });
    } else {
      options.push({ id: `__tree-node-${index}`, label: node?.label || node?.name || 'Untitled' });
    }
    flattenTreeOptions(node?.children || [], options);
  });
  return options;
}

export default function BiosystemDetailPage() {
  const params = useParams();
  const router = useRouter();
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
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignDeviceId, setAssignDeviceId] = useState('');
  const [dismissingAlertId, setDismissingAlertId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [bottomStripUiByDevice, setBottomStripUiByDevice] = useState({});
  const {
    biosystem,
    setBiosystem,
    attachedDevices,
    allDevices,
    alerts,
    setAlerts,
    latestByDevice,
    lineageTree,
    isLoading,
    error,
    setError,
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

  const updateBottomStripState = useCallback((deviceId, patch) => {
    if (!deviceId) return;

    setBottomStripUiByDevice((prev) => {
      const current = prev[deviceId] || {};
      return {
        ...prev,
        [deviceId]: {
          active: current.active === true,
          color: typeof current.color === 'string' ? current.color : '#1E90FF',
          isMutating: current.isMutating === true,
          error: typeof current.error === 'string' ? current.error : '',
          notice: typeof current.notice === 'string' ? current.notice : '',
          ...patch,
        },
      };
    });
  }, []);

  const getBottomStripState = useCallback((deviceId) => {
    const current = bottomStripUiByDevice[deviceId] || {};
    return {
      active: current.active === true,
      color: typeof current.color === 'string' ? current.color : '#1E90FF',
      isMutating: current.isMutating === true,
      error: typeof current.error === 'string' ? current.error : '',
      notice: typeof current.notice === 'string' ? current.notice : '',
    };
  }, [bottomStripUiByDevice]);

  const handleBottomStripApply = useCallback(async (targetDeviceId, { active, color }) => {
    if (!coreApiBaseUrl || !targetDeviceId) return;

    const normalizedColor = typeof color === 'string' ? color.trim().toUpperCase() : '';
    if (!/^#[0-9A-F]{6}$/.test(normalizedColor)) {
      updateBottomStripState(targetDeviceId, {
        error: 'Color must be in #RRGGBB format.',
        notice: '',
      });
      return;
    }

    updateBottomStripState(targetDeviceId, {
      isMutating: true,
      error: '',
      notice: '',
    });

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${targetDeviceId}/commands/set-led`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: active === true, color: normalizedColor })
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        updateBottomStripState(targetDeviceId, {
          isMutating: false,
          error: extractErrorMessage(payload, 'Failed to send bottom strip command'),
          notice: '',
        });
        return;
      }

      updateBottomStripState(targetDeviceId, {
        active: active === true,
        color: normalizedColor,
        isMutating: false,
        error: '',
        notice: active ? 'Bottom strip command sent (ON).' : 'Bottom strip command sent (OFF).',
      });
    } catch {
      updateBottomStripState(targetDeviceId, {
        isMutating: false,
        error: 'Failed to send bottom strip command',
        notice: '',
      });
    }
  }, [authedFetch, coreApiBaseUrl, updateBottomStripState]);

  async function handleAssignDevice() {
    if (!assignDeviceId) return;
    const success = await assignDeviceToBiosystem(assignDeviceId);
    if (!success) return;

    setShowAssignModal(false);
    setAssignDeviceId('');
  }

  const dismissAlert = useCallback(async (alertId) => {
    if (!alertId || !coreApiBaseUrl) return;
    setDismissingAlertId(alertId);
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/alerts/${alertId}`, { method: 'DELETE' });
      if (!response.ok) {
        const payload = await parseJsonSafe(response);
        setError(extractErrorMessage(payload, 'Failed to dismiss alert'));
        return;
      }
      setAlerts((prev) => prev.filter((alert) => alert.id !== alertId && alert._id !== alertId));
    } catch {
      setError('Failed to dismiss alert');
    } finally {
      setDismissingAlertId((prev) => (prev === alertId ? null : prev));
    }
  }, [authedFetch, coreApiBaseUrl, setAlerts, setError]);

  const dismissAllAlerts = useCallback(async () => {
    if (!coreApiBaseUrl || alerts.length === 0) return;
    setDismissingAlertId('all');
    try {
      const responses = await Promise.all(
        alerts.map((alert) => authedFetch(`${coreApiBaseUrl}/alerts/${alert.id}`, { method: 'DELETE' }))
      );
      if (!responses.every((response) => response.ok)) {
        setError('Some alerts failed to dismiss');
        return;
      }
      setAlerts([]);
    } catch {
      setError('Failed to dismiss all alerts');
    } finally {
      setDismissingAlertId(null);
    }
  }, [alerts, authedFetch, coreApiBaseUrl, setAlerts, setError]);

  const openDeleteModal = useCallback(() => {
    setDeleteError('');
    setShowDeleteModal(true);
  }, [setDeleteError, setShowDeleteModal]);

  const closeDeleteModal = useCallback(() => {
    if (isDeleting) return;
    setShowDeleteModal(false);
    setDeleteError('');
  }, [isDeleting, setDeleteError, setShowDeleteModal]);

  const handleDeleteBiosystem = useCallback(async () => {
    if (!biosystemId || !coreApiBaseUrl || isDeleting) return;

    setIsDeleting(true);
    setDeleteError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}`, { method: 'DELETE' });
      if (!response.ok) {
        const payload = await parseJsonSafe(response);
        setDeleteError(extractErrorMessage(payload, 'Failed to delete biosystem'));
        return;
      }

      setShowDeleteModal(false);
      router.push('/portal/biosystems');
    } catch {
      setDeleteError('Failed to delete biosystem');
    } finally {
      setIsDeleting(false);
    }
  }, [authedFetch, biosystemId, coreApiBaseUrl, isDeleting, router, setDeleteError, setShowDeleteModal]);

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

  const getChartFromIso = useCallback(
    () => new Date(Date.now() - rangeConfig.hours * 60 * 60 * 1000).toISOString(),
    [rangeConfig.hours]
  );

  const fullFetchCombinedTelemetry = useCallback(async () => {
    const fromIso = getChartFromIso();
    const seriesList = await Promise.all(
      devicesWithActiveProbes.map(async ({ deviceId, activeProbeKeys }) => {
        try {
          const url = `${coreApiBaseUrl}/devices/${deviceId}/telemetry/aggregated?from=${encodeURIComponent(fromIso)}&targetPoints=${rangeConfig.targetPoints}`;
          const response = await authedFetch(url);
          const payload = await parseJsonSafe(response);
          const records = response.ok && Array.isArray(payload?.data) ? payload.data : [];
          return buildChartPoints(records, new Set(activeProbeKeys));
        } catch {
          return [];
        }
      })
    );

    return buildCombinedChartPoints(seriesList);
  }, [authedFetch, coreApiBaseUrl, devicesWithActiveProbes, getChartFromIso, rangeConfig.targetPoints]);

  const incrementalCombinedPoints = useMemo(() => {
    if (devicesWithActiveProbes.length === 0) return null;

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
    return incomingPoints.length > 0 ? incomingPoints : null;
  }, [devicesWithActiveProbes, latestByDevice]);

  const hasIncrementalCombinedPoints = useCallback(
    (incoming) => Array.isArray(incoming) && incoming.length > 0,
    []
  );

  const mergeIncrementalCombinedPoints = useCallback(
    (previous, incoming) => {
      const fromIso = new Date(Date.now() - rangeConfig.hours * 60 * 60 * 1000).toISOString();
      return mergeCombinedChartPoints(previous, incoming, fromIso);
    },
    [rangeConfig.hours]
  );

  const {
    data: combinedChartPoints,
    isLoading: isLoadingChart,
  } = useIncrementalChartData({
    enabled: !!coreApiBaseUrl && attachedDevices.length > 0 && devicesWithActiveProbes.length > 0,
    fetchKey: chartFetchKey,
    fullFetch: fullFetchCombinedTelemetry,
    incrementalData: incrementalCombinedPoints,
    hasIncrementalData: hasIncrementalCombinedPoints,
    mergeData: mergeIncrementalCombinedPoints,
    initialData: [],
    showLoaderOnFirstLoad: true,
  });

  const visibleCombinedChartPoints = activeProbeEntries.length > 0 ? combinedChartPoints : [];

  const cameraDevice = useMemo(() => {
    return attachedDevices.find((device) => device?.device_type === 'camera');
  }, [attachedDevices]);

  const derivedChildren = useMemo(() => {
    return Array.isArray(biosystem?.children) ? biosystem.children : [];
  }, [biosystem]);

  const hasAttachedDevices = attachedDevices.length > 0;

  const parentOptions = useMemo(() => {
    const descendants = collectDescendantIds(lineageTree, biosystem?.id);
    const all = flattenTreeOptions(lineageTree, []);
    return all.filter((option) => option.id !== String(biosystem?.id || '') && !descendants.has(option.id));
  }, [biosystem?.id, lineageTree]);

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
          {Array.isArray(biosystem.ancestors) && biosystem.ancestors.length > 0 ? (
            <p className={styles.activeSub}>
              Lineage: {biosystem.ancestors.map((item) => item.label).join(' > ')} {'>'} {biosystem.label || biosystem.name}
            </p>
          ) : (
            <p className={styles.activeSub}>Lineage: Root biosystem</p>
          )}
        </div>
        <div className={styles.activeChips}>
          <button
            type="button"
            className={styles.iconGhostButton}
            onClick={() => {
              router.push(`/portal/biosystems/new?deriveFrom=${encodeURIComponent(biosystem.id)}`);
            }}
            aria-label="Derive child biosystem from this one"
            title="Derive child biosystem from this one"
          >
            <FiGitBranch aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${styles.iconGhostButton} ${styles.iconGhostButtonDanger}`}
            onClick={() => {
              openDeleteModal();
            }}
            disabled={isDeleting}
            aria-label="Delete biosystem"
            title="Delete biosystem"
          >
            {isDeleting ? '...' : <FiTrash2 aria-hidden="true" />}
          </button>
          {typeof biosystem.child_count === 'number' && biosystem.child_count > 0 ? (
            <span className={styles.deviceCountBadge}>{biosystem.child_count} derived</span>
          ) : null}
          {speciesBadges.length > 0 ? (
            <>
            {speciesBadges.map((species, index) => (
              <span key={species.key || `species-${index}`} className={styles.activeSpeciesBadge}>
                <span className={styles.speciesLatin}>{species.latin}</span>
                {species.common ? <span className={styles.speciesCommon}>{species.common}</span> : null}
              </span>
            ))}
            </>
          ) : null}
        </div>
      </section>

      {error ? <p className={styles.message}>{error}</p> : null}

      <BiosystemDetailsForm
        biosystem={biosystem}
        onSaved={(updated) => setBiosystem((prev) => ({ ...prev, ...updated }))}
        cameraDevice={cameraDevice}
        parentOptions={parentOptions}
      />

      {derivedChildren.length > 0 ? (
        <section className={styles.attachedDevicesSection}>
          <SectionHeaderRow
            title="Derived Biosystems"
            rightContent={(
              <span className={styles.deviceCountBadge}>{derivedChildren.length} derived</span>
            )}
          />
          <DerivedBiosystemsList items={derivedChildren} />
        </section>
      ) : null}

      {attachedDevices
        .filter((d) => d?.capabilities?.lighting?.rgbStatus === 'enabled')
        .map((d, index) => {
          const resolvedDeviceId = d.id || d._id || d.mac_address || `lighting-device-${index}`;
          return (
          <LightingControlTabs
            key={resolvedDeviceId}
            deviceId={resolvedDeviceId}
            authedFetch={authedFetch}
            coreApiBaseUrl={coreApiBaseUrl}
            bottomStripActive={getBottomStripState(resolvedDeviceId).active}
            bottomStripColor={getBottomStripState(resolvedDeviceId).color}
            isBottomStripMutating={getBottomStripState(resolvedDeviceId).isMutating}
            bottomStripError={getBottomStripState(resolvedDeviceId).error}
            bottomStripNotice={getBottomStripState(resolvedDeviceId).notice}
            onBottomStripApply={(nextState) => {
              void handleBottomStripApply(resolvedDeviceId, nextState);
            }}
          />
          );
        })}

      {hasAttachedDevices ? (
        <>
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

          <AlertsPanel
            alerts={alerts}
            dismissingAlertId={dismissingAlertId}
            onDismissAlert={dismissAlert}
            onDismissAllAlerts={dismissAllAlerts}
          />
        </>
      ) : null}

      <AttachedDevicesSection
        attachedDevices={attachedDevices}
        biosystem={biosystem}
        onOpenAssignModal={() => {
          clearAssignError();
          setShowAssignModal(true);
        }}
        isDeviceOnline={isDeviceOnline}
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

      <PortalModalShell
        isOpen={showDeleteModal}
        onClose={closeDeleteModal}
        closeDisabled={isDeleting}
        titleId="delete-biosystem-title"
        kicker="Danger zone"
        title="Delete biosystem?"
        icon={<FiAlertTriangle size={18} aria-hidden="true" />}
        iconToneClassName="rgbVerifyIconError"
        modalClassName={styles.deviceConfirmModal}
        bodyClassName={styles.deviceConfirmModalBody}
        footer={(
          <div className={styles.deviceConfirmModalActions}>
            <button
              type="button"
              className={styles.ghostButton}
              onClick={closeDeleteModal}
              disabled={isDeleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
              onClick={() => {
                void handleDeleteBiosystem();
              }}
              disabled={isDeleting}
            >
              <FiTrash2 aria-hidden="true" />
              <span>{isDeleting ? 'Deleting...' : 'Delete biosystem'}</span>
            </button>
          </div>
        )}
      >
        <p className={styles.deviceConfirmModalText} id="delete-biosystem-description">
          This will permanently delete <strong>{biosystem.label || biosystem.name}</strong> and unassign every device attached to it.
          The action cannot be undone.
        </p>

        {biosystem.child_count > 0 ? (
          <div className={styles.deviceConfirmModalMeta}>
            <span className={styles.deviceConfirmModalMetaLabel}>Derived biosystems</span>
            <span className={styles.deviceConfirmModalMetaValue}>
              {biosystem.child_count} linked biosystem{biosystem.child_count === 1 ? '' : 's'} must be removed first.
            </span>
          </div>
        ) : null}

        <div className={styles.deviceConfirmModalMeta}>
          <span className={styles.deviceConfirmModalMetaLabel}>What happens next</span>
          <span className={styles.deviceConfirmModalMetaValue}>
            Devices are detached from this biosystem, and the biosystem is removed from your portal.
          </span>
        </div>

        <div className={styles.deleteBiosystemInfoCallout}>
          <FiInfo size={16} aria-hidden="true" className={styles.deleteBiosystemInfoIcon} />
          <p className={styles.deleteBiosystemInfoText}>
            If you only want to reorganize the setup, use <strong>Derive new biosystem</strong> instead of deleting.
          </p>
        </div>

        {deleteError ? <p className={styles.bsError}>{deleteError}</p> : null}
      </PortalModalShell>

    </div>
  );
}
