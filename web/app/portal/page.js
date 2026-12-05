'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FiArrowRight,
  FiActivity,
  FiCamera,
  FiCameraOff,
  FiCheck,
  FiClipboard,
  FiCpu,
  FiEye,
  FiEyeOff,
  FiGitBranch,
  FiImage,
  FiLayout,
  FiRotateCcw,
  FiSun,
  FiThermometer,
} from 'react-icons/fi';
import { MdOutlineWaterDrop, MdOutlineSensors } from 'react-icons/md';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalWebSocket } from '@/lib/use-portal-websocket';
import styles from './portal.module.css';
import CareLogPanel from './components/CareLogPanel';
import BiosystemSummaryPanel from './components/BiosystemSummaryPanel';
import DashHero from './components/DashHero';
import MetricCard from './components/MetricCard';
import Image from 'next/image';
import DashboardLayout from './components/DashboardLayout';
import TerrariumSwitcher, { DerivedSwitcher } from './components/TerrariumSwitcher';
import VideoStreamCard from './components/VideoStreamCard';
import Spinner from './components/Spinner';
import RgbControlsPanel from './components/RgbControlsPanel';
import { isDeviceOnline, isOnline, relativeTime } from './biosystems/utils';
import { usePortalPolling } from '@/lib/use-portal-polling';
import { useDashboardLayout } from '@/lib/use-dashboard-layout';
import { mergeProbeReadings } from './utils/telemetry';
import { toMetricLabel } from './utils/metrics';
import { isRgbUsable } from './devices/capabilities';

const DEFAULT_TARGETS = {
  temperature: { min: 20, max: 30, unit: '°C' },
  humidity: { min: 40, max: 80, unit: '%' },
};

const METRIC_ICONS = {
  temperature: FiThermometer,
  humidity: MdOutlineWaterDrop,
};

const DASHBOARD_PANEL_IDS = ['probes', 'summary', 'camera', 'lighting', 'careLog'];

const METRIC_PRIORITY = ['temperature', 'humidity', 'pressure', 'iaq', 'co2', 'tvoc', 'light', 'illuminance'];
const PROBE_PRIORITY = ['enviii', 'envpro', 'soil', 'light'];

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

function normalizeProbeText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[^a-z0-9]+/gi, '').toLowerCase();
}

function getProbePriority(reading) {
  const probe = normalizeProbeText(reading?.probe || '');
  const sensorType = normalizeProbeText(reading?.sensorType || '');
  const merged = `${probe} ${sensorType}`;
  for (let i = 0; i < PROBE_PRIORITY.length; i += 1) {
    if (merged.includes(PROBE_PRIORITY[i])) return i;
  }
  return Number.MAX_SAFE_INTEGER;
}

function compareProbeReadings(a, b) {
  const pa = getProbePriority(a);
  const pb = getProbePriority(b);
  if (pa !== pb) return pa - pb;
  const na = String(a?.probe || a?.sensorType || '').toLowerCase();
  const nb = String(b?.probe || b?.sensorType || '').toLowerCase();
  return na.localeCompare(nb);
}

function isHiddenSoilAuxMetric(metric) {
  const normalized = normalizeMetricKey(metric);
  return normalized === 'soilmoistureraw' || normalized === 'soilmoisturedry';
}

async function parseJsonSafe(response) {
  try { return await response.json(); } catch { return null; }
}

function extractNumericMeasurements(measurements) {
  if (!measurements || typeof measurements !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(measurements)) {
    if (isHiddenSoilAuxMetric(k)) continue;
    if (typeof v === 'number') out[k] = v;
    else if (v && typeof v === 'object' && typeof v.value === 'number') out[k] = v.value;
  }
  return out;
}

function buildTargets(biosystem) {
  if (!biosystem || !Array.isArray(biosystem.targets) || biosystem.targets.length === 0) {
    return DEFAULT_TARGETS;
  }
  const result = {};
  for (const t of biosystem.targets) {
    if (!t.metric) continue;
    result[t.metric.toLowerCase()] = {
      min: t.min ?? null,
      max: t.max ?? null,
      unit: t.unit ?? '',
      ...(t.unitFactor != null && { unitFactor: t.unitFactor }),
      ...(t.precision != null && { precision: t.precision }),
    };
  }
  for (const [metric, defaults] of Object.entries(DEFAULT_TARGETS)) {
    if (!result[metric]) result[metric] = defaults;
  }
  return result;
}

export default function PortalHomePage() {
  const forceCameraPreviewMode = false;

  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [biosystems, setBiosystems] = useState([]);
  const [devices, setDevices] = useState([]);
  const [latestByDevice, setLatestByDevice] = useState({});
  const [activeBiosystemId, setActiveBiosystemId] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const inFlightRef = useRef(null);
  const dashboardLayout = useDashboardLayout(DASHBOARD_PANEL_IDS);
  const [isEditingLayout, setIsEditingLayout] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return;
    if (inFlightRef.current) return inFlightRef.current;

    const run = async () => {
      try {
        const [bsRes, devRes, alertsRes] = await Promise.all([
          authedFetch(`${coreApiBaseUrl}/biosystem/`),
          authedFetch(`${coreApiBaseUrl}/devices/`),
          authedFetch(`${coreApiBaseUrl}/alerts?resolved=false&limit=20`),
        ]);

        const [bsPayload, devPayload, alertsPayload] = await Promise.all([
          parseJsonSafe(bsRes),
          parseJsonSafe(devRes),
          parseJsonSafe(alertsRes),
        ]);

        const bsList = bsRes.ok && Array.isArray(bsPayload) ? bsPayload : null;
        const devList = devRes.ok && Array.isArray(devPayload) ? devPayload : null;
        const alertsList = alertsRes.ok && Array.isArray(alertsPayload?.alerts)
          ? alertsPayload.alerts.map((a) => ({ ...a, id: a._id }))
          : null;

        if (bsList) {
          setBiosystems(bsList);
          if (bsList.length > 0) {
            const ids = new Set(bsList.map((b) => String(b.id)));
            const firstRoot = bsList.find((b) => !b.parent_id || !ids.has(String(b.parent_id))) || bsList[0];
            setActiveBiosystemId((prev) => (prev && bsList.find((b) => b.id === prev)) ? prev : firstRoot.id);
          }
        }

        if (devList) {
          setDevices(devList);

          const attached = devList.filter((d) => d.biosystem_id);
          const entries = await Promise.all(
            attached.map(async (d) => {
              try {
                const r = await authedFetch(`${coreApiBaseUrl}/devices/${d.id}/telemetry/latest`);
                const p = await parseJsonSafe(r);
                return [d.id, r.ok && Array.isArray(p) ? p : []];
              } catch { return [d.id, []]; }
            })
          );
          setLatestByDevice(Object.fromEntries(entries));
        }

        if (alertsList) {
          setAlerts(alertsList);
        }

        if (!bsRes.ok && !devRes.ok && !alertsRes.ok) {
          setError('Failed to load dashboard');
          return;
        }

        setError('');
      } catch {
        setError('Failed to load dashboard');
      } finally {
        inFlightRef.current = null;
      }
    };

    inFlightRef.current = run();
    return inFlightRef.current;
  }, [auth.user, authedFetch, coreApiBaseUrl]);

  const refreshOverview = useCallback(async () => {
    setIsLoading(true);
    try {
      await loadOverview();
    } finally {
      setIsLoading(false);
    }
  }, [loadOverview]);

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => {
      void refreshOverview();
    });
  }, [auth.user, refreshOverview]);

  // WebSocket for real-time updates
  const handleWsMessage = useCallback((message) => {
    if (!message || !message.type) return;

    const matchesId = (a, b) => String(a || '') === String(b || '');

    switch (message.type) {
      case 'alert_dismissed': {
        const { alertId } = message.payload || {};
        if (alertId) {
          setAlerts((prev) => prev.filter((a) => a.id !== alertId && a._id !== alertId));
        }
        break;
      }
      case 'alert_resolved': {
        const { alertId, deviceId, type } = message.payload || {};
        setAlerts((prev) => prev.filter((alert) => {
          if (alertId && (matchesId(alert.id, alertId) || matchesId(alert._id, alertId))) {
            return false;
          }

          if (type && type === 'device-offline' && deviceId) {
            if (String(alert.type || '') === 'device-offline' && matchesId(alert.deviceId, deviceId)) {
              return false;
            }
          }

          return true;
        }));
        break;
      }
      case 'telemetry_update': {
        const { deviceId, readings, reading } = message.payload || {};
        const incoming = Array.isArray(readings)
          ? readings
          : (reading && typeof reading === 'object' ? [reading] : []);

        if (deviceId && incoming.length > 0) {
          setLatestByDevice((prev) => ({
            ...prev,
            [deviceId]: mergeProbeReadings(prev[deviceId], incoming),
          }));
        }
        break;
      }
      case 'care_log_added': {
        // Handled in CareLogPanel component
        break;
      }
      case 'device_updated': {
        // If device state changed significantly, refresh
        void refreshOverview();
        break;
      }
      case 'biosystem_updated': {
        // If biosystem changed, refresh
        void refreshOverview();
        break;
      }
      default:
        break;
    }
  }, [refreshOverview]);

  usePortalWebSocket({
    enabled: !!auth.user && !!auth.token && biosystems.length > 0,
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

  // Fallback polling (disabled if WS is connected)
  usePortalPolling({
    enabled: !!auth.user && biosystems.length > 0 && !wsConnected,
    intervalMs: 30000,
    label: 'portal-home',
    run: useCallback(async () => {
      try {
        await refreshOverview();
      } finally {
        // no-op
      }
    }, [refreshOverview]),
    refreshOnVisible: true,
  });

  const devicesByBiosystem = useMemo(() => {
    const map = {};
    devices.forEach((d) => {
      if (!d.biosystem_id) return;
      (map[d.biosystem_id] = map[d.biosystem_id] || []).push(d);
    });
    return map;
  }, [devices]);

  const switcherItems = useMemo(() => {
    return biosystems.map((bs) => {
      const attached = devicesByBiosystem[bs.id] || [];
      const online = attached.some((d) => isDeviceOnline(d));
      let temperature = null;
      let humidity = null;
      attached.forEach((d) => {
        const probes = latestByDevice[d.id] || [];
        probes.forEach((p) => {
          const m = extractNumericMeasurements(p?.measurements);
          if (temperature === null && typeof m.temperature === 'number') temperature = m.temperature;
          if (humidity === null && typeof m.humidity === 'number') humidity = m.humidity;
        });
      });
      const targets = buildTargets(bs);
      const tempFactor = Number.isFinite(targets.temperature?.unitFactor) ? targets.temperature.unitFactor : 1;
      const humFactor = Number.isFinite(targets.humidity?.unitFactor) ? targets.humidity.unitFactor : 1;
      return {
        id: bs.id,
        parentId: bs.parent_id ? String(bs.parent_id) : null,
        label: bs.label || bs.name || 'Biosystem',
        status: online ? 'online' : 'offline',
        current: {
          temperature: temperature != null ? Number((temperature * tempFactor).toFixed(1)) : '—',
          humidity: humidity != null ? Math.round(humidity * humFactor) : '—',
        },
      };
    });
  }, [biosystems, devicesByBiosystem, latestByDevice]);

  // Lineage: the main switcher lists only source (root) biosystems. Derived
  // biosystems are reachable only through their source, in a secondary row.
  const lineage = useMemo(() => {
    const byId = new Map(switcherItems.map((item) => [String(item.id), item]));
    const childrenById = new Map();
    const roots = [];
    switcherItems.forEach((item) => {
      // Orphans (parent not visible to this user) are treated as roots.
      if (item.parentId && byId.has(item.parentId) && item.parentId !== String(item.id)) {
        const list = childrenById.get(item.parentId) || [];
        list.push(item);
        childrenById.set(item.parentId, list);
      } else {
        roots.push(item);
      }
    });

    const rootIdById = new Map();
    const descendantsByRoot = new Map();
    roots.forEach((root) => {
      const flat = [];
      const visited = new Set([String(root.id)]);
      rootIdById.set(String(root.id), String(root.id));
      const walk = (parentId, depth) => {
        (childrenById.get(parentId) || []).forEach((child) => {
          const childId = String(child.id);
          if (visited.has(childId)) return;
          visited.add(childId);
          rootIdById.set(childId, String(root.id));
          flat.push({ ...child, depth });
          walk(childId, depth + 1);
        });
      };
      walk(String(root.id), 1);
      descendantsByRoot.set(String(root.id), flat);
    });

    return {
      roots: roots.map((root) => ({
        ...root,
        derivedCount: (descendantsByRoot.get(String(root.id)) || []).length,
      })),
      rootIdById,
      descendantsByRoot,
    };
  }, [switcherItems]);

  const activeRootId = activeBiosystemId != null
    ? (lineage.rootIdById.get(String(activeBiosystemId)) ?? null)
    : null;
  const activeRoot = lineage.roots.find((r) => String(r.id) === activeRootId) || null;
  const activeDerivedItems = activeRootId ? (lineage.descendantsByRoot.get(activeRootId) || []) : [];

  const activeBiosystem = useMemo(
    () => biosystems.find((b) => b.id === activeBiosystemId) || null,
    [biosystems, activeBiosystemId]
  );
  const activeBannerUrl = dashboardLayout.showBanner
    ? String(activeBiosystem?.hero_image_url || '').trim()
    : '';
  const activeParentLabel = useMemo(() => {
    if (!activeBiosystem?.parent_id) return null;
    const parent = biosystems.find((b) => String(b.id) === String(activeBiosystem.parent_id));
    return parent ? (parent.label || parent.name || 'Biosystem') : null;
  }, [biosystems, activeBiosystem]);

  const activeAttachedDevices = useMemo(
    () => {
      const items = activeBiosystem ? (devicesByBiosystem[activeBiosystem.id] || []) : [];
      return [...items].sort((a, b) => {
        const aOnline = isDeviceOnline(a) ? 0 : 1;
        const bOnline = isDeviceOnline(b) ? 0 : 1;
        if (aOnline !== bOnline) return aOnline - bOnline;

        const aLabel = String(a?.label || a?.device_type || '').toLowerCase();
        const bLabel = String(b?.label || b?.device_type || '').toLowerCase();
        return aLabel.localeCompare(bLabel);
      });
    },
    [activeBiosystem, devicesByBiosystem]
  );

  const activeCameraDevice = useMemo(
    () => {
      const cameraDevices = activeAttachedDevices.filter((d) => (d?.device_type || '').toLowerCase() === 'camera');
      return cameraDevices.find((d) => isDeviceOnline(d))
        || cameraDevices[0]
        || activeAttachedDevices.find((d) => isDeviceOnline(d))
        || activeAttachedDevices[0]
        || null;
    },
    [activeAttachedDevices]
  );

  const shouldShowStreamPanel = useMemo(() => {
    if (!activeCameraDevice) return false;
    const isCamera = (activeCameraDevice?.device_type || '').toLowerCase() === 'camera';
    if (!isCamera) return false;
    return isDeviceOnline(activeCameraDevice);
  }, [activeCameraDevice]);

  const activeIsOnline = activeAttachedDevices.some((d) => isDeviceOnline(d));
  const activeTargets = useMemo(() => buildTargets(activeBiosystem), [activeBiosystem]);
  const activeOnlineCount = useMemo(
    () => activeAttachedDevices.filter((d) => isDeviceOnline(d)).length,
    [activeAttachedDevices]
  );

  const onlineAttachedDevices = useMemo(
    () => activeAttachedDevices.filter((d) => isDeviceOnline(d)),
    [activeAttachedDevices]
  );

  // RGB-only units are already represented by RgbControlsPanel; skip their
  // probe card unless they actually report probe readings.
  const probeCardDevices = useMemo(
    () => onlineAttachedDevices.filter((d) => {
      const isRgbUnit = isRgbUsable(d);
      const hasReadings = (latestByDevice[d.id] || []).length > 0;
      return !isRgbUnit || hasReadings;
    }),
    [onlineAttachedDevices, latestByDevice]
  );

  const activeProbeCount = useMemo(
    () => activeAttachedDevices.reduce((total, device) => {
      const probeCount = (latestByDevice[device.id] || []).filter((reading) => isOnline(reading?.timestamp)).length;
      return total + probeCount;
    }, 0),
    [activeAttachedDevices, latestByDevice]
  );

  const cameraState = useMemo(() => {
    if (!activeCameraDevice) {
      return { online: false, label: 'No camera device', detail: 'Add a camera to unlock the live stream.' };
    }
    if (isDeviceOnline(activeCameraDevice)) {
      return { online: true, label: 'Camera online', detail: 'Live stream is active for this biosystem.' };
    }
    return { online: false, label: 'Camera offline', detail: 'Telemetry and care actions stay available.' };
  }, [activeCameraDevice]);

  // Latest reading timestamp across all probes of active biosystem
  const latestActivityIso = useMemo(() => {
    let latest = 0;
    activeAttachedDevices.forEach((d) => {
      (latestByDevice[d.id] || []).forEach((r) => {
        const ts = r?.timestamp ? new Date(r.timestamp).getTime() : 0;
        if (ts > latest) latest = ts;
      });
    });
    return latest > 0 ? new Date(latest).toISOString() : null;
  }, [activeAttachedDevices, latestByDevice]);

  if (auth.isLoading) return <Spinner />;

  const onlineCount = switcherItems.filter((s) => s.status === 'online').length;
  const openAlerts = alerts.length;
  const lastSeenLocal = latestActivityIso ? new Date(latestActivityIso).toLocaleString('hr-HR') : '—';

  return (
    <div className={styles.dashboard}>
      <DashHero
        onlineCount={onlineCount}
        totalCount={switcherItems.length}
        openAlerts={openAlerts}
      />

      {error ? <p className={styles.message}>{error}</p> : null}

      {isLoading && switcherItems.length === 0 ? (
        <Spinner />
      ) : switcherItems.length === 0 ? (
        <div className={styles.noDataState}>
          <p className={styles.noDataStateTitle}>No biosystems yet</p>
          <p className={styles.noDataStateSub}>
            Create a biosystem and pair a device to start streaming live telemetry.
          </p>
          <Link href="/portal/biosystems" className={styles.linkChip}>
            Manage biosystems <FiArrowRight aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <TerrariumSwitcher
            terraria={lineage.roots}
            activeId={activeRootId}
            onSelect={setActiveBiosystemId}
          />

          {activeRoot && activeDerivedItems.length > 0 ? (
            <DerivedSwitcher
              root={activeRoot}
              items={activeDerivedItems}
              activeId={activeBiosystemId}
              onSelect={setActiveBiosystemId}
            />
          ) : null}

          {activeBiosystem ? (
            <>
              <section className={`${styles.activeHeader} ${activeBannerUrl ? styles.activeHeaderBanner : ''} ${isEditingLayout && dashboardLayout.showBanner ? styles.activeHeaderEditing : ''}`}>
                {activeBannerUrl ? (
                  <div className={styles.activeBanner} aria-hidden="true">
                    <Image
                      key={activeBannerUrl}
                      src={activeBannerUrl}
                      alt=""
                      fill
                      priority
                      className={styles.activeBannerImage}
                      sizes="100vw"
                    />
                  </div>
                ) : null}
                {isEditingLayout && dashboardLayout.showBanner ? (
                  <div className={`${styles.dashPanelBar} ${styles.activeHeaderEditBar}`}>
                    <span className={styles.dashPanelName}>
                      <FiImage aria-hidden="true" /> Photo banner
                    </span>
                    {!activeBannerUrl ? (
                      <span className={styles.dashPanelHint}>No photo on this biosystem yet</span>
                    ) : null}
                    <span className={styles.dashPanelActions}>
                      <button
                        type="button"
                        onClick={() => dashboardLayout.setShowBanner(false)}
                        aria-label="Hide photo banner"
                        title="Hide panel"
                      >
                        <FiEyeOff aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                ) : null}
                <div>
                  <div className={styles.activeTitleRow}>
                    <h3 className={styles.activeTitle}>{activeBiosystem.label || activeBiosystem.name}</h3>
                  </div>
                  {activeParentLabel ? (
                    <p className={styles.activeLineage}>
                      <FiGitBranch aria-hidden="true" size={12} /> Derived from {activeParentLabel}
                    </p>
                  ) : null}
                  <p className={styles.activeSub}>
                    {activeBiosystem.species ? (
                      <>
                        <span className={styles.italicSpecies}>{activeBiosystem.species}</span>
                        <span className={styles.dotSep}>·</span>
                      </>
                    ) : null}
                    <span>{activeOnlineCount}/{activeAttachedDevices.length} {activeAttachedDevices.length === 1 ? 'device' : 'devices'} online</span>
                    <span className={styles.dotSep}>·</span>
                    <span>{activeProbeCount} {activeProbeCount === 1 ? 'probe' : 'probes'}</span>
                    <span className={styles.dotSep}>·</span>
                    <span title={lastSeenLocal}>Last reading {latestActivityIso ? relativeTime(latestActivityIso) : '—'}</span>
                  </p>
                </div>
                <div className={styles.activeChips}>
                  <span className={`${styles.statusPill} ${activeIsOnline ? styles.statusPillOnline : styles.statusPillOffline}`}>
                    <span className={`${styles.statusDot} ${activeIsOnline ? styles.statusOnline : styles.statusOffline}`} />
                    {activeIsOnline ? 'online' : 'offline'}
                  </span>
                  <Link href={`/portal/biosystems/${activeBiosystem.id}`} className={`${styles.linkChip} ${styles.deviceOpenLink}`}>
                    Biosystem detail <FiArrowRight aria-hidden="true" />
                  </Link>
                  {isEditingLayout ? (
                    <button
                      type="button"
                      className={styles.linkChip}
                      onClick={() => { dashboardLayout.resetLayout(); dashboardLayout.setShowBanner(true); }}
                      title="Restore the default panel layout"
                    >
                      <FiRotateCcw aria-hidden="true" /> Reset
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={`${styles.linkChip} ${isEditingLayout ? styles.linkChipActive : ''}`}
                    onClick={() => setIsEditingLayout((v) => !v)}
                    aria-pressed={isEditingLayout}
                  >
                    {isEditingLayout
                      ? <><FiCheck aria-hidden="true" /> Done</>
                      : <><FiLayout aria-hidden="true" /> Customize</>}
                  </button>
                </div>
              </section>

              <DashboardLayout
                layout={dashboardLayout.layout}
                editing={isEditingLayout}
                onMove={dashboardLayout.movePanel}
                onNudge={dashboardLayout.nudgePanel}
                onHide={dashboardLayout.hidePanel}
                onShow={dashboardLayout.showPanel}
                extraHidden={dashboardLayout.showBanner ? [] : [{
                  id: 'banner',
                  title: 'Photo banner',
                  icon: FiImage,
                  onShow: () => dashboardLayout.setShowBanner(true),
                }]}
                panels={{
                  probes: {
                    title: 'Sensors',
                    icon: MdOutlineSensors,
                    node:
                      onlineAttachedDevices.length === 0 ? (
                        <div className={styles.noDataState}>
                          <p className={styles.noDataStateTitle}>No devices online</p>
                          <p className={styles.noDataStateSub}>Offline devices are hidden. They reappear here once they reconnect.</p>
                        </div>
                      ) : probeCardDevices.length === 0 ? null : (
                        <div className={styles.deviceProbeStack}>
                          {probeCardDevices.map((device) => {
                            const readings = latestByDevice[device.id] || [];
                            const dOnline = isDeviceOnline(device);
                            const isCameraDevice = (device?.device_type || '').toLowerCase() === 'camera';
                            const targetKeys = Object.keys(activeTargets);
                            return (
                              <article key={device.id} className={styles.deviceProbeCard}>
                                <header className={styles.deviceProbeHeader}>
                                  <div className={styles.deviceProbeHeaderInfo}>
                                    <span className={`${styles.statusDot} ${dOnline ? styles.statusOnline : styles.statusOffline}`} aria-hidden="true" />
                                    <div>
                                      <p className={styles.deviceProbeTitle}>
                                        <FiCpu aria-hidden="true" /> {device.label || device.device_type}
                                      </p>
                                      <p className={styles.deviceProbeMeta}>
                                        {device.device_type}
                                        {device.mac_address ? <> · {device.mac_address}</> : null}
                                        <> · {dOnline ? 'online' : 'offline'} · last seen {relativeTime(device.last_seen_at)}</>
                                      </p>
                                    </div>
                                  </div>
                                  <Link href={`/portal/devices/${device.id}`} className={`${styles.linkChip} ${styles.deviceOpenLink}`}>
                                    Open device <FiArrowRight aria-hidden="true" />
                                  </Link>
                                </header>

                                {readings.length === 0 ? (
                                  isCameraDevice ? null : <p className={styles.message}>No probe readings yet.</p>
                                ) : (
                                  <div className={styles.probeStack}>
                                    {[...readings]
                                      .filter((reading) => isOnline(reading?.timestamp))
                                      .sort(compareProbeReadings)
                                      .map((reading, idx) => {
                                      const m = extractNumericMeasurements(reading?.measurements);
                                      const measuredKeys = Object.keys(m).sort(compareMetricKeys);
                                      const measuredKeysLower = measuredKeys.map((k) => normalizeMetricKey(k));
                                      const sortedTargetKeys = [...targetKeys].sort(compareMetricKeys);
                                      const orderedKeys = [
                                        ...sortedTargetKeys
                                          .filter((k) => measuredKeysLower.includes(normalizeMetricKey(k)))
                                          .map((k) => measuredKeys[measuredKeysLower.indexOf(normalizeMetricKey(k))]),
                                        ...measuredKeys.filter((k) => !sortedTargetKeys.some((t) => normalizeMetricKey(t) === normalizeMetricKey(k))),
                                      ];
                                      const probeName = reading?.probe || reading?.sensorType || `Probe ${idx + 1}`;
                                      const probeKey = `${device.id}:${reading?.probe ?? reading?.sensorType ?? '__legacy'}`;
                                      return (
                                        <section key={probeKey} className={styles.probeBlock}>
                                          <div className={styles.probeBlockHeader}>
                                            <span className={styles.probeBlockTitle}>
                                              <MdOutlineSensors aria-hidden="true" /> {probeName}
                                            </span>
                                            {reading?.timestamp ? (
                                              <span className={styles.probeBlockTime}>
                                                {relativeTime(reading.timestamp)}
                                              </span>
                                            ) : null}
                                          </div>
                                          {orderedKeys.length === 0 ? (
                                            <p className={styles.message}>No numeric readings.</p>
                                          ) : (
                                            <div className={`${styles.biosystemMetricsRow} ${styles.biosystemMetricsRowCompact}`}>
                                              {orderedKeys.map((metric) => (
                                                <MetricCard
                                                  key={metric}
                                                  icon={getMetricIcon(metric)}
                                                  metricKey={metric}
                                                  label={toMetricLabel(metric)}
                                                  value={m[metric]}
                                                  unit={activeTargets?.[metric.toLowerCase()]?.unit ?? ''}
                                                  unitFactor={activeTargets?.[metric.toLowerCase()]?.unitFactor ?? 1}
                                                  target={activeTargets?.[metric.toLowerCase()]}
                                                  format={activeTargets?.[metric.toLowerCase()]?.precision ?? 1}
                                                  variant="compact"
                                                />
                                              ))}
                                            </div>
                                          )}
                                        </section>
                                      );
                                    })}
                                  </div>
                                )}

                              </article>
                            );
                          })}
                        </div>
                      )
                    ,
                  },
                  summary: {
                    title: 'Last 24 hours',
                    icon: FiActivity,
                    node: (
                      <BiosystemSummaryPanel
                        key={activeBiosystem?.id ?? 'none'}
                        biosystemId={activeBiosystem?.id ?? null}
                        devices={activeAttachedDevices}
                        targets={activeTargets}
                        authedFetch={authedFetch}
                        coreApiBaseUrl={coreApiBaseUrl}
                      />
                    ),
                  },
                  camera: {
                    title: 'Camera',
                    icon: FiCamera,
                    node: (
                      shouldShowStreamPanel ? (
                        <VideoStreamCard
                          deviceId={activeCameraDevice?.id ?? null}
                          terrarium={{
                            label: activeBiosystem?.label || activeBiosystem?.name || 'Biosystem',
                            species: activeBiosystem?.species || '',
                          }}
                          authedFetch={authedFetch}
                          coreApiBaseUrl={coreApiBaseUrl}
                          previewMode={forceCameraPreviewMode}
                        />
                      ) : (
                        // Same footprint as the live stream card: a dark "screen off" frame.
                        <section className={styles.videoCard} aria-label="Biosystem camera">
                          <div className={`${styles.videoFrame} ${styles.videoFrameOff}`}>
                            <div className={styles.cameraOffState} role="status">
                              <FiCameraOff aria-hidden="true" />
                              <p className={styles.cameraOffTitle}>{cameraState.label}</p>
                              <p className={styles.cameraOffSub}>{cameraState.detail}</p>
                            </div>
                          </div>
                          <footer className={styles.videoFoot}>
                            <div>
                              <p className={styles.videoTitle}>{activeBiosystem?.label || activeBiosystem?.name || 'Biosystem'}</p>
                              <p className={styles.videoSub}>{activeBiosystem?.species || ''}</p>
                            </div>
                          </footer>
                        </section>
                      )
                    ),
                  },
                  lighting: {
                    title: 'Lighting',
                    icon: FiSun,
                    node: (
                      <RgbControlsPanel
                        devices={activeAttachedDevices}
                        authedFetch={authedFetch}
                        coreApiBaseUrl={coreApiBaseUrl}
                      />
                    ),
                  },
                  careLog: {
                    title: 'Care log',
                    icon: FiClipboard,
                    node: (
                      <CareLogPanel biosystemId={activeBiosystem?.id ?? null} />
                    ),
                  },
                }}
              />
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
