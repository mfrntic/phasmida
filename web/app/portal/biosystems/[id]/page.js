'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiActivity, FiAlertTriangle, FiArrowLeft, FiClipboard, FiCpu, FiGitBranch, FiGrid, FiInfo, FiSettings, FiSun, FiThermometer, FiTrash2 } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import headerStyles from './BiosystemHeader.module.css';
import { BIOSYSTEM_TYPE_LABELS } from '../constants';
import { isDeviceOnline, isOnline, relativeTime } from '../utils';
import { extractErrorMessage, parseJsonSafe } from '../../utils/api';
import BiosystemDetailsForm from './BiosystemDetailsForm';
import BiosystemHeroBanner from './BiosystemHeroBanner';
import CareLogPanel from '../../components/CareLogPanel';
import BiosystemSummaryPanel from '../../components/BiosystemSummaryPanel';
import LightingControlTabs from '../../devices/[id]/components/LightingControlTabs';
import Spinner from '../../components/Spinner';
import useBiosystemDetailData from './useBiosystemDetailData';
import ActiveProbeMetricsSection from './ActiveProbeMetricsSection';
import ClimateSection from './ClimateSection';
import AttachedDevicesSection from './AttachedDevicesSection';
import AssignDeviceModal from './AssignDeviceModal';
import PortalModalShell from '../../components/PortalModalShell';
import SectionHeaderRow from '../../components/SectionHeaderRow';
import DerivedBiosystemsList from '../DerivedBiosystemsList';
import { toMetricLabel } from '../../utils/metrics';
import { isRgbUsable } from '../../devices/capabilities';

// The biosystem page is the hub for one habitat; each tab owns one job so the
// same panel never appears twice. The active tab lives in the URL hash so links
// like /portal/biosystems/<id>#lighting open the right tab.
const BIOSYSTEM_TABS = [
  { key: 'overview', label: 'Overview', icon: FiGrid },
  { key: 'climate', label: 'Climate', icon: FiThermometer },
  { key: 'lighting', label: 'Lighting', icon: FiSun },
  { key: 'care', label: 'Care log', icon: FiClipboard },
  { key: 'settings', label: 'Settings', icon: FiSettings },
];

function readTabFromHash() {
  if (typeof window === 'undefined') return 'overview';
  const hash = window.location.hash.replace('#', '');
  return BIOSYSTEM_TABS.some((tab) => tab.key === hash) ? hash : 'overview';
}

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

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignDeviceId, setAssignDeviceId] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [bottomStripUiByDevice, setBottomStripUiByDevice] = useState({});
  const [activeTab, setActiveTab] = useState(readTabFromHash);
  const selectTab = useCallback((key) => {
    setActiveTab(key);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', key === 'overview' ? window.location.pathname : `#${key}`);
    }
  }, []);
  useEffect(() => {
    // Client-side navigation may set the hash after the first render; sync once
    // after mount and whenever the hash changes (e.g. a #lighting link).
    const syncFromHash = () => setActiveTab(readTabFromHash());
    queueMicrotask(syncFromHash);
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);
  const {
    biosystem,
    setBiosystem,
    attachedDevices,
    allDevices,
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


  const cameraDevice = useMemo(() => {
    return attachedDevices.find((device) => device?.device_type === 'camera');
  }, [attachedDevices]);

  const derivedChildren = useMemo(() => {
    return Array.isArray(biosystem?.children) ? biosystem.children : [];
  }, [biosystem]);

  const hasAttachedDevices = attachedDevices.length > 0;

  // One lighting block per biosystem (same model as the dashboard). If several devices
  // have RGB enabled, the user picks one from a selector instead of seeing duplicates.
  const lightingDevices = useMemo(
    () => attachedDevices.filter(isRgbUsable),
    [attachedDevices]
  );
  const [selectedLightingDeviceId, setSelectedLightingDeviceId] = useState('');
  const selectedLightingDevice = useMemo(
    () => lightingDevices.find((d) => String(d.id) === selectedLightingDeviceId) || lightingDevices[0] || null,
    [lightingDevices, selectedLightingDeviceId]
  );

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
        <div className={headerStyles.titleBlock}>
          {speciesBadges.length > 0 ? (
            <p className={headerStyles.species}>
              {speciesBadges.map((species) => species.common ? `${species.latin} (${species.common})` : species.latin).join(' · ')}
            </p>
          ) : null}
          <div className={headerStyles.titleRow}>
            <h3 className={styles.activeTitle}>{biosystem.label || biosystem.name}</h3>
            <ul className={headerStyles.badges}>
              {biosystem.biosystem_type ? (
                <li className={headerStyles.badge}>
                  {BIOSYSTEM_TYPE_LABELS[biosystem.biosystem_type] || biosystem.biosystem_type.replace(/_/g, ' ')}
                </li>
              ) : null}
              <li className={headerStyles.badge}>
                <FiCpu aria-hidden="true" /> {attachedDevices.length} {attachedDevices.length === 1 ? 'device' : 'devices'}
              </li>
              {Array.isArray(biosystem.ancestors) && biosystem.ancestors.length > 0 ? (
                <li className={headerStyles.badge}>
                  <FiGitBranch aria-hidden="true" /> from{' '}
                  {biosystem.ancestors.map((item, index) => (
                    <span key={item.id}>
                      {index > 0 ? ' › ' : ''}
                      <Link href={`/portal/biosystems/${item.id}`}>{item.label}</Link>
                    </span>
                  ))}
                </li>
              ) : null}
              {typeof biosystem.child_count === 'number' && biosystem.child_count > 0 ? (
                <li className={headerStyles.badge}><FiGitBranch aria-hidden="true" /> {biosystem.child_count} derived</li>
              ) : null}
            </ul>
          </div>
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
        </div>
      </section>

      {biosystem.description ? (
        <p className={headerStyles.description}>
          <FiInfo aria-hidden="true" className={headerStyles.descriptionIcon} />
          <span>{biosystem.description}</span>
        </p>
      ) : null}

      {error ? <p className={styles.message}>{error}</p> : null}

      <BiosystemHeroBanner
        biosystemId={biosystem.id}
        biosystem={biosystem}
        authedFetch={authedFetch}
        coreApiBaseUrl={coreApiBaseUrl}
        heroImageUrl={biosystem.hero_image_url}
        onUploadSuccess={(url) => setBiosystem((prev) => ({ ...prev, hero_image_url: url }))}
        cameraDevice={cameraDevice}
      />

      <div className={styles.probeTabs} role="tablist" aria-label="Biosystem sections">
        {BIOSYSTEM_TABS.map((tab) => {
          const TabIcon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`${styles.probeTab} ${activeTab === tab.key ? styles.probeTabActive : ''}`}
              onClick={() => selectTab(tab.key)}
            >
              <span className={styles.probeTabIcon}><TabIcon aria-hidden="true" /></span>
              <span className={styles.probeTabLabel}>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' ? (
        <>
          {hasAttachedDevices ? (
            <>
              <ActiveProbeMetricsSection
                activeProbeEntries={activeProbeEntries}
                activeTargets={activeTargets}
                getMetricIcon={getMetricIcon}
                toMetricLabel={toMetricLabel}
                relativeTime={relativeTime}
              />

              <BiosystemSummaryPanel
                key={biosystem.id}
                biosystemId={biosystem.id}
                devices={attachedDevices}
                targets={activeTargets}
                authedFetch={authedFetch}
                coreApiBaseUrl={coreApiBaseUrl}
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
        </>
      ) : null}

      {activeTab === 'climate' ? (
        hasAttachedDevices ? (
          <>
            <ClimateSection
              authedFetch={authedFetch}
              coreApiBaseUrl={coreApiBaseUrl}
              biosystemId={biosystemId}
              devicesWithActiveProbes={devicesWithActiveProbes}
              activeTargets={activeTargets}
            />
          </>
        ) : (
          <div className={styles.noDataState}>
            <p className={styles.noDataStateTitle}>No devices in this biosystem</p>
            <p className={styles.noDataStateSub}>Assign a device on the Overview tab to start recording climate.</p>
          </div>
        )
      ) : null}

      {activeTab === 'lighting' ? (
        selectedLightingDevice ? (
          <>
          {(() => {
            const d = selectedLightingDevice;
            const resolvedDeviceId = d.id || d._id || d.mac_address;
            const deviceOnline = isDeviceOnline(d);
            return (
              <section className={styles.attachedDevicesSection}>
                <SectionHeaderRow
                  title="Light Scene"
                  rightContent={lightingDevices.length > 1 ? (
                    <label className={styles.rgbPanelDeviceSelectLabel}>
                      Lighting device
                      <select
                        className={styles.rgbPanelDeviceSelect}
                        value={String(resolvedDeviceId)}
                        onChange={(e) => setSelectedLightingDeviceId(e.target.value)}
                      >
                        {lightingDevices.map((device) => (
                          <option key={device.id} value={String(device.id)}>
                            {(device.label || device.mac_address || 'Device') + (isDeviceOnline(device) ? '' : ' (offline)')}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                />
                <LightingControlTabs
                  key={resolvedDeviceId}
                  deviceId={resolvedDeviceId}
                  deviceLabel={`${d.label || d.mac_address || 'Device'}${deviceOnline ? '' : ' · offline'}`}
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
              </section>
            );
          })()}
          </>
        ) : (
          <div className={styles.noDataState}>
            <p className={styles.noDataStateTitle}>No light in this biosystem</p>
            <p className={styles.noDataStateSub}>
              Lighting appears here once a device with a verified RGB strip is assigned. Open the device to run its light strip check.
            </p>
          </div>
        )
      ) : null}

      {activeTab === 'care' ? (
        <CareLogPanel biosystemId={biosystem.id} />
      ) : null}

      {activeTab === 'settings' ? (
        <>
        <BiosystemDetailsForm
          biosystem={biosystem}
          onSaved={(updated) => setBiosystem((prev) => ({ ...prev, ...updated }))}
          cameraDevice={cameraDevice}
          showHero={false}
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
        </>
      ) : null}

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
