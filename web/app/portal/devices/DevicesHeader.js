'use client';

import styles from '../portal.module.css';
import PrimaryActionButton from '../components/PrimaryActionButton';

export default function DevicesHeader({ totalCount, onlineCount, onPairClick }) {
  return (
    <header className={styles.devicesHero}>
      <div>
        <p className={styles.dashEyebrow}>Smart Cloud · Devices</p>
        <h2 className={styles.dashTitle}>My Devices</h2>
        <p className={styles.dashSub}>
          {totalCount} devices · {onlineCount} online. Physical sensor units assigned to your biosystems.
        </p>
      </div>
      <PrimaryActionButton onClick={onPairClick}>Pair new device</PrimaryActionButton>
    </header>
  );
}
