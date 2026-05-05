'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import Spinner from '../../components/Spinner';
import UsersToolbar from './_components/UsersToolbar';
import UsersTable from './_components/UsersTable';
import UsersPagination from './_components/UsersPagination';

const PAGE_SIZE = 20;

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
  const authedFetch = useAuthenticatedFetch();

  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [verifyFilter, setVerifyFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [actionUserId, setActionUserId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = auth.user?.role === 'admin';
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('limit', String(PAGE_SIZE));
    params.set('offset', String(offset));

    const trimmedQuery = query.trim();
    if (trimmedQuery) params.set('q', trimmedQuery);
    if (roleFilter !== 'all') params.set('role', roleFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (verifyFilter === 'verified') params.set('email_verified', 'true');
    if (verifyFilter === 'unverified') params.set('email_verified', 'false');

    return params.toString();
  }, [offset, query, roleFilter, statusFilter, verifyFilter]);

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

  const runUserAction = useCallback(
    async (userId, url, body, successMessage) => {
      if (!coreApiBaseUrl) return;

      setActionUserId(userId);
      setError('');
      setNotice('');

      try {
        const response = await authedFetch(`${coreApiBaseUrl}${url}`, {
          method: body ? 'PATCH' : 'POST',
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const payload = await parseJsonSafe(response);

        if (!response.ok) {
          setError(extractErrorMessage(payload, 'Action failed'));
          return;
        }

        setNotice(payload?.message || successMessage);
        await loadUsers();
      } catch {
        setError('Action failed');
      } finally {
        setActionUserId(null);
      }
    },
    [authedFetch, coreApiBaseUrl, loadUsers]
  );

  const handleRoleToggle = useCallback(
    async (user) => {
      const nextRole = user.role === 'admin' ? 'user' : 'admin';
      await runUserAction(
        user.id,
        `/admin/users/${user.id}/role`,
        { role: nextRole },
        'User role updated'
      );
    },
    [runUserAction]
  );

  const handleStatusToggle = useCallback(
    async (user) => {
      const nextStatus = user.status === 'active' ? 'inactive' : 'active';
      await runUserAction(
        user.id,
        `/admin/users/${user.id}/status`,
        { status: nextStatus },
        'User status updated'
      );
    },
    [runUserAction]
  );

  const handleResendVerification = useCallback(
    async (user) => {
      await runUserAction(
        user.id,
        `/admin/users/${user.id}/resend-verification`,
        null,
        'Verification resend requested'
      );
    },
    [runUserAction]
  );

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
        onQueryChange={(value) => handleFilterChange(setQuery, value)}
        roleFilter={roleFilter}
        roleOptions={roleFilters}
        onRoleChange={(value) => handleFilterChange(setRoleFilter, value)}
        statusFilter={statusFilter}
        statusOptions={statusFilters}
        onStatusChange={(value) => handleFilterChange(setStatusFilter, value)}
        verifyFilter={verifyFilter}
        verifyOptions={verifyFilters}
        onVerifyChange={(value) => handleFilterChange(setVerifyFilter, value)}
      />

      {error ? <p className={styles.message}>{error}</p> : null}
      {notice ? <p className={styles.message}>{notice}</p> : null}

      <UsersTable
        users={users}
        isLoading={isLoading}
        actionUserId={actionUserId}
        currentUserId={auth.user?.id}
        onRoleToggle={handleRoleToggle}
        onStatusToggle={handleStatusToggle}
        onResendVerification={handleResendVerification}
      />

      <UsersPagination
        currentPage={currentPage}
        totalPages={totalPages}
        total={total}
        hasPrev={hasPrev}
        hasNext={hasNext}
        isLoading={isLoading}
        onPrev={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
        onNext={() => setOffset((current) => (hasNext ? current + PAGE_SIZE : current))}
      />
    </>
  );
}
