'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiAlertTriangle, FiTrash2, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import Spinner from '../../components/Spinner';
import DevicesToolbar from './_components/DevicesToolbar';
import DevicesTable from './_components/DevicesTable';
import DevicesPagination from './_components/DevicesPagination';

const PAGE_SIZE = 20;

const statusFilters = [
  { value: 'all', label: 'All status' },
  { value: 'active', label: 'Active' },
  { value: 'revoked', label: 'Revoked' },
];

const ownershipFilters = [
  { value: 'all', label: 'All ownership' },
  { value: 'claimed', label: 'Claimed' },
  { value: 'unclaimed', label: 'Unclaimed' },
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

function matchesQuery(device, needle) {
  if (!needle) return true;
  const haystack = [
    device.label,
    device.device_type,
    device.mac_address,
    device.api_key,
    device.pairing_code,
    device.owner_email,
    device.id,
    device.owner_id,
    device.biosystem_id,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(needle);
}

export default function PortalAdminDevicesPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();

  const [devices, setDevices] = useState([]);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [ownershipFilter, setOwnershipFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [actionDeviceId, setActionDeviceId] = useState(null);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = auth.user?.role === 'admin';
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const loadDevices = useCallback(async () => {
    if (!isAdmin || !coreApiBaseUrl) return;

    setIsLoading(true);
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/admin/devices`);
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setDevices([]);
        setError(extractErrorMessage(payload, 'Failed to load devices'));
        return;
      }

      setDevices(Array.isArray(payload) ? payload : []);
    } catch {
      setDevices([]);
      setError('Failed to load devices');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, coreApiBaseUrl, isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;

    queueMicrotask(() => {
      void loadDevices();
    });
  }, [isAdmin, loadDevices]);

  const filteredDevices = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return devices.filter((device) => {
      if (statusFilter !== 'all' && device.status !== statusFilter) return false;
      if (ownershipFilter === 'claimed' && !device.owner_id) return false;
      if (ownershipFilter === 'unclaimed' && device.owner_id) return false;
      return matchesQuery(device, needle);
    });
  }, [devices, query, statusFilter, ownershipFilter]);

  const total = filteredDevices.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safeOffset = Math.min(offset, Math.max(0, (totalPages - 1) * PAGE_SIZE));
  const currentPage = Math.floor(safeOffset / PAGE_SIZE) + 1;
  const hasPrev = safeOffset > 0;
  const hasNext = safeOffset + PAGE_SIZE < total;
  const pagedDevices = filteredDevices.slice(safeOffset, safeOffset + PAGE_SIZE);

  const runDeviceAction = useCallback(
    async (deviceId, url, successMessage, method = 'PATCH') => {
      if (!coreApiBaseUrl) return;

      setActionDeviceId(deviceId);
      setError('');
      setNotice('');

      try {
        const response = await authedFetch(`${coreApiBaseUrl}${url}`, { method });
        const payload = await parseJsonSafe(response);

        if (!response.ok) {
          setError(extractErrorMessage(payload, 'Action failed'));
          return;
        }

        setNotice(typeof successMessage === 'function' ? successMessage(payload) : successMessage);
        await loadDevices();
      } catch {
        setError('Action failed');
      } finally {
        setActionDeviceId(null);
      }
    },
    [authedFetch, coreApiBaseUrl, loadDevices]
  );

  const handleRevoke = useCallback(
    (device) => runDeviceAction(device.id, `/admin/devices/${device.id}/revoke`, 'Device API key revoked'),
    [runDeviceAction]
  );

  const handleUnrevoke = useCallback(
    (device) => runDeviceAction(device.id, `/admin/devices/${device.id}/unrevoke`, 'Device restored to active status'),
    [runDeviceAction]
  );

  const requestDelete = useCallback((device) => {
    setError('');
    setNotice('');
    setDeleteCandidate(device);
  }, []);

  const closeDeleteModal = useCallback(() => {
    if (deleteCandidate && actionDeviceId === deleteCandidate.id) return;
    setDeleteCandidate(null);
  }, [actionDeviceId, deleteCandidate]);

  const handleDelete = useCallback(
    (device) => runDeviceAction(
      device.id,
      `/admin/devices/${device.id}`,
      'Device permanently deleted',
      'DELETE'
    ),
    [runDeviceAction]
  );

  const confirmDelete = useCallback(async () => {
    if (!deleteCandidate) return;
    await handleDelete(deleteCandidate);
    setDeleteCandidate((current) => (current?.id === deleteCandidate.id ? null : current));
  }, [deleteCandidate, handleDelete]);

  const handleUnbind = useCallback(
    (device) => runDeviceAction(device.id, `/admin/devices/${device.id}/unbind`, 'MAC binding cleared'),
    [runDeviceAction]
  );

  const handleUnclaim = useCallback(
    (device) => runDeviceAction(device.id, `/admin/devices/${device.id}/unclaim`, 'Device ownership reset'),
    [runDeviceAction]
  );

  const handleReissuePairingCode = useCallback(
    (device) => runDeviceAction(
      device.id,
      `/admin/devices/${device.id}/pairing-code`,
      (payload) => `New pairing code issued: ${payload?.pairing_code || 'updated'}`
    ),
    [runDeviceAction]
  );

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
      <h2 className={styles.heading}>All Devices</h2>
      <p className={styles.subheading}>Registry of all devices in the system. Device credentials follow the canonical key mapping on the backend.</p>

      <DevicesToolbar
        query={query}
        onQueryChange={(value) => handleFilterChange(setQuery, value)}
        statusFilter={statusFilter}
        statusOptions={statusFilters}
        onStatusChange={(value) => handleFilterChange(setStatusFilter, value)}
        ownershipFilter={ownershipFilter}
        ownershipOptions={ownershipFilters}
        onOwnershipChange={(value) => handleFilterChange(setOwnershipFilter, value)}
      />

      {error ? <p className={styles.message}>{error}</p> : null}
      {notice ? <p className={styles.message}>{notice}</p> : null}

      <DevicesTable
        devices={pagedDevices}
        isLoading={isLoading}
        actionDeviceId={actionDeviceId}
        onReissuePairingCode={handleReissuePairingCode}
        onRevoke={handleRevoke}
        onUnrevoke={handleUnrevoke}
        onDelete={requestDelete}
        onUnbind={handleUnbind}
        onUnclaim={handleUnclaim}
      />

      <DevicesPagination
        currentPage={currentPage}
        totalPages={totalPages}
        total={total}
        hasPrev={hasPrev}
        hasNext={hasNext}
        isLoading={isLoading}
        onPrev={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
        onNext={() => setOffset((current) => (hasNext ? current + PAGE_SIZE : current))}
      />

      {deleteCandidate ? (
        <div
          className={styles.deviceModalOverlay}
          role="presentation"
          onClick={closeDeleteModal}
        >
          <section
            className={styles.deviceConfirmModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-device-delete-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}>
                  <FiAlertTriangle aria-hidden="true" />
                </span>
                <div>
                  <h3 id="admin-device-delete-title">Delete device permanently</h3>
                  <p className={styles.deviceConfirmModalKicker}>{deleteCandidate.label || deleteCandidate.id}</p>
                </div>
              </div>
              <button
                type="button"
                className={styles.credentialsModalCloseIcon}
                onClick={closeDeleteModal}
                aria-label="Close dialog"
                disabled={actionDeviceId === deleteCandidate.id}
              >
                <FiX aria-hidden="true" />
              </button>
            </header>

            <div className={styles.deviceConfirmModalBody}>
              <p className={styles.deviceConfirmModalText}>
                This will permanently remove the device and related status/telemetry runtime records. This action cannot be undone.
              </p>
              <div className={styles.deviceConfirmModalMeta}>
                <span className={styles.deviceConfirmModalMetaLabel}>Status</span>
                <span className={styles.deviceConfirmModalMetaValue}>{deleteCandidate.status || 'unknown'}</span>
              </div>
              <div className={styles.deviceConfirmModalMeta}>
                <span className={styles.deviceConfirmModalMetaLabel}>Device ID</span>
                <span className={styles.deviceConfirmModalMetaValue}>{deleteCandidate.id}</span>
              </div>

              <div className={styles.deviceConfirmModalActions}>
                <button
                  type="button"
                  className={styles.ghostButton}
                  onClick={closeDeleteModal}
                  disabled={actionDeviceId === deleteCandidate.id}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
                  onClick={() => {
                    void confirmDelete();
                  }}
                  disabled={actionDeviceId === deleteCandidate.id}
                >
                  <FiTrash2 aria-hidden="true" />
                  {actionDeviceId === deleteCandidate.id ? 'Deleting...' : 'Delete permanently'}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
