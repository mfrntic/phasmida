'use client';

import { useCallback, useEffect, useState } from 'react';
import { FiAlertTriangle, FiCheck, FiCopy, FiKey, FiPlus, FiSearch, FiShieldOff, FiTrash2, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../../components/Spinner';
import ApiKeysTable from '../../components/ApiKeysTable';
import ListPagination from '../../components/ListPagination';
import UserPicker from '../../components/UserPicker';
import styles from '../../portal.module.css';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

const statusFilters = [
  { value: 'all', label: 'All status' },
  { value: 'active', label: 'Active' },
  { value: 'revoked', label: 'Revoked' },
];

const emptyIssueForm = { label: '', owner: null, device_type: '', notes: '', bypass_quota: false };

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

export default function PortalAdminApiKeysPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const isAdmin = auth.user?.role === 'admin';

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [issueForm, setIssueForm] = useState(emptyIssueForm);
  const [issueError, setIssueError] = useState('');
  const [isIssuing, setIsIssuing] = useState(false);
  const [revealed, setRevealed] = useState(null);
  const [isCopied, setIsCopied] = useState(false);

  const [confirm, setConfirm] = useState(null); // { kind: 'revoke' | 'delete', item }
  const [isConfirming, setIsConfirming] = useState(false);

  // Allow deep links such as /portal/admin/api-keys?q=user@example.com
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q');
    if (initial) {
      queueMicrotask(() => {
        setQuery(initial);
        setDebouncedQuery(initial);
      });
    }
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === debouncedQuery) return undefined;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
      setOffset(0);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, debouncedQuery]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const load = useCallback(async () => {
    if (!coreApiBaseUrl || !isAdmin) return;
    setIsLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
      if (debouncedQuery) params.set('q', debouncedQuery);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await authedFetch(`${coreApiBaseUrl}/admin/api-keys?${params.toString()}`);
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        setItems([]);
        setTotal(0);
        setError(extractErrorMessage(payload, 'Failed to load API keys'));
        return;
      }
      setItems(Array.isArray(payload?.items) ? payload.items : []);
      setTotal(Number(payload?.total || 0));
    } catch {
      setItems([]);
      setTotal(0);
      setError('Failed to load API keys');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, coreApiBaseUrl, isAdmin, offset, debouncedQuery, statusFilter]);

  useEffect(() => {
    if (!isAdmin) return;
    queueMicrotask(() => { void load(); });
  }, [isAdmin, load]);

  // Escape closes whichever dialog is open (unless a request is in flight).
  useEffect(() => {
    if (!isIssueOpen && !confirm && !revealed) return undefined;
    function handleEscape(event) {
      if (event.key !== 'Escape' || isIssuing || isConfirming) return;
      setIsIssueOpen(false);
      setConfirm(null);
      setRevealed(null);
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isIssueOpen, confirm, revealed, isIssuing, isConfirming]);

  function openIssueModal() {
    setIssueForm(emptyIssueForm);
    setIssueError('');
    setIsIssueOpen(true);
  }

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
        bypass_quota: (issueForm.owner && issueForm.bypass_quota) || undefined,
      };
      if (issueForm.owner?.id) body.owner_user_id = issueForm.owner.id;
      const res = await authedFetch(`${coreApiBaseUrl}/admin/api-keys`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        if (payload?.error?.code === 'API_KEY_LIMIT_REACHED') {
          const d = payload.error.details || {};
          setIssueError(`${issueForm.owner?.email || 'Owner'} already has ${d.current}/${d.limit} active keys. Tick "Ignore the API key limit" to issue anyway, or raise their limit on the Users page.`);
        } else {
          setIssueError(extractErrorMessage(payload, 'Failed to issue API key'));
        }
        return;
      }
      setIsIssueOpen(false);
      setIsCopied(false);
      setRevealed({ ...payload, owner_email: issueForm.owner?.email || null });
      await load();
    } catch {
      setIssueError('Failed to issue API key');
    } finally {
      setIsIssuing(false);
    }
  }

  async function copyRevealed() {
    if (!revealed?.api_key || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(revealed.api_key);
      setIsCopied(true);
    } catch {
      setIsCopied(false);
    }
  }

  async function pairingCodeRequest(url, method, failMessage, done) {
    setError('');
    try {
      const res = await authedFetch(url, { method });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        setError(extractErrorMessage(payload, failMessage));
        return;
      }
      setNotice(done(payload));
      await load();
    } catch {
      setError(failMessage);
    }
  }

  // Keys issued before pairing codes came with keys get their device record here.
  function handleGetPairingCode(id) {
    return pairingCodeRequest(
      `${coreApiBaseUrl}/admin/api-keys/${id}/pairing-code`,
      'POST',
      'Failed to get the pairing code',
      (payload) => `Pairing code: ${payload?.pairing_code || 'created'}`,
    );
  }

  function handleNewPairingCode(item) {
    if (!window.confirm(`Replace the pairing code ${item.pairing_code || ''} of "${item.label || item.id}"? The old code stops working.`)) return undefined;
    return pairingCodeRequest(
      `${coreApiBaseUrl}/admin/devices/${item.bound_device_id}/pairing-code`,
      'PATCH',
      'Failed to replace the pairing code',
      (payload) => `New pairing code: ${payload?.pairing_code || 'issued'}`,
    );
  }

  async function handleConfirm() {
    if (!confirm) return;
    const { kind, item } = confirm;
    const failMessage = kind === 'revoke' ? 'Failed to revoke API key' : 'Failed to delete API key';
    setIsConfirming(true);
    setError('');
    try {
      const res = kind === 'revoke'
        ? await authedFetch(`${coreApiBaseUrl}/admin/api-keys/${item.id}/revoke`, { method: 'POST' })
        : await authedFetch(`${coreApiBaseUrl}/admin/api-keys/${item.id}`, { method: 'DELETE' });
      const payload = await parseJsonSafe(res);
      setConfirm(null);
      if (!res.ok) {
        setError(extractErrorMessage(payload, failMessage));
        return;
      }
      setNotice(kind === 'revoke' ? 'API key revoked.' : 'API key deleted.');
      await load();
    } catch {
      setConfirm(null);
      setError(failMessage);
    } finally {
      setIsConfirming(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;
  const hasFilters = Boolean(debouncedQuery) || statusFilter !== 'all';

  if (auth.isLoading) {
    return <Spinner />;
  }

  if (!isAdmin) {
    return <p className={styles.message}>This section is available only for admin users.</p>;
  }

  return (
    <>
      <h2 className={styles.heading}>All API Keys</h2>
      <p className={styles.subheading}>Device API keys across all users.</p>

      <div className={styles.devicesToolbar}>
        <label className={styles.searchWrap}>
          <FiSearch className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search by key, label, device type or owner email"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div className={styles.filterChips} role="tablist" aria-label="Status filter">
          {statusFilters.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={statusFilter === item.value}
              className={`${styles.filterChip} ${statusFilter === item.value ? styles.filterChipActive : ''}`}
              onClick={() => { setStatusFilter(item.value); setOffset(0); }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button type="button" className={styles.bsPrimaryBtn} onClick={openIssueModal}>
          <FiPlus aria-hidden="true" />
          Issue API key
        </button>
      </div>

      {error ? <p className={styles.message} role="alert">{error}</p> : null}

      <div className={styles.tableWrap}>
        <ApiKeysTable
          items={items}
          isLoading={isLoading}
          showOwner
          emptyText={hasFilters ? 'No API keys match the current filters.' : 'No API keys yet.'}
          onRevoke={(id) => setConfirm({ kind: 'revoke', item: items.find((i) => i.id === id) })}
          onDelete={(id) => setConfirm({ kind: 'delete', item: items.find((i) => i.id === id) })}
          onGetPairingCode={(id) => { void handleGetPairingCode(id); }}
          onNewPairingCode={(item) => { void handleNewPairingCode(item); }}
        />
      </div>

      <ListPagination
        currentPage={currentPage}
        totalPages={totalPages}
        total={total}
        itemLabel="keys"
        hasPrev={hasPrev}
        hasNext={hasNext}
        isLoading={isLoading}
        onPrev={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
        onNext={() => setOffset((current) => (hasNext ? current + PAGE_SIZE : current))}
      />

      {isIssueOpen ? (
        <div className={styles.deviceModalOverlay} role="presentation" onClick={() => !isIssuing && setIsIssueOpen(false)}>
          <section
            className={styles.deviceConfirmModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="issue-key-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}><FiKey aria-hidden="true" /></span>
                <div>
                  <h3 id="issue-key-title">Issue API key</h3>
                  <p className={styles.deviceConfirmModalKicker}>The full key is shown only once</p>
                </div>
              </div>
              <button
                type="button"
                className={styles.credentialsModalCloseIcon}
                onClick={() => setIsIssueOpen(false)}
                aria-label="Close dialog"
                disabled={isIssuing}
              >
                <FiX aria-hidden="true" />
              </button>
            </header>

            <form className={styles.deviceConfirmModalBody} onSubmit={handleIssue}>
              <label className={styles.bsField}>
                <span className={styles.bsLabel}>Label</span>
                <input
                  type="text"
                  className={styles.bsInput}
                  required
                  maxLength={120}
                  autoFocus
                  value={issueForm.label}
                  onChange={(e) => setIssueForm((f) => ({ ...f, label: e.target.value }))}
                  placeholder="e.g. Terrarium 3 controller"
                />
              </label>

              <div className={styles.bsField}>
                <span className={styles.bsLabel}>Owner</span>
                <UserPicker
                  value={issueForm.owner}
                  onChange={(owner) => setIssueForm((f) => ({ ...f, owner, bypass_quota: owner ? f.bypass_quota : false }))}
                  placeholder="Search user by email…"
                />
                <span className={styles.bsHint}>Leave empty to issue a system key with no owner.</span>
              </div>

              <label className={styles.bsField}>
                <span className={styles.bsLabel}>Device type</span>
                <input
                  type="text"
                  className={styles.bsInput}
                  maxLength={60}
                  value={issueForm.device_type}
                  onChange={(e) => setIssueForm((f) => ({ ...f, device_type: e.target.value }))}
                  placeholder="Optional"
                />
                <span className={styles.bsHint}>Leave empty: the device fills it in when it first connects. Use <code>camera</code> for a camera.</span>
              </label>

              <label className={styles.bsField}>
                <span className={styles.bsLabel}>Notes</span>
                <textarea
                  className={styles.bsTextarea}
                  rows={3}
                  maxLength={500}
                  value={issueForm.notes}
                  onChange={(e) => setIssueForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Optional"
                />
              </label>

              {issueForm.owner ? (
                <label className={styles.bsCheckboxRow}>
                  <input
                    type="checkbox"
                    checked={issueForm.bypass_quota}
                    onChange={(e) => setIssueForm((f) => ({ ...f, bypass_quota: e.target.checked }))}
                  />
                  Ignore the API key limit for this user
                </label>
              ) : null}

              {issueError ? <p className={styles.bsError}>{issueError}</p> : null}

              <div className={styles.deviceConfirmModalActions}>
                <button type="button" className={styles.bsSecondaryBtn} onClick={() => setIsIssueOpen(false)} disabled={isIssuing}>
                  Cancel
                </button>
                <button type="submit" className={styles.bsPrimaryBtn} disabled={isIssuing}>
                  {isIssuing ? 'Issuing…' : 'Issue key'}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {revealed ? (
        <div className={styles.deviceModalOverlay} role="presentation">
          <section
            className={styles.deviceConfirmModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="revealed-key-title"
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}><FiCheck aria-hidden="true" /></span>
                <div>
                  <h3 id="revealed-key-title">API key issued</h3>
                  <p className={styles.deviceConfirmModalKicker}>
                    {revealed.label || 'New key'} · {revealed.owner_email || 'system key'}
                  </p>
                </div>
              </div>
            </header>

            <div className={styles.deviceConfirmModalBody}>
              <p className={styles.deviceConfirmModalText}>
                Copy the key now and configure it on the device.
              </p>
              <div className={styles.revealedKeyBox}>
                <code className={styles.revealedKeyValue}>{revealed.api_key}</code>
                <button
                  type="button"
                  className={styles.tableMacCopyButton}
                  onClick={() => { void copyRevealed(); }}
                  aria-label={isCopied ? 'Copied' : 'Copy API key'}
                >
                  {isCopied ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}
                </button>
              </div>
              <div className={styles.deviceConfirmModalActions}>
                <button type="button" className={styles.bsPrimaryBtn} onClick={() => setRevealed(null)}>
                  Done
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {confirm?.item ? (
        <div className={styles.deviceModalOverlay} role="presentation" onClick={() => !isConfirming && setConfirm(null)}>
          <section
            className={styles.deviceConfirmModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-key-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}><FiAlertTriangle aria-hidden="true" /></span>
                <div>
                  <h3 id="confirm-key-title">{confirm.kind === 'revoke' ? 'Revoke API key?' : 'Delete API key?'}</h3>
                  <p className={styles.deviceConfirmModalKicker}>{maskKey(confirm.item.api_key)}</p>
                </div>
              </div>
              <button
                type="button"
                className={styles.credentialsModalCloseIcon}
                onClick={() => setConfirm(null)}
                aria-label="Close dialog"
                disabled={isConfirming}
              >
                <FiX aria-hidden="true" />
              </button>
            </header>

            <div className={styles.deviceConfirmModalBody}>
              <p className={styles.deviceConfirmModalText}>
                {confirm.kind === 'revoke'
                  ? 'The device using this key will lose access to the cloud immediately.'
                  : 'This permanently removes the key and its audit history. This action cannot be undone.'}
              </p>
              <div className={styles.deviceConfirmModalMeta}>
                <span className={styles.deviceConfirmModalMetaLabel}>Owner</span>
                <span className={styles.deviceConfirmModalMetaValue}>{confirm.item.owner_email || 'system'}</span>
              </div>
              <div className={styles.deviceConfirmModalMeta}>
                <span className={styles.deviceConfirmModalMetaLabel}>Linked device</span>
                <span className={styles.deviceConfirmModalMetaValue}>
                  {confirm.item.bound_device_label || confirm.item.bound_device_type || (confirm.item.bound_device_id ? 'Unknown device' : 'None')}
                </span>
              </div>

              <div className={styles.deviceConfirmModalActions}>
                <button type="button" className={styles.bsSecondaryBtn} onClick={() => setConfirm(null)} disabled={isConfirming}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
                  onClick={() => { void handleConfirm(); }}
                  disabled={isConfirming}
                >
                  {confirm.kind === 'revoke' ? <FiShieldOff aria-hidden="true" /> : <FiTrash2 aria-hidden="true" />}
                  {isConfirming
                    ? (confirm.kind === 'revoke' ? 'Revoking…' : 'Deleting…')
                    : (confirm.kind === 'revoke' ? 'Revoke key' : 'Delete permanently')}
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
