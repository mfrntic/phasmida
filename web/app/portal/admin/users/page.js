'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FiAlertTriangle, FiPlus, FiTrash2, FiUser, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import Spinner from '../../components/Spinner';
import UsersToolbar from './_components/UsersToolbar';
import UsersTable from './_components/UsersTable';
import ListPagination from '../../components/ListPagination';
import ApiKeyLimitModal from './_components/ApiKeyLimitModal';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

const roleFilters = [
  { value: 'all', label: 'All roles' },
  { value: 'admin', label: 'Admins' },
  { value: 'user', label: 'Users' },
];

const statusFilters = [
  { value: 'all', label: 'All status' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const verifyFilters = [
  { value: 'all', label: 'Any verification' },
  { value: 'verified', label: 'Verified' },
  { value: 'unverified', label: 'Unverified' },
];

const emptyUserForm = {
  email: '',
  password: '',
  role: 'user',
  status: 'active',
  email_verified: false,
};

function extractErrorMessage(payload, fallbackMessage) {
  if (!payload) return fallbackMessage;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallbackMessage;
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export default function PortalAdminUsersPage() {
  const auth = useAuth();
  const router = useRouter();
  const authedFetch = useAuthenticatedFetch();

  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [verifyFilter, setVerifyFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [actionUserId, setActionUserId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [upsertMode, setUpsertMode] = useState(null);
  const [upsertUser, setUpsertUser] = useState(null);
  const [userForm, setUserForm] = useState(emptyUserForm);
  const [formError, setFormError] = useState('');
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);
  const [deleteUser, setDeleteUser] = useState(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [limitUser, setLimitUser] = useState(null);
  const [limitError, setLimitError] = useState('');
  const [isSavingLimit, setIsSavingLimit] = useState(false);

  const isAdmin = auth.user?.role === 'admin';
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('limit', String(PAGE_SIZE));
    params.set('offset', String(offset));

    if (debouncedQuery) params.set('q', debouncedQuery);
    if (roleFilter !== 'all') params.set('role', roleFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (verifyFilter === 'verified') params.set('email_verified', 'true');
    if (verifyFilter === 'unverified') params.set('email_verified', 'false');

    return params.toString();
  }, [offset, debouncedQuery, roleFilter, statusFilter, verifyFilter]);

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

  const loadUsers = useCallback(async () => {
    if (!isAdmin || !coreApiBaseUrl) return;

    setIsLoading(true);
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/admin/users?${queryString}`);
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setUsers([]);
        setTotal(0);
        setError(extractErrorMessage(payload, 'Failed to load users'));
        return;
      }

      setUsers(Array.isArray(payload?.data) ? payload.data : []);
      setTotal(Number(payload?.total || 0));
    } catch {
      setUsers([]);
      setTotal(0);
      setError('Failed to load users');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, coreApiBaseUrl, isAdmin, queryString]);

  useEffect(() => {
    if (!isAdmin) return;

    queueMicrotask(() => {
      void loadUsers();
    });
  }, [isAdmin, loadUsers]);

  useEffect(() => {
    if (!upsertMode && !deleteUser) {
      return undefined;
    }

    function handleEscape(event) {
      if (event.key !== 'Escape') {
        return;
      }

      if (isSubmittingForm || isDeletingUser) {
        return;
      }

      setUpsertMode(null);
      setUpsertUser(null);
      setUserForm(emptyUserForm);
      setFormError('');
      setDeleteUser(null);
    }

    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [deleteUser, isDeletingUser, isSubmittingForm, upsertMode]);

  const runUserAction = useCallback(
    async ({ userId, method = 'POST', url, body, successMessage, fallbackError = 'Action failed' }) => {
      if (!coreApiBaseUrl) return;

      setActionUserId(userId);
      setError('');
      setNotice('');

      try {
        const response = await authedFetch(`${coreApiBaseUrl}${url}`, {
          method,
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const payload = await parseJsonSafe(response);

        if (!response.ok) {
          return {
            ok: false,
            payload,
            message: extractErrorMessage(payload, fallbackError),
          };
        }

        setNotice(payload?.message || successMessage);
        await loadUsers();
        return { ok: true, payload };
      } catch {
        return { ok: false, payload: null, message: fallbackError };
      } finally {
        setActionUserId(null);
      }
    },
    [authedFetch, coreApiBaseUrl, loadUsers]
  );

  const handleRoleToggle = useCallback(
    async (user) => {
      const nextRole = user.role === 'admin' ? 'user' : 'admin';
      const result = await runUserAction({
        userId: user.id,
        method: 'PATCH',
        url: `/admin/users/${user.id}/role`,
        body: { role: nextRole },
        successMessage: 'User role updated',
      });

      if (!result?.ok) {
        setError(result?.message || 'Action failed');
      }
    },
    [runUserAction]
  );

  const handleStatusToggle = useCallback(
    async (user) => {
      const nextStatus = user.status === 'active' ? 'inactive' : 'active';
      const result = await runUserAction({
        userId: user.id,
        method: 'PATCH',
        url: `/admin/users/${user.id}/status`,
        body: { status: nextStatus },
        successMessage: 'User status updated',
      });

      if (!result?.ok) {
        setError(result?.message || 'Action failed');
      }
    },
    [runUserAction]
  );

  const handleResendVerification = useCallback(
    async (user) => {
      const result = await runUserAction({
        userId: user.id,
        method: 'POST',
        url: `/admin/users/${user.id}/resend-verification`,
        successMessage: 'Verification resend requested',
      });

      if (!result?.ok) {
        setError(result?.message || 'Action failed');
      }
    },
    [runUserAction]
  );

  function openCreateModal() {
    setFormError('');
    setUpsertUser(null);
    setUserForm(emptyUserForm);
    setUpsertMode('create');
  }

  function openEditModal(user) {
    setFormError('');
    setUpsertUser(user);
    setUserForm({
      email: user.email || '',
      password: '',
      role: user.role || 'user',
      status: user.status || 'active',
      email_verified: Boolean(user.email_verified),
    });
    setUpsertMode('edit');
  }

  function closeUpsertModal() {
    if (isSubmittingForm) {
      return;
    }

    setUpsertMode(null);
    setUpsertUser(null);
    setUserForm(emptyUserForm);
    setFormError('');
  }

  function openDeleteModal(user) {
    setFormError('');
    setDeleteUser(user);
  }

  function closeDeleteModal() {
    if (isDeletingUser) {
      return;
    }

    setDeleteUser(null);
  }

  function updateFormValue(field, value) {
    setUserForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmitUpsert(event) {
    event.preventDefault();
    if (!coreApiBaseUrl || !upsertMode) {
      return;
    }

    const email = userForm.email.trim().toLowerCase();
    if (!email) {
      setFormError('Email is required');
      return;
    }

    if (upsertMode === 'create' && userForm.password.length < 8) {
      setFormError('Password must have at least 8 characters');
      return;
    }

    setIsSubmittingForm(true);
    setFormError('');
    setError('');
    setNotice('');

    try {
      if (upsertMode === 'create') {
        const response = await authedFetch(`${coreApiBaseUrl}/admin/users`, {
          method: 'POST',
          body: JSON.stringify({
            email,
            password: userForm.password,
            role: userForm.role,
            status: userForm.status,
            email_verified: userForm.email_verified,
          }),
        });
        const payload = await parseJsonSafe(response);

        if (!response.ok) {
          setFormError(extractErrorMessage(payload, 'Failed to create user'));
          return;
        }

        setNotice('User created');
      } else if (upsertUser) {
        const response = await authedFetch(`${coreApiBaseUrl}/admin/users/${upsertUser.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            email,
            role: userForm.role,
            status: userForm.status,
            email_verified: userForm.email_verified,
          }),
        });
        const payload = await parseJsonSafe(response);

        if (!response.ok) {
          setFormError(extractErrorMessage(payload, 'Failed to update user'));
          return;
        }

        setNotice('User updated');
      }

      await loadUsers();
      closeUpsertModal();
    } catch {
      setFormError(upsertMode === 'create' ? 'Failed to create user' : 'Failed to update user');
    } finally {
      setIsSubmittingForm(false);
    }
  }

  async function handleDeleteUser() {
    if (!coreApiBaseUrl || !deleteUser) {
      return;
    }

    setIsDeletingUser(true);
    setFormError('');
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/admin/users/${deleteUser.id}`, {
        method: 'DELETE',
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setFormError(extractErrorMessage(payload, 'Failed to delete user'));
        return;
      }

      setNotice('User deleted');
      await loadUsers();
      closeDeleteModal();
    } catch {
      setFormError('Failed to delete user');
    } finally {
      setIsDeletingUser(false);
    }
  }

  const closeLimitModal = useCallback(() => {
    setLimitUser(null);
    setLimitError('');
  }, []);

  async function handleSaveLimit(body) {
    if (!coreApiBaseUrl || !limitUser) return;
    setIsSavingLimit(true);
    setLimitError('');
    setError('');
    setNotice('');
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/admin/users/${limitUser.id}/limits`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      const payload = await parseJsonSafe(response);
      if (!response.ok) {
        setLimitError(extractErrorMessage(payload, 'Failed to update limit'));
        return;
      }
      setNotice(body.api_keys_quota_override == null
        ? `${limitUser.email} is back on the default API key limit (${payload?.api_keys_limit}).`
        : `${limitUser.email} can now have ${payload?.api_keys_limit} active API keys.`);
      closeLimitModal();
      await loadUsers();
    } catch {
      setLimitError('Failed to update limit');
    } finally {
      setIsSavingLimit(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;

  function handleFilterChange(setter, nextValue) {
    setter(nextValue);
    setOffset(0);
  }

  if (auth.isLoading) {
    return <Spinner />;
  }

  if (!isAdmin) {
    return <p className={styles.message}>This section is available only for admin users.</p>;
  }

  return (
    <>
      <h2 className={styles.heading}>All Users</h2>
      <p className={styles.subheading}>Real-time management of user accounts and access.</p>

      <UsersToolbar
        query={query}
        onQueryChange={setQuery}
        roleFilter={roleFilter}
        roleOptions={roleFilters}
        onRoleChange={(value) => handleFilterChange(setRoleFilter, value)}
        statusFilter={statusFilter}
        statusOptions={statusFilters}
        onStatusChange={(value) => handleFilterChange(setStatusFilter, value)}
        verifyFilter={verifyFilter}
        verifyOptions={verifyFilters}
        onVerifyChange={(value) => handleFilterChange(setVerifyFilter, value)}
        onCreateUser={openCreateModal}
      />

      {error ? <p className={styles.message} role="alert">{error}</p> : null}

      <UsersTable
        users={users}
        isLoading={isLoading}
        actionUserId={actionUserId}
        currentUserId={auth.user?.id}
        onRoleToggle={handleRoleToggle}
        onStatusToggle={handleStatusToggle}
        onResendVerification={handleResendVerification}
        onEditUser={openEditModal}
        onChangeLimit={(user) => { setLimitError(''); setLimitUser(user); }}
        onViewApiKeys={(user) => router.push(`/portal/admin/api-keys?q=${encodeURIComponent(user.email)}`)}
        onDeleteUser={openDeleteModal}
      />

      {upsertMode ? (
        <div
          className={styles.deviceModalOverlay}
          role="presentation"
          onClick={closeUpsertModal}
        >
          <section
            className={styles.deviceConfirmModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}>
                  {upsertMode === 'create' ? <FiPlus aria-hidden="true" /> : <FiUser aria-hidden="true" />}
                </span>
                <div>
                  <h3 id="user-modal-title">{upsertMode === 'create' ? 'Add user' : 'Edit user'}</h3>
                  <p className={styles.deviceConfirmModalKicker}>
                    {upsertMode === 'create' ? 'Create a new account' : (upsertUser?.email || 'Account details')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={styles.credentialsModalCloseIcon}
                onClick={closeUpsertModal}
                aria-label="Close dialog"
                disabled={isSubmittingForm}
              >
                <FiX aria-hidden="true" />
              </button>
            </header>

            <form className={styles.deviceConfirmModalBody} onSubmit={handleSubmitUpsert}>
              <label className={styles.bsField}>
                <span className={styles.bsLabel}>Email</span>
                <input
                  type="email"
                  className={styles.bsInput}
                  value={userForm.email}
                  onChange={(event) => updateFormValue('email', event.target.value)}
                  required
                  autoFocus
                />
              </label>

              {upsertMode === 'create' ? (
                <label className={styles.bsField}>
                  <span className={styles.bsLabel}>Password</span>
                  <input
                    type="password"
                    className={styles.bsInput}
                    value={userForm.password}
                    onChange={(event) => updateFormValue('password', event.target.value)}
                    minLength={8}
                    required
                  />
                </label>
              ) : null}

              <label className={styles.bsField}>
                <span className={styles.bsLabel}>Role</span>
                <select
                  className={styles.bsSelect}
                  value={userForm.role}
                  onChange={(event) => updateFormValue('role', event.target.value)}
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </label>

              <label className={styles.bsField}>
                <span className={styles.bsLabel}>Status</span>
                <select
                  className={styles.bsSelect}
                  value={userForm.status}
                  onChange={(event) => updateFormValue('status', event.target.value)}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>

              <label className={styles.bsField}>
                <span className={styles.bsLabel}>Email verification</span>
                <select
                  className={styles.bsSelect}
                  value={userForm.email_verified ? 'verified' : 'unverified'}
                  onChange={(event) => updateFormValue('email_verified', event.target.value === 'verified')}
                >
                  <option value="verified">Verified</option>
                  <option value="unverified">Unverified</option>
                </select>
              </label>

              {formError ? <p className={styles.bsError}>{formError}</p> : null}

              <div className={styles.deviceConfirmModalActions}>
                <button
                  type="button"
                  className={styles.bsSecondaryBtn}
                  onClick={closeUpsertModal}
                  disabled={isSubmittingForm}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.bsPrimaryBtn}
                  disabled={isSubmittingForm}
                >
                  {isSubmittingForm ? 'Saving...' : (upsertMode === 'create' ? 'Create user' : 'Save changes')}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {limitUser ? (
        <ApiKeyLimitModal
          key={limitUser.id}
          user={limitUser}
          isSaving={isSavingLimit}
          error={limitError}
          onClose={() => { if (!isSavingLimit) closeLimitModal(); }}
          onSubmit={handleSaveLimit}
        />
      ) : null}

      {deleteUser ? (
        <div
          className={styles.deviceModalOverlay}
          role="presentation"
          onClick={closeDeleteModal}
        >
          <section
            className={styles.deviceConfirmModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-user-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}>
                  <FiAlertTriangle aria-hidden="true" />
                </span>
                <div>
                  <h3 id="delete-user-title">Delete user account?</h3>
                  <p className={styles.deviceConfirmModalKicker}>{deleteUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                className={styles.credentialsModalCloseIcon}
                onClick={closeDeleteModal}
                aria-label="Close dialog"
                disabled={isDeletingUser}
              >
                <FiX aria-hidden="true" />
              </button>
            </header>

            <div className={styles.deviceConfirmModalBody}>
              <p className={styles.deviceConfirmModalText}>
                This action permanently removes the account and cannot be undone.
              </p>

              {formError ? <p className={styles.bsError}>{formError}</p> : null}

              <div className={styles.deviceConfirmModalActions}>
                <button
                  type="button"
                  className={styles.bsSecondaryBtn}
                  onClick={closeDeleteModal}
                  disabled={isDeletingUser}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
                  onClick={handleDeleteUser}
                  disabled={isDeletingUser}
                >
                  <FiTrash2 aria-hidden="true" />
                  {isDeletingUser ? 'Deleting...' : 'Delete user'}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      <ListPagination
        itemLabel="users"
        currentPage={currentPage}
        totalPages={totalPages}
        total={total}
        hasPrev={hasPrev}
        hasNext={hasNext}
        isLoading={isLoading}
        onPrev={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
        onNext={() => setOffset((current) => (hasNext ? current + PAGE_SIZE : current))}
      />

      {notice ? <div className={styles.toastNotice} role="status" aria-live="polite">{notice}</div> : null}
    </>
  );
}
