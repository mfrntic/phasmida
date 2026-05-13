'use client';

import { useCallback, useEffect, useState } from 'react';
import { FiCheck, FiCopy, FiKey, FiPlus, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../../components/Spinner';
import styles from '../../portal.module.css';

const PLAN_OPTIONS = [
  { value: 'free', label: 'Free (1 key)' },
  { value: 'hobby', label: 'Hobby Keeper (3 keys)' },
  { value: 'pro', label: 'Pro Keeper (10 keys)' },
];

function parseJsonSafe(response) {
  return response.json().catch(() => null);
}

function extractErrorMessage(payload, fallback) {
  if (!payload) return fallback;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallback;
}

function formatDate(value) {
  if (!value) return '—';
  try { return new Date(value).toLocaleString(); } catch { return String(value); }
}

export default function PortalAdminApiKeysPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const isAdmin = auth.user?.role === 'admin';

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ q: '', status: 'all', owner_user_id: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Issue key
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [issueForm, setIssueForm] = useState({ label: '', owner_user_id: '', device_type: '', notes: '', bypass_quota: false });
  const [issueError, setIssueError] = useState('');
  const [isIssuing, setIsIssuing] = useState(false);
  const [revealed, setRevealed] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  // Change plan
  const [isPlanOpen, setIsPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({ user_id: '', plan: 'free', api_keys_quota_override: '' });
  const [planError, setPlanError] = useState('');
  const [isSavingPlan, setIsSavingPlan] = useState(false);

  const load = useCallback(async () => {
    if (!coreApiBaseUrl || !isAdmin) return;
    setIsLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('limit', '50');
      if (filters.q.trim()) params.set('q', filters.q.trim());
      if (filters.status !== 'all') params.set('status', filters.status);
      if (filters.owner_user_id.trim()) params.set('owner_user_id', filters.owner_user_id.trim());
      const res = await authedFetch(`${coreApiBaseUrl}/admin/api-keys?${params.toString()}`);
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        setError(extractErrorMessage(payload, 'Failed to load API keys'));
        return;
      }
      setItems(Array.isArray(payload?.items) ? payload.items : []);
      setTotal(Number(payload?.total || 0));
    } catch {
      setError('Failed to load API keys');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, coreApiBaseUrl, isAdmin, filters]);

  useEffect(() => {
    if (!isAdmin) return;
    queueMicrotask(() => { void load(); });
  }, [isAdmin, load]);

  async function handleIssue(event) {
    event.preventDefault();
    if (!issueForm.label.trim()) {
      setIssueError('Label is required');
      return;
    }
    setIsIssuing(true);
    setIssueError('');
    try {
      const body = {
        label: issueForm.label.trim(),
        device_type: issueForm.device_type.trim() || undefined,
        notes: issueForm.notes.trim() || undefined,
        bypass_quota: issueForm.bypass_quota || undefined,
      };
      if (issueForm.owner_user_id.trim()) body.owner_user_id = issueForm.owner_user_id.trim();
      const res = await authedFetch(`${coreApiBaseUrl}/admin/api-keys`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        if (payload?.error?.code === 'PLAN_QUOTA_EXCEEDED') {
          const d = payload.error.details || {};
          setIssueError(`Quota reached for owner (${d.current}/${d.limit} on plan ${d.plan}). Tick "bypass quota" to override.`);
        } else {
          setIssueError(extractErrorMessage(payload, 'Failed to issue API key'));
        }
        return;
      }
      setRevealed(payload);
      setIssueForm({ label: '', owner_user_id: '', device_type: '', notes: '', bypass_quota: false });
      setIsIssueOpen(false);
      setNotice('API key issued. Copy it now — it will not be shown again.');
      await load();
    } catch {
      setIssueError('Failed to issue API key');
    } finally {
      setIsIssuing(false);
    }
  }

  async function handleRevoke(id) {
    if (!confirm('Revoke this API key? The device using it will lose access.')) return;
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/admin/api-keys/${id}/revoke`, { method: 'POST' });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        setError(extractErrorMessage(payload, 'Failed to revoke API key'));
        return;
      }
      setNotice('API key revoked.');
      await load();
    } catch {
      setError('Failed to revoke API key');
    }
  }

  async function handleSavePlan(event) {
    event.preventDefault();
    if (!planForm.user_id.trim()) {
      setPlanError('User ID is required');
      return;
    }
    setIsSavingPlan(true);
    setPlanError('');
    try {
      const body = { plan: planForm.plan };
      const ovr = planForm.api_keys_quota_override.trim();
      if (ovr === '') body.api_keys_quota_override = null;
      else if (/^\d+$/.test(ovr)) body.api_keys_quota_override = Number(ovr);
      else { setPlanError('Override must be a non-negative integer or empty'); setIsSavingPlan(false); return; }
      const res = await authedFetch(`${coreApiBaseUrl}/admin/users/${planForm.user_id.trim()}/plan`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        setPlanError(extractErrorMessage(payload, 'Failed to update plan'));
        return;
      }
      setNotice(`Plan updated to ${payload.plan} for user ${planForm.user_id.trim()}.`);
      setIsPlanOpen(false);
      setPlanForm({ user_id: '', plan: 'free', api_keys_quota_override: '' });
    } catch {
      setPlanError('Failed to update plan');
    } finally {
      setIsSavingPlan(false);
    }
  }

  async function copyApiKey(value, fieldKey) {
    if (!value || !navigator?.clipboard?.writeText) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      window.setTimeout(() => {
        setCopiedField((current) => (current === fieldKey ? null : current));
      }, 1500);
    } catch {
      setCopiedField(null);
    }
  }

  if (!isAdmin) {
    return <section className={styles.content}><p className={styles.message}>Admin access required.</p></section>;
  }

  return (
    <section className={styles.content}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <FiKey aria-hidden /> All API Keys
          </h1>
          <p style={{ margin: '8px 0 0', opacity: 0.7 }}>Manage device API keys across all users. Total: {total}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className={styles.ghostButton} onClick={() => { setPlanError(''); setIsPlanOpen(true); }}>Change user plan</button>
          <button type="button" className={styles.primaryButton} onClick={() => { setRevealed(null); setIssueError(''); setIsIssueOpen(true); }}>
            <FiPlus aria-hidden /> Issue API key
          </button>
        </div>
      </header>

      <div className={styles.panel} style={{ padding: 16, marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label style={{ flex: '1 1 200px' }}>
          Search (label / suffix)
          <input type="text" value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} style={inputStyle} />
        </label>
        <label>
          Status
          <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} style={inputStyle}>
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="revoked">Revoked</option>
          </select>
        </label>
        <label style={{ flex: '1 1 200px' }}>
          Owner user ID
          <input type="text" value={filters.owner_user_id} onChange={(e) => setFilters((f) => ({ ...f, owner_user_id: e.target.value }))} placeholder="ObjectId" style={inputStyle} />
        </label>
        <button type="button" className={styles.ghostButton} onClick={load}>Apply</button>
      </div>

      {error ? <div className={styles.message} role="alert">{error}</div> : null}
      {notice ? <div className={styles.message}>{notice}</div> : null}

      {revealed ? (
        <div className={styles.panel} style={{ padding: 16, marginBottom: 16 }}>
          <h3 style={{ marginTop: 0 }}>Copy the issued API key</h3>
          <p style={{ marginTop: 0 }}>This key will <strong>not</strong> be shown again.</p>
          <pre style={{ background: 'rgba(0,0,0,0.06)', padding: 12, borderRadius: 6, overflow: 'auto', userSelect: 'all' }}>{revealed.api_key}</pre>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={styles.primaryButton}
              onClick={() => navigator.clipboard?.writeText(revealed.api_key).then(() => setNotice('Copied to clipboard.'))}>Copy to clipboard</button>
            <button type="button" className={styles.ghostButton} onClick={() => setRevealed(null)}>Dismiss</button>
          </div>
        </div>
      ) : null}

      <div className={styles.panel} style={{ padding: 0 }}>
        {isLoading ? (
          <div style={{ padding: 24, textAlign: 'center' }}><Spinner /> Loading…</div>
        ) : (
          <table className={styles.table} style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>API Key</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Created</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24, opacity: 0.7 }}>No API keys.</td></tr>
              ) : items.map((k) => (
                <tr key={k.id}>
                  <td>
                    <div className={styles.tableMacTile}>
                      <span className={`${styles.tableMonoCell} ${styles.tableMacValue}`} title={k.api_key || '—'}>
                        {k.api_key || '—'}
                      </span>
                      <button
                        type="button"
                        className={styles.tableMacCopyButton}
                        disabled={!k.api_key}
                        onClick={() => copyApiKey(k.api_key, `admin-api-key-${k.id}`)}
                        aria-label={copiedField === `admin-api-key-${k.id}` ? 'Copied API key' : 'Copy API key'}
                      >
                        {copiedField === `admin-api-key-${k.id}` ? (
                          <FiCheck aria-hidden="true" />
                        ) : (
                          <FiCopy aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </td>
                  <td>{k.owner_email || (k.owner_user_id ? <code>{k.owner_user_id}</code> : <em>system</em>)}</td>
                  <td><span className={styles.badge} data-status={k.status}>{k.status}</span></td>
                  <td>{formatDate(k.created_at)}</td>
                  <td style={{ textAlign: 'right' }}>
                    {k.status === 'active' ? (
                      <button type="button" className={styles.ghostButton} onClick={() => handleRevoke(k.id)}>Revoke</button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Issue modal */}
      {isIssueOpen ? (
        <div role="dialog" aria-modal="true" style={modalBackdrop}>
          <div style={modalCard} className={styles.panel}>
            <header style={modalHeader}>
              <h3 style={{ margin: 0 }}>Issue API key</h3>
              <button type="button" className={styles.ghostButton} onClick={() => setIsIssueOpen(false)} aria-label="Close"><FiX /></button>
            </header>
            <form onSubmit={handleIssue} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label>Label *
                <input type="text" required maxLength={120} value={issueForm.label}
                  onChange={(e) => setIssueForm((f) => ({ ...f, label: e.target.value }))} style={inputStyle} />
              </label>
              <label>Owner user ID (optional — empty = system key)
                <input type="text" value={issueForm.owner_user_id}
                  onChange={(e) => setIssueForm((f) => ({ ...f, owner_user_id: e.target.value }))} placeholder="ObjectId" style={inputStyle} />
              </label>
              <label>Device type (optional)
                <input type="text" maxLength={60} value={issueForm.device_type}
                  onChange={(e) => setIssueForm((f) => ({ ...f, device_type: e.target.value }))} style={inputStyle} />
              </label>
              <label>Notes (optional)
                <textarea rows={3} maxLength={500} value={issueForm.notes}
                  onChange={(e) => setIssueForm((f) => ({ ...f, notes: e.target.value }))} style={inputStyle} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={issueForm.bypass_quota}
                  onChange={(e) => setIssueForm((f) => ({ ...f, bypass_quota: e.target.checked }))} />
                Bypass plan quota (admin override)
              </label>
              {issueError ? <div role="alert" style={{ color: 'crimson' }}>{issueError}</div> : null}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className={styles.ghostButton} onClick={() => setIsIssueOpen(false)}>Cancel</button>
                <button type="submit" className={styles.primaryButton} disabled={isIssuing}>{isIssuing ? 'Issuing…' : 'Issue key'}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Plan modal */}
      {isPlanOpen ? (
        <div role="dialog" aria-modal="true" style={modalBackdrop}>
          <div style={modalCard} className={styles.panel}>
            <header style={modalHeader}>
              <h3 style={{ margin: 0 }}>Change user plan</h3>
              <button type="button" className={styles.ghostButton} onClick={() => setIsPlanOpen(false)} aria-label="Close"><FiX /></button>
            </header>
            <form onSubmit={handleSavePlan} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label>User ID *
                <input type="text" required value={planForm.user_id}
                  onChange={(e) => setPlanForm((f) => ({ ...f, user_id: e.target.value }))} placeholder="ObjectId" style={inputStyle} />
              </label>
              <label>Plan
                <select value={planForm.plan} onChange={(e) => setPlanForm((f) => ({ ...f, plan: e.target.value }))} style={inputStyle}>
                  {PLAN_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label>API keys quota override (optional, blank = use plan default)
                <input type="number" min="0" value={planForm.api_keys_quota_override}
                  onChange={(e) => setPlanForm((f) => ({ ...f, api_keys_quota_override: e.target.value }))} style={inputStyle} />
              </label>
              {planError ? <div role="alert" style={{ color: 'crimson' }}>{planError}</div> : null}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className={styles.ghostButton} onClick={() => setIsPlanOpen(false)}>Cancel</button>
                <button type="submit" className={styles.primaryButton} disabled={isSavingPlan}>{isSavingPlan ? 'Saving…' : 'Save plan'}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}

const modalBackdrop = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
};
const modalCard = { width: 'min(560px, 92vw)', padding: 24, maxHeight: '90vh', overflow: 'auto' };
const modalHeader = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 };
const inputStyle = { display: 'block', width: '100%', padding: 8, marginTop: 4, borderRadius: 6, border: '1px solid var(--border, #ccc)', background: 'transparent', color: 'inherit' };
