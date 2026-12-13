'use client';

import Link from 'next/link';
import { FiArrowRight } from 'react-icons/fi';
import styles from '../portal.module.css';
import { deviceModelLabel, firmwareLabel, isAwaitingPairing, maskedApiKey, outputsLabel } from './deviceInfo';

export default function DeviceTable({ devices, biosystemMap, isDeviceOnline, relativeTime }) {
  return (
    <>
      {/* Desktop table — hidden on ≤640px */}
      <div className={`${styles.tableWrap} ${styles.deviceTableDesktop}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.th}>Label</th>
              <th className={styles.th}>Model</th>
              <th className={styles.th}>MAC Address</th>
              <th className={styles.th}>Biosystem</th>
              <th className={styles.th}>API key</th>
              <th className={styles.th}>Firmware</th>
              <th className={styles.th}>Outputs</th>
              <th className={styles.th}>Status</th>
              <th className={styles.th}>Last seen</th>
              <th className={styles.th} />
            </tr>
          </thead>
          <tbody>
            {devices.map((device) => {
              const online = isDeviceOnline(device);
              const biosystem = device.biosystem_id ? biosystemMap[device.biosystem_id] : null;
              const awaiting = isAwaitingPairing(device);
              const displayName = deviceModelLabel(device);
              const badgeClass = styles.deviceTypeBadge;

              return (
                <tr key={device.id} className={styles.tr}>
                  <td className={styles.td}>{device.label || '—'}</td>
                  <td className={styles.td}>
                    <span className={badgeClass}>{displayName}</span>
                  </td>
                  <td className={styles.td}>
                    {awaiting ? (
                      <span style={{ color: 'var(--portal-text-dim)', fontSize: 12 }}>
                        Pairing code <span style={{ fontFamily: 'var(--font-mono, monospace)' }}>{device.pairing_code || '—'}</span>
                      </span>
                    ) : (
                      <span style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 12 }}>
                        {device.mac_address || '—'}
                      </span>
                    )}
                  </td>
                  <td className={styles.td}>
                    {biosystem ? (
                      <Link href={`/portal/biosystems/${biosystem.id}`} className={styles.linkChip}>
                        {biosystem.label}
                      </Link>
                    ) : (
                      <em style={{ color: 'var(--portal-text-dim)', fontSize: 13 }}>Not assigned</em>
                    )}
                  </td>
                  <td className={styles.td}>
                    <Link href={`/portal/api-keys?device=${encodeURIComponent(device.id)}`} className={styles.linkChip} title="Open this key on the API keys page" style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 12 }}>
                      {maskedApiKey(device)}
                    </Link>
                  </td>
                  <td className={styles.td}>{firmwareLabel(device)}</td>
                  <td className={styles.td}>{outputsLabel(device)}</td>
                  <td className={styles.td}>
                    {awaiting ? (
                      <span className={styles.badge}>Not paired</span>
                    ) : (
                      <span className={`${styles.badge} ${online ? styles.online : styles.offline}`}>
                        <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
                        {online ? 'Online' : 'Offline'}
                      </span>
                    )}
                  </td>
                  <td className={styles.td}>{awaiting ? '—' : relativeTime(device.last_seen_at)}</td>
                  <td className={styles.td}>
                    <Link href={`/portal/devices/${device.id}`} className={styles.linkChip}>
                      Open <FiArrowRight aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile card list — hidden on >640px */}
      <ul className={styles.mobileCardList}>
        {devices.map((device) => {
          const online = isDeviceOnline(device);
          const biosystem = device.biosystem_id ? biosystemMap[device.biosystem_id] : null;
          const awaiting = isAwaitingPairing(device);
          const displayName = deviceModelLabel(device);

          return (
            <li key={device.id} className={styles.mobileCard}>
              <div className={styles.mobileCardHeader}>
                <div className={styles.mobileCardTitle}>
                  <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
                  <span>{device.label || displayName || '—'}</span>
                </div>
                <Link href={`/portal/devices/${device.id}`} className={styles.linkChip}>
                  Open <FiArrowRight aria-hidden="true" />
                </Link>
              </div>
              <div className={styles.mobileCardRow}>
                <span className={styles.deviceTypeBadge}>{displayName}</span>
                <span className={styles.mobileCardMono}>{awaiting ? `Code ${device.pairing_code || '—'}` : (device.mac_address || '—')}</span>
              </div>
              <div className={styles.mobileCardRow}>
                <span className={styles.mobileCardLabel}>Biosystem</span>
                {biosystem ? (
                  <Link href={`/portal/biosystems/${biosystem.id}`} className={styles.linkChip}>
                    {biosystem.label}
                  </Link>
                ) : (
                  <em className={styles.mobileCardDim}>Not assigned</em>
                )}
              </div>
              <div className={styles.mobileCardFooter}>
                {awaiting ? (
                  <span className={styles.badge}>Not paired</span>
                ) : (
                  <span className={`${styles.badge} ${online ? styles.online : styles.offline}`}>
                    <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
                    {online ? 'Online' : 'Offline'}
                  </span>
                )}
                <span className={styles.mobileCardDim}>{firmwareLabel(device)}</span>
                <span className={styles.mobileCardDim}>{outputsLabel(device)}</span>
                <span className={styles.mobileCardDim}>{relativeTime(device.last_seen_at)}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
