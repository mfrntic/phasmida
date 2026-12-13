'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiAlertTriangle, FiShieldOff, FiTrash2, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../components/Spinner';
import ApiKeysTable from '../components/ApiKeysTable';
import PrimaryActionButton from '../components/PrimaryActionButton';
import ApiKeysOverviewCard from '../components/ApiKeysOverviewCard';
import styles from '../portal.module.css';
import { DEFAULT_API_KEY_LIMIT } from '../components/fairUse';

function parseJsonSafe(response) {
  return response.json().catch(() => null);
}

function extractErrorMessage(payload, fallback) {
  if (!payload) return fallback;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallback;
}

function maskKey(value) {
  if (!value) return '—';
  return value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;
}

export default function PortalApiKeysPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const isAuthenticated = auth.isAuthenticated;

  const [data, setData] = useState({ limit: DEFAULT_API_KEY_LIMIT, active_count: 0, items: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [isCreating, setIsCreating] = useState(false);

  const [revokeId, setRevokeId] = useState(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  // /portal/api-keys?device=<id>: the device card links to its own key.
  const [deviceId, setDeviceId] = useState(null);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('device');
    if (fromUrl) queueMicrotask(() => setDeviceId(fromUrl));
  }, []);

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

  const highlightId = deviceId ? (data.items.find((item) => item.bound_device_id === deviceId)?.id ?? null) : null;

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
        if (payload?.error?.code === 'API_KEY_LIMIT_REACHED') {
          const d = payload.error.details || {};
          setError(`You have ${d.current}/${d.limit} active keys. Revoke one you no longer use, or contact support if you need more.`);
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
      setNotice(payload?.key?.pairing_code
        ? `API key created. Pairing code: ${payload.key.pairing_code}`
        : 'API key created and added to the table.');
    } catch {
      setError('Failed to create API key');
    } finally {
      setIsCreating(false);
    }
  }

  async function handleGetPairingCode(id) {
    setError('');
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/users/me/api-keys/${id}/pairing-code`, {
        method: 'POST',
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        setError(extractErrorMessage(payload, 'Failed to get the pairing code'));
        return;
      }
      setData((current) => ({
        ...current,
        items: current.items.map((item) => (item.id === id ? payload : item)),
      }));
    } catch {
      setError('Failed to get the pairing code');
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
    return <Spinner />;
  }

  const confirmItem = data.items.find((item) => item.id === (revokeId || deleteId));
  const confirmKind = revokeId ? 'revoke' : 'delete';
  const isConfirmBusy = isRevoking || isDeleting;
  const closeConfirm = () => {
    if (isConfirmBusy) return;
    setRevokeId(null);
    setDeleteId(null);
  };

  return (
    <>
      <header className={styles.devicesHero}>
        <div>
          <p className={styles.dashEyebrow}>Smart Cloud · API Keys</p>
          <h2 className={styles.dashTitle}>API Keys</h2>
          <p className={styles.dashSub}>
            Each device needs its own key. Enter the key&apos;s pairing code in the device&apos;s Wi-Fi setup
            portal: the device fetches its key itself and shows up here as paired.
          </p>
        </div>
        <PrimaryActionButton
          onClick={() => { void handleCreate(); }}
          disabled={atLimit || isCreating}
          title={atLimit ? 'Limit reached — revoke an unused key first' : 'Issue a new API key'}
        >
          {isCreating ? 'Creating…' : 'New API key'}
        </PrimaryActionButton>
      </header>

      <ApiKeysOverviewCard
        activeCount={data.active_count}
        limit={data.limit}
        atLimit={atLimit}
      />

      {error ? <p className={styles.message} role="alert">{error}</p> : null}

      <div className={styles.tableWrap}>
        <ApiKeysTable
          items={data.items}
          showOwner={false}
          emptyText="No API keys yet. Create one to pair your first device."
          onRevoke={(id) => setRevokeId(id)}
          onDelete={(id) => setDeleteId(id)}
          canDelete={(item) => item.status === 'revoked' && (!item.bound_device_id || !item.bound_mac_address)}
          onGetPairingCode={(id) => { void handleGetPairingCode(id); }}
          highlightId={highlightId}
        />
      </div>

      {confirmItem ? (
        <div className={styles.deviceModalOverlay} role="presentation" onClick={closeConfirm}>
          <section
            className={styles.deviceConfirmModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="my-key-confirm-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}><FiAlertTriangle aria-hidden="true" /></span>
                <div>
                  <h3 id="my-key-confirm-title">{confirmKind === 'revoke' ? 'Revoke API key?' : 'Delete API key?'}</h3>
                  <p className={styles.deviceConfirmModalKicker}>{maskKey(confirmItem.api_key)}</p>
                </div>
              </div>
              <button
                type="button"
                className={styles.credentialsModalCloseIcon}
                onClick={closeConfirm}
                aria-label="Close dialog"
                disabled={isConfirmBusy}
              >
                <FiX aria-hidden="true" />
              </button>
            </header>
            <div className={styles.deviceConfirmModalBody}>
              <p className={styles.deviceConfirmModalText}>
                {confirmKind === 'revoke'
                  ? 'The device using this key will no longer be able to connect. This cannot be undone.'
                  : 'This permanently removes the revoked key. This action cannot be undone.'}
              </p>
              <div className={styles.deviceConfirmModalActions}>
                <button type="button" className={styles.bsSecondaryBtn} onClick={closeConfirm} disabled={isConfirmBusy}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
                  onClick={() => { void (confirmKind === 'revoke' ? handleRevoke(confirmItem.id) : handleDelete(confirmItem.id)); }}
                  disabled={isConfirmBusy}
                >
                  {confirmKind === 'revoke' ? <FiShieldOff aria-hidden="true" /> : <FiTrash2 aria-hidden="true" />}
                  {confirmKind === 'revoke'
                    ? (isRevoking ? 'Revoking…' : 'Revoke key')
                    : (isDeleting ? 'Deleting…' : 'Delete key')}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {notice ? <div className={styles.toastNotice} role="status" aria-live="polite">{notice}</div> : null}
    </>
  );
}
