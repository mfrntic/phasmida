'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiAlertTriangle, FiCheckCircle, FiInfo, FiTrash2, FiX, FiZap } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalPolling } from '@/lib/use-portal-polling';
import styles from '../portal.module.css';
import Spinner from '../components/Spinner';
import { describeAlertGroup, groupAlerts, humanizeAlertTitle as humanizeTitle, relativeTime } from '../utils/alerts';

/*
 * Alerts: the full list behind the header bell. Open alerts (grouped the same
 * way as the bell, with dismiss) and the recent history of resolved ones.
 */

const SEVERITY = {
  critical: { icon: FiZap, className: 'alertCritical' },
  warning: { icon: FiAlertTriangle, className: 'alertWarning' },
  info: { icon: FiInfo, className: 'alertInfo' },
};

async function parseJsonSafe(response) {
  try { return await response.json(); } catch { return null; }
}

function normalizeAlerts(payload) {
  return Array.isArray(payload?.alerts)
    ? payload.alerts.map((a) => ({ ...a, id: a._id ?? a.id }))
    : [];
}

function AlertGroupList({ groups, devicesById, onDismiss, busy }) {
  return (
    <ul className={styles.alertsBellList}>
      {groups.map((group) => {
        const meta = SEVERITY[group.severity] || SEVERITY.info;
        const Icon = meta.icon;
        const { title, detail } = describeAlertGroup(group);
        const device = devicesById[String(group.latest.deviceId || '')];
        return (
          <li key={group.key} className={`${styles.alertItem} ${styles[meta.className]}`}>
            <span className={styles.alertIcon}><Icon aria-hidden="true" /></span>
            <div className={styles.alertBody}>
              <p className={styles.alertTitle}>
                {device ? <Link href={`/portal/devices/${device.id}`}>{humanizeTitle(title)}</Link> : humanizeTitle(title)}
                {group.items.length > 1 ? (
                  <span className={styles.alertRepeat}>×{group.items.length}</span>
                ) : null}
              </p>
              <p className={styles.alertDetail}>
                {[device?.label || device?.device_type, detail].filter(Boolean).join(' · ')}
              </p>
            </div>
            <span className={styles.alertTime}>{relativeTime(group.latest.at)}</span>
            {onDismiss ? (
              <button
                type="button"
                className={styles.alertDismissButton}
                onClick={() => onDismiss(group.items.map((item) => item.id))}
                disabled={busy}
                aria-label={group.items.length > 1 ? `Dismiss ${group.items.length} alerts` : 'Dismiss alert'}
                title="Dismiss"
              >
                <FiX aria-hidden="true" />
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export default function AlertsPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [openAlerts, setOpenAlerts] = useState([]);
  const [resolvedAlerts, setResolvedAlerts] = useState([]);
  const [devicesById, setDevicesById] = useState({});
  const [hasLoaded, setHasLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadAlerts = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return;
    try {
      const [openRes, resolvedRes, devicesRes] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/alerts?resolved=false&limit=200`),
        authedFetch(`${coreApiBaseUrl}/alerts?resolved=true&limit=50`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
      ]);
      const [openPayload, resolvedPayload, devicesPayload] = await Promise.all([
        parseJsonSafe(openRes),
        parseJsonSafe(resolvedRes),
        parseJsonSafe(devicesRes),
      ]);
      if (openRes.ok) setOpenAlerts(normalizeAlerts(openPayload));
      if (resolvedRes.ok) setResolvedAlerts(normalizeAlerts(resolvedPayload));
      if (devicesRes.ok && Array.isArray(devicesPayload)) {
        setDevicesById(Object.fromEntries(devicesPayload.map((d) => [String(d.id), d])));
      }
      setError(!openRes.ok && !resolvedRes.ok ? 'Failed to load alerts' : '');
    } catch {
      setError('Failed to load alerts');
    } finally {
      setHasLoaded(true);
    }
  }, [auth.user, authedFetch, coreApiBaseUrl]);

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => {
      void loadAlerts();
    });
  }, [auth.user, loadAlerts]);

  usePortalPolling({
    enabled: !!auth.user,
    intervalMs: 30000,
    label: 'portal-alerts',
    run: loadAlerts,
    refreshOnVisible: true,
  });

  async function dismissIds(ids) {
    if (!coreApiBaseUrl || ids.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const results = await Promise.all(
        ids.map((id) => authedFetch(`${coreApiBaseUrl}/alerts/${id}`, { method: 'DELETE' }))
      );
      const failed = new Set(ids.filter((_, i) => !results[i].ok));
      if (failed.size > 0) setError('Some alerts failed to dismiss');
      setOpenAlerts((prev) => prev.filter((a) => !ids.includes(a.id) || failed.has(a.id)));
    } catch {
      setError('Failed to dismiss alerts');
    } finally {
      setBusy(false);
    }
  }

  const openGroups = useMemo(() => groupAlerts(openAlerts), [openAlerts]);
  const resolvedGroups = useMemo(() => groupAlerts(resolvedAlerts), [resolvedAlerts]);

  return (
    <div className={styles.dashboard}>
      <header className={styles.devicesHero}>
        <div>
          <p className={styles.dashEyebrow}>Smart Cloud · Alerts</p>
          <h2 className={styles.dashTitle}>Alerts</h2>
          <p className={styles.dashSub}>
            {openAlerts.length} open. Offline alerts close automatically when the device reconnects.
          </p>
        </div>
      </header>

      {error ? <p className={styles.message}>{error}</p> : null}

      {!hasLoaded ? (
        <Spinner />
      ) : (
        <>
          <section className={styles.activityCard} aria-labelledby="alerts-open-title">
            <header className={styles.alertsHead}>
              <p id="alerts-open-title" className={styles.panelTitle}>Open</p>
              {openAlerts.length > 0 ? (
                <button
                  type="button"
                  className={styles.ghostButton}
                  onClick={() => dismissIds(openAlerts.map((a) => a.id))}
                  disabled={busy}
                >
                  <FiTrash2 aria-hidden="true" /> Dismiss all
                </button>
              ) : null}
            </header>
            {openGroups.length === 0 ? (
              <p className={styles.alertsBellEmpty}>
                <FiCheckCircle aria-hidden="true" /> No open alerts.
              </p>
            ) : (
              <AlertGroupList groups={openGroups} devicesById={devicesById} onDismiss={dismissIds} busy={busy} />
            )}
          </section>

          <section className={styles.activityCard} aria-labelledby="alerts-resolved-title">
            <header className={styles.alertsHead}>
              <p id="alerts-resolved-title" className={styles.panelTitle}>Recently resolved</p>
            </header>
            {resolvedGroups.length === 0 ? (
              <p className={styles.alertsBellEmpty}>Nothing resolved yet.</p>
            ) : (
              <AlertGroupList groups={resolvedGroups} devicesById={devicesById} />
            )}
          </section>
        </>
      )}
    </div>
  );
}
