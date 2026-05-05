'use client';

import Link from 'next/link';
import { FiCpu, FiHash, FiKey, FiActivity, FiCheckCircle, FiClock, FiLink2 } from 'react-icons/fi';
import styles from '../portal.module.css';

function Tile({ icon: Icon, label, children, mono = false, full = false }) {
  return (
    <div className={`${styles.deviceInfoTile} ${full ? styles.deviceInfoTileFull : ''}`}>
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

export default function DeviceInfoCard({ device, displayName, biosystem }) {
  if (!device) return null;

  return (
    <div className={styles.deviceInfoCard}>
      <div className={styles.deviceInfoGrid}>
        <Tile icon={FiCpu} label="Model">{displayName || '—'}</Tile>
        <Tile icon={FiHash} label="MAC Address" mono>{device.mac_address || '—'}</Tile>
        <Tile icon={FiKey} label="Key Type">{device.key_type || '—'}</Tile>
        <Tile icon={FiActivity} label="Status">{device.status || '—'}</Tile>
        <Tile icon={FiCheckCircle} label="Claimed">
          {device.claimed_at ? new Date(device.claimed_at).toLocaleString('hr-HR') : '—'}
        </Tile>
        <Tile icon={FiClock} label="Last Seen">
          {device.last_seen_at ? new Date(device.last_seen_at).toLocaleString('hr-HR') : '—'}
        </Tile>
        {biosystem ? (
          <Tile icon={FiLink2} label="Biosystem" full>
            <Link href={`/portal/biosystems/${biosystem.id}`} className={styles.inlineLink}>
              {biosystem.label || biosystem.name}
            </Link>
          </Tile>
        ) : null}
      </div>
    </div>
  );
}
