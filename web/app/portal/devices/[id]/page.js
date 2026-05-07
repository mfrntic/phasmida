'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FiArrowLeft, FiCheck, FiEdit2, FiLink2, FiMoreHorizontal, FiSlash, FiWifiOff, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import ProbeTabs from '../../components/ProbeTabs';
import ProbeTabPanel from '../../components/ProbeTabPanel';
import DeviceInfoCard from '../../components/DeviceInfoCard';
import ClaimDeviceModal from '../../components/ClaimDeviceModal';
import UnbindDeviceModal from '../../components/UnbindDeviceModal';
import RgbVerificationModal from '../../components/RgbVerificationModal';
import Collapsible from '../../components/Collapsible';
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

function getRgbStatus(device) {
  return device?.capabilities?.lighting?.rgbStatus || 'unknown';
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
  const [biosystem, setBiosystem] = useState(null);
  const [latestReadings, setLatestReadings] = useState([]);
  const [probeLastSeenByKey, setProbeLastSeenByKey] = useState({});
  const [probeIsActiveByKey, setProbeIsActiveByKey] = useState({});
  const [telemetryByProbe, setTelemetryByProbe] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [error, setError] = useState('');
  const [activeProbeKey, setActiveProbeKey] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [hideInactiveUnits, setHideInactiveUnits] = useState(false);
  const [isHideInactiveMutating, setIsHideInactiveMutating] = useState(false);
  const [isClaimMutating, setIsClaimMutating] = useState(false);
  const [isUnbindMutating, setIsUnbindMutating] = useState(false);
  const [isLabelMutating, setIsLabelMutating] = useState(false);
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [showUnbindModal, setShowUnbindModal] = useState(false);
  const [isEditingLabel, setIsEditingLabel] = useState(false);
  const [showRgbModal, setShowRgbModal] = useState(false);
  const [isRgbStarting, setIsRgbStarting] = useState(false);
  const [isRgbCancelling, setIsRgbCancelling] = useState(false);
  const [rgbError, setRgbError] = useState('');
  const [rgbSessionStartedAtMs, setRgbSessionStartedAtMs] = useState(null);
  const [rgbConfirmWindowMs, setRgbConfirmWindowMs] = useState(15000);
  const [rgbMaxWindowMs, setRgbMaxWindowMs] = useState(25000);
  const [rgbRemainingMs, setRgbRemainingMs] = useState(15000);
  const rgbStatus = getRgbStatus(device);

  const loadData = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl || !deviceId) return;

    setIsLoading(true);
    setError('');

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
      setHideInactiveUnits(found.hide_inactive_units === true);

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
    } catch {
      setError('Failed to load device');
    } finally {
      setIsLoading(false);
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

      const confirmWindowMs = typeof payload?.confirmWindowMs === 'number' ? payload.confirmWindowMs : 15000;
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

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => {
      void loadData();
    });
  }, [auth.user, loadData]);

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

    setIsClaimMutating(true);
    setError('');

    try {
      const releaseResponse = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}`, { method: 'DELETE' });
      if (!releaseResponse.ok) {
        const releasePayload = await parseJsonSafe(releaseResponse);
        setError(extractErrorMessage(releasePayload, 'Failed to unclaim device'));
        return;
      }

      router.push('/portal/devices');
    } catch {
      setError('Failed to update device claim status');
    } finally {
      setIsClaimMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, device?.claimed_at, deviceId, router]);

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

      const persisted = payload?.hide_inactive_units === true;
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

  const online = useMemo(() => isOnline(device?.last_seen_at), [device]);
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

  const displayName = device.device_type;
  const biosystemTitle = biosystem?.label || biosystem?.name || null;
  const titleLabel = (typeof device.label === 'string' && device.label.trim().length > 0)
    ? device.label.trim()
    : (biosystemTitle || displayName);
  const badgeClass = `${styles.deviceTypeBadge} ${styles.deviceTypeBadgeDefault}`;

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/devices" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to devices
      </Link>

      <section className={styles.activeHeader}>
        <div className={styles.deviceHeaderMain}>
          {isEditingLabel ? (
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
          )}
          <div className={styles.deviceHeaderMetaRow}>
            {biosystem ? (
              <Link href={`/portal/biosystems/${biosystem.id}`}>
                <span className={badgeClass}>{biosystemTitle}</span>
              </Link>
            ) : null}
            <span className={styles.activeSub}>Last seen {relativeTime(device.last_seen_at)}</span>
          </div>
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
        <div className={styles.deviceDetailsControls}>
          <div className={styles.deviceDetailsActionGroup}>
            <button
              type="button"
              className={`${styles.ghostButton} ${device?.claimed_at ? styles.deviceClaimButtonDanger : ''}`}
              onClick={() => {
                void handleClaimToggle();
              }}
              disabled={isClaimMutating}
            >
              <FiLink2 size={14} aria-hidden="true" />
              <span>
                {isClaimMutating
                  ? 'Updating...'
                  : device?.claimed_at
                    ? 'Unclaim Device'
                    : 'Claim Device'}
              </span>
            </button>

            {device?.mac_address ? (
              <button
                type="button"
                className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
                onClick={() => setShowUnbindModal(true)}
                disabled={isUnbindMutating}
              >
                <FiSlash size={14} aria-hidden="true" />
                <span>{isUnbindMutating ? 'Unbinding...' : 'Unbind Device'}</span>
              </button>
            ) : null}
          </div>

          <label className={styles.deviceHideInactiveToggle}>
            <input
              type="checkbox"
              checked={hideInactiveUnits}
              onChange={(event) => {
                void handleHideInactiveToggle(event.target.checked);
              }}
              disabled={isHideInactiveMutating}
            />
            <span>{isHideInactiveMutating ? 'Saving...' : 'Hide Inactive Units'}</span>
          </label>
        </div>
        <div style={{ marginBottom: 16 }}>
          <DeviceInfoCard device={device} displayName={displayName} />
        </div>
      </Collapsible>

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

      <section className={styles.rgbActivationCard}>
        <div>
          <p className={styles.panelTitle}>RGB Capability</p>
          <p className={styles.deviceConfirmModalKicker}>Current status: {rgbStatus.replace(/_/g, ' ')}</p>
          <p className={styles.deviceConfirmModalText}>
            {rgbStatus === 'enabled'
              ? 'RGB module is verified and ready for control commands.'
              : 'RGB module is not active yet. Run the verification wizard to unlock RGB controls.'}
          </p>
        </div>
        <div className={styles.deviceDetailsActionGroup}>
          {rgbStatus === 'enabled' ? (
            <span className={`${styles.statusPill} ${styles.statusPillOnline}`}>Enabled</span>
          ) : (
            <button
              type="button"
              className={styles.ghostButton}
              onClick={() => {
                setShowRgbModal(true);
                setRgbError('');
              }}
            >
              Dodaj RGB modul
            </button>
          )}
        </div>
      </section>

      {visibleLatestReadings.length > 0 ? (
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
          <p className={styles.noDataStateTitle}>
            {hideInactiveUnits && latestReadings.length > 0
              ? 'No active units visible'
              : online
                ? 'No readings yet'
                : 'Device is offline'}
          </p>
          <p className={styles.noDataStateSub}>
            {hideInactiveUnits && latestReadings.length > 0
              ? 'All units are currently inactive. Turn off "Hide Inactive Units" to view them.'
              : online
                ? 'The device is online but has not sent any readings yet.'
                : 'No telemetry readings available for this device.'}
          </p>
        </div>
      )}
    </div>
  );
}
