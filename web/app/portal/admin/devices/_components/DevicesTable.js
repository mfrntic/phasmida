'use client';

import { useEffect, useRef, useState } from 'react';
import { FiCheck, FiCopy, FiKey, FiMoreHorizontal, FiRefreshCw, FiShieldOff, FiSlash, FiTrash2, FiUserX, FiX } from 'react-icons/fi';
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
  const diffMs = Date.now() - date.getTime();

  if (diffMs < 0) {
    return { label: absolute, title: absolute };
  }

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const rtf = new Intl.RelativeTimeFormat('hr-HR', { numeric: 'auto' });

  if (diffMs < minute) {
    return { label: 'now', title: absolute };
  }

  if (diffMs < hour) {
    return {
      label: rtf.format(-Math.round(diffMs / minute), 'minute'),
      title: absolute,
    };
  }

  if (diffMs < day) {
    return {
      label: rtf.format(-Math.round(diffMs / hour), 'hour'),
      title: absolute,
    };
  }

  return { label: absolute, title: absolute };
}

function resolveApiKeyPresentation(device) {
  if (device?.api_key) {
    return {
      value: device.api_key,
      hint: null,
      copyable: true,
    };
  }

  if (device?.status === 'revoked') {
    return {
      value: 'Unavailable',
      hint: 'API key is revoked for this device.',
      copyable: false,
    };
  }

  return {
    value: 'Unavailable',
    hint: 'API key was not returned in this response. Device linkage is handled by backend canonical key mapping.',
    copyable: false,
  };
}

export default function DevicesTable({
  devices,
  isLoading,
  actionDeviceId,
  onReissuePairingCode,
  onRevoke,
  onUnrevoke,
  onDelete,
  onUnbind,
  onUnclaim,
}) {
  const [openMenuId, setOpenMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const [credentialsDevice, setCredentialsDevice] = useState(null);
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

  useEffect(() => {
    if (!credentialsDevice) {
      return undefined;
    }

    function handleEscape(event) {
      if (event.key === 'Escape') {
        closeCredentialsModal();
      }
    }

    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [credentialsDevice]);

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
  const menuIsActive = menuDevice ? menuDevice.status === 'active' : false;
  const menuIsRevoked = menuDevice ? menuDevice.status === 'revoked' : false;
  const menuHasOwner = menuDevice ? Boolean(menuDevice.owner_id) : false;

  function openCredentialsModal(device) {
    setOpenMenuId(null);
    setCopiedField(null);
    setCredentialsDevice(device);
  }

  function closeCredentialsModal() {
    setCredentialsDevice(null);
    setCopiedField(null);
  }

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

  const apiKeyPresentation = credentialsDevice ? resolveApiKeyPresentation(credentialsDevice) : null;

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
                <td>{device.device_type}</td>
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
          <button
            type="button"
            className={styles.actionMenuItem}
            onClick={() => openCredentialsModal(menuDevice)}
          >
            <FiKey className={styles.actionMenuItemIcon} aria-hidden="true" />
            Show credentials
          </button>

          <button
            type="button"
            className={styles.actionMenuItem}
            disabled={menuIsBusy}
            onClick={() => {
              setOpenMenuId(null);
              onReissuePairingCode(menuDevice);
            }}
          >
            <FiRefreshCw className={styles.actionMenuItemIcon} aria-hidden="true" />
            Reissue pairing code
          </button>

          <div className={styles.actionMenuDivider} role="separator" />

          <button
            type="button"
            className={`${styles.actionMenuItem} ${styles.actionMenuItemDanger}`}
            disabled={menuIsBusy || !menuHasOwner}
            onClick={() => {
              setOpenMenuId(null);
              onUnclaim(menuDevice);
            }}
          >
            <FiUserX className={styles.actionMenuItemIcon} aria-hidden="true" />
            Force unclaim
          </button>

          <button
            type="button"
            className={`${styles.actionMenuItem} ${styles.actionMenuItemDanger}`}
            disabled={menuIsBusy || !menuHasMac}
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
            disabled={menuIsBusy || !menuIsActive}
            onClick={() => {
              setOpenMenuId(null);
              onRevoke(menuDevice);
            }}
          >
            <FiShieldOff className={styles.actionMenuItemIcon} aria-hidden="true" />
            Revoke device
          </button>

          <button
            type="button"
            className={styles.actionMenuItem}
            disabled={menuIsBusy || !menuIsRevoked}
            onClick={() => {
              setOpenMenuId(null);
              onUnrevoke(menuDevice);
            }}
          >
            <FiRefreshCw className={styles.actionMenuItemIcon} aria-hidden="true" />
            Unrevoke device
          </button>

          <button
            type="button"
            className={`${styles.actionMenuItem} ${styles.actionMenuItemDanger}`}
            disabled={menuIsBusy || !menuIsRevoked}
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

      {credentialsDevice ? (
        <div
          className={styles.deviceModalOverlay}
          role="presentation"
          onClick={closeCredentialsModal}
        >
          <section
            className={styles.deviceConfirmModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="credentials-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}>
                  <FiKey aria-hidden="true" />
                </span>
                <div>
                  <h3 id="credentials-modal-title">Device credentials</h3>
                  <p className={styles.deviceConfirmModalKicker}>{credentialsDevice.label || credentialsDevice.id}</p>
                </div>
              </div>
              <button
                type="button"
                className={styles.credentialsModalCloseIcon}
                onClick={closeCredentialsModal}
                aria-label="Close dialog"
              >
                <FiX aria-hidden="true" />
              </button>
            </header>

            <div className={styles.deviceConfirmModalBody}>
              <div className={styles.credentialsRow}>
                <div className={styles.deviceConfirmModalMeta}>
                  <div className={styles.credentialsMetaHead}>
                    <span className={styles.deviceConfirmModalMetaLabel}>Pairing code</span>
                    <button
                      type="button"
                      className={styles.credentialsInlineCopy}
                      disabled={!credentialsDevice.pairing_code}
                      onClick={() => copyCredential(credentialsDevice.pairing_code, 'pairing')}
                      aria-label={copiedField === 'pairing' ? 'Copied pairing code' : 'Copy pairing code'}
                    >
                      {copiedField === 'pairing' ? (
                        <FiCheck aria-hidden="true" />
                      ) : (
                        <FiCopy aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <span className={styles.deviceConfirmModalMetaValue}>{credentialsDevice.pairing_code || '—'}</span>
                </div>
              </div>

              <div className={styles.credentialsRow}>
                <div className={styles.deviceConfirmModalMeta}>
                  <div className={styles.credentialsMetaHead}>
                    <span className={styles.deviceConfirmModalMetaLabel}>API key</span>
                    <button
                      type="button"
                      className={styles.credentialsInlineCopy}
                      disabled={!apiKeyPresentation?.copyable}
                      onClick={() => copyCredential(apiKeyPresentation?.value, 'api')}
                      aria-label={copiedField === 'api' ? 'Copied API key' : 'Copy API key'}
                    >
                      {copiedField === 'api' ? (
                        <FiCheck aria-hidden="true" />
                      ) : (
                        <FiCopy aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <span className={`${styles.deviceConfirmModalMetaValue} ${styles.credentialsValueWrap}`} title={apiKeyPresentation?.value || 'Unavailable'}>
                    {apiKeyPresentation?.value || 'Unavailable'}
                  </span>
                  {apiKeyPresentation?.hint ? (
                    <span className={styles.credentialsValueHint}>{apiKeyPresentation.hint}</span>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
