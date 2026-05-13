'use client';

import styles from '../portal.module.css';

export default function SectionHeaderRow({
  title,
  label,
  rightContent = null,
  leftContent = null,
  middleContent = null,
  wrapperClassName = '',
  role,
  ariaLabel,
}) {
  const wrapperClass = wrapperClassName
    ? `${styles.probeTabsRowWrap} ${wrapperClassName}`
    : styles.probeTabsRowWrap;

  return (
    <div className={wrapperClass} role={role} aria-label={ariaLabel}>
      {leftContent || (title ? (
        <h2 className={`${styles.attachedDevicesTitle} ${styles.metricsHeaderTitle}`}>
          {title}
        </h2>
      ) : null)}
      {middleContent}
      {rightContent ? (
        <div className={styles.sectionHeaderRightContent}>{rightContent}</div>
      ) : label ? (
        <span className={styles.tabRowLabel} aria-hidden="true">{label}</span>
      ) : null}
    </div>
  );
}