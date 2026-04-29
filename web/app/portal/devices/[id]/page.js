'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiArrowLeft, FiSun } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import styles from '../../portal.module.css';
import MetricCard from '../../components/MetricCard';
import TelemetryChart from '../../components/TelemetryChart';
import VideoStreamCard from '../../components/VideoStreamCard';
import { mockTelemetryByDeviceId, mockTerraria } from '../../mock-data';

const RANGES = [
  { key: '6h', label: '6h', points: 12 },
  { key: '24h', label: '24h', points: 48 },
  { key: '7d', label: '7d', points: 48 }
];

export default function DeviceDetailPage() {
  const params = useParams();
  const [range, setRange] = useState('24h');
  const deviceId = params?.id;

  const device = useMemo(
    () => mockTerraria.find((item) => item.id === deviceId),
    [deviceId]
  );

  const sliced = useMemo(() => {
    if (!device) return [];
    const series = mockTelemetryByDeviceId[device.id] || [];
    const cfg = RANGES.find((r) => r.key === range) || RANGES[1];
    return series.slice(-cfg.points);
  }, [device, range]);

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

  const lastSeenLocal = new Date(device.last_seen_at).toLocaleString('hr-HR');
  const isOnline = device.status === 'online';

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/devices" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to devices
      </Link>

      <section className={styles.activeHeader}>
        <div>
          <h3 className={styles.activeTitle}>{device.label}</h3>
          <p className={styles.activeSub}>
            <span className={styles.italicSpecies}>{device.species}</span>
            <span className={styles.dotSep}>·</span>
            <span>{device.device_type}</span>
            <span className={styles.dotSep}>·</span>
            <span>Last seen {lastSeenLocal}</span>
          </p>
        </div>
        <span className={`${styles.statusPill} ${isOnline ? styles.statusPillOnline : styles.statusPillOffline}`}>
          <span className={`${styles.statusDot} ${isOnline ? styles.statusOnline : styles.statusOffline}`} />
          {device.status}
        </span>
      </section>

      <div className={styles.detailGrid}>
        <div className={styles.colMetrics}>
          <MetricCard
            kind="temperature"
            label="Temperature"
            value={device.current.temperature}
            unit={device.targets.temperature.unit}
            target={device.targets.temperature}
          />
          <MetricCard
            kind="humidity"
            label="Humidity"
            value={device.current.humidity}
            unit={device.targets.humidity.unit}
            target={device.targets.humidity}
          />
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}><FiSun aria-hidden="true" /> Lighting</p>
            <p className={styles.miniValue}>{device.lighting.mode}</p>
            <p className={styles.miniMeta}>Next change in {device.lighting.nextChangeIn}</p>
          </article>
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}><MdOutlineWaterDrop aria-hidden="true" /> Fogger</p>
            <p className={styles.miniValue}>{device.fogger.on ? 'Running' : 'Idle'}</p>
            <p className={styles.miniMeta}>Last burst {device.fogger.lastBurst}</p>
          </article>
        </div>

        <div className={styles.colVideo}>
          <VideoStreamCard terrarium={device} />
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
            <TelemetryChart points={sliced} targets={device.targets} height={340} />
          </article>
        </div>
      </div>
    </div>
  );
}
