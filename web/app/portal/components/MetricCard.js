'use client';

import { FiAlertTriangle, FiCheckCircle, FiThermometer } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import styles from '../portal.module.css';

const ICONS = {
  temperature: FiThermometer,
  humidity: MdOutlineWaterDrop
};

export default function MetricCard({ kind, label, value, unit, target }) {
  const Icon = ICONS[kind] || FiThermometer;
  const min = target?.min ?? null;
  const max = target?.max ?? null;
  const inRange = min != null && max != null ? value >= min && value <= max : true;
  const span = min != null && max != null ? Math.max(max - min, 1) : 1;
  // visual range padded by 25% each side so the dot sits inside the bar
  const visualMin = min != null ? min - span * 0.25 : value - 5;
  const visualMax = max != null ? max + span * 0.25 : value + 5;
  const visualSpan = visualMax - visualMin;
  const dotPos = Math.min(100, Math.max(0, ((value - visualMin) / visualSpan) * 100));
  const targetStart = min != null ? Math.max(0, ((min - visualMin) / visualSpan) * 100) : 0;
  const targetEnd = max != null ? Math.min(100, ((max - visualMin) / visualSpan) * 100) : 100;

  return (
    <article className={`${styles.metricCard} ${inRange ? styles.metricOk : styles.metricAlert}`}>
      <header className={styles.metricHead}>
        <span className={styles.metricIcon}><Icon aria-hidden="true" /></span>
        <span className={styles.metricLabel}>{label}</span>
        <span className={styles.metricStatus}>
          {inRange ? (
            <><FiCheckCircle aria-hidden="true" /> In range</>
          ) : (
            <><FiAlertTriangle aria-hidden="true" /> Out of range</>
          )}
        </span>
      </header>
      <p className={styles.metricValue}>
        {value}
        <span className={styles.metricUnit}>{unit}</span>
      </p>
      <div className={styles.metricBar} aria-hidden="true">
        <div className={styles.metricBarTrack} />
        <div
          className={styles.metricBarTarget}
          style={{ left: `${targetStart}%`, width: `${targetEnd - targetStart}%` }}
        />
        <div className={styles.metricBarDot} style={{ left: `${dotPos}%` }} />
      </div>
      <p className={styles.metricRange}>
        Target {min}–{max}{unit}
      </p>
    </article>
  );
}
