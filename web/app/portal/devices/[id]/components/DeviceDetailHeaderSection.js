'use client';

import Link from 'next/link';
import { FiMoreHorizontal } from 'react-icons/fi';
import styles from '../../../portal.module.css';

export default function DeviceDetailHeaderSection({
  titleContent,
  biosystem,
  biosystemTitle,
  badgeClass,
  lastSeenText,
  online,
  showDetails,
  onToggleDetails,
}) {
  return (
    <section className={styles.activeHeader}>
      <div className={styles.deviceHeaderMain}>
        {titleContent}
        <div className={styles.deviceHeaderMetaRow}>
          {biosystem ? (
            <Link href={`/portal/biosystems/${biosystem.id}`}>
              <span className={badgeClass}>{biosystemTitle}</span>
            </Link>
          ) : null}
          <span className={styles.activeSub}>Last seen {lastSeenText}</span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span className={`${styles.statusPill} ${online ? styles.statusPillOnline : styles.statusPillOffline}`}>
          <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
          {online ? 'Online' : 'Offline'}
        </span>
        <button
          className={`${styles.detailsToggle}${showDetails ? ` ${styles.detailsToggleActive}` : ''}`}
          onClick={onToggleDetails}
          aria-label="Toggle device details"
          aria-expanded={showDetails}
        >
          <FiMoreHorizontal size={14} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
