'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FiArrowLeft, FiArrowRight, FiCheck, FiEdit2, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalWebSocket } from '@/lib/use-portal-websocket';
import styles from '../../portal.module.css';
import { formatAbsoluteTime, formatDeviceTypeLabel, isDeviceOnline, isOnline, relativeTime } from '../../biosystems/utils';
import { extractErrorMessage, parseJsonSafe } from '../../utils/api';
import ClaimDeviceModal from '../../components/ClaimDeviceModal';
import UnbindDeviceModal from '../../components/UnbindDeviceModal';
import UnclaimDeviceModal from '../../components/UnclaimDeviceModal';
import UnassignDeviceModal from '../../components/UnassignDeviceModal';
import RgbVerificationModal from '../../components/RgbVerificationModal';
import Spinner from '../../components/Spinner';
import DeviceDetailHeaderSection from './components/DeviceDetailHeaderSection';
import DeviceDetailsSection from './components/DeviceDetailsSection';
import DeviceSetupChecklist from './components/DeviceSetupChecklist';
import RgbModuleCard from './components/RgbModuleCard';
import DeviceTelemetrySection from './components/DeviceTelemetrySection';
import LightingControlTabs from './components/LightingControlTabs';
import CameraDeviceSection from './components/CameraDeviceSection';
import HeaterPanel from './components/HeaterPanel';
import AccessoryPortPanel from './components/AccessoryPortPanel';
import heaterStyles from './components/heater.module.css';
import { getAccessoryPortUse, hasHeater, isRgbPortDisabled } from '../capabilities';
import { applyMockToDevice, buildMockState, readMockScenario, simulateCommand } from './devMock';
import { usePortalPolling } from '@/lib/use-portal-polling';
import { mergeProbeReadings } from '../../utils/telemetry';
import { useIncrementalChartData } from '../../utils/useIncrementalChartData';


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

function normalizeMetricKey(metric) {
  if (typeof metric !== 'string') return '';
  return metric.replace(/[\s_.-]+/g, '').toLowerCase();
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

function getRgbStatus(device) {
  return device?.capabilities?.lighting?.rgbStatus || 'unknown';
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

function mergeChartPoints(existingPoints, incomingPoints, fromIso) {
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

function mergeTelemetryByProbe(existingTelemetry, incomingByProbe, fromIso) {
  const previous = existingTelemetry && typeof existingTelemetry === 'object' ? existingTelemetry : {};
  const next = { ...previous };

  for (const [probeKey, incomingPoints] of Object.entries(incomingByProbe || {})) {
    next[probeKey] = mergeChartPoints(previous[probeKey], incomingPoints, fromIso);
  }

  return next;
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

function DeviceLabelEditor({ initialValue, isSaving, onSave, onCancel }) {
  const [draft, setDraft] = useState(initialValue);

  return (
    <form
      className={styles.deviceLabelEditForm}
      onSubmit={(event) => {
        event.preventDefault();
        void onSave(draft);
      }}
    >
      <input
        type="text"
        className={styles.bsInput}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Enter device label"
        maxLength={120}
        disabled={isSaving}
        autoFocus
      />
      <button
        type="submit"
        className={styles.iconGhostButton}
        aria-label="Save label"
        disabled={isSaving}
      >
        <FiCheck size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.iconGhostButton}
        aria-label="Cancel label edit"
        disabled={isSaving}
        onClick={onCancel}
      >
        <FiX size={15} aria-hidden="true" />
      </button>
    </form>
  );
}

export default function PhysicalDeviceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const deviceId = params?.id;
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [range, setRange] = useState(
    () => (typeof window !== 'undefined' && localStorage.getItem('portal_chart_range')) || '24h'
  );
  useEffect(() => { localStorage.setItem('portal_chart_range', range); }, [range]);
  const [device, setDevice] = useState(null);
  // Dev-only hardware mock (?mock=atoms3 | cores3-none | cores3-relay | cores3-rgb | hard-max)
  const [mockState, setMockState] = useState(null);
  const [mockOffline, setMockOffline] = useState(false);
  const mockStateRef = useRef(null);
  const [biosystem, setBiosystem] = useState(null);
  const [latestReadings, setLatestReadings] = useState([]);
  const [probeLastSeenByKey, setProbeLastSeenByKey] = useState({});
  const [probeIsActiveByKey, setProbeIsActiveByKey] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const inFlightRef = useRef(false);
  const [activeProbeKey, setActiveProbeKey] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [hideInactiveUnits, setHideInactiveUnits] = useState(true);
  const [isHideInactiveMutating, setIsHideInactiveMutating] = useState(false);
  const [isClaimMutating, setIsClaimMutating] = useState(false);
  const [isUnbindMutating, setIsUnbindMutating] = useState(false);
  const [isLabelMutating, setIsLabelMutating] = useState(false);
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [showUnclaimModal, setShowUnclaimModal] = useState(false);
  const [showUnassignModal, setShowUnassignModal] = useState(false);
  const [isUnassignMutating, setIsUnassignMutating] = useState(false);
  const [showUnbindModal, setShowUnbindModal] = useState(false);
  const [isEditingLabel, setIsEditingLabel] = useState(false);
  const [showRgbModal, setShowRgbModal] = useState(false);
  const [isRgbStarting, setIsRgbStarting] = useState(false);
  const [isRgbCancelling, setIsRgbCancelling] = useState(false);
  const [isRgbResetting, setIsRgbResetting] = useState(false);
  const [rgbError, setRgbError] = useState('');
  const [bottomStripActive, setBottomStripActive] = useState(false);
  const [bottomStripColor, setBottomStripColor] = useState('#1E90FF');
  const [isBottomStripMutating, setIsBottomStripMutating] = useState(false);
  const [bottomStripError, setBottomStripError] = useState('');
  const [bottomStripNotice, setBottomStripNotice] = useState('');
  const [rgbSessionStartedAtMs, setRgbSessionStartedAtMs] = useState(null);
  const [rgbConfirmWindowMs, setRgbConfirmWindowMs] = useState(60000);
  const [rgbMaxWindowMs, setRgbMaxWindowMs] = useState(25000);
  const [rgbRemainingMs, setRgbRemainingMs] = useState(60000);
  const rgbStatus = getRgbStatus(device);

  // "No strip connected" answer from the setup checklist, remembered per device in
  // this browser so the light step stops asking. Verifying the strip later still works.
  const rgbSkipStorageKey = deviceId ? `phasmida:device-setup:no-rgb:${deviceId}` : null;
  // The checklist only renders after the device loads on the client, so reading
  // localStorage in the initializer cannot cause a hydration mismatch.
  const [isRgbSetupSkipped, setIsRgbSetupSkipped] = useState(() => {
    if (!rgbSkipStorageKey || typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(rgbSkipStorageKey) === '1';
    } catch {
      return false;
    }
  });
  const skipRgbSetup = useCallback(() => {
    setIsRgbSetupSkipped(true);
    if (!rgbSkipStorageKey) return;
    try {
      window.localStorage.setItem(rgbSkipStorageKey, '1');
    } catch {
      // storage unavailable: the step stays hidden for this visit only
    }
  }, [rgbSkipStorageKey]);

  const confirmedPosixTz = typeof device?.capabilities?.lighting?.timezonePosix === 'string'
    ? device.capabilities.lighting.timezonePosix.trim()
    : '';
  const timezoneUpdatedAt = device?.capabilities?.lighting?.timezoneUpdatedAt;
  const isTimezoneInitialized = confirmedPosixTz.length > 0 || Boolean(timezoneUpdatedAt);

  const handleTimezoneConfirmed = useCallback((posixTz) => {
    const normalized = typeof posixTz === 'string' ? posixTz.trim() : '';
    setDevice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        capabilities: {
          ...(prev.capabilities || {}),
          lighting: {
            ...(prev.capabilities?.lighting || {}),
            timezonePosix: normalized,
            clockMode: 'local',
            timezoneUpdatedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  useEffect(() => {
    const scenario = readMockScenario();
    if (!scenario) return;
    queueMicrotask(() => {
      const initial = buildMockState(scenario);
      mockStateRef.current = initial;
      setMockState(initial);
    });
  }, []);

  const runMockCommand = useCallback((commandType, params) => {
    const { outcome, nextState } = simulateCommand(mockStateRef.current, commandType, params);
    mockStateRef.current = nextState;
    setMockState(nextState);
    if (outcome.status === 'ok' && outcome.result?.rebooting) {
      // Simulate the reboot: device drops offline for a few seconds.
      setTimeout(() => setMockOffline(true), 400);
      setTimeout(() => setMockOffline(false), 4000);
    }
    return outcome;
  }, []);

  const loadData = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl || !deviceId) return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    try {
      const devResponse = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}`);
      const devPayload = await parseJsonSafe(devResponse);

      if (!devResponse.ok) {
        setError(extractErrorMessage(devPayload, 'Failed to load device'));
        return;
      }

      const found = devPayload && typeof devPayload === 'object' ? devPayload : null;
      if (!found?.id) {
        setDevice(null);
        setError('Device not found');
        return;
      }

      setDevice(found);
      setHideInactiveUnits(found.hide_inactive_units !== false);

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
      const probeIsActive = {};

      if (probesResponse.ok && Array.isArray(probesPayload)) {
        for (const probeEntry of probesPayload) {
          const probeKey = probeEntry?.probe ?? '__legacy';
          probeLastSeen[probeKey] = probeEntry?.last_seen_at || null;
          probeIsActive[probeKey] = probeEntry?.is_active === true;
        }
      }

      for (const latestEntry of latest) {
        const probeKey = latestEntry?.probe ?? '__legacy';
        if (probeLastSeen[probeKey]) continue;
        probeLastSeen[probeKey] = latestEntry?.received_at || latestEntry?.timestamp || null;
        probeIsActive[probeKey] = latestEntry?.is_active === true;
      }

      setProbeLastSeenByKey(probeLastSeen);
      setProbeIsActiveByKey(probeIsActive);
      setError('');
    } catch {
      setError('Failed to load device');
    } finally {
      inFlightRef.current = false;
    }
  }, [auth.user, authedFetch, coreApiBaseUrl, deviceId]);

  const handleStartRgbVerification = useCallback(async () => {
    if (!coreApiBaseUrl || !deviceId) return;

    setRgbError('');
    setIsRgbStarting(true);

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/capabilities/rgb/verify`, {
        method: 'POST'
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setRgbError(extractErrorMessage(payload, 'Failed to start RGB verification'));
        return;
      }

      const confirmWindowMs = typeof payload?.confirmWindowMs === 'number' ? payload.confirmWindowMs : 60000;
      setRgbSessionStartedAtMs(Date.now());
      setRgbConfirmWindowMs(confirmWindowMs);
      setRgbMaxWindowMs(confirmWindowMs + 10000);
      setRgbRemainingMs(confirmWindowMs);
      setShowRgbModal(true);
      await loadData();
    } catch {
      setRgbError('Failed to start RGB verification');
    } finally {
      setIsRgbStarting(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, loadData]);

  const handleCancelRgbVerification = useCallback(async () => {
    if (!coreApiBaseUrl || !deviceId) return;

    setIsRgbCancelling(true);
    setRgbError('');
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/capabilities/rgb/cancel`, {
        method: 'POST'
      });

      if (!response.ok) {
        const payload = await parseJsonSafe(response);
        setRgbError(extractErrorMessage(payload, 'Failed to cancel verification'));
        return;
      }

      await loadData();
      setShowRgbModal(false);
      setRgbSessionStartedAtMs(null);
    } catch {
      setRgbError('Failed to cancel verification');
    } finally {
      setIsRgbCancelling(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, loadData]);

  const handleResetRgbCapability = useCallback(async () => {
    if (!coreApiBaseUrl || !deviceId) return;

    setIsRgbResetting(true);
    setRgbError('');
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/capabilities/rgb`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        const payload = await parseJsonSafe(response);
        setRgbError(extractErrorMessage(payload, 'Failed to remove RGB capability'));
        return;
      }

      await loadData();
    } catch {
      setRgbError('Failed to remove RGB capability');
    } finally {
      setIsRgbResetting(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, loadData]);

  const handleBottomStripApply = useCallback(async ({ active, color }) => {
    if (!coreApiBaseUrl || !deviceId) return;

    const normalizedColor = typeof color === 'string' ? color.trim().toUpperCase() : '';
    if (!/^#[0-9A-F]{6}$/.test(normalizedColor)) {
      setBottomStripError('Color must be in #RRGGBB format.');
      setBottomStripNotice('');
      return;
    }

    setIsBottomStripMutating(true);
    setBottomStripError('');
    setBottomStripNotice('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/set-led`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: active === true, color: normalizedColor })
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setBottomStripError(extractErrorMessage(payload, 'Failed to send bottom strip command'));
        return;
      }

      setBottomStripActive(active === true);
      setBottomStripColor(normalizedColor);
      setBottomStripNotice(active ? 'Bottom strip command sent (ON).' : 'Bottom strip command sent (OFF).');
    } catch {
      setBottomStripError('Failed to send bottom strip command');
    } finally {
      setIsBottomStripMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => {
      setIsLoading(true);
      void loadData().finally(() => setIsLoading(false));
    });
  }, [auth.user, loadData]);

  // WebSocket for real-time updates
  const handleWsMessage = useCallback((message) => {
    if (!message || !message.type) return;
    if (message.type === 'telemetry_update' && message.payload?.deviceId === deviceId) {
      const { readings, reading } = message.payload || {};
      const incoming = Array.isArray(readings)
        ? readings
        : (reading && typeof reading === 'object' ? [reading] : []);

      if (incoming.length > 0) {
        setLatestReadings((prev) => {
          const merged = mergeProbeReadings(prev, incoming);
          return merged;
        });

        setProbeLastSeenByKey((prev) => {
          const next = { ...prev };
          incoming.forEach((entry) => {
            const key = entry?.probe ?? '__legacy';
            next[key] = entry?.received_at || entry?.timestamp || next[key] || null;
          });
          return next;
        });

        setProbeIsActiveByKey((prev) => {
          const next = { ...prev };
          incoming.forEach((entry) => {
            const key = entry?.probe ?? '__legacy';
            next[key] = entry?.is_active !== false;
          });
          return next;
        });
      }
    } else if (['device_updated', 'biosystem_updated'].includes(message.type)) {
      void loadData();
    }
  }, [deviceId, loadData]);

  usePortalWebSocket({
    enabled: !!auth.user && !!auth.token && !!device,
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
    enabled: !!auth.user && !!device && !wsConnected,
    intervalMs: 30000,
    label: 'portal-device-detail',
    run: useCallback(async () => {
      try {
        await loadData();
      } finally {
        // no-op
      }
    }, [loadData]),
    refreshOnVisible: false,
  });

  useEffect(() => {
    if (!showRgbModal) return;
    if (!coreApiBaseUrl || !deviceId) return;
    if (getRgbStatus(device) !== 'pending_verification') return;

    const startedAtMs = rgbSessionStartedAtMs || Date.now();
    const deadlineMs = startedAtMs + (rgbMaxWindowMs || 25000);

    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      if (Date.now() > deadlineMs) {
        setRgbError('Verification timeout. Please retry.');
        await loadData();
        return;
      }

      try {
        const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}`);
        const payload = await parseJsonSafe(response);
        if (!response.ok) return;

        if (payload && typeof payload === 'object') {
          setDevice(payload);
          const nextStatus = getRgbStatus(payload);
          if (nextStatus !== 'pending_verification') {
            return;
          }
        }
      } catch {
        // keep polling in case of transient failures
      }

      if (!cancelled) {
        setTimeout(() => {
          void poll();
        }, 3000);
      }
    };

    setTimeout(() => {
      void poll();
    }, 1000);

    return () => {
      cancelled = true;
    };
  }, [authedFetch, coreApiBaseUrl, device, deviceId, loadData, rgbMaxWindowMs, rgbSessionStartedAtMs, showRgbModal]);

  useEffect(() => {
    if (!showRgbModal) return;
    if (rgbStatus !== 'pending_verification') return;
    if (!rgbSessionStartedAtMs) return;

    const updateRemaining = () => {
      const next = Math.max(0, rgbSessionStartedAtMs + rgbConfirmWindowMs - Date.now());
      setRgbRemainingMs(next);
    };

    updateRemaining();
    const intervalId = setInterval(updateRemaining, 1000);
    return () => {
      clearInterval(intervalId);
    };
  }, [rgbConfirmWindowMs, rgbSessionStartedAtMs, rgbStatus, showRgbModal]);

  const handleClaim = useCallback(async (pairing_code) => {
    if (!deviceId || !coreApiBaseUrl) return;

    setIsClaimMutating(true);
    setError('');
    setClaimError('');

    try {
      const claimResponse = await authedFetch(`${coreApiBaseUrl}/devices/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairing_code }),
      });
      const claimPayload = await parseJsonSafe(claimResponse);

      if (!claimResponse.ok) {
        setClaimError(extractErrorMessage(claimPayload, 'Failed to claim device'));
        return;
      }

      setShowClaimModal(false);
      const claimedId = typeof claimPayload?.id === 'string' ? claimPayload.id : null;
      if (claimedId && claimedId !== deviceId) {
        router.push(`/portal/devices/${claimedId}`);
        return;
      }

      await loadData();
    } catch {
      setClaimError('Failed to claim device');
    } finally {
      setIsClaimMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, loadData, router]);

  const handleClaimToggle = useCallback(async () => {
    if (!deviceId || !coreApiBaseUrl) return;

    if (!device?.claimed_at) {
      setClaimError('');
      setShowClaimModal(true);
      return;
    }

    setShowUnclaimModal(true);
  }, [coreApiBaseUrl, device?.claimed_at, deviceId]);

  const handleUnclaim = useCallback(async () => {
    if (!deviceId || !coreApiBaseUrl) return;

    setIsClaimMutating(true);
    setError('');

    try {
      const releaseResponse = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}`, { method: 'DELETE' });
      if (!releaseResponse.ok) {
        const releasePayload = await parseJsonSafe(releaseResponse);
        setError(extractErrorMessage(releasePayload, 'Failed to unclaim device'));
        return;
      }

      setShowUnclaimModal(false);
      router.push('/portal/devices');
    } catch {
      setError('Failed to update device claim status');
    } finally {
      setIsClaimMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, router]);

  const handleUnassign = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl || !deviceId || !device?.biosystem_id) return;

    setIsUnassignMutating(true);
    setError('');

    try {
      const response = await authedFetch(
        `${coreApiBaseUrl}/biosystem/${device.biosystem_id}/devices/${deviceId}`,
        { method: 'DELETE' }
      );
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to unassign device from biosystem'));
        return;
      }

      setShowUnassignModal(false);
      setDevice((prev) => (prev ? { ...prev, biosystem_id: null } : prev));
      await loadData();
    } catch {
      setError('Failed to unassign device from biosystem');
    } finally {
      setIsUnassignMutating(false);
    }
  }, [auth.user, authedFetch, coreApiBaseUrl, device, deviceId, loadData]);

  const handleUnbind = useCallback(async () => {
    if (!deviceId || !coreApiBaseUrl) return;

    setIsUnbindMutating(true);
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/mac`, { method: 'DELETE' });
      if (!response.ok) {
        const payload = await parseJsonSafe(response);
        setError(extractErrorMessage(payload, 'Failed to unbind device'));
        return;
      }
      setDevice((prev) => (prev ? { ...prev, mac_address: null, bound_at: null } : prev));
      setShowUnbindModal(false);
    } catch {
      setError('Failed to unbind device');
    } finally {
      setIsUnbindMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  const handleHideInactiveToggle = useCallback(async (checked) => {
    if (!deviceId || !coreApiBaseUrl) {
      setHideInactiveUnits(checked);
      return;
    }

    const previousValue = hideInactiveUnits;
    setHideInactiveUnits(checked);
    setIsHideInactiveMutating(true);
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hide_inactive_units: checked }),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setHideInactiveUnits(previousValue);
        setError(extractErrorMessage(payload, 'Failed to save device setting'));
        return;
      }

      const persisted = payload?.hide_inactive_units !== false;
      setHideInactiveUnits(persisted);
      setDevice((prev) => (prev ? { ...prev, hide_inactive_units: persisted } : prev));
    } catch {
      setHideInactiveUnits(previousValue);
      setError('Failed to save device setting');
    } finally {
      setIsHideInactiveMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, hideInactiveUnits]);

  const handleLabelSave = useCallback(async (draftValue) => {
    if (!deviceId || !coreApiBaseUrl || !device) return;

    const normalizedLabel = draftValue.trim();
    const nextLabel = normalizedLabel.length > 0 ? normalizedLabel : null;
    const currentLabel = typeof device.label === 'string' && device.label.trim().length > 0
      ? device.label.trim()
      : null;

    if (nextLabel === currentLabel) {
      setIsEditingLabel(false);
      return;
    }

    setIsLabelMutating(true);
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: nextLabel }),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to update device label'));
        return;
      }

      const persistedLabel = typeof payload?.label === 'string' ? payload.label : null;
      setDevice((prev) => (prev ? { ...prev, label: persistedLabel } : prev));
      setIsEditingLabel(false);
    } catch {
      setError('Failed to update device label');
    } finally {
      setIsLabelMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, device, deviceId]);

  // Stable string representing the current set of probe keys — only changes when probes appear/disappear
  const probeKeySet = useMemo(
    () => latestReadings.map((r) => r.probe ?? '__legacy').sort().join(','),
    [latestReadings]
  );

  const chartRangeConfig = useMemo(
    () => RANGES.find((entry) => entry.key === range) || RANGES[1],
    [range]
  );

  const getChartFromIso = useCallback(
    () => new Date(Date.now() - chartRangeConfig.hours * 60 * 60 * 1000).toISOString(),
    [chartRangeConfig.hours]
  );

  const chartProbeEntries = useMemo(
    () => latestReadings.map((entry) => ({
      key: entry?.probe ?? '__legacy',
      probe: entry?.probe,
    })),
    [latestReadings]
  );

  const chartFetchKey = useMemo(() => `${range}|${probeKeySet}`, [probeKeySet, range]);

  const fullFetchProbeTelemetry = useCallback(async () => {
    const fromIso = getChartFromIso();
    const entries = await Promise.all(
      chartProbeEntries.map(async (probeEntry) => {
        const probeKey = probeEntry.key;

        try {
          const probeParam = probeEntry.probe != null
            ? `&probe=${encodeURIComponent(probeEntry.probe)}`
            : '';
          const url = `${coreApiBaseUrl}/devices/${deviceId}/telemetry/aggregated?from=${encodeURIComponent(fromIso)}&targetPoints=${chartRangeConfig.targetPoints}${probeParam}`;
          const response = await authedFetch(url);
          const payload = await parseJsonSafe(response);
          const records = response.ok && Array.isArray(payload?.data) ? payload.data : [];
          const data = buildChartPoints(records);
          return [probeKey, data];
        } catch {
          return [probeKey, []];
        }
      })
    );

    return Object.fromEntries(entries);
  }, [authedFetch, chartProbeEntries, chartRangeConfig.targetPoints, coreApiBaseUrl, deviceId, getChartFromIso]);

  const incrementalProbeTelemetry = useMemo(() => {
    if (latestReadings.length === 0) return null;

    const incomingByProbe = {};
    for (const reading of latestReadings) {
      if (!reading?.timestamp) continue;

      const point = {
        timestamp: reading.timestamp,
        ...extractNumericMeasurements(reading?.measurements),
      };
      if (Object.keys(point).length <= 1) continue;

      const probeKey = reading?.probe ?? '__legacy';
      if (!incomingByProbe[probeKey]) incomingByProbe[probeKey] = [];
      incomingByProbe[probeKey].push(point);
    }

    return Object.keys(incomingByProbe).length > 0 ? incomingByProbe : null;
  }, [latestReadings]);

  const hasIncrementalProbeTelemetry = useCallback(
    (incoming) => !!incoming && Object.keys(incoming).length > 0,
    []
  );

  const mergeIncrementalProbeTelemetry = useCallback(
    (previous, incoming) => {
      const fromIso = new Date(Date.now() - chartRangeConfig.hours * 60 * 60 * 1000).toISOString();
      return mergeTelemetryByProbe(previous, incoming, fromIso);
    },
    [chartRangeConfig.hours]
  );

  const {
    data: telemetryByProbe,
    isLoading: isLoadingChart,
  } = useIncrementalChartData({
    enabled: !!coreApiBaseUrl && !!deviceId && chartProbeEntries.length > 0,
    fetchKey: chartFetchKey,
    fullFetch: fullFetchProbeTelemetry,
    incrementalData: incrementalProbeTelemetry,
    hasIncrementalData: hasIncrementalProbeTelemetry,
    mergeData: mergeIncrementalProbeTelemetry,
    initialData: {},
    showLoaderOnFirstLoad: true,
  });

  const visibleLatestReadings = useMemo(() => {
    if (!hideInactiveUnits) return latestReadings;
    return latestReadings.filter((entry) => probeIsActiveByKey[entry?.probe ?? '__legacy'] === true);
  }, [hideInactiveUnits, latestReadings, probeIsActiveByKey]);

  // Auto-select first visible probe when probes/filter changes
  useEffect(() => {
    const set_key = async () => {
      if (visibleLatestReadings.length > 0) {
        setActiveProbeKey((prev) => {
          const keys = visibleLatestReadings.map((p) => p.probe ?? '__legacy');
          return keys.includes(prev) ? prev : keys[0];
        });
      } else {
        setActiveProbeKey(null);
      }
    };
    set_key();
  }, [visibleLatestReadings]);

  const online = useMemo(() => isDeviceOnline(device), [device]);
  const targets = useMemo(() => buildTargets(biosystem), [biosystem]);

  const probeTabItems = useMemo(
    () =>
      visibleLatestReadings.map((p) => ({
        key: p.probe ?? '__legacy',
        label: p.probe || p.sensorType || 'Sensor',
        lastSeenAt: probeLastSeenByKey[p.probe ?? '__legacy'] || null,
        isActive: probeIsActiveByKey[p.probe ?? '__legacy'] === true,
      })),
    [visibleLatestReadings, probeLastSeenByKey, probeIsActiveByKey]
  );

  const activeProbeEntry = useMemo(
    () => visibleLatestReadings.find((p) => (p.probe ?? '__legacy') === activeProbeKey) ?? null,
    [visibleLatestReadings, activeProbeKey]
  );

  const activeProbeLastSeenAt = useMemo(() => {
    if (!activeProbeEntry) return null;
    return probeLastSeenByKey[activeProbeEntry.probe ?? '__legacy'] || null;
  }, [activeProbeEntry, probeLastSeenByKey]);

  if (auth.isLoading || isLoading) {
    return  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}><Spinner /> Loading device...</div>;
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

  const displayName = formatDeviceTypeLabel(device.device_type);
  const isCameraDevice = String(device?.device_type || '').toLowerCase() === 'camera';
  const hwDevice = mockState ? applyMockToDevice(device, mockState, !mockOffline) : device;
  const hwOnline = mockState ? !mockOffline : online;
  const accessoryPortUse = getAccessoryPortUse(hwDevice);
  const rgbPortDisabled = isRgbPortDisabled(hwDevice);
  const showHeaterPanel = !isCameraDevice && (hasHeater(hwDevice) || accessoryPortUse === 'relay');
  const simulateHeater = mockState ? (params) => runMockCommand('set-heater', params) : null;
  const simulatePort = mockState ? (params) => runMockCommand('set-accessory-port', params) : null;
  const capabilityCameraStatus = device?.capabilities?.camera?.status;
  const isCameraOnline = isCameraDevice && capabilityCameraStatus === 'online';
  const capabilityCameraStreamState = device?.capabilities?.camera?.stream?.state;
  const capabilityCameraOrientation = device?.capabilities?.camera?.orientation;
  const isKnownStreamState = capabilityCameraStreamState === 'running'
    || capabilityCameraStreamState === 'stopped'
    || capabilityCameraStreamState === 'unknown'
    || capabilityCameraStreamState === 'error';
  const cameraStreamState = isKnownStreamState
    ? capabilityCameraStreamState
    : (isCameraOnline ? 'running' : 'unknown');
  const biosystemTitle = biosystem?.label || biosystem?.name || null;
  const openRgbModal = () => {
    setShowRgbModal(true);
    setRgbError('');
  };
  const showRgbModule = !isCameraDevice && !rgbPortDisabled;
  const setupSteps = [
    {
      key: 'claim',
      title: 'Claimed',
      done: Boolean(device?.claimed_at),
      doneText: 'Linked to your account',
      todoText: 'Link it to your account',
      calloutTitle: 'Claim this device',
      calloutText: 'Enter the pairing code shown on the device to link it to your account.',
      action: { label: 'Claim device', onClick: () => { void handleClaimToggle(); }, disabled: isClaimMutating },
    },
    {
      key: 'biosystem',
      title: 'In a biosystem',
      done: Boolean(device?.biosystem_id),
      doneText: biosystem?.label || biosystem?.name || 'Assigned',
      todoText: 'Readings and controls belong to a biosystem',
      calloutTitle: 'Add this device to a biosystem',
      calloutText: 'Open the biosystem this device lives in and use Assign device.',
      action: { label: 'Choose a biosystem', href: '/portal/biosystems' },
    },
    showRgbModule && (rgbStatus === 'enabled' || !isRgbSetupSkipped) ? {
      key: 'rgb',
      title: 'Light strip verified',
      done: rgbStatus === 'enabled',
      doneText: 'Scenes and brightness are available',
      todoText: 'A short check unlocks scenes and brightness',
      calloutTitle: rgbStatus === 'pending_verification' ? 'Light strip check in progress' : 'Is a light strip connected?',
      calloutText: rgbStatus === 'pending_verification'
        ? 'Open the check to confirm the strip responded, or withdraw it.'
        : 'Run a short check to confirm the strip responds. Light scenes and brightness appear right after.',
      action: {
        label: rgbStatus === 'pending_verification' ? 'Open the check' : 'Start the check',
        onClick: openRgbModal,
      },
      secondaryAction: rgbStatus === 'pending_verification' ? null : { label: 'No strip connected', onClick: skipRgbSetup },
    } : null,
    !isCameraDevice ? {
      key: 'clock',
      title: 'Device clock set',
      done: isTimezoneInitialized,
      doneText: 'Scenes run on local time',
      todoText: 'Scenes and schedules run on local time',
      calloutTitle: 'Set the device clock',
      calloutText: 'Pick the time zone the device runs in so scenes switch at the right hour.',
      action: {
        label: 'Set the clock',
        onClick: () => {
          setShowDetails(true);
          setTimeout(() => {
            document.getElementById('device-timezone')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 300);
        },
      },
    } : null,
  ];

  const titleLabel = (typeof device.label === 'string' && device.label.trim().length > 0)
    ? device.label.trim()
    : (biosystemTitle || displayName);
  const badgeClass = `${styles.deviceTypeBadge} ${styles.deviceTypeBadgeDefault}`;
  const titleContent = isEditingLabel ? (
    <DeviceLabelEditor
      initialValue={typeof device.label === 'string' ? device.label : ''}
      isSaving={isLabelMutating}
      onSave={handleLabelSave}
      onCancel={() => setIsEditingLabel(false)}
    />
  ) : (
    <div className={styles.deviceTitleRow}>
      <h1 className={styles.activeTitle}>{titleLabel}</h1>
      <button
        type="button"
        className={styles.iconGhostButton}
        aria-label="Edit device label"
        onClick={() => setIsEditingLabel(true)}
      >
        <FiEdit2 size={14} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/devices" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to devices
      </Link>

      <DeviceDetailHeaderSection
        titleContent={titleContent}
        biosystem={biosystem}
        biosystemTitle={biosystemTitle}
        badgeClass={badgeClass}
        lastSeenText={relativeTime(device.last_seen_at)}
        online={online}
        showDetails={showDetails}
        onToggleDetails={() => setShowDetails((v) => !v)}
      />

      <DeviceSetupChecklist steps={setupSteps} />

      <DeviceDetailsSection
        showDetails={showDetails}
        isClaimMutating={isClaimMutating}
        isClaimed={Boolean(device?.claimed_at)}
        onClaimToggle={() => {
          void handleClaimToggle();
        }}
        canUnassign={Boolean(device?.biosystem_id)}
        isUnassignMutating={isUnassignMutating}
        onUnassignOpen={() => setShowUnassignModal(true)}
        canUnbind={Boolean(device?.mac_address)}
        isUnbindMutating={isUnbindMutating}
        onUnbindOpen={() => setShowUnbindModal(true)}
        hideInactiveUnits={hideInactiveUnits}
        isHideInactiveMutating={isHideInactiveMutating}
        onHideInactiveToggle={(checked) => {
          void handleHideInactiveToggle(checked);
        }}
        device={device}
        displayName={displayName}
        rgbStatus={rgbStatus}
        onOpenRgbModal={() => {
          setShowRgbModal(true);
          setRgbError('');
        }}
        onWithdrawRgbVerification={() => {
          void handleCancelRgbVerification();
        }}
        isRgbWithdrawing={isRgbCancelling}
        onResetRgbCapability={() => {
          void handleResetRgbCapability();
        }}
        isRgbResetting={isRgbResetting}
        deviceId={deviceId}
        authedFetch={authedFetch}
        coreApiBaseUrl={coreApiBaseUrl}
        initialPosixTz={confirmedPosixTz}
        isTimezoneInitialized={isTimezoneInitialized}
        isTimezoneConfirmed={isTimezoneInitialized}
        onTimezoneConfirmed={handleTimezoneConfirmed}
        showTimezonePanel={!isCameraDevice}
        showHideInactiveToggle={!isCameraDevice}
        showRgbModule={false}
      />

      {isCameraDevice ? (
        <CameraDeviceSection
          deviceId={device?.id || null}
          biosystem={biosystem}
          titleLabel={titleLabel}
          authedFetch={authedFetch}
          coreApiBaseUrl={coreApiBaseUrl}
          isCameraOnline={isCameraOnline}
          cameraStreamState={cameraStreamState}
          cameraOrientation={capabilityCameraOrientation}
        />
      ) : null}

      {showClaimModal ? (
        <ClaimDeviceModal
          isOpen={showClaimModal}
          onClose={() => {
            if (isClaimMutating) return;
            setShowClaimModal(false);
            setClaimError('');
          }}
          onSubmit={(pairingCode) => {
            void handleClaim(pairingCode);
          }}
          isSubmitting={isClaimMutating}
          error={claimError}
          initialPairingCode=""
          pairingCodePreview={device?.pairing_code || ''}
        />
      ) : null}

      <UnclaimDeviceModal
        isOpen={showUnclaimModal}
        onClose={() => {
          if (isClaimMutating) return;
          setShowUnclaimModal(false);
        }}
        onConfirm={() => {
          void handleUnclaim();
        }}
        isSubmitting={isClaimMutating}
      />

      <UnassignDeviceModal
        isOpen={showUnassignModal}
        onClose={() => {
          if (isUnassignMutating) return;
          setShowUnassignModal(false);
        }}
        onConfirm={() => {
          void handleUnassign();
        }}
        isSubmitting={isUnassignMutating}
        biosystemName={biosystem?.label || biosystem?.name || ''}
      />

      <UnbindDeviceModal
        isOpen={showUnbindModal}
        onClose={() => setShowUnbindModal(false)}
        onConfirm={() => {
          void handleUnbind();
        }}
        isSubmitting={isUnbindMutating}
        macAddress={device?.mac_address || ''}
      />

      <RgbVerificationModal
        isOpen={showRgbModal}
        status={rgbStatus}
        remainingMs={rgbRemainingMs}
        maxWindowMs={rgbMaxWindowMs}
        isStarting={isRgbStarting}
        error={rgbError}
        onClose={() => {
          if (isRgbStarting || isRgbCancelling) return;
          setShowRgbModal(false);
          setRgbError('');
        }}
        onStart={() => {
          void handleStartRgbVerification();
        }}
        onCancel={() => {
          void handleCancelRgbVerification();
        }}
        isCancelling={isRgbCancelling}
        onRetry={() => {
          setRgbError('');
          void handleStartRgbVerification();
        }}
      />

      {error ? <p className={styles.message}>{error}</p> : null}

      {showRgbModule ? (
        <RgbModuleCard
          rgbStatus={rgbStatus}
          onOpen={openRgbModal}
          onWithdraw={() => {
            void handleCancelRgbVerification();
          }}
          isWithdrawing={isRgbCancelling}
          onReset={() => {
            void handleResetRgbCapability();
          }}
          isResetting={isRgbResetting}
        />
      ) : null}

      {(!isCameraDevice && accessoryPortUse) || showHeaterPanel ? (
        <section className={`${styles.deviceTimezonePanel} ${heaterStyles.hwPanel}`} aria-label="Accessories">
          {showHeaterPanel ? (
            <HeaterPanel
              deviceId={deviceId}
              heater={hwDevice?.capabilities?.heater}
              online={hwOnline}
              authedFetch={authedFetch}
              coreApiBaseUrl={coreApiBaseUrl}
              formatRelativeTime={relativeTime}
              formatAbsoluteTime={formatAbsoluteTime}
              onApplied={() => { if (!mockState) void loadData(); }}
              simulate={simulateHeater}
              mockEvents={mockState ? mockState.events : null}
              mockTag={Boolean(mockState)}
              portLabel={accessoryPortUse === 'relay' ? 'Port C' : null}
            />
          ) : null}

          {!isCameraDevice && accessoryPortUse ? (
            <AccessoryPortPanel
              deviceId={deviceId}
              accessoryPort={hwDevice?.capabilities?.accessoryPort}
              online={hwOnline}
              authedFetch={authedFetch}
              coreApiBaseUrl={coreApiBaseUrl}
              onApplied={() => { if (!mockState) void loadData(); }}
              simulate={simulatePort}
              secondary={showHeaterPanel}
              rgbStatus={rgbStatus}
              onVerifyRgb={() => {
                setShowRgbModal(true);
                setRgbError('');
              }}
            />
          ) : null}
        </section>
      ) : null}

      {!isCameraDevice && biosystem?.id ? (
        <section className={styles.noDataState}>
          <p className={styles.noDataStateTitle}>Readings and lighting live in {biosystemTitle || 'the biosystem'}</p>
          <p className={styles.noDataStateSub}>
            Target ranges, light scenes and brightness are set on the biosystem, so every device in it follows the same plan.
          </p>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
            {rgbStatus === 'enabled' && !rgbPortDisabled ? (
              <Link href={`/portal/biosystems/${biosystem.id}#lighting`} className={styles.linkChip}>
                Lighting <FiArrowRight aria-hidden="true" />
              </Link>
            ) : null}
            <Link href={`/portal/biosystems/${biosystem.id}#settings`} className={styles.linkChip}>
              Target ranges <FiArrowRight aria-hidden="true" />
            </Link>
          </span>
        </section>
      ) : null}

      {!isCameraDevice && !biosystem?.id && rgbStatus === 'enabled' && !rgbPortDisabled ? (
        <LightingControlTabs
          deviceId={deviceId}
          authedFetch={authedFetch}
          coreApiBaseUrl={coreApiBaseUrl}
          canForceLight={Boolean(device?.owner_id) && String(device.owner_id) === String(auth.user?.id)}
          bottomStripActive={bottomStripActive}
          bottomStripColor={bottomStripColor}
          isBottomStripMutating={isBottomStripMutating}
          bottomStripError={bottomStripError}
          bottomStripNotice={bottomStripNotice}
          onBottomStripApply={(nextState) => {
            void handleBottomStripApply(nextState);
          }}
        />
      ) : null}

      {!isCameraDevice ? (
        <DeviceTelemetrySection
          visibleLatestReadings={visibleLatestReadings}
          probeTabItems={probeTabItems}
          activeProbeKey={activeProbeKey}
          onProbeChange={setActiveProbeKey}
          activeProbeEntry={activeProbeEntry}
          activeProbeLastSeenAt={activeProbeLastSeenAt}
          relativeTime={relativeTime}
          formatAbsoluteTime={formatAbsoluteTime}
          targets={targets}
          telemetryByProbe={telemetryByProbe}
          isLoadingChart={isLoadingChart}
          range={range}
          onRangeChange={setRange}
          hideInactiveUnits={hideInactiveUnits}
          latestReadingsCount={latestReadings.length}
          online={online}
        />
      ) : null}
    </div>
  );
}
