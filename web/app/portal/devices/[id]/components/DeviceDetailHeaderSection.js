'use client';

import Link from 'next/link';
import { FiSettings } from 'react-icons/fi';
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
          aria-expanded={showDetails}
          style={{ gap: '6px', fontSize: '13px' }}
        >
          <FiSettings size={14} aria-hidden="true" />
          <span>{showDetails ? 'Hide details' : 'Details & settings'}</span>
        </button>
      </div>
    </section>
  );
}
