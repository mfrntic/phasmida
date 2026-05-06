'use client';

import { MdOutlineSensors } from 'react-icons/md';
import styles from '../portal.module.css';

/**
 * Tab bar for selecting a probe/sensor stream.
 *
 * Props:
 *   probes       – array of { key: string, label: string, isActive?: boolean, lastSeenAt?: string | null }
 *   activeKey    – currently selected key
 *   onChange     – (key: string) => void
 */
export default function ProbeTabs({ probes, activeKey, onChange }) {
  if (!probes || probes.length === 0) return null;
  return (
    <div
      className={styles.probeTabs}
      role="tablist"
      aria-label="Select probe"
    >
      {probes.map((p) => (
        <button
          key={p.key}
          type="button"
          role="tab"
          aria-selected={activeKey === p.key}
          onClick={() => onChange(p.key)}
          className={`${styles.probeTab} ${activeKey === p.key ? styles.probeTabActive : ''}`}
          title={p.lastSeenAt ? `Last seen ${new Date(p.lastSeenAt).toLocaleString('hr-HR')}` : 'Last seen never'}
        >
          <MdOutlineSensors size={15} className={styles.probeTabIcon} aria-hidden="true" />
          <span className={styles.probeTabLabel}>{p.label}</span>
          <span
            className={`${styles.probeStatusDot} ${p.isActive ? styles.probeStatusDotActive : styles.probeStatusDotInactive}`}
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
}
