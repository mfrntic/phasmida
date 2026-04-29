'use client';

import styles from '../portal.module.css';

export default function TerrariumSwitcher({ terraria, activeId, onSelect }) {
  return (
    <div className={styles.terrariumSwitcher} role="tablist" aria-label="Switch terrarium">
      {terraria.map((t) => {
        const active = t.id === activeId;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(t.id)}
            className={`${styles.terrariumChip} ${active ? styles.terrariumChipActive : ''}`}
          >
            <span className={`${styles.statusDot} ${t.status === 'online' ? styles.statusOnline : styles.statusOffline}`} aria-hidden="true" />
            <span className={styles.terrariumChipName}>{t.label}</span>
            <span className={styles.terrariumChipMeta}>{t.current.temperature}° · {t.current.humidity}%</span>
          </button>
        );
      })}
    </div>
  );
}
