'use client';

import styles from '../portal.module.css';

/**
 * Tab bar for selecting a probe/sensor stream.
 *
 * Props:
 *   probes       – array of { key: string, label: string }
 *   activeKey    – currently selected key
 *   onChange     – (key: string) => void
 */
export default function ProbeTabs({ probes, activeKey, onChange }) {
  if (!probes || probes.length === 0) return null;
  // Single probe: no tabs needed — still render for consistent layout when
  // caller always shows the bar, but skip if caller decides.
  return (
    <div
      className={styles.filterChips}
      role="tablist"
      aria-label="Select probe"
      style={{ marginBottom: '16px' }}
    >
      {probes.map((p) => (
        <button
          key={p.key}
          type="button"
          role="tab"
          aria-selected={activeKey === p.key}
          onClick={() => onChange(p.key)}
          className={`${styles.filterChip} ${activeKey === p.key ? styles.filterChipActive : ''}`}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
