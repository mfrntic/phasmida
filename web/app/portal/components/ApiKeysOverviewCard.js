'use client';

import Link from 'next/link';
import styles from '../portal.module.css';

export default function ApiKeysOverviewCard({ activeCount, limit, atLimit }) {
  return (
    <div className={`${styles.panel} ${styles.apiKeysOverview}`}>
      <div className={styles.apiKeysOverviewStats}>
        <div className={styles.apiKeysOverviewStat}>
          <span className={styles.apiKeysOverviewLabel}>Smart Cloud</span>
          <span className={styles.apiKeysOverviewValue}>Free</span>
        </div>

        <div className={styles.apiKeysOverviewStat}>
          <span className={styles.apiKeysOverviewLabel}>Active keys</span>
          <span className={styles.apiKeysOverviewValue}>
            {activeCount} / {limit}
            {atLimit ? <span className={styles.apiKeysOverviewHint}>limit reached</span> : null}
          </span>
        </div>
      </div>

      <p className={styles.apiKeysOverviewNote}>
        Phasmida Smart Cloud is free. The key limit is only a fair-use guard;{' '}
        <Link href="/contact">contact us</Link> if you need more.
      </p>
    </div>
  );
}
