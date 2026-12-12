'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  FiBellOff, FiCheck, FiCheckCircle, FiClock, FiCpu, FiLayers, FiSend, FiSettings, FiSliders, FiTrash2,
} from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalPolling } from '@/lib/use-portal-polling';
import { usePortalWebSocket } from '@/lib/use-portal-websocket';
import portal from '../../portal.module.css';
import styles from '../alerts.module.css';
import Spinner from '../../components/Spinner';
import {
  CATEGORY_META, CATEGORY_ORDER, SEVERITIES, SEVERITY_META, SNOOZE_OPTIONS,
  absoluteTime, alertText, alertTypeOf, errorMessage, parseJsonSafe, relativeTime, repeatLabel,
} from '../alertsShared';

/*
 * Alerts inbox. "Problems" lists ongoing and past problems, one row per
 * problem (grouped by the API). "Activity" is the feed of informational
 * events (scene changes, heater on/off, firmware updates...) the user chose
 * to record. Filters live in the URL so a view can be shared or bookmarked.
 */

const PAGE_SIZE = 30;
const STATES = [
  { key: 'open', label: 'Open' },
  { key: 'acknowledged', label: 'Acknowledged' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'all', label: 'All' },
];
const SEV_CLASS = { critical: 'sevCritical', warning: 'sevWarning', info: 'sevInfo' };

function useFilters() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo(() => ({
    tab: searchParams.get('tab') === 'activity' ? 'activity' : 'problems',
    state: STATES.some((s) => s.key === searchParams.get('state')) ? searchParams.get('state') : 'open',
    severity: (searchParams.get('severity') || '').split(',').filter((s) => SEVERITIES.includes(s)),
    category: CATEGORY_ORDER.includes(searchParams.get('category')) ? searchParams.get('category') : '',
    biosystemId: searchParams.get('biosystemId') || '',
    deviceId: searchParams.get('deviceId') || '',
    q: searchParams.get('q') || '',
  }), [searchParams]);

  const setFilters = useCallback((patch) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      const text = Array.isArray(value) ? value.join(',') : value;
      if (!text || (key === 'state' && text === 'open') || (key === 'tab' && text === 'problems')) next.delete(key);
      else next.set(key, text);
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  return [filters, setFilters];
}

function buildQuery(filters, extra) {
  const params = new URLSearchParams();
  if (filters.tab === 'activity') {
    params.set('kind', 'event');
    params.set('state', 'all');
  } else {
    params.set('kind', 'condition,incident');
    params.set('state', filters.state);
    params.set('group', 'true');
  }
  if (filters.severity.length) params.set('severity', filters.severity.join(','));
  if (filters.category) params.set('category', filters.category);
  if (filters.biosystemId) params.set('biosystemId', filters.biosystemId);
  if (filters.deviceId) params.set('deviceId', filters.deviceId);
  if (filters.q.trim()) params.set('q', filters.q.trim());
  params.set('limit', String(PAGE_SIZE));
  for (const [key, value] of Object.entries(extra || {})) params.set(key, String(value));
  return params.toString();
}

/** Turn a flat alert (activity feed) into the shape of a group so one row component serves both. */
function asGroup(alert) {
  return {
    key: String(alert._id),
    latest: alert,
    alertIds: [alert._id],
    count: 1,
    occurrences: alert.occurrences || 1,
    open: !alert.resolvedAt,
    severity: alert.severity,
    firstAt: alert.firstAt || alert.at,
    lastAt: alert.lastAt || alert.at,
    device: alert.device,
    biosystem: alert.biosystem,
  };
}

function SnoozeMenu({ disabled, onSnooze }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    function onClick(event) {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    }
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [open]);
  return (
    <span className={styles.menuWrap} ref={ref}>
      <button type="button" className={styles.iconAction} disabled={disabled} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
        <FiClock aria-hidden="true" /> Snooze
      </button>
      {open ? (
        <span className={styles.menu} role="menu">
          {SNOOZE_OPTIONS.map((option) => (
            <button key={option.ms} type="button" role="menuitem" onClick={() => { setOpen(false); onSnooze(option.ms); }}>
              {option.label}
            </button>
          ))}
        </span>
      ) : null}
    </span>
  );
}

function AlertRow({ group, activity, selected, onSelect, busy, onAction, onMute }) {
  const alert = group.latest;
  const meta = SEVERITY_META[group.severity] || SEVERITY_META.info;
  const Icon = meta.icon;
  const type = alertTypeOf(alert);
  const repeat = repeatLabel(group);
  const snoozed = alert.snoozedUntil && new Date(alert.snoozedUntil) > new Date();
  const category = CATEGORY_META[alert.category];

  let state = null;
  if (!activity) {
    if (!group.open) state = 'Resolved';
    else if (snoozed) state = `Snoozed until ${absoluteTime(alert.snoozedUntil)}`;
    else if (alert.acknowledgedAt) state = 'Acknowledged';
  }

  return (
    <li className={`${styles.row} ${styles[SEV_CLASS[group.severity]] || ''} ${!group.open && !activity ? styles.rowResolved : ''}`}>
      {activity ? <span /> : (
        <input
          type="checkbox"
          className={styles.rowCheck}
          checked={selected}
          onChange={(e) => onSelect(group, e.target.checked)}
          aria-label={`Select ${alert.title}`}
        />
      )}
      <span className={styles.rowIcon} title={meta.label}><Icon aria-hidden="true" /></span>
      <div className={styles.rowBody}>
        <p className={styles.rowTitle}>{alert.title}</p>
        {alertText(alert) ? <p className={styles.rowMessage}>{alertText(alert)}</p> : null}
        <div className={styles.rowMeta}>
          {group.device ? (
            <Link className={styles.tag} href={`/portal/devices/${group.device.id}`}>
              <FiCpu aria-hidden="true" /> {group.device.label || 'Device'}
            </Link>
          ) : null}
          {group.biosystem ? (
            <Link className={styles.tag} href={`/portal/biosystems/${group.biosystem.id}`}>
              <FiLayers aria-hidden="true" /> {group.biosystem.label || 'Biosystem'}
            </Link>
          ) : null}
          {category ? <span className={styles.tag}>{category.label}</span> : null}
          {state ? <span className={`${styles.tag} ${styles.tagState}`}>{state}</span> : null}
          {repeat ? <span title={`First ${absoluteTime(group.firstAt)}`}>{repeat}</span> : null}
        </div>
          <div className={styles.rowActions}>
            {!activity && group.open && !alert.acknowledgedAt ? (
              <button type="button" className={styles.iconAction} disabled={busy} onClick={() => onAction('acknowledge', group.alertIds)}>
                <FiCheck aria-hidden="true" /> Acknowledge
              </button>
            ) : null}
            {!activity && group.open ? (
              <SnoozeMenu disabled={busy} onSnooze={(ms) => onAction('snooze', group.alertIds, ms)} />
            ) : null}
            {!activity && group.open ? (
              <button type="button" className={styles.iconAction} disabled={busy} onClick={() => onAction('resolve', group.alertIds)}>
                <FiCheckCircle aria-hidden="true" /> Resolve
              </button>
            ) : null}
            {type && type !== 'test' ? (
              <button
                type="button"
                className={styles.iconAction}
                disabled={busy}
                onClick={() => onMute(group)}
                title={group.device ? 'Stop this kind of alert for this device' : 'Stop this kind of alert'}
              >
                <FiBellOff aria-hidden="true" /> Mute
              </button>
            ) : null}
            {type && type !== 'test' ? (
              <Link className={styles.iconAction} href={`/portal/alerts/rules?type=${encodeURIComponent(type)}`}>
                <FiSliders aria-hidden="true" /> Rule
              </Link>
            ) : null}
            <button
              type="button"
              className={styles.iconAction}
              disabled={busy}
              onClick={() => onAction('delete', group.alertIds)}
              title={activity ? 'Remove from the feed' : 'Dismiss'}
              aria-label="Dismiss"
            >
              <FiTrash2 aria-hidden="true" />
            </button>
          </div>
      </div>
      <span className={styles.rowTime} title={absoluteTime(group.lastAt)}>{relativeTime(group.lastAt)}</span>
    </li>
  );
}

export default function AlertsInbox() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const apiBase = getCoreApiBaseUrl();
  const [filters, setFilters] = useFilters();

  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [summary, setSummary] = useState(null);
  const [devices, setDevices] = useState([]);
  const [biosystems, setBiosystems] = useState([]);
  // Selection belongs to one filtered view; changing filters drops it.
  const [selection, setSelection] = useState({ query: '', keys: {} });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState(filters.q);
  const activity = filters.tab === 'activity';
  const query = useMemo(() => buildQuery(filters), [filters]);
  const selected = selection.query === query ? selection.keys : {};
  const setSelected = useCallback((update) => {
    setSelection((prev) => {
      const current = prev.query === query ? prev.keys : {};
      return { query, keys: typeof update === 'function' ? update(current) : update };
    });
  }, [query]);

  // Typing in the search box updates the URL after a short pause.
  useEffect(() => {
    if (search === filters.q) return undefined;
    const timer = setTimeout(() => setFilters({ q: search }), 350);
    return () => clearTimeout(timer);
  }, [search, filters.q, setFilters]);

  const load = useCallback(async () => {
    if (!auth.user || !apiBase) return;
    try {
      const [listRes, summaryRes] = await Promise.all([
        authedFetch(`${apiBase}/alerts?${query}`),
        authedFetch(`${apiBase}/alerts/summary`),
      ]);
      const [listPayload, summaryPayload] = await Promise.all([parseJsonSafe(listRes), parseJsonSafe(summaryRes)]);
      if (!listRes.ok) {
        setError(errorMessage(listPayload, 'Failed to load alerts'));
      } else {
        setError('');
        if (activity) {
          setItems((listPayload.alerts || []).map(asGroup));
          setNext(listPayload.nextCursor || null);
        } else {
          setItems(listPayload.groups || []);
          setNext(listPayload.nextOffset ?? null);
        }
      }
      if (summaryRes.ok) setSummary(summaryPayload);
    } catch {
      setError('Failed to load alerts');
    } finally {
      setLoaded(true);
    }
  }, [activity, apiBase, auth.user, authedFetch, query]);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  // Devices and biosystems for the filter menus.
  useEffect(() => {
    if (!auth.user || !apiBase) return;
    let cancelled = false;
    (async () => {
      try {
        const [devRes, bioRes] = await Promise.all([
          authedFetch(`${apiBase}/devices/`),
          authedFetch(`${apiBase}/biosystem/`),
        ]);
        const [devPayload, bioPayload] = await Promise.all([parseJsonSafe(devRes), parseJsonSafe(bioRes)]);
        if (cancelled) return;
        const deviceList = Array.isArray(devPayload) ? devPayload : devPayload?.devices;
        if (devRes.ok && Array.isArray(deviceList)) setDevices(deviceList.map((d) => ({ id: String(d.id), label: d.label || d.device_type || 'Device' })));
        if (bioRes.ok && Array.isArray(bioPayload)) setBiosystems(bioPayload.map((b) => ({ id: String(b.id), label: b.label || b.name || 'Untitled' })));
      } catch {
        // Filters still work without the menus.
      }
    })();
    return () => { cancelled = true; };
  }, [apiBase, auth.user, authedFetch]);

  usePortalPolling({ enabled: !!auth.user, intervalMs: 60000, label: 'portal-alerts', run: load, refreshOnVisible: true });

  // The socket keeps the first onMessage it was given, so go through a ref.
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; }, [load]);
  usePortalWebSocket({
    enabled: !!auth.user && !!auth.token,
    token: auth.token || '',
    onMessage: (message) => {
      if (typeof message?.type === 'string' && message.type.startsWith('alert_')) void loadRef.current();
    },
  });

  async function loadMore() {
    if (next == null) return;
    const extra = activity ? { before: next } : { offset: next };
    const res = await authedFetch(`${apiBase}/alerts?${buildQuery(filters, extra)}`);
    const payload = await parseJsonSafe(res);
    if (!res.ok) {
      setError(errorMessage(payload, 'Failed to load more'));
      return;
    }
    if (activity) {
      setItems((prev) => [...prev, ...(payload.alerts || []).map(asGroup)]);
      setNext(payload.nextCursor || null);
    } else {
      setItems((prev) => [...prev, ...(payload.groups || [])]);
      setNext(payload.nextOffset ?? null);
    }
  }

  async function runBulk(body, doneText) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await authedFetch(`${apiBase}/alerts/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) setError(errorMessage(payload, 'Action failed'));
      else if (doneText) setNotice(doneText(payload));
      setSelected({});
      await load();
    } catch {
      setError('Action failed');
    } finally {
      setBusy(false);
    }
  }

  function onAction(action, ids, durationMs) {
    return runBulk({ action, ids: ids.map(String), ...(durationMs ? { durationMs } : {}) });
  }

  async function onMute(group) {
    const alert = group.latest;
    const type = alertTypeOf(alert);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      let res;
      if (type === 'sensor-threshold' || alert.type === 'threshold-violation') {
        if (!alert.ruleId) throw new Error('This alert has no rule to switch off');
        res = await authedFetch(`${apiBase}/alerts/rules/${alert.ruleId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: false }),
        });
      } else {
        const scope = group.device ? { kind: 'device', id: group.device.id } : { kind: 'all' };
        res = await authedFetch(`${apiBase}/alerts/rules`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type, scope, enabled: false }),
        });
        if (res.status === 409) {
          const existing = await parseJsonSafe(res);
          res = await authedFetch(`${apiBase}/alerts/rules/${existing?.error?.ruleId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: false }),
          });
        }
      }
      const payload = await parseJsonSafe(res);
      if (!res.ok) throw new Error(errorMessage(payload, 'Could not mute'));
      setNotice(`Muted: ${alert.title}${group.device ? ` on ${group.device.label || 'this device'}` : ''}. Change it under Rules.`);
    } catch (err) {
      setError(err.message || 'Could not mute');
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    setNotice('');
    try {
      const res = await authedFetch(`${apiBase}/alerts/test`, { method: 'POST' });
      const payload = await parseJsonSafe(res);
      if (!res.ok) setError(errorMessage(payload, 'Could not send a test alert'));
      else setNotice('Test alert sent. It shows in the bell and in this list.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  const selectedGroups = items.filter((g) => selected[g.key]);
  const selectedIds = selectedGroups.flatMap((g) => g.alertIds.map(String));
  const allSelected = items.length > 0 && selectedGroups.length === items.length;
  const open = summary?.open || { total: 0, critical: 0, warning: 0, info: 0 };

  function toggleSeverity(severity) {
    const has = filters.severity.includes(severity);
    setFilters({ severity: has ? filters.severity.filter((s) => s !== severity) : [...filters.severity, severity] });
  }

  return (
    <div className={portal.dashboard}>
      <header className={portal.devicesHero}>
        <div>
          <p className={portal.dashEyebrow}>Smart Cloud · Alerts</p>
          <h2 className={portal.dashTitle}>Alerts</h2>
          <p className={portal.dashSub}>
            {open.total === 0 ? 'No open problems.' : `${open.total} open ${open.total === 1 ? 'problem' : 'problems'}.`}
            {' '}You choose what becomes an alert under Rules.
          </p>
        </div>
        <div className={styles.headerActions}>
          <button type="button" className={portal.ghostButton} onClick={sendTest} disabled={busy}>
            <FiSend aria-hidden="true" /> Send test
          </button>
          <Link className={portal.primaryButton} href="/portal/alerts/rules">
            <FiSettings aria-hidden="true" /> Rules
          </Link>
        </div>
      </header>

      <div className={styles.counters} aria-label="Open problems by severity">
        {SEVERITIES.map((severity) => {
          const active = !activity && filters.state === 'open' && filters.severity.length === 1 && filters.severity[0] === severity;
          return (
            <button
              key={severity}
              type="button"
              className={`${styles.counter} ${active ? styles.counterActive : ''}`}
              onClick={() => setFilters(active ? { severity: [] } : { tab: 'problems', state: 'open', severity: [severity] })}
              aria-pressed={active}
            >
              <strong className={styles[`counter${SEVERITY_META[severity].label}`]}>{open[severity] || 0}</strong>
              {SEVERITY_META[severity].label}
            </button>
          );
        })}
      </div>

      <div className={styles.tabs} role="tablist">
        {[{ key: 'problems', label: 'Problems' }, { key: 'activity', label: 'Activity' }].map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={filters.tab === tab.key}
            className={`${styles.tab} ${filters.tab === tab.key ? styles.tabActive : ''}`}
            onClick={() => setFilters({ tab: tab.key, state: 'open', severity: [] })}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className={styles.filters}>
        {!activity ? (
          <div className={portal.filterChips} role="tablist" aria-label="State">
            {STATES.map((s) => (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={filters.state === s.key}
                className={`${portal.filterChip} ${filters.state === s.key ? portal.filterChipActive : ''}`}
                onClick={() => setFilters({ state: s.key })}
              >
                {s.label}
              </button>
            ))}
          </div>
        ) : null}
        {SEVERITIES.map((severity) => (
          <button
            key={severity}
            type="button"
            className={`${styles.chip} ${filters.severity.includes(severity) ? styles.chipActive : ''}`}
            aria-pressed={filters.severity.includes(severity)}
            onClick={() => toggleSeverity(severity)}
          >
            {SEVERITY_META[severity].label}
          </button>
        ))}
        <select className={styles.select} value={filters.category} onChange={(e) => setFilters({ category: e.target.value })} aria-label="Category">
          <option value="">All categories</option>
          {CATEGORY_ORDER.map((key) => <option key={key} value={key}>{CATEGORY_META[key].label}</option>)}
        </select>
        <select className={styles.select} value={filters.biosystemId} onChange={(e) => setFilters({ biosystemId: e.target.value, deviceId: '' })} aria-label="Biosystem">
          <option value="">All biosystems</option>
          {biosystems.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </select>
        <select className={styles.select} value={filters.deviceId} onChange={(e) => setFilters({ deviceId: e.target.value })} aria-label="Device">
          <option value="">All devices</option>
          {devices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
        <input
          type="search"
          className={styles.search}
          placeholder="Search alerts…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search alerts"
        />
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}
      {notice ? <p className={portal.message}>{notice}</p> : null}

      {!activity && items.length > 0 ? (
        <div className={styles.bulkBar}>
          <label className={styles.switch}>
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) => setSelected(e.target.checked ? Object.fromEntries(items.map((g) => [g.key, true])) : {})}
            />
            Select all
          </label>
          <span>{selectedGroups.length ? `${selectedGroups.length} selected` : ''}</span>
          <button type="button" className={portal.ghostButton} disabled={busy || !selectedIds.length} onClick={() => onAction('acknowledge', selectedIds)}>
            <FiCheck aria-hidden="true" /> Acknowledge
          </button>
          <button type="button" className={portal.ghostButton} disabled={busy || !selectedIds.length} onClick={() => onAction('resolve', selectedIds)}>
            <FiCheckCircle aria-hidden="true" /> Resolve
          </button>
          <button type="button" className={portal.ghostButton} disabled={busy || !selectedIds.length} onClick={() => onAction('delete', selectedIds)}>
            <FiTrash2 aria-hidden="true" /> Dismiss
          </button>
        </div>
      ) : null}

      {!loaded ? <Spinner /> : items.length === 0 ? (
        <p className={styles.empty}>
          {activity
            ? 'No activity recorded. Turn on events like scene changes or heater on/off under Rules to see them here.'
            : filters.state === 'open' ? 'No open problems.' : 'Nothing matches these filters.'}
        </p>
      ) : (
        <ul className={styles.list}>
          {items.map((group) => (
            <AlertRow
              key={group.key}
              group={group}
              activity={activity}
              selected={Boolean(selected[group.key])}
              onSelect={(g, on) => setSelected((prev) => ({ ...prev, [g.key]: on }))}
              busy={busy}
              onAction={onAction}
              onMute={onMute}
            />
          ))}
        </ul>
      )}

      {next != null ? (
        <div className={styles.more}>
          <button type="button" className={portal.ghostButton} onClick={loadMore} disabled={busy}>Load more</button>
        </div>
      ) : null}
    </div>
  );
}
