'use client';

import { useEffect, useRef, useState } from 'react';
import { FiCreditCard, FiEdit2, FiKey, FiMoreHorizontal, FiRefreshCw, FiShield, FiTrash2, FiUserCheck, FiUserX } from 'react-icons/fi';
import styles from '../../../portal.module.css';
import { PLAN_LABELS } from '../../../components/plans';

export default function UsersTable({
  users,
  isLoading,
  actionUserId,
  currentUserId,
  onRoleToggle,
  onStatusToggle,
  onResendVerification,
  onEditUser,
  onChangePlan,
  onViewApiKeys,
  onDeleteUser,
}) {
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

  function setTriggerRef(userId, element) {
    if (!element) {
      triggerRefs.current.delete(userId);
      return;
    }
    triggerRefs.current.set(userId, element);
  }

  function toggleActionMenu(userId) {
    if (openMenuId === userId) {
      setOpenMenuId(null);
      return;
    }

    const triggerElement = triggerRefs.current.get(userId);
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
    setOpenMenuId(userId);
  }

  const menuUser = openMenuId ? users.find((user) => user.id === openMenuId) : null;
  const menuIsBusy = menuUser ? actionUserId === menuUser.id : false;
  const menuIsSelf = menuUser ? menuUser.id === currentUserId : false;

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Email</th>
            <th>Role</th>
            <th>Status</th>
            <th>Plan</th>
            <th>Verified</th>
            <th>Created</th>
            <th className={styles.tableActionsHeader}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={7}>Loading users...</td>
            </tr>
          ) : null}

          {!isLoading && users.length === 0 ? (
            <tr>
              <td colSpan={7}>No users found for selected filters.</td>
            </tr>
          ) : null}

          {!isLoading && users.map((user) => {
            return (
              <tr key={user.id}>
                <td>{user.email}</td>
                <td>{user.role}</td>
                <td>
                  <span className={`${styles.badge} ${user.status === 'active' ? styles.online : styles.offline}`}>
                    {user.status}
                  </span>
                </td>
                <td>
                  {PLAN_LABELS[user.plan] || 'Free'}
                  {Number.isInteger(user.api_keys_quota_override) ? (
                    <span style={{ opacity: 0.65 }}> · {user.api_keys_quota_override} keys (override)</span>
                  ) : null}
                </td>
                <td>{user.email_verified ? 'Yes' : 'No'}</td>
                <td>{new Date(user.created_at).toLocaleString('hr-HR')}</td>
                <td className={styles.tableActionsCell}>
                  <button
                    type="button"
                    className={styles.actionMenuTriggerPlain}
                    aria-label="Open actions menu"
                    aria-expanded={openMenuId === user.id}
                    onClick={() => toggleActionMenu(user.id)}
                    ref={(element) => setTriggerRef(user.id, element)}
                  >
                    <FiMoreHorizontal aria-hidden="true" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {menuUser ? (
        <div
          ref={menuRef}
          className={styles.actionMenuDropdownFloating}
          style={{ top: `${menuPosition.top}px`, left: `${menuPosition.left}px` }}
        >
          <button
            type="button"
            className={styles.actionMenuItem}
            disabled={menuIsBusy}
            onClick={() => {
              setOpenMenuId(null);
              onEditUser(menuUser);
            }}
          >
            <FiEdit2 className={styles.actionMenuItemIcon} aria-hidden="true" />
            Edit user
          </button>

          <button
            type="button"
            className={styles.actionMenuItem}
            disabled={menuIsBusy}
            onClick={() => {
              setOpenMenuId(null);
              onChangePlan(menuUser);
            }}
          >
            <FiCreditCard className={styles.actionMenuItemIcon} aria-hidden="true" />
            Change plan
          </button>

          <button
            type="button"
            className={styles.actionMenuItem}
            onClick={() => {
              setOpenMenuId(null);
              onViewApiKeys(menuUser);
            }}
          >
            <FiKey className={styles.actionMenuItemIcon} aria-hidden="true" />
            View API keys
          </button>

          <button
            type="button"
            className={styles.actionMenuItem}
            disabled={menuIsBusy || menuIsSelf}
            onClick={() => {
              setOpenMenuId(null);
              onRoleToggle(menuUser);
            }}
          >
            <FiShield className={styles.actionMenuItemIcon} aria-hidden="true" />
            {menuUser.role === 'admin' ? 'Set user' : 'Set admin'}
          </button>

          <button
            type="button"
            className={styles.actionMenuItem}
            disabled={menuIsBusy || menuIsSelf}
            onClick={() => {
              setOpenMenuId(null);
              onStatusToggle(menuUser);
            }}
          >
            {menuUser.status === 'active' ? (
              <FiUserX className={styles.actionMenuItemIcon} aria-hidden="true" />
            ) : (
              <FiUserCheck className={styles.actionMenuItemIcon} aria-hidden="true" />
            )}
            {menuUser.status === 'active' ? 'Deactivate' : 'Activate'}
          </button>

          <button
            type="button"
            className={styles.actionMenuItem}
            disabled={menuIsBusy || menuUser.email_verified}
            onClick={() => {
              setOpenMenuId(null);
              onResendVerification(menuUser);
            }}
          >
            <FiRefreshCw className={styles.actionMenuItemIcon} aria-hidden="true" />
            Resend verify
          </button>

          <div className={styles.actionMenuDivider} role="separator" />

          <button
            type="button"
            className={`${styles.actionMenuItem} ${styles.actionMenuItemDanger}`}
            disabled={menuIsBusy || menuIsSelf}
            onClick={() => {
              setOpenMenuId(null);
              onDeleteUser(menuUser);
            }}
          >
            <FiTrash2 className={styles.actionMenuItemIcon} aria-hidden="true" />
            Delete user
          </button>
        </div>
      ) : null}
    </div>
  );
}
