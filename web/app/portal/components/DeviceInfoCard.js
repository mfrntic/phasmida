'use client';

import Link from 'next/link';
import styles from '../portal.module.css';

export default function DeviceInfoCard({ device, displayName, biosystem }) {
  if (!device) return null;

  return (
    <div className={styles.deviceInfoCard}>
      <div className={styles.deviceInfoRow}>
        <span className={styles.deviceInfoKey}>Model</span>
        <span className={styles.deviceInfoVal}>{displayName}</span>
      </div>
      <div className={styles.deviceInfoRow}>
        <span className={styles.deviceInfoKey}>MAC Address</span>
        <span className={`${styles.deviceInfoVal} ${styles.deviceInfoValMono}`}>
          {device.mac_address}
        </span>
      </div>
      <div className={styles.deviceInfoRow}>
        <span className={styles.deviceInfoKey}>Key Type</span>
        <span className={styles.deviceInfoVal}>{device.key_type}</span>
      </div>
      <div className={styles.deviceInfoRow}>
        <span className={styles.deviceInfoKey}>Status</span>
        <span className={styles.deviceInfoVal}>{device.status}</span>
      </div>
      <div className={styles.deviceInfoRow}>
        <span className={styles.deviceInfoKey}>Claimed</span>
        <span className={styles.deviceInfoVal}>
          {device.claimed_at
            ? new Date(device.claimed_at).toLocaleString('hr-HR')
            : '—'}
        </span>
      </div>
      <div className={styles.deviceInfoRow}>
        <span className={styles.deviceInfoKey}>Last Seen</span>
        <span className={styles.deviceInfoVal}>
          {device.last_seen_at
            ? new Date(device.last_seen_at).toLocaleString('hr-HR')
            : '—'}
        </span>
      </div>
      {biosystem ? (
        <div className={styles.deviceInfoRow}>
          <span className={styles.deviceInfoKey}>Biosystem</span>
          <span className={styles.deviceInfoVal}>
            <Link
              href={`/portal/biosystems/${biosystem.id}`}
              className={styles.inlineLink}
            >
              {biosystem.label || biosystem.name}
            </Link>
          </span>
        </div>
      ) : null}
    </div>
  );
}
