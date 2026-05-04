'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiArrowLeft, FiArrowRight, FiSun } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import styles from '../../portal.module.css';
import MetricCard from '../../components/MetricCard';
import TelemetryChart from '../../components/TelemetryChart';
import VideoStreamCard from '../../components/VideoStreamCard';
import {
  mockBiosystems,
  mockDevices,
  mockTerraria,
  mockTelemetryByDeviceId,
  ENV_DEVICE_LABELS
} from '../../mock-data';

const RANGES = [
  { key: '6h', label: '6h', points: 12 },
  { key: '24h', label: '24h', points: 48 },
  { key: '7d', label: '7d', points: 48 }
];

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

function deviceTypeBadgeClass(device_type) {
  if (device_type === 'ENV-PRO-01') return `${styles.deviceTypeBadge} ${styles.deviceTypeBadgePro}`;
  if (device_type === 'ENV-III-01') return `${styles.deviceTypeBadge} ${styles.deviceTypeBadgeIII}`;
  return `${styles.deviceTypeBadge} ${styles.deviceTypeBadgeDefault}`;
}

export default function BiosystemDetailPage() {
  const params = useParams();
  const [range, setRange] = useState('24h');
  const biosystemId = params?.id;

  const biosystem = useMemo(
    () => mockBiosystems.find((bs) => bs.id === biosystemId),
    [biosystemId]
  );

  // Map biosystem to the legacy terrarium shape that the existing components expect
  const terrarium = useMemo(() => {
    if (!biosystem) return null;
    return mockTerraria.find((t) => t.label === biosystem.label) || mockTerraria[0];
  }, [biosystem]);

  const attachedDevices = useMemo(() => {
    if (!biosystem) return [];
    return mockDevices.filter((d) => d.biosystem_id === biosystemId);
  }, [biosystem, biosystemId]);

  const sliced = useMemo(() => {
    if (!terrarium) return [];
    const series = mockTelemetryByDeviceId[terrarium.id] || [];
    const cfg = RANGES.find((r) => r.key === range) || RANGES[1];
    return series.slice(-cfg.points);
  }, [terrarium, range]);

  if (!biosystem) {
    return (
      <>
        <h2 className={styles.heading}>Biosystem not found</h2>
        <p className={styles.subheading}>This is a mock route for UI prototyping.</p>
        <Link href="/portal/biosystems" className={styles.linkChip}>
          <FiArrowLeft aria-hidden="true" /> Back to biosystems
        </Link>
      </>
    );
  }

  const isSystemOnline = attachedDevices.some((d) => isOnline(d.last_seen_at));
  const lastSeenLocal = terrarium
    ? new Date(terrarium.last_seen_at).toLocaleString('hr-HR')
    : '—';

  const tempTarget = biosystem.targets.find((t) => t.metric === 'temperature');
  const humTarget = biosystem.targets.find((t) => t.metric === 'humidity');

  // Build legacy targets shape that MetricCard and TelemetryChart expect
  const legacyTargets = {
    temperature: tempTarget
      ? { min: tempTarget.min, max: tempTarget.max, unit: tempTarget.unit }
      : { min: 20, max: 30, unit: '°C' },
    humidity: humTarget
      ? { min: humTarget.min, max: humTarget.max, unit: humTarget.unit }
      : { min: 40, max: 80, unit: '%' }
  };

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/biosystems" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to biosystems
      </Link>

      <section className={styles.activeHeader}>
        <div>
          <h3 className={styles.activeTitle}>{biosystem.label}</h3>
          <p className={styles.activeSub}>
            {biosystem.species ? (
              <>
                <span className={styles.italicSpecies}>{biosystem.species}</span>
                <span className={styles.dotSep}>·</span>
              </>
            ) : null}
            <span>Last seen {lastSeenLocal}</span>
          </p>
        </div>
        <span className={`${styles.statusPill} ${isSystemOnline ? styles.statusPillOnline : styles.statusPillOffline}`}>
          <span className={`${styles.statusDot} ${isSystemOnline ? styles.statusOnline : styles.statusOffline}`} />
          {isSystemOnline ? 'Online' : 'Offline'}
        </span>
      </section>

      {terrarium ? (
        <div className={styles.detailGrid}>
          <div className={styles.colMetrics}>
            <MetricCard
              kind="temperature"
              label="Temperature"
              value={terrarium.current.temperature}
              unit={legacyTargets.temperature.unit}
              target={legacyTargets.temperature}
            />
            <MetricCard
              kind="humidity"
              label="Humidity"
              value={terrarium.current.humidity}
              unit={legacyTargets.humidity.unit}
              target={legacyTargets.humidity}
            />
            <article className={styles.miniCard}>
              <p className={styles.miniLabel}><FiSun aria-hidden="true" /> Lighting</p>
              <p className={styles.miniValue}>{terrarium.lighting.mode}</p>
              <p className={styles.miniMeta}>Next change in {terrarium.lighting.nextChangeIn}</p>
            </article>
            <article className={styles.miniCard}>
              <p className={styles.miniLabel}><MdOutlineWaterDrop aria-hidden="true" /> Fogger</p>
              <p className={styles.miniValue}>{terrarium.fogger.on ? 'Running' : 'Idle'}</p>
              <p className={styles.miniMeta}>Last burst {terrarium.fogger.lastBurst}</p>
            </article>
          </div>

          <div className={styles.colVideo}>
            <VideoStreamCard terrarium={terrarium} />
          </div>

          <div className={styles.colChartFull}>
            <article className={styles.chartCard}>
              <header className={styles.chartHead}>
                <div>
                  <p className={styles.panelTitle}>Telemetry</p>
                  <p className={styles.chartSub}>Temperature and humidity · target ranges shaded</p>
                </div>
                <div className={styles.rangeRow} role="tablist" aria-label="Time range">
                  {RANGES.map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      role="tab"
                      aria-selected={range === r.key}
                      onClick={() => setRange(r.key)}
                      className={`${styles.rangeButton} ${range === r.key ? styles.rangeButtonActive : ''}`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </header>
              <TelemetryChart points={sliced} targets={legacyTargets} height={340} />
            </article>
          </div>
        </div>
      ) : null}

      {/* Attached Devices */}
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
              const displayName = ENV_DEVICE_LABELS[d.device_type] || d.device_type;
              const badgeClass = deviceTypeBadgeClass(d.device_type);
              return (
                <Link key={d.id} href={`/portal/devices/${d.id}`} className={styles.attachedDeviceRow}>
                  <div className={styles.attachedDeviceInfo}>
                    <span className={badgeClass}>{displayName}</span>
                    <div>
                      <p className={styles.attachedDeviceName}>{d.label || displayName}</p>
                      {d.mac_address ? (
                        <p className={styles.attachedDeviceMac}>{d.mac_address}</p>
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
