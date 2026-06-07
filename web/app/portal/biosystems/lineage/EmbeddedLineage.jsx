'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { FiGitBranch, FiArrowUpRight } from 'react-icons/fi';
import Spinner from '../../components/Spinner';
import styles from './lineage.module.css';
import LineageMap from './LineageMap';
import { useLineageData } from './useLineageData';
import { sliceLineageForFocus } from './buildTree';

/**
 * Embedded lineage subtree for a biosystem detail page. Shows the focus node
 * with its ancestors and descendants on an interactive mini-canvas. Renders
 * nothing when the biosystem has no lineage relations.
 */
export default function EmbeddedLineage({ focusId }) {
  const { nodes, isLoading } = useLineageData();

  const slice = useMemo(
    () => sliceLineageForFocus(nodes, focusId),
    [nodes, focusId]
  );

  const focus = nodes.find((n) => String(n.id) === String(focusId));
  const hasLineage = !!focus && (!!focus.parent_id || (Number(focus.child_count) || 0) > 0);

  if (isLoading && nodes.length === 0) {
    return (
      <div className={styles.embeddedCanvas}>
        <div className={styles.center}>
          <Spinner /> Loading lineage…
        </div>
      </div>
    );
  }

  if (!hasLineage || slice.length < 2) return null;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <span className={styles.miniTitle} style={{ fontSize: '0.92rem' }}>
          <FiGitBranch aria-hidden="true" /> Lineage hierarchy
        </span>
        <Link href="/portal/biosystems/lineage" className={styles.miniLink} style={{ fontSize: '0.82rem' }}>
          Full map <FiArrowUpRight size={12} aria-hidden="true" />
        </Link>
      </div>
      <div className={styles.embeddedCanvas}>
        <LineageMap items={slice} focusId={focusId} embedded />
      </div>
    </div>
  );
}
