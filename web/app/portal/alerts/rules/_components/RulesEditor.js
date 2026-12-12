'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { FiArrowLeft, FiLock, FiPlus, FiTrash2 } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import portal from '../../../portal.module.css';
import styles from '../../alerts.module.css';
import Spinner from '../../../components/Spinner';
import { CATEGORY_META, CATEGORY_ORDER, SEVERITIES, SEVERITY_META, errorMessage, parseJsonSafe } from '../../alertsShared';

/*
 * Alert rules. One card per alert type: the setting for all devices, and
 * exceptions for a biosystem or a device (device beats biosystem beats all).
 * Sensor ranges are listed per device; ranges from biosystem targets are
 * changed on the biosystem, here only how they alert.
 */

const METRICS = ['temperature', 'humidity', 'soil_moisture', 'pressure', 'co2', 'lux'];
const CONDITIONS = [
  { key: 'above', label: 'above' },
  { key: 'below', label: 'below' },
  { key: 'outside_range', label: 'outside' },
];

function metricLabel(metric) {
  const text = String(metric || '').replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function rangeLabel(rule) {
  const threshold = rule.params?.threshold ?? rule.threshold;
  const condition = rule.params?.condition || rule.condition;
  if (condition === 'outside_range' && threshold && typeof threshold === 'object') return `outside ${threshold.min} – ${threshold.max}`;
  return `${condition} ${threshold}`;
}

function scopeKey(scope) {
  return scope?.kind === 'all' ? 'all' : `${scope?.kind}:${scope?.id}`;
}

/** The controls shared by every rule line: on/off, severity, channels, parameters. */
function RuleControls({ type, value, emailAvailable, disabled, onChange }) {
  const params = type.params || {};
  return (
    <>
      <label className={styles.switch}>
        <input type="checkbox" checked={value.enabled} disabled={disabled} onChange={(e) => onChange({ enabled: e.target.checked })} />
        {value.enabled ? 'On' : 'Off'}
      </label>
      <label className={styles.inlineField}>
        Severity
        <select className={styles.smallSelect} value={value.severity} disabled={disabled || !value.enabled} onChange={(e) => onChange({ severity: e.target.value })}>
          {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_META[s].label}</option>)}
        </select>
      </label>
      <label className={styles.switch}>
        <input type="checkbox" checked={value.channels.bell} disabled={disabled || !value.enabled} onChange={(e) => onChange({ channels: { bell: e.target.checked } })} />
        Bell
      </label>
      <label className={styles.switch} title={emailAvailable ? '' : 'Email alerts are switched off for now'}>
        <input
          type="checkbox"
          checked={emailAvailable && value.channels.email}
          disabled={disabled || !value.enabled || !emailAvailable}
          onChange={(e) => onChange({ channels: { email: e.target.checked } })}
        />
        Email
      </label>
      {Object.entries(params).map(([name, spec]) => (
        <ParamInput
          key={name}
          spec={spec}
          value={value.params?.[name] ?? spec.default}
          disabled={disabled || !value.enabled}
          onCommit={(n) => onChange({ params: { [name]: n } })}
        />
      ))}
    </>
  );
}

function ParamInput({ spec, value, disabled, onCommit }) {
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
        step="1"
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    </label>
  );
}

function effectiveValue(type, rule, fallback) {
  const base = fallback || type.defaults || { enabled: false, severity: 'warning', channels: { bell: true, email: false }, params: {} };
  if (!rule) return base;
  return {
    enabled: rule.enabled !== false,
    severity: rule.severity || base.severity,
    channels: { bell: rule.channels?.bell ?? base.channels.bell, email: rule.channels?.email ?? base.channels.email },
    params: { ...base.params, ...(rule.params || {}) },
  };
}

function TypeCard({ type, rules, focus, emailAvailable, devices, biosystems, busy, onSave, onDelete }) {
  const locked = !type.userOverridable || !type.adminEnabled;
  const allRule = rules.find((r) => r.scope?.kind === 'all');
  const exceptions = rules.filter((r) => r.scope?.kind === 'biosystem' || r.scope?.kind === 'device');
  const allValue = effectiveValue(type, allRule);
  const [adding, setAdding] = useState('');

  const usedScopes = new Set(exceptions.map((r) => scopeKey(r.scope)));
  const targets = [
    ...biosystems.map((b) => ({ key: `biosystem:${b.id}`, label: `Biosystem · ${b.label}`, scope: { kind: 'biosystem', id: b.id } })),
    ...devices.map((d) => ({ key: `device:${d.id}`, label: `Device · ${d.label}`, scope: { kind: 'device', id: d.id } })),
  ].filter((t) => !usedScopes.has(t.key));
  const nameOf = (scope) => {
    const list = scope.kind === 'device' ? devices : biosystems;
    return list.find((x) => x.id === String(scope.id))?.label || (scope.kind === 'device' ? 'Unknown device' : 'Unknown biosystem');
  };

  return (
    <section id={`type-${type.key}`} className={`${styles.typeCard} ${focus ? styles.typeCardFocus : ''}`}>
      <div className={styles.typeHead}>
        <div>
          <p className={styles.typeName}>{type.label}</p>
          <p className={styles.typeDesc}>{type.description}</p>
        </div>
        {allRule ? (
          <button type="button" className={styles.iconAction} disabled={busy || locked} onClick={() => onDelete(allRule)} title="Back to the default">
            Reset
          </button>
        ) : null}
      </div>

      {locked ? (
        <p className={styles.locked}>
          <FiLock aria-hidden="true" /> {type.adminEnabled ? 'Set by the administrator.' : 'Switched off by the administrator.'}
        </p>
      ) : null}

      <div className={styles.ruleLine}>
        <span className={styles.ruleScope}>All devices</span>
        <RuleControls
          type={type}
          value={allValue}
          emailAvailable={emailAvailable}
          disabled={busy || locked}
          onChange={(patch) => onSave(type, { kind: 'all' }, allRule, allValue, patch)}
        />
      </div>

      {exceptions.length || !locked ? (
        <div className={styles.exceptions}>
          {exceptions.map((rule) => {
            const value = effectiveValue(type, rule, allValue);
            return (
              <div key={rule._id} className={styles.ruleLine}>
                <span className={styles.ruleScope}>{nameOf(rule.scope)}</span>
                <RuleControls
                  type={type}
                  value={value}
                  emailAvailable={emailAvailable}
                  disabled={busy || locked}
                  onChange={(patch) => onSave(type, rule.scope, rule, value, patch)}
                />
                <button type="button" className={styles.iconAction} disabled={busy || locked} onClick={() => onDelete(rule)} aria-label="Remove exception">
                  <FiTrash2 aria-hidden="true" />
                </button>
              </div>
            );
          })}
          {!locked && targets.length ? (
            <div className={styles.addRow}>
              <select className={styles.smallSelect} value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Add an exception for">
                <option value="">Exception for a biosystem or device…</option>
                {targets.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
              <button
                type="button"
                className={styles.iconAction}
                disabled={busy || !adding}
                onClick={() => {
                  const target = targets.find((t) => t.key === adding);
                  if (target) onSave(type, target.scope, null, allValue, {});
                  setAdding('');
                }}
              >
                <FiPlus aria-hidden="true" /> Add
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function ThresholdRules({ type, rules, devices, busy, emailAvailable, onPatch, onDelete, onCreate }) {
  const [draft, setDraft] = useState({ deviceId: '', metric: 'temperature', condition: 'above', value: '', min: '', max: '', severity: 'warning' });
  const deviceName = (id) => devices.find((d) => d.id === String(id))?.label || 'Unknown device';
  const sorted = [...rules].sort((a, b) => deviceName(a.deviceId).localeCompare(deviceName(b.deviceId)) || String(a.metric).localeCompare(String(b.metric)));
  const locked = !type.userOverridable || !type.adminEnabled;
  const sustainSpec = type.params?.sustainMinutes;

  function submit() {
    const threshold = draft.condition === 'outside_range'
      ? { min: Number(draft.min), max: Number(draft.max) }
      : Number(draft.value);
    onCreate({ deviceId: draft.deviceId, metric: draft.metric, condition: draft.condition, threshold, severity: draft.severity });
  }
  const ready = draft.deviceId && (draft.condition === 'outside_range'
    ? draft.min !== '' && draft.max !== '' && Number(draft.min) <= Number(draft.max)
    : draft.value !== '');

  return (
    <section id={`type-${type.key}`} className={styles.typeCard}>
      <div>
        <p className={styles.typeName}>{type.label}</p>
        <p className={styles.typeDesc}>
          Ranges marked “from targets” follow the biosystem targets; change the range on the biosystem. Here you choose how they alert.
        </p>
      </div>
      {locked ? <p className={styles.locked}><FiLock aria-hidden="true" /> Set by the administrator.</p> : null}
      {sorted.length === 0 ? <p className={styles.typeDesc}>No sensor ranges yet. Set targets on a biosystem or add your own below.</p> : (
        <table className={styles.thresholdTable}>
          <thead>
            <tr>
              <th>Device</th>
              <th>Reading</th>
              <th>Alert when</th>
              <th>On</th>
              <th>Severity</th>
              <th>Email</th>
              {sustainSpec ? <th>Wait (min)</th> : null}
              <th />
            </tr>
          </thead>
          <tbody>
            {sorted.map((rule) => {
              const managed = rule.origin === 'biosystem-target';
              const enabled = rule.enabled !== false;
              return (
                <tr key={rule._id}>
                  <td>{deviceName(rule.deviceId)}</td>
                  <td>{metricLabel(rule.metric)}</td>
                  <td>{rangeLabel(rule)} {managed ? <span className={styles.tag}>from targets</span> : null}</td>
                  <td>
                    <input type="checkbox" checked={enabled} disabled={busy || locked} onChange={(e) => onPatch(rule, { enabled: e.target.checked })} aria-label="On" />
                  </td>
                  <td>
                    <select className={styles.smallSelect} value={rule.severity || 'warning'} disabled={busy || locked || !enabled} onChange={(e) => onPatch(rule, { severity: e.target.value })} aria-label="Severity">
                      {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_META[s].label}</option>)}
                    </select>
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={emailAvailable && Boolean(rule.channels?.email ?? rule.notifyEmail)}
                      disabled={busy || locked || !enabled || !emailAvailable}
                      onChange={(e) => onPatch(rule, { channels: { email: e.target.checked } })}
                      aria-label="Email"
                    />
                  </td>
                  {sustainSpec ? (
                    <td>
                      <ParamInput
                        spec={{ ...sustainSpec, label: '' }}
                        value={rule.params?.sustainMinutes ?? sustainSpec.default}
                        disabled={busy || locked || !enabled}
                        onCommit={(n) => onPatch(rule, { params: { sustainMinutes: n } })}
                      />
                    </td>
                  ) : null}
                  <td>
                    {!managed ? (
                      <button type="button" className={styles.iconAction} disabled={busy || locked} onClick={() => onDelete(rule)} aria-label="Delete range">
                        <FiTrash2 aria-hidden="true" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {!locked ? (
        <div className={styles.addRow}>
          <select className={styles.smallSelect} value={draft.deviceId} onChange={(e) => setDraft({ ...draft, deviceId: e.target.value })} aria-label="Device">
            <option value="">Device…</option>
            {devices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
          <select className={styles.smallSelect} value={draft.metric} onChange={(e) => setDraft({ ...draft, metric: e.target.value })} aria-label="Reading">
            {METRICS.map((m) => <option key={m} value={m}>{metricLabel(m)}</option>)}
          </select>
          <select className={styles.smallSelect} value={draft.condition} onChange={(e) => setDraft({ ...draft, condition: e.target.value })} aria-label="Condition">
            {CONDITIONS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          {draft.condition === 'outside_range' ? (
            <>
              <input className={styles.number} type="number" placeholder="min" value={draft.min} onChange={(e) => setDraft({ ...draft, min: e.target.value })} aria-label="Minimum" />
              <input className={styles.number} type="number" placeholder="max" value={draft.max} onChange={(e) => setDraft({ ...draft, max: e.target.value })} aria-label="Maximum" />
            </>
          ) : (
            <input className={styles.number} type="number" placeholder="value" value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} aria-label="Value" />
          )}
          <select className={styles.smallSelect} value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value })} aria-label="Severity">
            {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_META[s].label}</option>)}
          </select>
          <button type="button" className={styles.iconAction} disabled={busy || !ready} onClick={submit}>
            <FiPlus aria-hidden="true" /> Add range
          </button>
        </div>
      ) : null}
    </section>
  );
}

export default function RulesEditor() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const apiBase = getCoreApiBaseUrl();
  const focusType = useSearchParams().get('type') || '';

  const [catalog, setCatalog] = useState(null);
  const [rules, setRules] = useState([]);
  const [devices, setDevices] = useState([]);
  const [biosystems, setBiosystems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!auth.user || !apiBase) return;
    try {
      const [catRes, rulesRes, devRes, bioRes] = await Promise.all([
        authedFetch(`${apiBase}/alerts/catalog`),
        authedFetch(`${apiBase}/alerts/rules?mine=true`),
        authedFetch(`${apiBase}/devices/`),
        authedFetch(`${apiBase}/biosystem/`),
      ]);
      const [cat, ruleList, devPayload, bioPayload] = await Promise.all([catRes, rulesRes, devRes, bioRes].map(parseJsonSafe));
      if (!catRes.ok || !rulesRes.ok) {
        setError(errorMessage(catRes.ok ? ruleList : cat, 'Failed to load alert rules'));
        return;
      }
      setCatalog(cat);
      setRules(Array.isArray(ruleList) ? ruleList : []);
      const deviceList = Array.isArray(devPayload) ? devPayload : devPayload?.devices;
      if (devRes.ok && Array.isArray(deviceList)) setDevices(deviceList.map((d) => ({ id: String(d.id), label: d.label || d.device_type || 'Device' })));
      if (bioRes.ok && Array.isArray(bioPayload)) setBiosystems(bioPayload.map((b) => ({ id: String(b.id), label: b.label || b.name || 'Untitled' })));
      setError('');
    } catch {
      setError('Failed to load alert rules');
    }
  }, [apiBase, auth.user, authedFetch]);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  // Scroll to the type the inbox linked to.
  useEffect(() => {
    if (!catalog || !focusType) return;
    document.getElementById(`type-${focusType}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [catalog, focusType]);

  async function request(url, method, body) {
    setBusy(true);
    setError('');
    try {
      const res = await authedFetch(url, {
        method,
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
      const payload = res.status === 204 ? null : await parseJsonSafe(res);
      if (!res.ok) {
        setError(errorMessage(payload, 'Could not save the rule'));
        return false;
      }
      await load();
      return true;
    } catch {
      setError('Could not save the rule');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function onSave(type, scope, rule, value, patch) {
    if (rule) {
      const body = { ...patch };
      if (patch.channels) body.channels = { ...patch.channels };
      return request(`${apiBase}/alerts/rules/${rule._id}`, 'PATCH', body);
    }
    // A new rule starts from what is in effect now, with the change applied.
    return request(`${apiBase}/alerts/rules`, 'POST', {
      type: type.key,
      scope,
      enabled: patch.enabled ?? value.enabled,
      severity: patch.severity ?? value.severity,
      channels: { ...value.channels, ...(patch.channels || {}) },
      params: { ...value.params, ...(patch.params || {}) },
    });
  }

  const rulesByType = useMemo(() => {
    const map = new Map();
    for (const rule of rules) {
      const key = rule.type || 'sensor-threshold';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(rule);
    }
    return map;
  }, [rules]);

  const typesByCategory = useMemo(() => {
    const map = new Map(CATEGORY_ORDER.map((c) => [c, []]));
    for (const type of catalog?.types || []) map.get(type.category)?.push(type);
    return map;
  }, [catalog]);

  return (
    <div className={portal.dashboard}>
      <header className={portal.devicesHero}>
        <div>
          <p className={portal.dashEyebrow}>Smart Cloud · Alerts</p>
          <h2 className={portal.dashTitle}>Alert rules</h2>
          <p className={portal.dashSub}>
            Choose what becomes an alert, how serious it is and where it shows. Everything devices report is still recorded.
          </p>
        </div>
        <Link className={portal.ghostButton} href="/portal/alerts">
          <FiArrowLeft aria-hidden="true" /> Alerts
        </Link>
      </header>

      {error ? <p className={styles.error}>{error}</p> : null}
      {catalog && !catalog.emailAvailable ? (
        <p className={styles.rulesIntro}>Email alerts are switched off for now; alerts show in the list and, where chosen, in the bell.</p>
      ) : null}

      {!catalog ? <Spinner /> : CATEGORY_ORDER.map((category) => {
        const types = typesByCategory.get(category) || [];
        if (!types.length) return null;
        const meta = CATEGORY_META[category];
        const Icon = meta.icon;
        return (
          <div key={category} className={styles.category}>
            <h3 className={styles.categoryTitle}><Icon aria-hidden="true" /> {meta.label}</h3>
            {types.map((type) => (type.key === 'sensor-threshold' ? (
              <ThresholdRules
                key={type.key}
                type={type}
                rules={(rulesByType.get('sensor-threshold') || []).filter((r) => r.deviceId)}
                devices={devices}
                busy={busy}
                emailAvailable={catalog.emailAvailable}
                onPatch={(rule, patch) => request(`${apiBase}/alerts/rules/${rule._id}`, 'PATCH', patch)}
                onDelete={(rule) => request(`${apiBase}/alerts/rules/${rule._id}`, 'DELETE')}
                onCreate={(body) => request(`${apiBase}/alerts/rules`, 'POST', body)}
              />
            ) : (
              <TypeCard
                key={type.key}
                type={type}
                rules={rulesByType.get(type.key) || []}
                focus={type.key === focusType}
                emailAvailable={catalog.emailAvailable}
                devices={devices}
                biosystems={biosystems}
                busy={busy}
                onSave={onSave}
                onDelete={(rule) => request(`${apiBase}/alerts/rules/${rule._id}`, 'DELETE')}
              />
            )))}
          </div>
        );
      })}
    </div>
  );
}
