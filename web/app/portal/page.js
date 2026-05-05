'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiArrowRight,
  FiActivity,
  FiClock,
  FiCpu,
  FiThermometer,
  FiZap,
} from 'react-icons/fi';
import { MdOutlineWaterDrop, MdOutlineSensors } from 'react-icons/md';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from './portal.module.css';
import { mockAlerts } from './mock-data';
import AlertsPanel from './components/AlertsPanel';
import MetricCard from './components/MetricCard';
import TerrariumSwitcher from './components/TerrariumSwitcher';
import Spinner from './components/Spinner';
import { isOnline, relativeTime } from './biosystems/utils';

const DEFAULT_TARGETS = {
  temperature: { min: 20, max: 30, unit: '°C' },
  humidity: { min: 40, max: 80, unit: '%' },
};

const METRIC_ICONS = {
  temperature: FiThermometer,
  humidity: MdOutlineWaterDrop,
};

function getMetricIcon(metric) {
  return METRIC_ICONS[metric] ?? FiActivity;
}

function toMetricLabel(metric) {
  return String(metric || '')
    .replace(/[_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

async function parseJsonSafe(response) {
  try { return await response.json(); } catch { return null; }
}

function extractNumericMeasurements(measurements) {
  if (!measurements || typeof measurements !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(measurements)) {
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
    result[t.metric] = {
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
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [biosystems, setBiosystems] = useState([]);
  const [devices, setDevices] = useState([]);
  const [latestByDevice, setLatestByDevice] = useState({});
  const [activeBiosystemId, setActiveBiosystemId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return;
    setIsLoading(true);
    setError('');
    try {
      const [bsRes, devRes] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/biosystem/`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
      ]);
      const bsPayload = await parseJsonSafe(bsRes);
      const devPayload = await parseJsonSafe(devRes);
      const bsList = bsRes.ok && Array.isArray(bsPayload) ? bsPayload : [];
      const devList = devRes.ok && Array.isArray(devPayload) ? devPayload : [];
      setBiosystems(bsList);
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

      if (bsList.length > 0) {
        setActiveBiosystemId((prev) => (prev && bsList.find((b) => b.id === prev)) ? prev : bsList[0].id);
      }
    } catch {
      setError('Failed to load dashboard');
    } finally {
      setIsLoading(false);
    }
  }, [auth.user, authedFetch, coreApiBaseUrl]);

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => { void loadOverview(); });
  }, [auth.user, loadOverview]);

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
      const online = attached.some((d) => isOnline(d.last_seen_at));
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
        label: bs.label || bs.name || 'Biosystem',
        status: online ? 'online' : 'offline',
        current: {
          temperature: temperature != null ? Number((temperature * tempFactor).toFixed(1)) : '—',
          humidity: humidity != null ? Math.round(humidity * humFactor) : '—',
        },
      };
    });
  }, [biosystems, devicesByBiosystem, latestByDevice]);

  const activeBiosystem = useMemo(
    () => biosystems.find((b) => b.id === activeBiosystemId) || null,
    [biosystems, activeBiosystemId]
  );

  const activeAttachedDevices = useMemo(
    () => (activeBiosystem ? (devicesByBiosystem[activeBiosystem.id] || []) : []),
    [activeBiosystem, devicesByBiosystem]
  );

  const activeIsOnline = activeAttachedDevices.some((d) => isOnline(d.last_seen_at));
  const activeTargets = useMemo(() => buildTargets(activeBiosystem), [activeBiosystem]);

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
  const offlineCount = switcherItems.length - onlineCount;
  const openAlerts = mockAlerts.length;
  const lastSeenLocal = latestActivityIso ? new Date(latestActivityIso).toLocaleString('hr-HR') : '—';

  return (
    <div className={styles.dashboard}>
      <header className={styles.dashHero}>
        <div>
          <p className={styles.dashEyebrow}>Smart Cloud · Live</p>
          <h2 className={styles.dashTitle}>Your biosystems, at a glance</h2>
          <p className={styles.dashSub}>
            Live readings from every probe. Switch biosystems to focus your view.
          </p>
        </div>
        <div className={styles.heroStats}>
          <div className={styles.heroStat}>
            <span className={styles.heroStatLabel}>Online</span>
            <span className={styles.heroStatValue}>
              {onlineCount}<span className={styles.heroStatDim}>/{switcherItems.length}</span>
            </span>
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

      {error ? <p className={styles.message}>{error}</p> : null}

      {isLoading && switcherItems.length === 0 ? (
        <p className={styles.message}>Loading dashboard…</p>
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
            terraria={switcherItems}
            activeId={activeBiosystemId}
            onSelect={setActiveBiosystemId}
          />

          {activeBiosystem ? (
            <>
              <section className={styles.activeHeader}>
                <div>
                  <h3 className={styles.activeTitle}>{activeBiosystem.label || activeBiosystem.name}</h3>
                  <p className={styles.activeSub}>
                    {activeBiosystem.species ? (
                      <>
                        <span className={styles.italicSpecies}>{activeBiosystem.species}</span>
                        <span className={styles.dotSep}>·</span>
                      </>
                    ) : null}
                    <span>{activeAttachedDevices.length} {activeAttachedDevices.length === 1 ? 'device' : 'devices'}</span>
                    <span className={styles.dotSep}>·</span>
                    <span>Last reading {lastSeenLocal}</span>
                  </p>
                </div>
                <div className={styles.activeChips}>
                  <span className={`${styles.statusPill} ${activeIsOnline ? styles.statusPillOnline : styles.statusPillOffline}`}>
                    <span className={`${styles.statusDot} ${activeIsOnline ? styles.statusOnline : styles.statusOffline}`} />
                    {activeIsOnline ? 'online' : 'offline'}
                  </span>
                  <Link href={`/portal/biosystems/${activeBiosystem.id}`} className={styles.linkChip}>
                    Biosystem detail <FiArrowRight aria-hidden="true" />
                  </Link>
                </div>
              </section>

              <div className={styles.dashGrid}>
                <div className={styles.colWide}>
                  {activeAttachedDevices.length === 0 ? (
                    <div className={styles.noDataState}>
                      <p className={styles.noDataStateTitle}>No devices assigned</p>
                      <p className={styles.noDataStateSub}>Pair a device and assign it to this biosystem.</p>
                    </div>
                  ) : (
                    <div className={styles.deviceProbeStack}>
                      {activeAttachedDevices.map((device) => {
                        const readings = latestByDevice[device.id] || [];
                        const dOnline = isOnline(device.last_seen_at);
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
                              <Link href={`/portal/devices/${device.id}`} className={styles.linkChip}>
                                Open device <FiArrowRight aria-hidden="true" />
                              </Link>
                            </header>

                            {readings.length === 0 ? (
                              <p className={styles.message}>No probe readings yet.</p>
                            ) : (
                              <div className={styles.probeStack}>
                                {readings.map((reading, idx) => {
                                  const m = extractNumericMeasurements(reading?.measurements);
                                  const measuredKeys = Object.keys(m);
                                  const orderedKeys = [
                                    ...targetKeys.filter((k) => measuredKeys.includes(k)),
                                    ...measuredKeys.filter((k) => !targetKeys.includes(k)),
                                  ];
                                  const probeName = reading?.probe || reading?.sensorType || `Probe ${idx + 1}`;
                                  const probeKey = `${reading?.probe ?? '__legacy'}-${idx}`;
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
                                        <div className={styles.biosystemMetricsRow}>
                                          {orderedKeys.map((metric) => (
                                            <MetricCard
                                              key={metric}
                                              icon={getMetricIcon(metric)}
                                              label={toMetricLabel(metric)}
                                              value={m[metric]}
                                              unit={activeTargets?.[metric]?.unit ?? ''}
                                              unitFactor={activeTargets?.[metric]?.unitFactor ?? 1}
                                              target={activeTargets?.[metric]}
                                              format={activeTargets?.[metric]?.precision ?? 1}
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
                  )}
                </div>

                <div className={styles.colSide}>
                  <AlertsPanel alerts={mockAlerts} />
                  <article className={styles.activityCard}>
                    <header className={styles.alertsHead}>
                      <p className={styles.panelTitle}><FiClock aria-hidden="true" /> Quick care log</p>
                    </header>
                    <ul className={styles.timeline}>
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
                    <button type="button" className={styles.ghostButton} disabled>
                      <FiZap aria-hidden="true" /> Add care entry
                    </button>
                  </article>
                </div>
              </div>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
