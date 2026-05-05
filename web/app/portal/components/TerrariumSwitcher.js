'use client';

import styles from '../portal.module.css';

export default function TerrariumSwitcher({ terraria, activeId, onSelect }) {
  if (!terraria || terraria.length === 0) return null;
  return (
    <div className={styles.probeTabs} role="tablist" aria-label="Switch biosystem">
      {terraria.map((t) => {
        const active = t.id === activeId;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(t.id)}
            className={`${styles.probeTab} ${active ? styles.probeTabActive : ''}`}
          >
            <span
              className={`${styles.statusDot} ${t.status === 'online' ? styles.statusOnline : styles.statusOffline}`}
              aria-hidden="true"
            />
            {t.label}
            <span className={styles.terrariumChipMeta}>{t.current.temperature}° · {t.current.humidity}%</span>
          </button>
        );
      })}
    </div>
  );
}
