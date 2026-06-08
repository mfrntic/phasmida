'use client';

import Link from 'next/link';
import { FiArrowRight, FiFeather, FiGitBranch } from 'react-icons/fi';
import styles from '../portal.module.css';
import { BIOSYSTEM_TYPE_LABELS } from './constants';
import { relativeTime } from './utils';

export default function BiosystemTable({ biosystems }) {
  return (
    <>
      {/* Desktop table — hidden on ≤640px */}
      <div className={`${styles.tableWrap} ${styles.deviceTableDesktop}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.th}>Name</th>
              <th className={styles.th}>Species</th>
              <th className={styles.th}>Type</th>
              <th className={styles.th}>Lineage</th>
              <th className={styles.th}>Probes</th>
              <th className={styles.th}>Status</th>
              <th className={styles.th}>Last Activity</th>
              <th className={styles.th} />
            </tr>
          </thead>
          <tbody>
            {biosystems.map((bs, index) => {
              const online = bs._online;
              const typeLabel = BIOSYSTEM_TYPE_LABELS[bs.biosystem_type] || bs.biosystem_type || '—';
              const biosystemId = bs.id ?? bs._id ?? '';
              return (
                <tr key={biosystemId || `table-row-${index}`} className={styles.tr}>
                  <td className={styles.td}>{bs.label}</td>
                  <td className={styles.td}>{bs.species || '—'}</td>
                  <td className={styles.td}>
                    <span className={styles.biosystemTypeTag}>{typeLabel}</span>
                  </td>
                  <td className={styles.td}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {bs._parent_label ? (
                        <span className={styles.deviceCountBadge}>
                          <FiGitBranch aria-hidden="true" size={11} />
                          Derived from {bs._parent_label}
                        </span>
                      ) : (
                        <span className={styles.deviceCountBadge}>Root</span>
                      )}
                      {bs._child_count > 0 ? (
                        <span className={styles.deviceCountBadge}>
                          <FiGitBranch aria-hidden="true" size={11} />
                          {bs._child_count} derived
                        </span>
                      ) : null}
                    </div>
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
                    <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                      <Link href={`/portal/biosystems/new?deriveFrom=${encodeURIComponent(biosystemId)}`} className={styles.linkChip}>
                        Derive
                      </Link>
                      <Link href={`/portal/biosystems/${biosystemId}`} className={styles.linkChip}>
                        Open <FiArrowRight aria-hidden="true" />
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile card list — hidden on >640px */}
      <ul className={styles.mobileCardList}>
        {biosystems.map((bs, index) => {
          const online = bs._online;
          const typeLabel = BIOSYSTEM_TYPE_LABELS[bs.biosystem_type] || bs.biosystem_type || '—';
          const biosystemId = bs.id ?? bs._id ?? '';
          return (
            <li key={biosystemId || `mobile-card-${index}`} className={styles.mobileCard}>
              <div className={styles.mobileCardHeader}>
                <div className={styles.mobileCardTitle}>
                  <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
                  <span>{bs.label}</span>
                </div>
                <Link href={`/portal/biosystems/${biosystemId}`} className={styles.linkChip}>
                  Open <FiArrowRight aria-hidden="true" />
                </Link>
              </div>
              {bs.species ? (
                <div className={styles.mobileCardRow}>
                  <span className={styles.mobileCardLabel}>Species</span>
                  <span>{bs.species}</span>
                </div>
              ) : null}
              <div className={styles.mobileCardRow}>
                <span className={styles.mobileCardLabel}>Type</span>
                <span className={styles.biosystemTypeTag}>{typeLabel}</span>
              </div>
              <div className={styles.mobileCardRow}>
                <span className={styles.mobileCardLabel}>Lineage</span>
                <span>{bs._parent_label ? `Derived from ${bs._parent_label}` : 'Root'}</span>
              </div>
              {bs._child_count > 0 ? (
                <div className={styles.mobileCardRow}>
                  <span className={styles.mobileCardLabel}>Derived</span>
                  <span>{bs._child_count}</span>
                </div>
              ) : null}
              {bs._probes && bs._probes.length > 0 ? (
                <div className={styles.mobileCardRow}>
                  <span className={styles.mobileCardLabel}>Probes</span>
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
                </div>
              ) : null}
              <div className={styles.mobileCardFooter}>
                <span className={`${styles.badge} ${online ? styles.online : styles.offline}`}>
                  <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
                  {online ? 'Online' : 'Offline'}
                </span>
                <span style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                  <Link href={`/portal/biosystems/new?deriveFrom=${encodeURIComponent(biosystemId)}`} className={styles.linkChip}>
                    Derive
                  </Link>
                  <span className={styles.mobileCardDim}>{relativeTime(bs._activity_at || bs.updated_at)}</span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
