'use client';

import { memo } from 'react';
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
 *   variant – 'default' | 'compact' (default: 'default')
 */
function MetricCard({
  icon: Icon = FiThermometer,
  metricKey,
  label,
  value,
  unit,
  unitFactor = 1,
  target,
  format = 1,
  variant = 'default',
}) {
  const isCompact = variant === 'compact';
  const normalizedMetricKey = String(metricKey || label || '')
    .replace(/[\s_.-]+/g, '')
    .toLowerCase();
  const normalizedUnit = String(unit || '').trim().toLowerCase();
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
  const variantClass = isCompact ? styles.metricCardCompact : '';
  const luxDescriptor = (() => {
    const isLuxMetric = normalizedUnit === 'lx' || normalizedMetricKey === 'light' || normalizedMetricKey === 'illuminance';
    if (!isLuxMetric || typeof scaledValue !== 'number') return null;
    if (scaledValue < 200) return 'LOW · < 200 lx';
    if (scaledValue <= 2000) return 'MED · 200–2000 lx';
    return 'HIGH · > 2000 lx';
  })();

  return (
    <article className={`${styles.metricCard} ${cardStateClass} ${noRangeClass} ${variantClass}`}>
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
      {luxDescriptor ? (
        <p className={styles.metricDescriptor}>{luxDescriptor}</p>
      ) : null}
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

function areEqual(prev, next) {
  return (
    prev.icon === next.icon &&
    prev.metricKey === next.metricKey &&
    prev.label === next.label &&
    prev.value === next.value &&
    prev.unit === next.unit &&
    prev.unitFactor === next.unitFactor &&
    prev.format === next.format &&
    prev.variant === next.variant &&
    (prev.target?.min ?? null) === (next.target?.min ?? null) &&
    (prev.target?.max ?? null) === (next.target?.max ?? null)
  );
}

export default memo(MetricCard, areEqual);
