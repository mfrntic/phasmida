'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FiCheck, FiCopy, FiKey, FiMoreHorizontal, FiSlash, FiTrash2 } from 'react-icons/fi';
import styles from '../../../portal.module.css';

function formatLastSeen(value) {
  if (!value) {
    return { label: '—', title: '' };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { label: '—', title: '' };
  }

  const absolute = date.toLocaleString('hr-HR');
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  // last_seen_at comes from the device's own clock, which can run a little
  // ahead of the browser's: a few minutes in the future still means "now".
  const diffMs = Date.now() - date.getTime();
  if (diffMs < -5 * minute) {
    return { label: absolute, title: absolute };
  }

  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (diffMs < minute) return { label: 'now', title: absolute };
  if (diffMs < hour) return { label: rtf.format(-Math.round(diffMs / minute), 'minute'), title: absolute };
  if (diffMs < day) return { label: rtf.format(-Math.round(diffMs / hour), 'hour'), title: absolute };
  if (diffMs < 30 * day) return { label: rtf.format(-Math.round(diffMs / day), 'day'), title: absolute };
  return { label: date.toLocaleDateString('hr-HR'), title: absolute };
}

export default function DevicesTable({
  devices,
  isLoading,
  actionDeviceId,
  onDelete,
  onUnbind,
}) {
  const [openMenuId, setOpenMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const [copiedField, setCopiedField] = useState(null);
  const menuRef = useRef(null);
  const triggerRefs = useRef(new Map());

  useEffect(() => {
    if (!openMenuId) {
      return undefined;
    }

    function handlePointerDown(event) {
      const triggerElement = triggerRefs.current.get(openMenuId);
      if (menuRef.current?.contains(event.target) || triggerElement?.contains(event.target)) {
        return;
      }
      setOpenMenuId(null);
    }

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setOpenMenuId(null);
      }
    }

    function handleViewportChange() {
      setOpenMenuId(null);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [openMenuId]);

  function setTriggerRef(deviceId, element) {
    if (!element) {
      triggerRefs.current.delete(deviceId);
      return;
    }
    triggerRefs.current.set(deviceId, element);
  }

  function toggleActionMenu(deviceId) {
    if (openMenuId === deviceId) {
      setOpenMenuId(null);
      return;
    }

    const triggerElement = triggerRefs.current.get(deviceId);
    if (!triggerElement) {
      return;
    }

    const rect = triggerElement.getBoundingClientRect();
    const menuWidth = 220;
    const viewportPadding = 8;
    const left = Math.max(
      viewportPadding,
      Math.min(window.innerWidth - menuWidth - viewportPadding, rect.right - menuWidth),
    );

    setMenuPosition({
      top: rect.bottom + 6,
      left,
    });
    setOpenMenuId(deviceId);
  }

  const menuDevice = openMenuId ? devices.find((device) => device.id === openMenuId) : null;
  const menuIsBusy = menuDevice ? actionDeviceId === menuDevice.id : false;
  const menuHasMac = menuDevice ? Boolean(menuDevice.mac_address) : false;
  const menuIsRevoked = menuDevice ? menuDevice.status === 'revoked' : false;

  async function copyCredential(value, fieldKey) {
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

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Label</th>
            <th>Type</th>
            <th>Status</th>
            <th>Owner</th>
            <th>MAC</th>
            <th>Last seen</th>
            <th className={styles.tableActionsHeader}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={7}>Loading devices...</td>
            </tr>
          ) : null}

          {!isLoading && devices.length === 0 ? (
            <tr>
              <td colSpan={7}>No devices found for selected filters.</td>
            </tr>
          ) : null}

          {!isLoading && devices.map((device) => {
            const isBusy = actionDeviceId === device.id;
            const isActive = device.status === 'active';
            const hasOwner = Boolean(device.owner_id);
            const ownerLabel = hasOwner
              ? (device.owner_email || 'Owner email unavailable')
              : 'Unclaimed';
            const lastSeen = formatLastSeen(device.last_seen_at);

            return (
              <tr key={device.id}>
                <td>{device.label || '—'}</td>
                <td>
                  {device.fw_target || device.hardware_type ? (
                    <span className={styles.tableMonoCell} title={`Reported by the device${device.device_type ? ` · stored type: ${device.device_type}` : ''}`}>
                      {device.fw_target || device.hardware_type}
                    </span>
                  ) : (
                    <span title="Not reported by the device yet">{device.device_type || '—'}</span>
                  )}
                </td>
                <td>
                  <span className={`${styles.badge} ${isActive ? styles.online : styles.offline}`}>
                    {device.status}
                  </span>
                </td>
                <td title={ownerLabel}>{ownerLabel}</td>
                <td>
                  <div className={styles.tableMacTile}>
                    <span className={`${styles.tableMonoCell} ${styles.tableMacValue}`} title={device.mac_address || '—'}>
                      {device.mac_address || '—'}
                    </span>
                    <button
                      type="button"
                      className={styles.tableMacCopyButton}
                      disabled={!device.mac_address}
                      onClick={() => copyCredential(device.mac_address, `mac-${device.id}`)}
                      aria-label={copiedField === `mac-${device.id}` ? 'Copied MAC address' : 'Copy MAC address'}
                    >
                      {copiedField === `mac-${device.id}` ? (
                        <FiCheck aria-hidden="true" />
                      ) : (
                        <FiCopy aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </td>
                <td title={lastSeen.title}>{lastSeen.label}</td>
                <td className={styles.tableActionsCell}>
                  <button
                    type="button"
                    className={styles.actionMenuTriggerPlain}
                    aria-label="Open actions menu"
                    aria-expanded={openMenuId === device.id}
                    onClick={() => toggleActionMenu(device.id)}
                    ref={(element) => setTriggerRef(device.id, element)}
                  >
                    <FiMoreHorizontal aria-hidden="true" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {menuDevice ? (
        <div
          ref={menuRef}
          className={styles.actionMenuDropdownFloating}
          style={{ top: `${menuPosition.top}px`, left: `${menuPosition.left}px` }}
        >
          <Link
            href={`/portal/admin/api-keys?q=${encodeURIComponent(menuDevice.id)}`}
            className={styles.actionMenuItem}
            onClick={() => setOpenMenuId(null)}
          >
            <FiKey className={styles.actionMenuItemIcon} aria-hidden="true" />
            Open API key
          </Link>

          <div className={styles.actionMenuDivider} role="separator" />

          <button
            type="button"
            className={`${styles.actionMenuItem} ${styles.actionMenuItemDanger}`}
            disabled={menuIsBusy || !menuHasMac}
            title="Frees the API key so it can pair with replacement hardware"
            onClick={() => {
              setOpenMenuId(null);
              onUnbind(menuDevice);
            }}
          >
            <FiSlash className={styles.actionMenuItemIcon} aria-hidden="true" />
            Unbind MAC
          </button>

          <button
            type="button"
            className={`${styles.actionMenuItem} ${styles.actionMenuItemDanger}`}
            disabled={menuIsBusy || !menuIsRevoked}
            title={menuIsRevoked ? undefined : 'Revoke its API key first'}
            onClick={() => {
              setOpenMenuId(null);
              onDelete(menuDevice);
            }}
          >
            <FiTrash2 className={styles.actionMenuItemIcon} aria-hidden="true" />
            Delete device
          </button>
        </div>
      ) : null}

    </div>
  );
}
