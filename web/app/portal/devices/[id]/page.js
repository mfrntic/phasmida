'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiArrowLeft, FiWifiOff } from 'react-icons/fi';
import styles from '../../portal.module.css';
import TelemetryChart from '../../components/TelemetryChart';
import {
  mockDevices,
  mockBiosystems,
  mockDeviceLatestTelemetry,
  mockDeviceTelemetryRange,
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

function deviceTypeBadgeClass(device_type, stylesObj) {
  if (device_type === 'ENV-PRO-01') return `${stylesObj.deviceTypeBadge} ${stylesObj.deviceTypeBadgePro}`;
  if (device_type === 'ENV-III-01') return `${stylesObj.deviceTypeBadge} ${stylesObj.deviceTypeBadgeIII}`;
  return `${stylesObj.deviceTypeBadge} ${stylesObj.deviceTypeBadgeDefault}`;
}

export default function PhysicalDeviceDetailPage() {
  const params = useParams();
  const [range, setRange] = useState('24h');
  const deviceId = params?.id;

  const device = useMemo(
    () => mockDevices.find((d) => d.id === deviceId),
    [deviceId]
  );

  const biosystem = useMemo(() => {
    if (!device || !device.biosystem_id) return null;
    return mockBiosystems.find((bs) => bs.id === device.biosystem_id) || null;
  }, [device]);

  const online = useMemo(() => {
    if (!device) return false;
    return isOnline(device.last_seen_at);
  }, [device]);

  const latestReadings = useMemo(() => {
    if (!device) return null;
    return mockDeviceLatestTelemetry[device.id] || null;
  }, [device]);

  const chartPoints = useMemo(() => {
    if (!device) return [];
    const rangeData = mockDeviceTelemetryRange[device.id];
    if (!rangeData) return [];
    const cfg = RANGES.find((r) => r.key === range) || RANGES[1];
    return rangeData.data.slice(-cfg.points).map((entry) => ({
      timestamp: entry.timestamp,
      temperature: entry.measurements?.temperature ?? null,
      humidity: entry.measurements?.humidity ?? null
    }));
  }, [device, range]);

  const legacyTargets = useMemo(() => {
    if (!biosystem) return { temperature: { min: 20, max: 30, unit: 'C' }, humidity: { min: 40, max: 80, unit: '%' } };
    const tTemp = biosystem.targets.find((t) => t.metric === 'temperature');
    const tHum = biosystem.targets.find((t) => t.metric === 'humidity');
    return {
      temperature: tTemp ? { min: tTemp.min, max: tTemp.max, unit: tTemp.unit } : { min: 20, max: 30, unit: 'C' },
      humidity: tHum ? { min: tHum.min, max: tHum.max, unit: tHum.unit } : { min: 40, max: 80, unit: '%' }
    };
  }, [biosystem]);

  if (!device) {
    return (
      <>
        <h2 className={styles.heading}>Device not found</h2>
        <p className={styles.subheading}>This is a mock route for UI prototyping.</p>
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
        <div>
          <h3 className={styles.activeTitle}>
            <span className={badgeClass}>{displayName}</span>
            {device.label ? <span style={{ marginLeft: '10px' }}>{device.label}</span> : null}
          </h3>
          <p className={styles.activeSub}>
            <span style={{ fontFamily: 'monospace', fontSize: '0.85em' }}>{device.mac_address}</span>
            {biosystem ? (
              <>
                <span className={styles.dotSep}>·</span>
                <Link href={`/portal/biosystems/${biosystem.id}`} className={styles.inlineLink}>
                  {biosystem.label}
                </Link>
              </>
            ) : (
              <>
                <span className={styles.dotSep}>·</span>
                <span style={{ color: 'var(--portal-text-dim)' }}>Unclaimed</span>
              </>
            )}
            <span className={styles.dotSep}>·</span>
            <span>Last seen {relativeTime(device.last_seen_at)}</span>
          </p>
        </div>
        <span className={`${styles.statusPill} ${online ? styles.statusPillOnline : styles.statusPillOffline}`}>
          <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
          {online ? 'Online' : 'Offline'}
        </span>
      </section>

      <div className={styles.deviceInfoCard}>
        <div className={styles.deviceInfoRow}>
          <span className={styles.deviceInfoKey}>Model</span>
          <span className={styles.deviceInfoVal}>{displayName}</span>
        </div>
        <div className={styles.deviceInfoRow}>
          <span className={styles.deviceInfoKey}>MAC Address</span>
          <span className={`${styles.deviceInfoVal} ${styles.deviceInfoValMono}`}>{device.mac_address}</span>
        </div>
        <div className={styles.deviceInfoRow}>
          <span className={styles.deviceInfoKey}>Key Type</span>
          <span className={styles.deviceInfoVal}>{device.key_type}</span>
        </div>
        <div className={styles.deviceInfoRow}>
          <span className={styles.deviceInfoKey}>Status</span>
          <span className={styles.deviceInfoVal}>{device.status}</span>
        </div>
        <div className={styles.deviceInfoRow}>
          <span className={styles.deviceInfoKey}>Claimed</span>
          <span className={styles.deviceInfoVal}>{device.claimed_at ? new Date(device.claimed_at).toLocaleString('hr-HR') : '-'}</span>
        </div>
        <div className={styles.deviceInfoRow}>
          <span className={styles.deviceInfoKey}>Last Seen</span>
          <span className={styles.deviceInfoVal}>{device.last_seen_at ? new Date(device.last_seen_at).toLocaleString('hr-HR') : '-'}</span>
        </div>
        {biosystem ? (
          <div className={styles.deviceInfoRow}>
            <span className={styles.deviceInfoKey}>Biosystem</span>
            <span className={styles.deviceInfoVal}>
              <Link href={`/portal/biosystems/${biosystem.id}`} className={styles.inlineLink}>
                {biosystem.label}
              </Link>
            </span>
          </div>
        ) : null}
      </div>

      {online && latestReadings && latestReadings.length > 0 ? (
        <>
          <section>
            <p className={styles.panelTitle} style={{ marginBottom: '12px' }}>Current Readings</p>
            <div className={styles.probeReadingsGrid}>
              {latestReadings.map((probe) =>
                Object.entries(probe.measurements || {}).map(([metric, value]) => (
                  <article key={`${probe.probe}-${metric}`} className={styles.probeCard}>
                    <p className={styles.probeCardLabel}>{metric}</p>
                    <p className={styles.probeCardValue}>{typeof value === 'number' ? value.toFixed(1) : value}</p>
                    <p className={styles.probeCardMeta}>Probe {probe.probe} · {probe.sensorType}</p>
                  </article>
                ))
              )}
            </div>
          </section>
          {chartPoints.length > 0 ? (
            <article className={styles.chartCard}>
              <header className={styles.chartHead}>
                <div>
                  <p className={styles.panelTitle}>Telemetry History</p>
                  <p className={styles.chartSub}>Temperature and humidity over time</p>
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
              <TelemetryChart points={chartPoints} targets={legacyTargets} height={280} />
            </article>
          ) : null}
        </>
      ) : (
        <div className={styles.noDataState}>
          <FiWifiOff size={32} aria-hidden="true" style={{ color: 'var(--portal-text-dim)', marginBottom: '8px' }} />
          <p className={styles.noDataStateTitle}>{online ? 'No readings available' : 'Device is offline'}</p>
          <p className={styles.noDataStateSub}>
            {online
              ? 'The device is online but has not sent any readings yet.'
              : 'Telemetry is only shown when the device is online.'}
          </p>
        </div>
      )}
    </div>
  );
}