'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FiKey } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../components/Spinner';
import ApiKeysTable from '../components/ApiKeysTable';
import PrimaryActionButton from '../components/PrimaryActionButton';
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

  const [isCreating, setIsCreating] = useState(false);

  const [revokeId, setRevokeId] = useState(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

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

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const remaining = useMemo(() => Math.max(0, (data.limit ?? 0) - (data.active_count ?? 0)), [data.limit, data.active_count]);
  const atLimit = remaining === 0;

  async function handleCreate() {
    if (!coreApiBaseUrl || !isAuthenticated) return;
    setIsCreating(true);
    setError('');
    setNotice('');
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/users/me/api-keys`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          label: 'Auto generated key',
        }),
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        if (payload?.error?.code === 'PLAN_QUOTA_EXCEEDED') {
          const d = payload.error.details || {};
          setError(`Plan limit reached (${d.current}/${d.limit} on ${planLabel(d.plan)}). Upgrade your plan to add more keys.`);
        } else {
          setError(extractErrorMessage(payload, 'Failed to create API key'));
        }
        return;
      }
      setData((current) => {
        const nextItems = payload?.key ? [payload.key, ...current.items] : current.items;
        const nextActiveCount = payload?.key?.status === 'active'
          ? Math.min((current.active_count ?? 0) + 1, current.limit ?? 0)
          : current.active_count;
        return {
          ...current,
          active_count: nextActiveCount,
          items: nextItems,
        };
      });
      setNotice('API key created and added to the table.');
    } catch {
      setError('Failed to create API key');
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

  async function handleDelete(id) {
    setIsDeleting(true);
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/users/me/api-keys/${id}`, {
        method: 'DELETE',
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        setError(extractErrorMessage(payload, 'Failed to delete API key'));
        return;
      }
      setData((current) => ({
        ...current,
        items: current.items.filter((item) => item.id !== id),
      }));
      setNotice('API key deleted.');
      setDeleteId(null);
    } catch {
      setError('Failed to delete API key');
    } finally {
      setIsDeleting(false);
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
        <PrimaryActionButton
          onClick={() => { void handleCreate(); }}
          disabled={atLimit || isCreating}
          title={atLimit ? 'Plan limit reached — upgrade or revoke an unused key' : 'Issue a new API key'}
        >
          {isCreating ? 'Creating…' : 'New API key'}
        </PrimaryActionButton>
      </header>

      <div className={`${styles.panel} ${styles.apiKeysOverview}`}>
        <div className={styles.apiKeysOverviewStats}>
          <div className={styles.apiKeysOverviewStat}>
            <span className={styles.apiKeysOverviewLabel}>Plan</span>
            <span className={styles.apiKeysOverviewValue}>{planLabel(data.plan)}</span>
          </div>

          <div className={styles.apiKeysOverviewStat}>
            <span className={styles.apiKeysOverviewLabel}>Active keys</span>
            <span className={styles.apiKeysOverviewValue}>
              {data.active_count} / {data.limit}
              {atLimit ? <span className={styles.apiKeysOverviewHint}>limit reached</span> : null}
            </span>
          </div>
        </div>

        <div className={styles.apiKeysOverviewAction}>
          <Link href="/smartcloud" className={styles.ghostButton}>Compare plans</Link>
        </div>
      </div>

      {error ? <div className={styles.message} role="alert">{error}</div> : null}

      <div className={styles.panel} style={{ padding: 0 }}>
        <ApiKeysTable
          items={data.items}
          showOwner
          resolveOwner={() => auth.user?.email || 'You'}
          emptyText="No API keys yet."
          onRevoke={(id) => setRevokeId(id)}
          onDelete={(id) => setDeleteId(id)}
          canDelete={(item) => item.status === 'revoked' && !item.bound_device_id}
        />
      </div>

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

      {/* Delete confirm */}
      {deleteId ? (
        <div role="dialog" aria-modal="true" style={modalBackdrop}>
          <div style={modalCard} className={styles.panel}>
            <h3 style={{ marginTop: 0 }}>Delete API key?</h3>
            <p>This permanently removes the revoked key. This action cannot be undone.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className={styles.ghostButton} onClick={() => setDeleteId(null)} disabled={isDeleting}>Cancel</button>
              <button type="button" className={styles.primaryButton} onClick={() => handleDelete(deleteId)} disabled={isDeleting}>
                {isDeleting ? 'Deleting…' : 'Delete key'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {notice ? <div className={styles.toastNotice} role="status" aria-live="polite">{notice}</div> : null}
    </section>
  );
}

const modalBackdrop = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
};
const modalCard = { width: 'min(520px, 92vw)', padding: 24 };
