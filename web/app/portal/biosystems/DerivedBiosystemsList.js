'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FiArrowRight, FiCpu, FiGitBranch } from 'react-icons/fi';
import styles from '../portal.module.css';

function getChildCount(item) {
  if (typeof item?._child_count === 'number') return item._child_count;
  if (typeof item?.child_count === 'number') return item.child_count;
  return 0;
}

export default function DerivedBiosystemsList({ items, depth = 0 }) {
  const router = useRouter();

  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <ul className={`${styles.biosystemDerivedList} ${depth > 0 ? styles.biosystemDerivedListNested : ''}`}>
      {items.map((item, index) => {
        const itemId = item?.id ?? item?._id ?? '';
        const itemKey = itemId || `${item?.label || 'derived'}-${index}`;
        const isOnline = item?._online === true;
        const deviceCount = typeof item?.device_count === 'number' ? item.device_count : 0;
        const childCount = getChildCount(item);
        const hasChildren = Array.isArray(item?.children) && item.children.length > 0;

        return (
          <li key={itemKey} className={styles.biosystemDerivedItem}>
            <div className={styles.biosystemDerivedRow}>
              <Link href={`/portal/biosystems/${itemId}`} className={styles.biosystemDerivedMain}>
                <span
                  className={`${styles.statusDot} ${isOnline ? styles.statusOnline : styles.statusOffline}`}
                  aria-hidden="true"
                />
                <span className={styles.biosystemDerivedLabel}>{item?.label || 'Untitled'}</span>
                <span className={styles.biosystemDerivedMeta}>
                  <span className={styles.biosystemDerivedMetaPill}>
                    <FiCpu size={10} aria-hidden="true" />
                    {deviceCount}
                  </span>
                  {childCount > 0 ? (
                    <span className={styles.biosystemDerivedMetaPill}>
                      <FiGitBranch size={10} aria-hidden="true" />
                      {childCount}
                    </span>
                  ) : null}
                </span>
                <span className={styles.biosystemDerivedOpen} aria-hidden="true">
                  <FiArrowRight size={14} />
                </span>
              </Link>

              <button
                type="button"
                className={styles.biosystemDerivedAction}
                onClick={() => router.push(`/portal/biosystems/new?deriveFrom=${encodeURIComponent(itemId)}`)}
                title="Derive from this biosystem"
                aria-label={`Derive from ${item?.label || 'biosystem'}`}
              >
                <FiGitBranch size={13} aria-hidden="true" />
              </button>
            </div>

            {hasChildren ? <DerivedBiosystemsList items={item.children} depth={depth + 1} /> : null}
          </li>
        );
      })}
    </ul>
  );
}
