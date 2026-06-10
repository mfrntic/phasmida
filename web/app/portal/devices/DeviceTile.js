'use client';

import Link from 'next/link';
import { FiArrowRight, FiCamera, FiCpu, FiHardDrive } from 'react-icons/fi';
import portalStyles from '../portal.module.css';
import styles from './DeviceTile.module.css';

export default function DeviceTile({ device, biosystemMap, isDeviceOnline, relativeTime }) {
  const online = isDeviceOnline(device);
  const biosystem = device.biosystem_id ? biosystemMap[device.biosystem_id] : null;
  const displayName = formatDeviceType(device.device_type);
  const displayLabel = getDisplayLabel(device, displayName);
  const { Icon: DeviceIcon, theme } = getDeviceIconAndTheme(device.device_type);
  const rgbStatus = device?.capabilities?.lighting?.rgbStatus || 'unknown';

  return (
    <Link
      href={`/portal/devices/${device.id}`}
      className={`${styles.tile} ${styles[`tile${theme}`]} ${online ? '' : styles.tileOffline}`}
    >
      <header className={styles.cover}>
        <div className={styles.headFull}>
          <div className={styles.iconWrap} aria-hidden="true">
            <DeviceIcon className={styles.icon} />
          </div>
          <div className={styles.titleStack}>
            <p className={styles.label}>{displayLabel}</p>
            <p className={styles.type}>{displayName}</p>
          </div>
          <span className={`${portalStyles.statusPill} ${online ? portalStyles.statusPillOnline : portalStyles.statusPillOffline}`}>
            <span className={`${portalStyles.statusDot} ${online ? portalStyles.statusOnline : portalStyles.statusOffline}`} />
            {online ? 'Online' : 'Offline'}
          </span>
        </div>
        {device.mac_address ? (
          <div className={styles.macRow}>
            <span className={styles.mac}>{device.mac_address}</span>
          </div>
        ) : null}
      </header>

      <div className={styles.body}>
        <div className={styles.grid}>
          <div className={styles.gridItem}>
            <span className={styles.gridLabel}>Biosystem</span>
            <span className={styles.gridValue}>
              {biosystem ? biosystem.label : <span className={styles.gridValueDim}>Unclaimed</span>}
            </span>
          </div>
          <div className={styles.gridItem}>
            <span className={styles.gridLabel}>Key</span>
            <span className={styles.gridValue}>{device.key_type}</span>
          </div>
          <div className={styles.gridItem}>
            <span className={styles.gridLabel}>RGB Status</span>
            <span className={styles.gridValue}>{rgbStatus.replace(/_/g, ' ')}</span>
          </div>
        </div>
      </div>

      <footer className={styles.footer}>
        <span>Last seen {relativeTime(device.last_seen_at)}</span>
        <span className={portalStyles.tileOpen}>
          Open <FiArrowRight aria-hidden="true" />
        </span>
      </footer>
    </Link>
  );
}

function getDeviceIconAndTheme(deviceType = '') {
  const normalizedType = normalizeDeviceType(deviceType);

  if (normalizedType.includes('camera')) {
    return { Icon: FiCamera, theme: 'Camera' };
  }

  if (normalizedType.includes('atom s3') || normalizedType.includes('atom')) {
    return { Icon: FiHardDrive, theme: 'Atom' };
  }

  if (normalizedType.includes('core s3') || normalizedType.includes('core')) {
    return { Icon: FiCpu, theme: 'Core' };
  }

  return { Icon: FiHardDrive, theme: 'Default' };
}

function formatDeviceType(deviceType = '') {
  const normalizedType = normalizeDeviceType(deviceType);

  if (!normalizedType) {
    return 'Unknown device';
  }

  return normalizedType
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((segment) => {
      if (segment.toLowerCase() === 's3') {
        return 'S3';
      }

      return segment.charAt(0).toUpperCase() + segment.slice(1);
    })
    .join(' ');
}

function getDisplayLabel(device, displayName) {
  const label = String(device?.label || '').trim();

  if (!label) {
    return displayName;
  }

  const normalizedLabel = normalizeDeviceType(label);

  if (normalizedLabel === 'atom s3' || normalizedLabel === 'gad climate 01') {
    return displayName;
  }

  return label;
}

function normalizeDeviceType(value = '') {
  const raw = String(value).toLowerCase().trim();

  if (!raw) {
    return '';
  }

  if (raw === 'gad-climate-01' || raw === 'gad climate 01') {
    return 'atom s3';
  }

  return raw.replace(/[_-]+/g, ' ');
}
