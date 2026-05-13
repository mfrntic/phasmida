'use client';

import Link from 'next/link';
import styles from '../portal.module.css';

export default function ApiKeysOverviewCard({ planText, activeCount, limit, atLimit }) {
  return (
    <div className={`${styles.panel} ${styles.apiKeysOverview}`}>
      <div className={styles.apiKeysOverviewStats}>
        <div className={styles.apiKeysOverviewStat}>
          <span className={styles.apiKeysOverviewLabel}>Plan</span>
          <span className={styles.apiKeysOverviewValue}>{planText}</span>
        </div>

        <div className={styles.apiKeysOverviewStat}>
          <span className={styles.apiKeysOverviewLabel}>Active keys</span>
          <span className={styles.apiKeysOverviewValue}>
            {activeCount} / {limit}
            {atLimit ? <span className={styles.apiKeysOverviewHint}>limit reached</span> : null}
          </span>
        </div>
      </div>

      <div className={styles.apiKeysOverviewAction}>
        <Link href="/smartcloud" className={styles.ghostButton}>Compare plans</Link>
      </div>
    </div>
  );
}
