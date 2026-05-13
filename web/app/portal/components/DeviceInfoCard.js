'use client';

import { useEffect, useState } from 'react';
import { FiCpu, FiHash, FiKey, FiActivity, FiCheckCircle, FiClock, FiCopy } from 'react-icons/fi';
import styles from '../portal.module.css';

function Tile({ icon: Icon, label, children, mono = false, full = false, className = '' }) {
  return (
    <div className={`${styles.deviceInfoTile} ${full ? styles.deviceInfoTileFull : ''} ${className}`}>
      <span className={styles.deviceInfoTileIcon}><Icon aria-hidden="true" /></span>
      <div className={styles.deviceInfoTileBody}>
        <span className={styles.deviceInfoTileLabel}>{label}</span>
        <div className={`${styles.deviceInfoTileValue} ${mono ? styles.deviceInfoValMono : ''}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

function CopyableValue({ value, label, wrap = false }) {
  const [copied, setCopied] = useState(false);
  const hasValue = Boolean(value);
  const display = value || '—';

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!hasValue) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={styles.deviceInfoCopyRow}>
      <span className={`${styles.deviceInfoCopyValue} ${wrap ? styles.deviceInfoCopyValueWrap : ''}`}>{display}</span>
      <button
        type="button"
        className={`${styles.tableMacCopyButton} ${styles.deviceInfoCopyButton}`}
        onClick={handleCopy}
        disabled={!hasValue}
        aria-label={copied ? `${label} kopiran` : `Kopiraj ${label}`}
        title={copied ? 'Kopirano' : `Kopiraj ${label}`}
      >
        {copied ? 'Kopirano' : <FiCopy aria-hidden="true" />}
      </button>
    </div>
  );
}

export default function DeviceInfoCard({ device, displayName }) {
  if (!device) return null;

  return (
    <div className={styles.deviceInfoCard}>
      <div className={styles.deviceInfoGrid}>
        <Tile icon={FiKey} label="API Key" mono className={styles.deviceInfoApiKeyTile}>
          <CopyableValue value={device.api_key || ''} label="API ključ" wrap />
        </Tile>
        <Tile icon={FiHash} label="MAC Address" mono className={styles.deviceInfoMacTile}>
          <CopyableValue value={device.mac_address || ''} label="MAC adresu" />
        </Tile>

        <div className={styles.deviceInfoMetaRow}>
          <Tile icon={FiKey} label="Pairing Code" mono className={styles.deviceInfoPairingTile}>
            <CopyableValue value={device.pairing_code || ''} label="pairing code" />
          </Tile>
          <Tile icon={FiKey} label="Key Type" className={styles.deviceInfoKeyTypeTile}>{device.key_type || '—'}</Tile>
          <Tile icon={FiCheckCircle} label="Claimed" className={styles.deviceInfoClaimedTile}>
            {device.claimed_at ? new Date(device.claimed_at).toLocaleString('hr-HR') : '—'}
          </Tile>
        </div>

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
