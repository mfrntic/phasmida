'use client';

import { useRouter } from 'next/navigation';
import { FiGitBranch, FiArrowUpRight } from 'react-icons/fi';
import styles from './lineage.module.css';

/**
 * Compact lineage glyph rendered inside a biosystem card. Shows the node's
 * place in the hierarchy (parent → self → children) as a small SVG branch and
 * deep-links into the full Lineage Map. Renders nothing for isolated roots.
 */
export default function MiniLineagePreview({ biosystem: bs }) {
  const router = useRouter();
  if (!bs) return null;

  const hasParent = !!bs.parent_id;
  const childCount = Number(bs._child_count) || 0;
  if (!hasParent && childCount === 0) return null;

  const online = !!bs._online;
  const dotColor = online ? 'var(--portal-accent)' : 'var(--portal-border-strong)';
  const childDots = Math.min(childCount, 4);

  const openMap = (event) => {
    event.preventDefault();
    event.stopPropagation();
    router.push('/portal/biosystems/lineage');
  };

  const subParts = [];
  if (hasParent) subParts.push(`from ${bs._parent_label || 'parent'}`);
  if (childCount > 0) subParts.push(`${childCount} derived`);

  return (
    <div
      className={styles.miniPreview}
      role="button"
      tabIndex={0}
      onClick={openMap}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') openMap(event);
      }}
      title="Open lineage map"
    >
      <svg className={styles.miniSvg} width="58" height="34" viewBox="0 0 58 34" aria-hidden="true">
        {hasParent ? (
          <>
            <line x1="6" y1="17" x2="26" y2="17" stroke="var(--portal-border-strong)" strokeWidth="1.6" />
            <circle cx="6" cy="17" r="3.4" fill="var(--portal-text-dim)" />
          </>
        ) : null}
        <circle cx="29" cy="17" r="5.4" fill={dotColor} stroke="var(--portal-card-bg)" strokeWidth="1.6" />
        {Array.from({ length: childDots }).map((_, index) => {
          const y = childDots === 1 ? 17 : 6 + (index * 22) / Math.max(1, childDots - 1);
          return (
            <g key={index}>
              <line x1="34" y1="17" x2="50" y2={y} stroke="var(--portal-border-strong)" strokeWidth="1.4" />
              <circle cx="51" cy={y} r="2.8" fill="var(--portal-accent)" />
            </g>
          );
        })}
      </svg>

      <div className={styles.miniMeta}>
        <span className={styles.miniTitle}>
          <FiGitBranch size={11} aria-hidden="true" /> Lineage
        </span>
        <span className={styles.miniSub}>{subParts.join(' · ')}</span>
      </div>

      <span className={styles.miniLink}>
        Map <FiArrowUpRight size={11} aria-hidden="true" />
      </span>
    </div>
  );
}
