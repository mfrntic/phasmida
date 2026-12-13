'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiCheckCircle, FiLock, FiRotateCcw, FiSend, FiTrash2 } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import portal from '../../portal.module.css';
import styles from '../../alerts/alerts.module.css';
import Spinner from '../../components/Spinner';
import {
  CATEGORY_META, CATEGORY_ORDER, SEVERITIES, SEVERITY_META,
  absoluteTime, alertText, errorMessage, parseJsonSafe, relativeTime,
} from '../../alerts/alertsShared';

/*
 * Admin: alerts for the whole system.
 *  Types     — switch a type off for everyone, set defaults, lock it for users.
 *  Alerts    — every user's alerts, with filters and bulk resolve / dismiss.
 *  Settings  — email on/off and how long alerts are kept.
 */

const TABS = [
  { key: 'types', label: 'Types' },
  { key: 'alerts', label: 'All alerts' },
  { key: 'settings', label: 'Settings' },
];
const SEV_CLASS = { critical: 'sevCritical', warning: 'sevWarning', info: 'sevInfo' };

function useApi() {
  const authedFetch = useAuthenticatedFetch();
  const apiBase = getCoreApiBaseUrl();
  return useCallback(async (path, method = 'GET', body) => {
    const res = await authedFetch(`${apiBase}${path}`, {
      method,
      ...(body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    const payload = res.status === 204 ? null : await parseJsonSafe(res);
    if (!res.ok) throw new Error(errorMessage(payload, 'Request failed'));
    return payload;
  }, [apiBase, authedFetch]);
}

function StatsStrip({ stats }) {
  if (!stats) return null;
  return (
    <div className={styles.counters}>
      <span className={styles.counter}><strong className={styles.counterCritical}>{stats.open.critical}</strong> Critical open</span>
      <span className={styles.counter}><strong className={styles.counterWarning}>{stats.open.warning}</strong> Warning open</span>
      <span className={styles.counter}><strong>{stats.last24h}</strong> Alerts in 24 h</span>
      <span className={styles.counter}><strong>{stats.last7d}</strong> Alerts in 7 days</span>
      <span className={styles.counter}><strong>{stats.usersWithAlerts7d}</strong> Users affected</span>
    </div>
  );
}

function TypesTab({ api, onError }) {
  const [types, setTypes] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setTypes(await api('/admin/alerts/types'));
    } catch (err) {
      onError(err.message);
    }
  }, [api, onError]);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  async function patch(type, body) {
    setBusy(true);
    onError('');
    try {
      await api(`/admin/alerts/types/${type.key}`, 'PATCH', body);
      await load();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function reset(type) {
    setBusy(true);
    try {
      await api(`/admin/alerts/types/${type.key}`, 'DELETE');
      await load();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!types) return <Spinner />;

  return CATEGORY_ORDER.map((category) => {
    const list = types.filter((t) => t.category === category);
    if (!list.length) return null;
    const meta = CATEGORY_META[category];
    const Icon = meta.icon;
    return (
      <div key={category} className={styles.category}>
        <h3 className={styles.categoryTitle}><Icon aria-hidden="true" /> {meta.label}</h3>
        <div className={portal.tableWrap}>
          <table className={styles.thresholdTable}>
            <thead>
              <tr>
                <th>Type</th>
                <th title="Off stops this type for every user">Active</th>
                <th title="On for users who have not chosen">On by default</th>
                <th>Default severity</th>
                <th>Bell</th>
                <th title="Users can change it under Rules">Users can change</th>
                <th>Settings</th>
                <th title="Open now · last 24 h · last 7 days">Open · 24 h · 7 d</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((type) => {
                const admin = type.admin || {};
                const active = type.admin ? admin.enabled : true;
                const defaultOn = admin.defaultEnabled ?? type.catalog.enabled;
                const severity = admin.severity || type.catalog.severity;
                const bell = admin.channels?.bell ?? type.kind !== 'event';
                const overridable = type.admin ? admin.userOverridable : true;
                return (
                  <tr key={type.key}>
                    <td>
                      <strong>{type.label}</strong>
                      <div className={styles.typeDesc}>{type.description}</div>
                    </td>
                    <td><input type="checkbox" checked={active} disabled={busy} onChange={(e) => patch(type, { enabled: e.target.checked })} aria-label="Active" /></td>
                    <td><input type="checkbox" checked={defaultOn} disabled={busy || !active} onChange={(e) => patch(type, { defaultEnabled: e.target.checked })} aria-label="On by default" /></td>
                    <td>
                      <select className={styles.smallSelect} value={severity} disabled={busy || !active} onChange={(e) => patch(type, { severity: e.target.value })} aria-label="Default severity">
                        {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_META[s].label}</option>)}
                      </select>
                    </td>
                    <td><input type="checkbox" checked={bell} disabled={busy || !active} onChange={(e) => patch(type, { channels: { bell: e.target.checked } })} aria-label="Bell" /></td>
                    <td>
                      <label className={styles.switch}>
                        <input type="checkbox" checked={overridable} disabled={busy || !active} onChange={(e) => patch(type, { userOverridable: e.target.checked })} />
                        {overridable ? null : <FiLock aria-hidden="true" />}
                      </label>
                    </td>
                    <td>
                      {Object.entries(type.params || {}).map(([name, spec]) => (
                        <AdminParam
                          key={name}
                          spec={spec}
                          value={admin.params?.[name] ?? spec.default}
                          disabled={busy || !active}
                          onCommit={(n) => patch(type, { params: { [name]: n } })}
                        />
                      ))}
                    </td>
                    <td>{type.counts.open} · {type.counts.last24h} · {type.counts.last7d}</td>
                    <td>
                      {type.admin ? (
                        <button type="button" className={styles.iconAction} disabled={busy} onClick={() => reset(type)} title="Back to the defaults">
                          <FiRotateCcw aria-hidden="true" />
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  });
}

function AdminParam({ spec, value, disabled, onCommit }) {
  const [draft, setDraft] = useState(String(value));
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(String(value));
  }
  function commit() {
    const n = Number(draft);
    if (!Number.isInteger(n) || n < spec.min || n > spec.max) {
      setDraft(String(value));
      return;
    }
    if (n !== value) onCommit(n);
  }
  return (
    <label className={styles.inlineField} title={`${spec.min}–${spec.max}`}>
      {spec.label}
      <input
        className={styles.number}
        type="number"
        min={spec.min}
        max={spec.max}
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    </label>
  );
}

function AlertsTab({ api, onError }) {
  const [filters, setFilters] = useState({ state: 'open', severity: '', category: '', q: '', userId: '', userEmail: '' });
  const [alerts, setAlerts] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [selected, setSelected] = useState({});
  const [busy, setBusy] = useState(false);

  const query = useMemo(() => {
    const params = new URLSearchParams({ state: filters.state, limit: '50' });
    if (filters.severity) params.set('severity', filters.severity);
    if (filters.category) params.set('category', filters.category);
    if (filters.q.trim()) params.set('q', filters.q.trim());
    if (filters.userId) params.set('userId', filters.userId);
    return params.toString();
  }, [filters]);

  const load = useCallback(async () => {
    try {
      const payload = await api(`/alerts?${query}`);
      setAlerts(payload.alerts || []);
      setCursor(payload.nextCursor || null);
      setSelected({});
    } catch (err) {
      onError(err.message);
    }
  }, [api, onError, query]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function more() {
    try {
      const payload = await api(`/alerts?${query}&before=${cursor}`);
      setAlerts((prev) => [...prev, ...(payload.alerts || [])]);
      setCursor(payload.nextCursor || null);
    } catch (err) {
      onError(err.message);
    }
  }

  async function bulk(action, ids) {
    if (!ids.length) return;
    setBusy(true);
    onError('');
    try {
      await api('/alerts/bulk', 'POST', { action, ids });
      await load();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const ids = Object.keys(selected).filter((id) => selected[id]);
  const set = (patch) => setFilters((prev) => ({ ...prev, ...patch }));

  return (
    <>
      <div className={styles.filters}>
        <div className={portal.filterChips} role="tablist" aria-label="State">
          {['open', 'acknowledged', 'resolved', 'all'].map((state) => (
            <button
              key={state}
              type="button"
              role="tab"
              aria-selected={filters.state === state}
              className={`${portal.filterChip} ${filters.state === state ? portal.filterChipActive : ''}`}
              onClick={() => set({ state })}
            >
              {state.charAt(0).toUpperCase() + state.slice(1)}
            </button>
          ))}
        </div>
        <select className={styles.select} value={filters.severity} onChange={(e) => set({ severity: e.target.value })} aria-label="Severity">
          <option value="">All severities</option>
          {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_META[s].label}</option>)}
        </select>
        <select className={styles.select} value={filters.category} onChange={(e) => set({ category: e.target.value })} aria-label="Category">
          <option value="">All categories</option>
          {CATEGORY_ORDER.map((c) => <option key={c} value={c}>{CATEGORY_META[c].label}</option>)}
        </select>
        <input className={styles.search} type="search" placeholder="Search alerts…" value={filters.q} onChange={(e) => set({ q: e.target.value })} aria-label="Search alerts" />
        {filters.userId ? (
          <button type="button" className={`${styles.chip} ${styles.chipActive}`} onClick={() => set({ userId: '', userEmail: '' })}>
            {filters.userEmail || 'One user'} ×
          </button>
        ) : null}
      </div>

      <div className={styles.bulkBar}>
        <span>{ids.length ? `${ids.length} selected` : 'Select alerts to resolve or dismiss them.'}</span>
        <button type="button" className={portal.ghostButton} disabled={busy || !ids.length} onClick={() => bulk('resolve', ids)}>
          <FiCheckCircle aria-hidden="true" /> Resolve
        </button>
        <button type="button" className={portal.ghostButton} disabled={busy || !ids.length} onClick={() => bulk('delete', ids)}>
          <FiTrash2 aria-hidden="true" /> Dismiss
        </button>
      </div>

      {!alerts ? <Spinner /> : alerts.length === 0 ? <p className={styles.empty}>No alerts match.</p> : (
        <ul className={styles.list}>
          {alerts.map((alert) => {
            const id = String(alert._id);
            const meta = SEVERITY_META[alert.severity] || SEVERITY_META.info;
            const Icon = meta.icon;
            return (
              <li key={id} className={`${styles.row} ${styles[SEV_CLASS[alert.severity]] || ''} ${alert.resolvedAt ? styles.rowResolved : ''}`}>
                <input
                  type="checkbox"
                  className={styles.rowCheck}
                  checked={Boolean(selected[id])}
                  onChange={(e) => setSelected((prev) => ({ ...prev, [id]: e.target.checked }))}
                  aria-label={`Select ${alert.title}`}
                />
                <span className={styles.rowIcon}><Icon aria-hidden="true" /></span>
                <div className={styles.rowBody}>
                  <p className={styles.rowTitle}>{alert.title}</p>
                  {alertText(alert) ? <p className={styles.rowMessage}>{alertText(alert)}</p> : null}
                  <div className={styles.rowMeta}>
                    {alert.user ? (
                      <button type="button" className={styles.tag} onClick={() => set({ userId: alert.user.id, userEmail: alert.user.email })} title="Only this user">
                        {alert.user.email}
                      </button>
                    ) : null}
                    {alert.device ? <span className={styles.tag}>{alert.device.label || 'Device'}</span> : null}
                    {alert.category ? <span className={styles.tag}>{CATEGORY_META[alert.category]?.label || alert.category}</span> : null}
                    {alert.resolvedAt ? <span className={`${styles.tag} ${styles.tagState}`}>Resolved</span> : alert.acknowledgedAt ? <span className={`${styles.tag} ${styles.tagState}`}>Acknowledged</span> : null}
                    {alert.occurrences > 1 ? <span>{alert.occurrences} times</span> : null}
                  </div>
                </div>
                <span className={styles.rowTime} title={absoluteTime(alert.lastAt || alert.at)}>{relativeTime(alert.lastAt || alert.at)}</span>
              </li>
            );
          })}
        </ul>
      )}
      {cursor ? <div className={styles.more}><button type="button" className={portal.ghostButton} onClick={more}>Load more</button></div> : null}
    </>
  );
}

function SettingsTab({ api, onError, stats }) {
  const [settings, setSettings] = useState(null);
  const [draft, setDraft] = useState({ retentionDays: '', infoRetentionDays: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const doc = await api('/admin/alerts/settings');
      setSettings(doc);
      setDraft({ retentionDays: String(doc.retentionDays), infoRetentionDays: String(doc.infoRetentionDays) });
    } catch (err) {
      onError(err.message);
    }
  }, [api, onError]);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  async function save(body, text) {
    setBusy(true);
    onError('');
    setNotice('');
    try {
      const doc = await api('/admin/alerts/settings', 'PATCH', body);
      setSettings(doc);
      setDraft({ retentionDays: String(doc.retentionDays), infoRetentionDays: String(doc.infoRetentionDays) });
      setNotice(text);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    setNotice('');
    try {
      await api('/alerts/test', 'POST');
      setNotice('Test alert sent to you. Check the bell and the Alerts page.');
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!settings) return <Spinner />;

  return (
    <>
      <section className={styles.typeCard}>
        <p className={styles.typeName}>Email</p>
        <p className={styles.typeDesc}>
          When on, users can choose email per rule. {settings.emailConfigured ? 'Mail is configured on the server.' : 'Mail is not configured on the server, so nothing is sent even when this is on.'}
        </p>
        <label className={styles.switch}>
          <input type="checkbox" checked={settings.emailEnabled} disabled={busy} onChange={(e) => save({ emailEnabled: e.target.checked }, e.target.checked ? 'Email alerts are on.' : 'Email alerts are off.')} />
          Email alerts {settings.emailEnabled ? 'on' : 'off'}
        </label>
      </section>

      <section className={styles.typeCard}>
        <p className={styles.typeName}>Keep alerts</p>
        <p className={styles.typeDesc}>Closed problems and activity events are deleted after these many days. Open problems are never deleted.</p>
        <div className={styles.ruleLine}>
          <label className={styles.inlineField}>
            Problems (7–730 days)
            <input className={styles.number} type="number" min="7" max="730" value={draft.retentionDays} onChange={(e) => setDraft({ ...draft, retentionDays: e.target.value })} />
          </label>
          <label className={styles.inlineField}>
            Activity (1–365 days)
            <input className={styles.number} type="number" min="1" max="365" value={draft.infoRetentionDays} onChange={(e) => setDraft({ ...draft, infoRetentionDays: e.target.value })} />
          </label>
          <button
            type="button"
            className={portal.ghostButton}
            disabled={busy || (Number(draft.retentionDays) === settings.retentionDays && Number(draft.infoRetentionDays) === settings.infoRetentionDays)}
            onClick={() => save({ retentionDays: Number(draft.retentionDays), infoRetentionDays: Number(draft.infoRetentionDays) }, 'Retention saved.')}
          >
            Save
          </button>
        </div>
      </section>

      <section className={styles.typeCard}>
        <p className={styles.typeName}>Test</p>
        <p className={styles.typeDesc}>Sends a test alert to your own account.</p>
        <div>
          <button type="button" className={portal.ghostButton} onClick={sendTest} disabled={busy}>
            <FiSend aria-hidden="true" /> Send me a test alert
          </button>
        </div>
      </section>

      {stats?.noisyDevices?.length ? (
        <section className={styles.typeCard}>
          <p className={styles.typeName}>Noisiest devices (7 days)</p>
          <table className={styles.thresholdTable}>
            <thead><tr><th>Device</th><th>Owner</th><th>Alerts</th><th>Types</th></tr></thead>
            <tbody>
              {stats.noisyDevices.map((d) => (
                <tr key={d.deviceId}>
                  <td>{d.label || d.deviceId}</td>
                  <td>{d.owner || '—'}</td>
                  <td>{d.occurrences}</td>
                  <td>{d.types.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {notice ? <p className={portal.message}>{notice}</p> : null}
    </>
  );
}

export default function AdminAlertsPage() {
  const auth = useAuth();
  const api = useApi();
  const isAdmin = auth.user?.role === 'admin';
  const [tab, setTab] = useState('types');
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAdmin) return undefined;
    let cancelled = false;
    api('/admin/alerts/stats')
      .then((s) => { if (!cancelled) setStats(s); })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [api, isAdmin, tab]);

  if (!isAdmin) {
    return <p className={portal.message}>This section is available only for admin users.</p>;
  }

  return (
    <div className={portal.dashboard}>
      <header className={portal.devicesHero}>
        <div>
          <p className={portal.dashEyebrow}>Administration · Alerts</p>
          <h2 className={portal.dashTitle}>Alerts</h2>
          <p className={portal.dashSub}>Defaults and limits for every user&apos;s alerts. Users fine-tune them under Alerts → Rules.</p>
        </div>
      </header>

      <StatsStrip stats={stats} />

      <div className={styles.tabs} role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`${styles.tab} ${tab === t.key ? styles.tabActive : ''}`}
            onClick={() => { setError(''); setTab(t.key); }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}

      {tab === 'types' ? <TypesTab api={api} onError={setError} /> : null}
      {tab === 'alerts' ? <AlertsTab api={api} onError={setError} /> : null}
      {tab === 'settings' ? <SettingsTab api={api} onError={setError} stats={stats} /> : null}
    </div>
  );
}
