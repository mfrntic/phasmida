'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FiArrowRight, FiCamera, FiCpu, FiHardDrive } from 'react-icons/fi';
import portalStyles from '../portal.module.css';
import styles from './DeviceTile.module.css';
import { deviceKind, deviceModelLabel, firmwareLabel, isAwaitingPairing, maskedApiKey, outputsLabel } from './deviceInfo';

export default function DeviceTile({ device, biosystemMap, isDeviceOnline, relativeTime }) {
  const router = useRouter();
  const keyHref = `/portal/api-keys?device=${encodeURIComponent(device.id)}`;
  // The whole tile is a link to the device, so the key opens through the router
  // instead of a nested <a>.
  const openKey = (event) => {
    event.preventDefault();
    event.stopPropagation();
    router.push(keyHref);
  };
  const online = isDeviceOnline(device);
  const awaiting = isAwaitingPairing(device);
  const biosystem = device.biosystem_id ? biosystemMap[device.biosystem_id] : null;
  const displayName = deviceModelLabel(device);
  const displayLabel = getDisplayLabel(device, displayName);
  const { Icon: DeviceIcon, theme } = getDeviceIconAndTheme(deviceKind(device));

  return (
    <Link
      href={`/portal/devices/${device.id}`}
      className={`${styles.tile} ${styles[`tile${theme}`]} ${online || awaiting ? '' : styles.tileOffline}`}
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
          {awaiting ? (
            <span className={`${portalStyles.statusPill} ${styles.pillWaiting}`}>Not paired</span>
          ) : (
            <span className={`${portalStyles.statusPill} ${online ? portalStyles.statusPillOnline : portalStyles.statusPillOffline}`}>
              <span className={`${portalStyles.statusDot} ${online ? portalStyles.statusOnline : portalStyles.statusOffline}`} />
              {online ? 'Online' : 'Offline'}
            </span>
          )}
        </div>
        {awaiting ? (
          <div className={styles.macRow}>
            <span className={styles.pairingHint}>
              Enter pairing code <span className={styles.mac}>{device.pairing_code || '—'}</span> on the device
            </span>
          </div>
        ) : device.mac_address ? (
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
              {biosystem ? biosystem.label : <span className={styles.gridValueDim}>Not assigned</span>}
            </span>
          </div>
          <div className={styles.gridItem}>
            <span className={styles.gridLabel}>API key</span>
            <span
              role="link"
              tabIndex={0}
              className={`${styles.gridValue} ${styles.gridValueRaw} ${styles.mac} ${styles.keyLink}`}
              title="Open this key on the API keys page"
              onClick={openKey}
              onKeyDown={(event) => { if (event.key === 'Enter') openKey(event); }}
            >
              {maskedApiKey(device)}
            </span>
          </div>
          <div className={styles.gridItem}>
            <span className={styles.gridLabel}>Firmware</span>
            <span className={`${styles.gridValue} ${styles.gridValueRaw}`}>{firmwareLabel(device)}</span>
          </div>
          <div className={styles.gridItem}>
            <span className={styles.gridLabel}>Outputs</span>
            <span className={`${styles.gridValue} ${styles.gridValueRaw}`}>{outputsLabel(device)}</span>
          </div>
        </div>
      </div>

      <footer className={styles.footer}>
        <span>{awaiting ? 'Waiting for the device' : `Last seen ${relativeTime(device.last_seen_at)}`}</span>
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
