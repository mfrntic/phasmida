'use client';

import Link from 'next/link';
import { FiTrash2 } from 'react-icons/fi';
import styles from '../../../portal.module.css';

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('hr-HR');
}

export default function ScenesTable({ scenes, isLoading, onDelete }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Scope</th>
            <th>Status</th>
            <th>Timezone</th>
            <th>Active version</th>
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
              <td>{scene.scope || '—'}</td>
              <td>
                <span className={`${styles.badge} ${scene.status === 'active' ? styles.online : styles.offline}`}>
                  {scene.status || 'draft'}
                </span>
              </td>
              <td>{scene.timezone || 'UTC'}</td>
              <td>{scene.activeVersion || '—'}</td>
              <td>{formatDateTime(scene.updatedAt || scene.createdAt)}</td>
              <td className={styles.tableActionsCell}>
                <div className={styles.rowActionsCompact}>
                  <Link href={`/portal/admin/scenes/${scene.id}`} className={styles.ghostButton}>
                    Open Scene
                  </Link>
                  <button
                    type="button"
                    className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
                    onClick={() => onDelete?.(scene)}
                  >
                    <FiTrash2 size={14} aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
