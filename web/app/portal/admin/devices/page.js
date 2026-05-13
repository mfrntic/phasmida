'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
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
    async (deviceId, url, successMessage) => {
      if (!coreApiBaseUrl) return;

      setActionDeviceId(deviceId);
      setError('');
      setNotice('');

      try {
        const response = await authedFetch(`${coreApiBaseUrl}${url}`, { method: 'PATCH' });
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
      <p className={styles.subheading}>Registry pregled svih uređaja u sustavu. Device credentials prate canonical key mapping na backendu.</p>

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
    </>
  );
}
