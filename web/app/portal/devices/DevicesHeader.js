'use client';

import { FiPlus } from 'react-icons/fi';
import styles from '../portal.module.css';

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
      <button type="button" className={styles.primaryButton} onClick={onPairClick}>
        <FiPlus aria-hidden="true" /> Pair new device
      </button>
    </header>
  );
}
