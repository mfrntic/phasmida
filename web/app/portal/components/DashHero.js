'use client';

import styles from '../portal.module.css';

export default function DashHero({ onlineCount, totalCount, offlineCount, openAlerts }) {
  return (
    <header className={styles.dashHero}>
      <div>
        <p className={styles.dashEyebrow}>Smart Cloud · Live</p>
        <h2 className={styles.dashTitle}>Your biosystems, at a glance</h2>
        <p className={styles.dashSub}>
          Live readings from every probe. Switch biosystems to focus your view.
        </p>
      </div>
      <div className={styles.heroStats}>
        <div className={styles.heroStat}>
          <span className={styles.heroStatLabel}>Online</span>
          <span className={styles.heroStatValue}>
            {onlineCount}<span className={styles.heroStatDim}>/{totalCount}</span>
          </span>
        </div>
        <div className={styles.heroStat}>
          <span className={styles.heroStatLabel}>Offline</span>
          <span className={styles.heroStatValue}>{offlineCount}</span>
        </div>
        <div className={styles.heroStat}>
          <span className={styles.heroStatLabel}>Open alerts</span>
          <span className={styles.heroStatValue}>{openAlerts}</span>
        </div>
      </div>
    </header>
  );
}
