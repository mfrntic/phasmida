'use client';

import Link from 'next/link';
import { FiArrowRight } from 'react-icons/fi';
import styles from '../portal.module.css';

export default function DeviceTile({ device, biosystemMap, isOnline, relativeTime }) {
  const online = isOnline(device.last_seen_at);
  const biosystem = device.biosystem_id ? biosystemMap[device.biosystem_id] : null;
  const displayName = device.device_type;
  const rgbStatus = device?.capabilities?.lighting?.rgbStatus || 'unknown';

  return (
    <Link
      href={`/portal/devices/${device.id}`}
      className={`${styles.physDeviceTile} ${online ? '' : styles.physDeviceTileOffline}`}
    >
      <header className={styles.physTileCover}>
        <div>
          <p className={styles.physTileLabel}>{device.label || displayName}</p>
          {device.mac_address ? <p className={styles.physTileMac}>{device.mac_address}</p> : null}
        </div>
        <span className={`${styles.statusPill} ${online ? styles.statusPillOnline : styles.statusPillOffline}`}>
          <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
          {online ? 'Online' : 'Offline'}
        </span>
      </header>

      <div className={styles.physTileBody}>
        <div className={styles.physTileRow}>
          <span className={styles.physTileRowLabel}>Label</span>
          <span className={styles.physTileRowValue}>{device.label || '-'}</span>
        </div>
        <div className={styles.physTileRow}>
          <span className={styles.physTileRowLabel}>Model</span>
          <span className={styles.physTileRowValue}>{displayName}</span>
        </div>
        <div className={styles.physTileRow}>
          <span className={styles.physTileRowLabel}>Biosystem</span>
          <span className={styles.physTileRowValue}>
            {biosystem ? biosystem.label : <em style={{ color: 'var(--portal-text-dim)' }}>Unclaimed</em>}
          </span>
        </div>
        <div className={styles.physTileRow}>
          <span className={styles.physTileRowLabel}>Key type</span>
          <span className={styles.physTileRowValue}>{device.key_type}</span>
        </div>
        <div className={styles.physTileRow}>
          <span className={styles.physTileRowLabel}>RGB</span>
          <span className={styles.physTileRowValue}>{rgbStatus.replace(/_/g, ' ')}</span>
        </div>
      </div>

      <footer className={styles.physTileFoot}>
        <span>Last seen {relativeTime(device.last_seen_at)}</span>
        <span className={styles.tileOpen}>
          Open <FiArrowRight aria-hidden="true" />
        </span>
      </footer>
    </Link>
  );
}
