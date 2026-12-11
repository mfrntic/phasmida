'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { FiAlertTriangle, FiBell, FiInfo, FiX, FiZap, FiTrash2 } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalPolling } from '@/lib/use-portal-polling';
import { alertTime, describeAlertGroup, groupAlerts, humanizeAlertTitle, relativeTime } from '../utils/alerts';
import styles from '../portal.module.css';

const SEVERITY = {
  critical: { icon: FiZap, className: 'alertCritical' },
  warning: { icon: FiAlertTriangle, className: 'alertWarning' },
  info: { icon: FiInfo, className: 'alertInfo' },
};

const SEEN_STORAGE_KEY = 'portal_alerts_seen_at';
const POLL_INTERVAL_MS = 30000;

function readSeenAt() {
  try {
    return Number(window.localStorage.getItem(SEEN_STORAGE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeSeenAt(value) {
  try {
    window.localStorage.setItem(SEEN_STORAGE_KEY, String(value));
  } catch {
    // Ignore storage write errors (private mode / restricted environment).
  }
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export default function AlertsBell() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const pathname = usePathname();

  const [alerts, setAlerts] = useState([]);
  const [deviceNames, setDeviceNames] = useState({});
  const [seenAt, setSeenAt] = useState(() => (typeof window === 'undefined' ? 0 : readSeenAt()));
  // Snapshot of seenAt when the dropdown opened, so new rows stay highlighted while it is open.
  const [highlightSince, setHighlightSince] = useState(0);
  const [open, setOpen] = useState(false);
  const [openPathname, setOpenPathname] = useState(pathname);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const isOpen = open && openPathname === pathname;

  const loadAlerts = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return;
    try {
      const [alertsRes, devicesRes] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/alerts?resolved=false&limit=200`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
      ]);
      const [alertsPayload, devicesPayload] = await Promise.all([
        parseJsonSafe(alertsRes),
        parseJsonSafe(devicesRes),
      ]);
      if (alertsRes.ok && Array.isArray(alertsPayload?.alerts)) {
        setAlerts(alertsPayload.alerts.map((a) => ({ ...a, id: a._id ?? a.id })));
      }
      const deviceList = Array.isArray(devicesPayload) ? devicesPayload : devicesPayload?.devices;
      if (devicesRes.ok && Array.isArray(deviceList)) {
        setDeviceNames(Object.fromEntries(
          deviceList.map((d) => [String(d?.id || ''), d?.label || d?.id || '']).filter(([id]) => id)
        ));
      }
    } catch {
      // Keep the last known list; the next poll will retry.
    }
  }, [auth.user, authedFetch, coreApiBaseUrl]);

  usePortalPolling({
    enabled: !!auth.user,
    intervalMs: POLL_INTERVAL_MS,
    label: 'alerts-bell',
    run: loadAlerts,
  });

  useEffect(() => {
    function onDocumentClick(event) {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest('[data-portal-alerts-bell]')) setOpen(false);
    }
    function onEscape(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('keydown', onEscape);
    };
  }, []);

  const groups = useMemo(() => groupAlerts(alerts), [alerts]);
  const newCount = groups.filter((g) => alertTime(g.latest) > seenAt).length;

  function onToggle(event) {
    event.stopPropagation();
    if (!isOpen) {
      const now = Date.now();
      setHighlightSince(seenAt);
      setSeenAt(now);
      writeSeenAt(now);
      setError('');
      void loadAlerts();
    }
    setOpenPathname(pathname);
    setOpen((prev) => !(prev && openPathname === pathname));
  }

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
      setAlerts((prev) => prev.filter((a) => !ids.includes(a.id) || failed.has(a.id)));
    } catch {
      setError('Failed to dismiss alerts');
    } finally {
      setBusy(false);
    }
  }

  const badgeLabel = newCount > 99 ? '99+' : String(newCount);

  return (
    <div className={styles.alertsBellWrap} data-portal-alerts-bell>
      <button
        type="button"
        className={`${styles.button} ${styles.iconButton} ${styles.alertsBellButton}`}
        onClick={onToggle}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={newCount > 0 ? `Alerts, ${newCount} new` : 'Alerts'}
        title="Alerts & events"
      >
        <FiBell aria-hidden="true" />
        {newCount > 0 ? <span className={styles.alertsBellBadge}>{badgeLabel}</span> : null}
      </button>

      {isOpen ? (
        <div className={styles.alertsBellDropdown} role="dialog" aria-label="Alerts and events">
          <header className={styles.alertsBellHead}>
            <span className={styles.panelTitle}>Alerts &amp; Events</span>
            {alerts.length > 0 ? (
              <button
                type="button"
                className={styles.alertsDismissAllButton}
                onClick={() => dismissIds(alerts.map((a) => a.id))}
                disabled={busy}
                aria-label="Dismiss all alerts"
                title="Dismiss all"
              >
                <FiTrash2 aria-hidden="true" />
              </button>
            ) : null}
          </header>

          {error ? <p className={styles.alertsBellError}>{error}</p> : null}

          {groups.length === 0 ? (
            <p className={styles.alertsBellEmpty}>No open alerts.</p>
          ) : (
            <ul className={styles.alertsBellList}>
              {groups.map((group) => {
                const meta = SEVERITY[group.severity] || SEVERITY.info;
                const Icon = meta.icon;
                const { title, detail } = describeAlertGroup(group);
                const deviceName = deviceNames[String(group.latest.deviceId || '')];
                const isNew = alertTime(group.latest) > highlightSince;
                return (
                  <li
                    key={group.key}
                    className={`${styles.alertItem} ${styles[meta.className]} ${isNew ? styles.alertItemNew : ''}`}
                  >
                    <span className={styles.alertIcon}><Icon aria-hidden="true" /></span>
                    <div className={styles.alertBody}>
                      <p className={styles.alertTitle}>
                        {humanizeAlertTitle(title)}
                        {group.items.length > 1 ? (
                          <span className={styles.alertRepeat}>×{group.items.length}</span>
                        ) : null}
                      </p>
                      <p className={styles.alertDetail}>
                        {[deviceName, detail].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <span className={styles.alertTime}>{relativeTime(group.latest.at)}</span>
                    <button
                      type="button"
                      className={styles.alertDismissButton}
                      onClick={() => dismissIds(group.items.map((item) => item.id))}
                      disabled={busy}
                      aria-label={group.items.length > 1 ? `Dismiss ${group.items.length} alerts` : 'Dismiss alert'}
                      title="Dismiss"
                    >
                      <FiX aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <p className={styles.alertsHint}>
            Offline alerts close automatically when the device reconnects. <Link href="/portal/alerts">See all alerts</Link>
          </p>
        </div>
      ) : null}
    </div>
  );
}
