'use client';

import Link from 'next/link';
import { FiArrowRight, FiFeather } from 'react-icons/fi';
import styles from '../portal.module.css';
import { BIOSYSTEM_TYPE_LABELS } from './constants';
import { relativeTime } from './utils';

export default function BiosystemTable({ biosystems }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th className={styles.th}>Name</th>
            <th className={styles.th}>Species</th>
            <th className={styles.th}>Type</th>
            <th className={styles.th}>Probes</th>
            <th className={styles.th}>Status</th>
            <th className={styles.th}>Last Activity</th>
            <th className={styles.th} />
          </tr>
        </thead>
        <tbody>
          {biosystems.map((bs) => {
            const online = bs._online;
            const typeLabel = BIOSYSTEM_TYPE_LABELS[bs.biosystem_type] || bs.biosystem_type || '—';
            return (
              <tr key={bs.id} className={styles.tr}>
                <td className={styles.td}>{bs.label}</td>
                <td className={styles.td}>{bs.species || '—'}</td>
                <td className={styles.td}>
                  <span className={styles.biosystemTypeTag}>{typeLabel}</span>
                </td>
                <td className={styles.td}>
                  {bs._probes && bs._probes.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {bs._probes.map((p, i) => (
                        <span
                          key={`${p.probe ?? '__legacy'}-${i}`}
                          className={`${styles.deviceTypeBadge} ${p.sensorType === 'env-pro' ? styles.deviceTypeBadgePro : p.sensorType === 'env-iii' ? styles.deviceTypeBadgeIII : styles.deviceTypeBadgeDefault}`}
                        >
                          {p.probe || p.sensorType}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className={styles.deviceCountBadge}>
                      <FiFeather aria-hidden="true" size={11} />
                      {bs.device_count}
                    </span>
                  )}
                </td>
                <td className={styles.td}>
                  <span className={`${styles.badge} ${online ? styles.online : styles.offline}`}>
                    <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
                    {online ? 'Online' : 'Offline'}
                  </span>
                </td>
                <td className={styles.td}>{relativeTime(bs._activity_at || bs.updated_at)}</td>
                <td className={styles.td}>
                  <Link href={`/portal/biosystems/${bs.id}`} className={styles.linkChip}>
                    Open <FiArrowRight aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
