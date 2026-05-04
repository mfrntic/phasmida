'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { FiActivity, FiArrowRight, FiClock, FiSun, FiZap } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import styles from './portal.module.css';
import { mockAlerts, mockTelemetryByDeviceId, mockTerraria, mockTerrariumBiosystemId } from './mock-data';
import AlertsPanel from './components/AlertsPanel';
import MetricCard from './components/MetricCard';
import TelemetryChart from './components/TelemetryChart';
import TerrariumSwitcher from './components/TerrariumSwitcher';
import VideoStreamCard from './components/VideoStreamCard';

const RANGES = [
  { key: '6h', label: '6h', points: 12 },
  { key: '24h', label: '24h', points: 48 },
  { key: '7d', label: '7d', points: 48 }
];

export default function PortalHomePage() {
  const [activeId, setActiveId] = useState(mockTerraria[0].id);
  const [range, setRange] = useState('24h');

  const active = useMemo(() => mockTerraria.find((t) => t.id === activeId) || mockTerraria[0], [activeId]);
  const sliced = useMemo(() => {
    const series = mockTelemetryByDeviceId[active.id] || [];
    const cfg = RANGES.find((r) => r.key === range) || RANGES[1];
    return series.slice(-cfg.points);
  }, [active.id, range]);

  const onlineCount = mockTerraria.filter((d) => d.status === 'online').length;
  const offlineCount = mockTerraria.length - onlineCount;
  const openAlerts = mockAlerts.length;
  const lastSeenLocal = new Date(active.last_seen_at).toLocaleString('hr-HR');

  return (
    <div className={styles.dashboard}>
      <header className={styles.dashHero}>
        <div>
          <p className={styles.dashEyebrow}>Smart Cloud · Live</p>
          <h2 className={styles.dashTitle}>Your terraria, at a glance</h2>
          <p className={styles.dashSub}>
            Live telemetry, video and alerts in one place. Switch terraria to focus your view.
          </p>
        </div>
        <div className={styles.heroStats}>
          <div className={styles.heroStat}>
            <span className={styles.heroStatLabel}>Online</span>
            <span className={styles.heroStatValue}>{onlineCount}<span className={styles.heroStatDim}>/{mockTerraria.length}</span></span>
          </div>
          <div className={styles.heroStat}>
            <span className={styles.heroStatLabel}>Offline</span>
            <span className={styles.heroStatValue}>{offlineCount}</span>
          </div>
          <div className={styles.heroStat}>
            <span className={styles.heroStatLabel}>Open alerts</span>
            <span className={styles.heroStatValue}>{openAlerts}</span>
          </div>
        </div>
      </header>

      <TerrariumSwitcher terraria={mockTerraria} activeId={activeId} onSelect={setActiveId} />

      <section className={styles.activeHeader}>
        <div>
          <h3 className={styles.activeTitle}>{active.label}</h3>
          <p className={styles.activeSub}>
            <span className={styles.italicSpecies}>{active.species}</span>
            <span className={styles.dotSep}>·</span>
            <span>{active.device_type}</span>
            <span className={styles.dotSep}>·</span>
            <span>Last seen {lastSeenLocal}</span>
          </p>
        </div>
        <div className={styles.activeChips}>
          <span className={`${styles.statusPill} ${active.status === 'online' ? styles.statusPillOnline : styles.statusPillOffline}`}>
            <span className={`${styles.statusDot} ${active.status === 'online' ? styles.statusOnline : styles.statusOffline}`} />
            {active.status}
          </span>
          <Link href={`/portal/biosystems/${mockTerrariumBiosystemId[active.id] || active.id}`} className={styles.linkChip}>
            Biosystem detail <FiArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className={styles.dashGrid}>
        <div className={styles.colMetrics}>
          <MetricCard
            kind="temperature"
            label="Temperature"
            value={active.current.temperature}
            unit={active.targets.temperature.unit}
            target={active.targets.temperature}
          />
          <MetricCard
            kind="humidity"
            label="Humidity"
            value={active.current.humidity}
            unit={active.targets.humidity.unit}
            target={active.targets.humidity}
          />
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}><FiSun aria-hidden="true" /> Lighting</p>
            <p className={styles.miniValue}>{active.lighting.mode}</p>
            <p className={styles.miniMeta}>Next change in {active.lighting.nextChangeIn}</p>
          </article>
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}><MdOutlineWaterDrop aria-hidden="true" /> Fogger</p>
            <p className={styles.miniValue}>{active.fogger.on ? 'Running' : 'Idle'}</p>
            <p className={styles.miniMeta}>Last burst {active.fogger.lastBurst}</p>
          </article>
        </div>

        <div className={styles.colVideo}>
          <VideoStreamCard terrarium={active} />
        </div>

        <div className={styles.colChart}>
          <article className={styles.chartCard}>
            <header className={styles.chartHead}>
              <div>
                <p className={styles.panelTitle}><FiActivity aria-hidden="true" /> Telemetry</p>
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
            <TelemetryChart points={sliced} targets={active.targets} height={300} />
          </article>
        </div>

        <div className={styles.colSide}>
          <AlertsPanel alerts={mockAlerts} />
          <article className={styles.activityCard}>
            <header className={styles.alertsHead}>
              <p className={styles.panelTitle}><FiClock aria-hidden="true" /> Quick care log</p>
            </header>
            <ul className={styles.timeline}>
              <li className={styles.timelineItem}>
                <span className={styles.timelineDot} /> Last fed <strong>{active.lastFed}</strong>
              </li>
              <li className={styles.timelineItem}>
                <span className={styles.timelineDot} /> Misting cycle <strong>auto</strong>
              </li>
              <li className={styles.timelineItem}>
                <span className={styles.timelineDot} /> Substrate change scheduled in <strong>5 days</strong>
              </li>
              <li className={styles.timelineItem}>
                <span className={styles.timelineDot} /> Firmware <strong>up to date</strong>
              </li>
            </ul>
            <button type="button" className={styles.ghostButton}>
              <FiZap aria-hidden="true" /> Add care entry
            </button>
          </article>
        </div>
      </div>
    </div>
  );
}
