'use client';

import { useEffect, useRef, useState } from 'react';
import { FiCheck, FiClock, FiCopy, FiLink2, FiMoreHorizontal, FiShieldOff, FiTrash2 } from 'react-icons/fi';
import styles from '../portal.module.css';

function formatDate(value) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString();
  } catch {
    return String(value);
  }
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
}) {
  const [copiedField, setCopiedField] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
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

  function setTriggerRef(itemId, element) {
    if (!element) {
      triggerRefs.current.delete(itemId);
      return;
    }
    triggerRefs.current.set(itemId, element);
  }

  function toggleActionMenu(itemId) {
    if (openMenuId === itemId) {
      setOpenMenuId(null);
      return;
    }

    const triggerElement = triggerRefs.current.get(itemId);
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

  function hasAnyAction(item) {
    return Boolean((onRevoke && item.status === 'active') || canDeleteItem(item));
  }

  const columnCount = showOwner ? 6 : 5;
  const menuItem = openMenuId ? items.find((item) => item.id === openMenuId) : null;
  const menuCanRevoke = Boolean(menuItem && menuItem.status === 'active' && onRevoke);
  const menuCanDelete = Boolean(menuItem && canDeleteItem(menuItem));

  return (
    <>
      {/* Desktop table — hidden on ≤640px */}
      <table className={`${styles.table} ${styles.deviceTableDesktop}`} style={{ width: '100%' }}>
      <thead>
        <tr>
          <th>API Key</th>
          <th>Linked Device</th>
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
          <tr key={item.id}>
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

            <td>
              {item.bound_device_id ? (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FiLink2 aria-hidden="true" style={{ color: 'var(--portal-accent)' }} />
                  <span title={item.bound_device_id}>
                    {item.bound_device_type || item.bound_device_label || 'Unknown device'}
                  </span>
                </div>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FiClock aria-hidden="true" style={{ color: 'var(--portal-text-dim)' }} />
                  Waiting for link
                </span>
              )}
            </td>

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
                onClick={() => toggleActionMenu(item.id)}
                ref={(element) => setTriggerRef(item.id, element)}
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
            <li key={item.id} className={styles.mobileCard}>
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
                <span className={styles.mobileCardLabel}>Linked device</span>
                {item.bound_device_id ? (
                  <span>{item.bound_device_type || item.bound_device_label || 'Unknown device'}</span>
                ) : (
                  <span className={styles.mobileCardDim}>Waiting for link</span>
                )}
              </div>
              <div className={styles.mobileCardFooter}>
                <span className={styles.mobileCardDim}>{formatDate(item.created_at)}</span>
                {hasAnyAction(item) ? (
                  <button
                    type="button"
                    className={styles.actionMenuTriggerPlain}
                    aria-label="Open actions menu"
                    aria-expanded={openMenuId === item.id}
                    onClick={() => toggleActionMenu(item.id)}
                    ref={(element) => setTriggerRef(item.id, element)}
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
