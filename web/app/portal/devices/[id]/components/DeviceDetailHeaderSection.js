'use client';

import Link from 'next/link';
import styles from '../../../portal.module.css';

export default function DeviceDetailHeaderSection({
  titleContent,
  biosystem,
  biosystemTitle,
  badgeClass,
  lastSeenText,
  online,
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
      <span className={`${styles.statusPill} ${online ? styles.statusPillOnline : styles.statusPillOffline}`}>
        <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
        {online ? 'Online' : 'Offline'}
      </span>
    </section>
  );
}
