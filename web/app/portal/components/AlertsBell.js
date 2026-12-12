'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { FiBell, FiCheck, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalPolling } from '@/lib/use-portal-polling';
import { usePortalWebSocket } from '@/lib/use-portal-websocket';
import { SEVERITY_META, alertText, parseJsonSafe, relativeTime, repeatLabel } from '../alerts/alertsShared';
import styles from '../portal.module.css';

/*
 * Header bell: open problems whose rule sends them to the bell, one row per
 * problem (grouped by the API). Updates live over the portal socket; a slow
 * poll is the fallback.
 */

const SEEN_STORAGE_KEY = 'portal_alerts_seen_at';
const POLL_INTERVAL_MS = 120000;
const BELL_QUERY = 'state=open&group=true&kind=condition,incident&limit=50';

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

function groupTime(group) {
  const t = new Date(group?.lastAt).getTime();
  return Number.isFinite(t) ? t : 0;
}

export default function AlertsBell() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const pathname = usePathname();

  const [groups, setGroups] = useState([]);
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
      const res = await authedFetch(`${coreApiBaseUrl}/alerts?${BELL_QUERY}`);
      const payload = await parseJsonSafe(res);
      if (res.ok && Array.isArray(payload?.groups)) {
        const now = Date.now();
        setGroups(payload.groups.filter((g) => {
          const alert = g.latest || {};
          if (alert.delivered && alert.delivered.bell === false) return false;
          return !(alert.snoozedUntil && new Date(alert.snoozedUntil).getTime() > now);
        }));
      }
    } catch {
      // Keep the last known list; the next update will retry.
    }
  }, [auth.user, authedFetch, coreApiBaseUrl]);

  usePortalPolling({
    enabled: !!auth.user,
    intervalMs: POLL_INTERVAL_MS,
    label: 'alerts-bell',
    run: loadAlerts,
  });

  // The socket keeps the first onMessage it was given, so go through a ref.
  const loadRef = useRef(loadAlerts);
  useEffect(() => { loadRef.current = loadAlerts; }, [loadAlerts]);
  usePortalWebSocket({
    enabled: !!auth.user && !!auth.token,
    token: auth.token || '',
    onMessage: (message) => {
      if (typeof message?.type === 'string' && message.type.startsWith('alert_')) void loadRef.current();
    },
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

  const newCount = groups.filter((g) => groupTime(g) > seenAt).length;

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

  async function bulk(action, ids) {
    if (!coreApiBaseUrl || ids.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/alerts/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ids: ids.map(String) }),
      });
      if (!res.ok) setError('Could not update alerts');
      await loadAlerts();
    } catch {
      setError('Could not update alerts');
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
        title="Alerts"
      >
        <FiBell aria-hidden="true" />
        {newCount > 0 ? <span className={styles.alertsBellBadge}>{badgeLabel}</span> : null}
      </button>

      {isOpen ? (
        <div className={styles.alertsBellDropdown} role="dialog" aria-label="Alerts">
          <header className={styles.alertsBellHead}>
            <span className={styles.panelTitle}>Open alerts</span>
            {groups.length > 0 ? (
              <button
                type="button"
                className={styles.alertsDismissAllButton}
                onClick={() => bulk('acknowledge', groups.flatMap((g) => g.alertIds))}
                disabled={busy}
                aria-label="Acknowledge all alerts"
                title="Acknowledge all"
              >
                <FiCheck aria-hidden="true" />
              </button>
            ) : null}
          </header>

          {error ? <p className={styles.alertsBellError}>{error}</p> : null}

          {groups.length === 0 ? (
            <p className={styles.alertsBellEmpty}>No open alerts.</p>
          ) : (
            <ul className={styles.alertsBellList}>
              {groups.map((group) => {
                const meta = SEVERITY_META[group.severity] || SEVERITY_META.info;
                const Icon = meta.icon;
                const alert = group.latest;
                const isNew = groupTime(group) > highlightSince;
                const repeat = repeatLabel(group);
                return (
                  <li
                    key={group.key}
                    className={`${styles.alertItem} ${styles[meta.className]} ${isNew ? styles.alertItemNew : ''}`}
                  >
                    <span className={styles.alertIcon}><Icon aria-hidden="true" /></span>
                    <div className={styles.alertBody}>
                      <p className={styles.alertTitle}>
                        {group.device ? <Link href={`/portal/devices/${group.device.id}`}>{alert.title}</Link> : alert.title}
                        {alert.acknowledgedAt ? <span className={styles.alertRepeat}>seen</span> : null}
                      </p>
                      <p className={styles.alertDetail}>
                        {[group.device?.label, alertText(alert), repeat].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <span className={styles.alertTime}>{relativeTime(group.lastAt)}</span>
                    <button
                      type="button"
                      className={styles.alertDismissButton}
                      onClick={() => bulk('delete', group.alertIds)}
                      disabled={busy}
                      aria-label="Dismiss alert"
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
            <Link href="/portal/alerts">All alerts</Link> · <Link href="/portal/alerts/rules">Rules</Link>
          </p>
        </div>
      ) : null}
    </div>
  );
}
