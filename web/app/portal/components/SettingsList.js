'use client';

import styles from './SettingsList.module.css';

export { styles as settingsStyles };

export function SettingsScreen({ children }) {
  return <div className={styles.screen}>{children}</div>;
}

/** A titled block. `bare` wraps the children in the bordered row list; otherwise they bring their own frame. */
export function SettingsGroup({ title, id, bare = false, children }) {
  return (
    <section className={styles.group} id={id} aria-label={title}>
      {title ? <h3 className={styles.groupTitle}>{title}</h3> : null}
      {bare ? <div className={styles.groupBody}>{children}</div> : children}
    </section>
  );
}

export function SettingsRow({ label, description, children, stack = false }) {
  return (
    <div className={`${styles.row} ${stack ? styles.rowStack : ''}`}>
      <div className={styles.rowText}>
        <div className={styles.rowLabel}>{label}</div>
        {description ? <div className={styles.rowDesc}>{description}</div> : null}
      </div>
      {children != null ? <div className={styles.rowControl}>{children}</div> : null}
    </div>
  );
}
