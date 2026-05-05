'use client';

import { FiAlertTriangle, FiCheckCircle, FiThermometer } from 'react-icons/fi';
import styles from '../portal.module.css';

/**
 * Props:
 *   icon    – React component to render as the metric icon (default: FiThermometer)
 *   label   – string
 *   value   – number
 *   unit    – string
 *   unitFactor – multiplier used to convert source value into displayed unit (default 1)
 *   target  – { min, max } optional range
 *   format  – number of decimal places (default 1), or a function (value) => string
 */
export default function MetricCard({
  icon: Icon = FiThermometer,
  label,
  value,
  unit,
  unitFactor = 1,
  target,
  format = 1,
}) {
  const factor = Number.isFinite(unitFactor) ? unitFactor : 1;
  const scaledValue = value * factor;
  const min = target?.min != null ? target.min * factor : null;
  const max = target?.max != null ? target.max * factor : null;
  const hasTargetRange = min != null && max != null && !(min === 0 && max === 0);
  const inRange = hasTargetRange ? scaledValue >= min && scaledValue <= max : true;
  const span = min != null && max != null ? Math.max(max - min, 1) : 1;
  // visual range padded by 25% each side so the dot sits inside the bar
  const visualMin = min != null ? min - span * 0.25 : scaledValue - 5;
  const visualMax = max != null ? max + span * 0.25 : scaledValue + 5;
  const visualSpan = visualMax - visualMin;
  const dotPos = Math.min(100, Math.max(0, ((scaledValue - visualMin) / visualSpan) * 100));
  const targetStart = min != null ? Math.max(0, ((min - visualMin) / visualSpan) * 100) : 0;
  const targetEnd = max != null ? Math.min(100, ((max - visualMin) / visualSpan) * 100) : 100;
  const cardStateClass = hasTargetRange && !inRange ? styles.metricAlert : styles.metricOk;
  const noRangeClass = hasTargetRange ? '' : styles.metricCardNoRange;

  return (
    <article className={`${styles.metricCard} ${cardStateClass} ${noRangeClass}`}>
      <header className={styles.metricHead}>
        <span className={styles.metricIcon}><Icon aria-hidden="true" /></span>
        <span className={styles.metricLabel}>{label}</span>
        <span className={styles.metricStatus}>
          {hasTargetRange ? (inRange ? (
            <><FiCheckCircle aria-hidden="true" /> In range</>
          ) : (
            <><FiAlertTriangle aria-hidden="true" /> Out of range</>
          )) : null}
        </span>
      </header>
      <p className={styles.metricValue}>
        {typeof format === 'function'
          ? format(scaledValue)
          : typeof scaledValue === 'number'
            ? scaledValue.toFixed(format)
            : scaledValue}
        <span className={styles.metricUnit}>{unit}</span>
      </p>
      {hasTargetRange ? (
        <div className={styles.metricBar} aria-hidden="true">
          <div className={styles.metricBarTrack} />
          <div
            className={styles.metricBarTarget}
            style={{ left: `${targetStart}%`, width: `${targetEnd - targetStart}%` }}
          />
          <div className={styles.metricBarDot} style={{ left: `${dotPos}%` }} />
        </div>
      ) : null}
      {hasTargetRange ? (
        <p className={styles.metricRange}>
          Target {min}–{max}{unit}
        </p>
      ) : null}
    </article>
  );
}
