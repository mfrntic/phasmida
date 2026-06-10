'use client';

import Link from 'next/link';
import { FiArrowRight } from 'react-icons/fi';
import styles from '../portal.module.css';
import { formatDeviceTypeLabel } from '../biosystems/utils';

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
              <th className={styles.th}>RGB</th>
              <th className={styles.th}>Status</th>
              <th className={styles.th}>Last seen</th>
              <th className={styles.th} />
            </tr>
          </thead>
          <tbody>
            {devices.map((device) => {
              const online = isDeviceOnline(device);
              const biosystem = device.biosystem_id ? biosystemMap[device.biosystem_id] : null;
              const displayName = formatDeviceTypeLabel(device.device_type);
              const badgeClass = styles.deviceTypeBadge;
              const rgbStatus = device?.capabilities?.lighting?.rgbStatus || 'unknown';

              return (
                <tr key={device.id} className={styles.tr}>
                  <td className={styles.td}>{device.label || '—'}</td>
                  <td className={styles.td}>
                    <span className={badgeClass}>{displayName}</span>
                  </td>
                  <td className={styles.td}>
                    <span style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 12 }}>
                      {device.mac_address || '—'}
                    </span>
                  </td>
                  <td className={styles.td}>
                    {biosystem ? (
                      <Link href={`/portal/biosystems/${biosystem.id}`} className={styles.linkChip}>
                        {biosystem.label}
                      </Link>
                    ) : (
                      <em style={{ color: 'var(--portal-text-dim)', fontSize: 13 }}>Unclaimed</em>
                    )}
                  </td>
                  <td className={styles.td}>{rgbStatus.replace(/_/g, ' ')}</td>
                  <td className={styles.td}>
                    <span className={`${styles.badge} ${online ? styles.online : styles.offline}`}>
                      <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
                      {online ? 'Online' : 'Offline'}
                    </span>
                  </td>
                  <td className={styles.td}>{relativeTime(device.last_seen_at)}</td>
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
          const displayName = formatDeviceTypeLabel(device.device_type);
          const rgbStatus = device?.capabilities?.lighting?.rgbStatus || 'unknown';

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
                <span className={styles.mobileCardMono}>{device.mac_address || '—'}</span>
              </div>
              <div className={styles.mobileCardRow}>
                <span className={styles.mobileCardLabel}>Biosystem</span>
                {biosystem ? (
                  <Link href={`/portal/biosystems/${biosystem.id}`} className={styles.linkChip}>
                    {biosystem.label}
                  </Link>
                ) : (
                  <em className={styles.mobileCardDim}>Unclaimed</em>
                )}
              </div>
              <div className={styles.mobileCardFooter}>
                <span className={`${styles.badge} ${online ? styles.online : styles.offline}`}>
                  <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
                  {online ? 'Online' : 'Offline'}
                </span>
                <span className={styles.mobileCardDim}>RGB: {rgbStatus.replace(/_/g, ' ')}</span>
                <span className={styles.mobileCardDim}>{relativeTime(device.last_seen_at)}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
