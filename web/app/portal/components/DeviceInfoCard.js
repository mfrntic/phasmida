'use client';

import { FiCpu, FiHash, FiKey, FiActivity, FiCheckCircle, FiClock } from 'react-icons/fi';
import styles from '../portal.module.css';

function Tile({ icon: Icon, label, children, mono = false, full = false, className = '' }) {
  return (
    <div className={`${styles.deviceInfoTile} ${full ? styles.deviceInfoTileFull : ''} ${className}`}>
      <span className={styles.deviceInfoTileIcon}><Icon aria-hidden="true" /></span>
      <div className={styles.deviceInfoTileBody}>
        <span className={styles.deviceInfoTileLabel}>{label}</span>
        <span className={`${styles.deviceInfoTileValue} ${mono ? styles.deviceInfoValMono : ''}`}>
          {children}
        </span>
      </div>
    </div>
  );
}

export default function DeviceInfoCard({ device, displayName }) {
  if (!device) return null;

  return (
    <div className={styles.deviceInfoCard}>
      <div className={styles.deviceInfoGrid}>
        <Tile icon={FiHash} label="MAC Address" mono>{device.mac_address || '—'}</Tile>
        <Tile icon={FiKey} label="Pairing Code" mono>{device.pairing_code || '—'}</Tile>
        <Tile icon={FiKey} label="Key Type">{device.key_type || '—'}</Tile>
        <Tile icon={FiCheckCircle} label="Claimed">
          {device.claimed_at ? new Date(device.claimed_at).toLocaleString('hr-HR') : '—'}
        </Tile>

        <div className={styles.deviceInfoBiosystemRow}>
          <Tile icon={FiCpu} label="Model" className={styles.deviceInfoBiosystemTile}>
            {displayName || '—'}
          </Tile>
          <Tile icon={FiActivity} label="Status">{device.status || '—'}</Tile>
          <Tile icon={FiClock} label="Last Seen" className={styles.deviceInfoLastSeenTile}>
            {device.last_seen_at ? new Date(device.last_seen_at).toLocaleString('hr-HR') : '—'}
          </Tile>
        </div>
      </div>
    </div>
  );
}
