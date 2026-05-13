'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FiCheck, FiCopy, FiKey, FiPlus, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../components/Spinner';
import styles from '../portal.module.css';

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
  try {
    return new Date(value).toLocaleString();
  } catch {
    return String(value);
  }
}

function planLabel(planId) {
  if (planId === 'hobby') return 'Hobby Keeper';
  if (planId === 'pro') return 'Pro Keeper';
  if (planId === 'free') return 'Free';
  return planId || 'free';
}

export default function PortalApiKeysPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const isAuthenticated = auth.isAuthenticated;

  const [data, setData] = useState({ plan: 'free', limit: 1, active_count: 0, items: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ label: '', device_type: '', notes: '' });
  const [createError, setCreateError] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [revealed, setRevealed] = useState(null); // { api_key, key }
  const [copiedField, setCopiedField] = useState(null);

  const [revokeId, setRevokeId] = useState(null);
  const [isRevoking, setIsRevoking] = useState(false);

  const load = useCallback(async () => {
    if (!coreApiBaseUrl || !isAuthenticated) return;
    setIsLoading(true);
    setError('');
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/users/me/api-keys`);
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        setError(extractErrorMessage(payload, 'Failed to load API keys'));
        return;
      }
      setData(payload);
    } catch {
      setError('Failed to load API keys');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, coreApiBaseUrl, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    queueMicrotask(() => { void load(); });
  }, [isAuthenticated, load]);

  const remaining = useMemo(() => Math.max(0, (data.limit ?? 0) - (data.active_count ?? 0)), [data.limit, data.active_count]);
  const atLimit = remaining === 0;

  async function handleCreate(event) {
    event.preventDefault();
    if (!createForm.label.trim()) {
      setCreateError('Label is required');
      return;
    }
    setIsCreating(true);
    setCreateError('');
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/users/me/api-keys`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          label: createForm.label.trim(),
          device_type: createForm.device_type.trim() || undefined,
          notes: createForm.notes.trim() || undefined,
        }),
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        if (payload?.error?.code === 'PLAN_QUOTA_EXCEEDED') {
          const d = payload.error.details || {};
          setCreateError(`Plan limit reached (${d.current}/${d.limit} on ${planLabel(d.plan)}). Upgrade your plan to add more keys.`);
        } else {
          setCreateError(extractErrorMessage(payload, 'Failed to create API key'));
        }
        return;
      }
      setRevealed(payload);
      setCreateForm({ label: '', device_type: '', notes: '' });
      setIsCreateOpen(false);
      setNotice('API key created. Copy it now — it will not be shown again.');
      await load();
    } catch {
      setCreateError('Failed to create API key');
    } finally {
      setIsCreating(false);
    }
  }

  async function handleRevoke(id) {
    setIsRevoking(true);
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/users/me/api-keys/${id}/revoke`, {
        method: 'POST',
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        setError(extractErrorMessage(payload, 'Failed to revoke API key'));
        return;
      }
      setNotice('API key revoked.');
      setRevokeId(null);
      await load();
    } catch {
      setError('Failed to revoke API key');
    } finally {
      setIsRevoking(false);
    }
  }

  async function copyApiKey(value, fieldKey) {
    if (!value || !navigator?.clipboard?.writeText) return;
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

  if (isLoading) {
    return (
      <section className={styles.content}>
        <div className={styles.message}><Spinner /> Loading API keys…</div>
      </section>
    );
  }

  return (
    <section className={styles.content}>
      <header className={styles.contentHeader || ''} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <FiKey aria-hidden /> API Keys
          </h1>
          <p style={{ margin: '8px 0 0', opacity: 0.7 }}>
            Use API keys to register Phasmida devices with the cloud. Each device needs its own key.
          </p>
        </div>
        <button
          type="button"
          className={styles.primaryButton}
          onClick={() => { setRevealed(null); setCreateError(''); setIsCreateOpen(true); }}
          disabled={atLimit}
          title={atLimit ? 'Plan limit reached — upgrade or revoke an unused key' : 'Issue a new API key'}
        >
          <FiPlus aria-hidden /> New API key
        </button>
      </header>

      <div className={styles.panel} style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <strong>Plan:</strong> {planLabel(data.plan)}
          </div>
          <div>
            <strong>Active keys:</strong> {data.active_count} / {data.limit}
            {atLimit ? <span className={styles.badge} style={{ marginLeft: 8 }}>limit reached</span> : null}
          </div>
          <div>
            <Link href="/smartcloud" className={styles.ghostButton}>Compare plans</Link>
          </div>
        </div>
      </div>

      {error ? <div className={styles.message} role="alert">{error}</div> : null}
      {notice ? <div className={styles.message}>{notice}</div> : null}

      {revealed ? (
        <div className={styles.panel} style={{ padding: 16, marginBottom: 16, borderColor: 'var(--accent, #8b5cf6)' }}>
          <h3 style={{ marginTop: 0 }}>Copy your new API key</h3>
          <p style={{ marginTop: 0 }}>
            This key will <strong>not</strong> be shown again. Store it somewhere safe and paste it into the device firmware configuration.
          </p>
          <pre style={{ background: 'rgba(0,0,0,0.06)', padding: 12, borderRadius: 6, overflow: 'auto', userSelect: 'all' }}>
            {revealed.api_key}
          </pre>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => navigator.clipboard?.writeText(revealed.api_key).then(() => setNotice('Copied to clipboard.'))}
            >
              Copy to clipboard
            </button>
            <button type="button" className={styles.ghostButton} onClick={() => setRevealed(null)}>Dismiss</button>
          </div>
        </div>
      ) : null}

      <div className={styles.panel} style={{ padding: 0 }}>
        <table className={styles.table} style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>API Key</th>
              <th>Status</th>
              <th>Created</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.items.length === 0 ? (
              <tr><td colSpan={4} style={{ textAlign: 'center', padding: 24, opacity: 0.7 }}>No API keys yet.</td></tr>
            ) : data.items.map((k) => (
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
                      onClick={() => copyApiKey(k.api_key, `api-key-${k.id}`)}
                      aria-label={copiedField === `api-key-${k.id}` ? 'Copied API key' : 'Copy API key'}
                    >
                      {copiedField === `api-key-${k.id}` ? (
                        <FiCheck aria-hidden="true" />
                      ) : (
                        <FiCopy aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </td>
                <td>
                  <span className={styles.badge} data-status={k.status}>{k.status}</span>
                </td>
                <td>{formatDate(k.created_at)}</td>
                <td style={{ textAlign: 'right' }}>
                  {k.status === 'active' ? (
                    <button type="button" className={styles.ghostButton} onClick={() => setRevokeId(k.id)}>Revoke</button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create modal */}
      {isCreateOpen ? (
        <div role="dialog" aria-modal="true" style={modalBackdrop}>
          <div style={modalCard} className={styles.panel}>
            <header style={modalHeader}>
              <h3 style={{ margin: 0 }}>New API key</h3>
              <button type="button" className={styles.ghostButton} onClick={() => setIsCreateOpen(false)} aria-label="Close"><FiX /></button>
            </header>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label>
                Label *
                <input
                  type="text"
                  value={createForm.label}
                  onChange={(e) => setCreateForm((f) => ({ ...f, label: e.target.value }))}
                  required
                  maxLength={120}
                  placeholder="e.g. Living room camera"
                  style={inputStyle}
                />
              </label>
              <label>
                Device type (optional)
                <input
                  type="text"
                  value={createForm.device_type}
                  onChange={(e) => setCreateForm((f) => ({ ...f, device_type: e.target.value }))}
                  maxLength={60}
                  placeholder="e.g. camera"
                  style={inputStyle}
                />
              </label>
              <label>
                Notes (optional)
                <textarea
                  value={createForm.notes}
                  onChange={(e) => setCreateForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={3}
                  maxLength={500}
                  style={inputStyle}
                />
              </label>
              {createError ? <div role="alert" style={{ color: 'crimson' }}>{createError}</div> : null}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className={styles.ghostButton} onClick={() => setIsCreateOpen(false)}>Cancel</button>
                <button type="submit" className={styles.primaryButton} disabled={isCreating}>
                  {isCreating ? 'Creating…' : 'Create key'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Revoke confirm */}
      {revokeId ? (
        <div role="dialog" aria-modal="true" style={modalBackdrop}>
          <div style={modalCard} className={styles.panel}>
            <h3 style={{ marginTop: 0 }}>Revoke API key?</h3>
            <p>The device using this key will no longer be able to authenticate. This cannot be undone.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className={styles.ghostButton} onClick={() => setRevokeId(null)} disabled={isRevoking}>Cancel</button>
              <button type="button" className={styles.primaryButton} onClick={() => handleRevoke(revokeId)} disabled={isRevoking}>
                {isRevoking ? 'Revoking…' : 'Revoke key'}
              </button>
            </div>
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
const modalCard = { width: 'min(520px, 92vw)', padding: 24 };
const modalHeader = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 };
const inputStyle = { display: 'block', width: '100%', padding: 8, marginTop: 4, borderRadius: 6, border: '1px solid var(--border, #ccc)', background: 'transparent', color: 'inherit' };
