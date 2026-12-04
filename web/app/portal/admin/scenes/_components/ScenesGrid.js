'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FiMoreHorizontal, FiTrash2 } from 'react-icons/fi';
import styles from '../../../portal.module.css';

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('hr-HR');
}

function scopeBadgeClass(scope) {
  if (scope === 'global') return styles.sceneTableScopeTagGlobal;
  if (scope === 'user') return styles.sceneTableScopeTagUser;
  return styles.sceneTableTagMuted;
}

export default function ScenesTable({ scenes, isLoading, onDelete }) {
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

  function setTriggerRef(sceneId, element) {
    if (!element) {
      triggerRefs.current.delete(sceneId);
      return;
    }
    triggerRefs.current.set(sceneId, element);
  }

  function toggleActionMenu(sceneId) {
    if (openMenuId === sceneId) {
      setOpenMenuId(null);
      return;
    }

    const triggerElement = triggerRefs.current.get(sceneId);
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
    setOpenMenuId(sceneId);
  }

  const menuScene = openMenuId ? scenes.find((scene) => scene.id === openMenuId) : null;

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Scope</th>
            <th>Status</th>
            <th>Timezone</th>
            <th>Version</th>
            <th>Updated</th>
            <th className={styles.tableActionsHeader}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={7}>Loading scenes...</td>
            </tr>
          ) : null}

          {!isLoading && scenes.length === 0 ? (
            <tr>
              <td colSpan={7}>No scenes found for selected filters.</td>
            </tr>
          ) : null}

          {!isLoading && scenes.map((scene) => (
            <tr key={scene.id}>
              <td>
                <div>
                  <p className={styles.sceneSessionName}>{scene.name || 'Unnamed scene'}</p>
                  {scene.description ? (
                    <p className={styles.sceneSessionDesc}>{scene.description}</p>
                  ) : null}
                  <p className={styles.sceneSessionMeta}>{scene.id}</p>
                </div>
              </td>
              <td className={styles.sceneTableTagCell}>
                <span className={`${styles.sceneTableTag} ${scopeBadgeClass(scene.scope)}`}>
                  {scene.scope || '—'}
                </span>
              </td>
              <td>
                <span className={`${styles.badge} ${scene.status === 'active' ? styles.online : styles.offline}`}>
                  {scene.status || 'draft'}
                </span>
              </td>
              <td>{scene.timezone || 'UTC'}</td>
              <td className={styles.sceneTableTagCell}>
                <span
                  className={`${styles.sceneTableTag} ${styles.sceneTableVersionTag} ${scene.activeVersion ? '' : styles.sceneTableTagMuted}`}
                >
                  {scene.activeVersion ? `v${scene.activeVersion}` : '—'}
                </span>
              </td>
              <td>{formatDateTime(scene.updatedAt || scene.createdAt)}</td>
              <td className={styles.tableActionsCell}>
                <button
                  type="button"
                  className={styles.actionMenuTriggerPlain}
                  aria-label="Open actions menu"
                  aria-expanded={openMenuId === scene.id}
                  onClick={() => toggleActionMenu(scene.id)}
                  ref={(element) => setTriggerRef(scene.id, element)}
                >
                  <FiMoreHorizontal aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {menuScene ? (
        <div
          ref={menuRef}
          className={styles.actionMenuDropdownFloating}
          style={{ top: `${menuPosition.top}px`, left: `${menuPosition.left}px` }}
        >
          <Link
            href={`/portal/admin/scenes/${menuScene.id}`}
            className={styles.actionMenuItem}
            onClick={() => setOpenMenuId(null)}
          >
            Open scene
          </Link>

          <div className={styles.actionMenuDivider} role="separator" />

          <button
            type="button"
            className={`${styles.actionMenuItem} ${styles.actionMenuItemDanger}`}
            onClick={() => {
              setOpenMenuId(null);
              onDelete?.(menuScene);
            }}
          >
            <FiTrash2 className={styles.actionMenuItemIcon} aria-hidden="true" />
            Delete scene
          </button>
        </div>
      ) : null}
    </div>
  );
}
