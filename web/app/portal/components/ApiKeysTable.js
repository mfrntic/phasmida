'use client';

import { useEffect, useRef, useState } from 'react';
import { FiCheck, FiClock, FiCopy, FiKey, FiLink2, FiMoreHorizontal, FiRefreshCw, FiShieldOff, FiTrash2 } from 'react-icons/fi';
import styles from '../portal.module.css';
import { deviceModelLabel } from '../devices/deviceInfo';

/** Model of the key's device as the hardware reports it (stored type as fallback). */
function keyDeviceModel(item) {
  return deviceModelLabel({
    firmware: item.bound_fw_target ? { target: item.bound_fw_target } : null,
    hardware_type: item.bound_hardware_type,
    device_type: item.bound_device_type,
  });
}

function formatDate(value) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString();
  } catch {
    return String(value);
  }
}

// Where the key's device stands: the pairing code exists with the key, the
// hardware binds its MAC when it enrolls (or first connects), then it reports.
export function pairingState(item) {
  if (!item.bound_device_id) return { pending: true, label: 'No device yet', detail: null };
  if (!item.bound_mac_address) {
    return { pending: true, label: 'Waiting for the device', detail: 'Enter the pairing code in the device setup portal' };
  }
  if (!item.last_seen_at) {
    return { pending: false, label: 'Paired', detail: `${item.bound_mac_address} · not connected yet` };
  }
  return { pending: false, label: 'Paired', detail: `${item.bound_mac_address} · last seen ${formatDate(item.last_seen_at)}` };
}

export default function ApiKeysTable({
  items,
  isLoading = false,
  emptyText = 'No API keys.',
  showOwner = false,
  resolveOwner,
  onRevoke,
  onDelete,
  canDelete,
  onGetPairingCode,
  onNewPairingCode,
  highlightId = null,
}) {
  const [copiedField, setCopiedField] = useState(null);
  const highlightRef = useRef(null);

  // Opened from a device ("its API key"): bring that key's row into view.
  useEffect(() => {
    if (!highlightId || isLoading) return;
    highlightRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [highlightId, isLoading]);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const menuRef = useRef(null);
  const openMenuTriggerRef = useRef(null);

  useEffect(() => {
    if (!openMenuId) {
      return undefined;
    }

    function handlePointerDown(event) {
      const triggerElement = openMenuTriggerRef.current;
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

  function toggleActionMenu(itemId, triggerElement) {
    if (openMenuId === itemId) {
      openMenuTriggerRef.current = null;
      setOpenMenuId(null);
      return;
    }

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
    openMenuTriggerRef.current = triggerElement;
    setOpenMenuId(itemId);
  }

  async function copyApiKey(value, fieldKey) {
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

  function canDeleteItem(item) {
    if (!onDelete) return false;
    if (typeof canDelete === 'function') return Boolean(canDelete(item));
    return true;
  }

  // A new code only makes sense while the hardware has not paired yet.
  function canNewPairingCode(item) {
    return Boolean(onNewPairingCode && item.status === 'active' && item.bound_device_id && !item.bound_mac_address);
  }

  function hasAnyAction(item) {
    return Boolean((onRevoke && item.status === 'active') || canDeleteItem(item) || canNewPairingCode(item));
  }

  function renderPairingCode(item) {
    if (item.pairing_code) {
      const field = `pairing-${item.id}`;
      return (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <span className={styles.tableMonoCell}>{item.pairing_code}</span>
          <button
            type="button"
            className={styles.tableMacCopyButton}
            onClick={() => copyApiKey(item.pairing_code, field)}
            aria-label={copiedField === field ? 'Copied pairing code' : 'Copy pairing code'}
          >
            {copiedField === field ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}
          </button>
        </div>
      );
    }
    if (item.status === 'active' && onGetPairingCode) {
      return (
        <button type="button" className={styles.ghostButton} onClick={() => onGetPairingCode(item.id)}>
          <FiKey aria-hidden="true" /> Get pairing code
        </button>
      );
    }
    return <span className={styles.mobileCardDim}>—</span>;
  }

  function renderLinkedDevice(item) {
    const state = pairingState(item);
    return (
      <div style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 6 }}>
        {state.pending ? (
          <FiClock aria-hidden="true" style={{ color: 'var(--portal-text-dim)', marginTop: 3 }} />
        ) : (
          <FiLink2 aria-hidden="true" style={{ color: 'var(--portal-accent)', marginTop: 3 }} />
        )}
        <span>
          <span title={item.bound_device_id || undefined}>
            {state.pending ? state.label : `${state.label} · ${keyDeviceModel(item)}`}
          </span>
          {state.detail ? (
            <span style={{ display: 'block', fontSize: '0.85em', color: 'var(--portal-text-dim)' }}>{state.detail}</span>
          ) : null}
        </span>
      </div>
    );
  }

  const columnCount = showOwner ? 7 : 6;
  const menuItem = openMenuId ? items.find((item) => item.id === openMenuId) : null;
  const menuCanRevoke = Boolean(menuItem && menuItem.status === 'active' && onRevoke);
  const menuCanDelete = Boolean(menuItem && canDeleteItem(menuItem));
  const menuCanNewCode = Boolean(menuItem && canNewPairingCode(menuItem));

  return (
    <>
      {/* Desktop table — hidden on ≤640px */}
      <table className={`${styles.table} ${styles.deviceTableDesktop}`} style={{ width: '100%' }}>
      <thead>
        <tr>
          <th>API Key</th>
          <th>Pairing code</th>
          <th>Device</th>
          {showOwner ? <th>Owner</th> : null}
          <th>Status</th>
          <th>Created</th>
          <th style={{ textAlign: 'right' }}>Actions</th>
        </tr>
      </thead>
      <tbody>
        {isLoading ? (
          <tr>
            <td colSpan={columnCount} style={{ textAlign: 'center', padding: 24, opacity: 0.7 }}>
              Loading API keys…
            </td>
          </tr>
        ) : null}

        {!isLoading && items.length === 0 ? (
          <tr>
            <td colSpan={columnCount} style={{ textAlign: 'center', padding: 24, opacity: 0.7 }}>
              {emptyText}
            </td>
          </tr>
        ) : null}

        {!isLoading && items.map((item) => (
          <tr
            key={item.id}
            ref={item.id === highlightId ? highlightRef : undefined}
            className={item.id === highlightId ? styles.tableRowHighlight : undefined}
          >
            <td>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, maxWidth: '100%' }}>
                <span
                  className={`${styles.tableMonoCell} ${styles.tableMacValue}`}
                  style={{ display: 'inline-block', maxWidth: '100%' }}
                  title={item.api_key || '—'}
                >
                  {item.api_key || '—'}
                </span>
                <button
                  type="button"
                  className={styles.tableMacCopyButton}
                  disabled={!item.api_key}
                  onClick={() => copyApiKey(item.api_key, `api-key-${item.id}`)}
                  aria-label={copiedField === `api-key-${item.id}` ? 'Copied API key' : 'Copy API key'}
                >
                  {copiedField === `api-key-${item.id}` ? (
                    <FiCheck aria-hidden="true" />
                  ) : (
                    <FiCopy aria-hidden="true" />
                  )}
                </button>
              </div>
            </td>

            <td>{renderPairingCode(item)}</td>

            <td>{renderLinkedDevice(item)}</td>

            {showOwner ? (
              <td>
                {resolveOwner
                  ? resolveOwner(item)
                  : (item.owner_email || (item.owner_user_id ? <code>{item.owner_user_id}</code> : <em>system</em>))}
              </td>
            ) : null}

            <td>
              <span className={styles.badge} data-status={item.status}>{item.status}</span>
            </td>
            <td>{formatDate(item.created_at)}</td>
            <td className={styles.tableActionsCell}>
              <button
                type="button"
                className={styles.actionMenuTriggerPlain}
                aria-label="Open actions menu"
                aria-expanded={openMenuId === item.id}
                disabled={!hasAnyAction(item)}
                onClick={(event) => toggleActionMenu(item.id, event.currentTarget)}
              >
                <FiMoreHorizontal aria-hidden="true" />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
      </table>

      {/* Mobile card list — hidden on >640px */}
      {!isLoading && items.length > 0 ? (
        <ul className={`${styles.mobileCardList} ${styles.apiKeyMobileCards}`}>
          {items.map((item) => (
            <li key={item.id} className={`${styles.mobileCard} ${item.id === highlightId ? styles.tableRowHighlight : ''}`}>
              <div className={styles.mobileCardHeader}>
                <div className={styles.mobileCardTitle}>
                  <span className={styles.mobileCardMono} title={item.api_key || '—'}>
                    {item.api_key ? `${item.api_key.slice(0, 12)}…` : '—'}
                  </span>
                  <button
                    type="button"
                    className={styles.tableMacCopyButton}
                    disabled={!item.api_key}
                    onClick={() => copyApiKey(item.api_key, `api-key-${item.id}`)}
                    aria-label={copiedField === `api-key-${item.id}` ? 'Copied' : 'Copy API key'}
                  >
                    {copiedField === `api-key-${item.id}` ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}
                  </button>
                </div>
                <span className={styles.badge} data-status={item.status}>{item.status}</span>
              </div>
              {showOwner && (
                <div className={styles.mobileCardRow}>
                  <span className={styles.mobileCardLabel}>Owner</span>
                  <span>{resolveOwner ? resolveOwner(item) : (item.owner_email || (item.owner_user_id ? item.owner_user_id : 'system'))}</span>
                </div>
              )}
              <div className={styles.mobileCardRow}>
                <span className={styles.mobileCardLabel}>Pairing code</span>
                {renderPairingCode(item)}
              </div>
              <div className={styles.mobileCardRow}>
                <span className={styles.mobileCardLabel}>Device</span>
                {renderLinkedDevice(item)}
              </div>
              <div className={styles.mobileCardFooter}>
                <span className={styles.mobileCardDim}>{formatDate(item.created_at)}</span>
                {hasAnyAction(item) ? (
                  <button
                    type="button"
                    className={styles.actionMenuTriggerPlain}
                    aria-label="Open actions menu"
                    aria-expanded={openMenuId === item.id}
                    onClick={(event) => toggleActionMenu(item.id, event.currentTarget)}
                  >
                    <FiMoreHorizontal aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {!isLoading && items.length === 0 ? (
        <p className={`${styles.mobileCardList} ${styles.apiKeyMobileCards}`} style={{ textAlign: 'center', padding: '24px 0', opacity: 0.7 }}>
          {emptyText}
        </p>
      ) : null}

      {menuItem ? (
        <div
          ref={menuRef}
          className={styles.actionMenuDropdownFloating}
          style={{ top: `${menuPosition.top}px`, left: `${menuPosition.left}px` }}
        >
          {menuCanNewCode ? (
            <>
              <button
                type="button"
                className={styles.actionMenuItem}
                title="Replaces the pairing code, e.g. if it leaked before the device paired"
                onClick={() => {
                  setOpenMenuId(null);
                  onNewPairingCode(menuItem);
                }}
              >
                <FiRefreshCw className={styles.actionMenuItemIcon} aria-hidden="true" />
                New pairing code
              </button>
              <div className={styles.actionMenuDivider} role="separator" />
            </>
          ) : null}

          <button
            type="button"
            className={`${styles.actionMenuItem} ${styles.actionMenuItemDanger}`}
            disabled={!menuCanRevoke}
            onClick={() => {
              setOpenMenuId(null);
              if (menuCanRevoke) {
                onRevoke(menuItem.id);
              }
            }}
          >
            <FiShieldOff className={styles.actionMenuItemIcon} aria-hidden="true" />
            Revoke key
          </button>

          {menuCanDelete ? (
            <button
              type="button"
              className={`${styles.actionMenuItem} ${styles.actionMenuItemDanger}`}
              onClick={() => {
                setOpenMenuId(null);
                onDelete(menuItem.id);
              }}
            >
              <FiTrash2 className={styles.actionMenuItemIcon} aria-hidden="true" />
              Delete key
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
