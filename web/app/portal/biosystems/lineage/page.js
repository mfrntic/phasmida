'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { FiArrowLeft, FiGitBranch, FiSearch, FiFilter, FiColumns, FiAlignLeft } from 'react-icons/fi';
import Spinner from '../../components/Spinner';
import styles from './lineage.module.css';
import LineageMap from './LineageMap';
import { useLineageData } from './useLineageData';

export default function LineageMapPage() {
  const { nodes, stats, isLoading, error } = useLineageData();
  const [query, setQuery] = useState('');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [direction, setDirection] = useState('TB');

  const items = useMemo(() => {
    if (!onlineOnly) return nodes;
    // Keep online nodes plus any ancestor needed to connect them.
    const byId = new Map(nodes.map((n) => [String(n.id), n]));
    const keep = new Set();
    nodes.forEach((n) => {
      if (!n._online) return;
      let cursor = n;
      while (cursor) {
        keep.add(String(cursor.id));
        const parentKey = cursor.parent_id != null ? String(cursor.parent_id) : null;
        cursor = parentKey ? byId.get(parentKey) : null;
      }
    });
    return nodes.filter((n) => keep.has(String(n.id)));
  }, [nodes, onlineOnly]);

  return (
    <div className={styles.page}>
      <div className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <Link href="/portal/biosystems" className={styles.backLink}>
            <FiArrowLeft aria-hidden="true" /> Biosystems
          </Link>
          <h2 className={styles.title}>
            <FiGitBranch className={styles.titleIcon} aria-hidden="true" />
            Lineage Map
          </h2>
        </div>

        <div className={styles.statRibbon}>
          <span className={styles.statPill}>
            <span className={styles.statValue}>{stats.total}</span> systems
          </span>
          <span className={styles.statPill}>
            <span className={styles.statDotOnline} aria-hidden="true" />
            <span className={styles.statValue}>{stats.online}</span> online
          </span>
          <span className={styles.statPill}>
            <span className={styles.statValue}>{stats.roots}</span> roots
          </span>
          <span className={styles.statPill}>
            <span className={styles.statValue}>{stats.maxDepth + 1}</span> levels
          </span>
        </div>

        <div className={styles.topbarActions}>
          <div className={styles.searchWrap}>
            <FiSearch className={styles.searchIcon} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Highlight by name…"
              className={styles.searchInput}
              aria-label="Highlight biosystems by name"
            />
          </div>
          <button
            type="button"
            className={`${styles.toggleButton} ${onlineOnly ? styles.toggleButtonActive : ''}`}
            onClick={() => setOnlineOnly((v) => !v)}
            aria-pressed={onlineOnly}
          >
            <FiFilter aria-hidden="true" /> Online only
          </button>
          <button
            type="button"
            className={styles.toggleButton}
            onClick={() => setDirection((d) => (d === 'TB' ? 'LR' : 'TB'))}
            title="Toggle layout direction"
          >
            {direction === 'TB' ? <FiColumns aria-hidden="true" /> : <FiAlignLeft aria-hidden="true" />}
            {direction === 'TB' ? 'Horizontal' : 'Vertical'}
          </button>
        </div>
      </div>

      <div className={styles.canvas}>
        {isLoading ? (
          <div className={styles.center}>
            <Spinner /> Loading lineage…
          </div>
        ) : error ? (
          <div className={styles.center}>
            <FiGitBranch className={styles.emptyIcon} size={40} aria-hidden="true" />
            <p className={styles.emptyTitle}>Could not load the map</p>
            <p className={styles.emptyText}>{error}</p>
          </div>
        ) : items.length === 0 ? (
          <div className={styles.center}>
            <FiGitBranch className={styles.emptyIcon} size={40} aria-hidden="true" />
            <p className={styles.emptyTitle}>{onlineOnly ? 'No online biosystems' : 'No biosystems yet'}</p>
            <p className={styles.emptyText}>
              {onlineOnly
                ? 'Turn off the online filter to see the full lineage.'
                : 'Create a biosystem and derive children to see the hierarchy come to life.'}
            </p>
          </div>
        ) : (
          <LineageMap items={items} searchQuery={query} direction={direction} />
        )}
      </div>
    </div>
  );
}
