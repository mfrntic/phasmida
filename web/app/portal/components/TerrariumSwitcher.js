'use client';

import { FiGitBranch } from 'react-icons/fi';
import styles from '../portal.module.css';

function StatusDot({ status }) {
  return (
    <span
      className={`${styles.statusDot} ${status === 'online' ? styles.statusOnline : styles.statusOffline}`}
      aria-hidden="true"
    />
  );
}

export default function TerrariumSwitcher({ terraria, activeId, onSelect }) {
  if (!terraria || terraria.length === 0) return null;
  return (
    <div className={styles.probeTabs} role="tablist" aria-label="Switch biosystem">
      {terraria.map((t) => {
        const active = String(t.id) === String(activeId);
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(t.id)}
            className={`${styles.probeTab} ${active ? styles.probeTabActive : ''}`}
          >
            <StatusDot status={t.status} />
            {t.label}
            <span className={styles.terrariumChipMeta}>{t.current.temperature}° · {t.current.humidity}%</span>
            {t.derivedCount > 0 ? (
              <span className={styles.derivedCountBadge} title={`${t.derivedCount} derived`}>
                <FiGitBranch aria-hidden="true" size={11} />
                {t.derivedCount}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Secondary row shown only for the selected source biosystem. Derived
 * biosystems are reachable from here, never mixed into the main switcher.
 */
export function DerivedSwitcher({ root, items, activeId, onSelect }) {
  if (!root || !items || items.length === 0) return null;
  const rootActive = String(root.id) === String(activeId);
  return (
    <div className={styles.derivedSwitcher} role="tablist" aria-label={`Lineage of ${root.label}`}>
      <span className={styles.derivedSwitcherLabel}>
        <FiGitBranch aria-hidden="true" size={12} /> Lineage
      </span>
      <button
        type="button"
        role="tab"
        aria-selected={rootActive}
        onClick={() => onSelect(root.id)}
        className={`${styles.derivedChip} ${rootActive ? styles.derivedChipActive : ''}`}
      >
        <StatusDot status={root.status} />
        <strong className={styles.derivedChipMain}>Main system</strong>
      </button>
      {items.map((item) => {
        const active = String(item.id) === String(activeId);
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(item.id)}
            className={`${styles.derivedChip} ${active ? styles.derivedChipActive : ''}`}
            style={item.depth > 1 ? { marginLeft: `${(item.depth - 1) * 6}px` } : undefined}
          >
            <StatusDot status={item.status} />
            {item.label}
            <span className={styles.terrariumChipMeta}>{item.current.temperature}° · {item.current.humidity}%</span>
          </button>
        );
      })}
    </div>
  );
}
