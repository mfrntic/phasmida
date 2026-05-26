'use client';

import { useMemo } from 'react';
import { FiThermometer, FiActivity } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import styles from '../portal.module.css';
import MetricCard from './MetricCard';
import Spinner from './Spinner';
import { SingleMetricTelemetryChart } from './TelemetryChart';
import { toMetricLabel } from '../utils/metrics';

const METRIC_ICONS = {
  temperature: FiThermometer,
  humidity: MdOutlineWaterDrop,
};

const METRIC_PRIORITY = ['temperature', 'humidity', 'pressure', 'iaq', 'co2', 'tvoc', 'light', 'illuminance'];

function getIcon(metric) {
  return METRIC_ICONS[metric] ?? FiActivity;
}

function normalizeMetricKey(metric) {
  if (typeof metric !== 'string') return '';
  return metric.replace(/[\s_.-]+/g, '').toLowerCase();
}

function compareMetricKeys(a, b) {
  const na = normalizeMetricKey(a);
  const nb = normalizeMetricKey(b);
  const ia = METRIC_PRIORITY.indexOf(na);
  const ib = METRIC_PRIORITY.indexOf(nb);
  const ra = ia === -1 ? Number.MAX_SAFE_INTEGER : ia;
  const rb = ib === -1 ? Number.MAX_SAFE_INTEGER : ib;
  if (ra !== rb) return ra - rb;
  return na.localeCompare(nb);
}

function isHiddenSoilAuxMetric(metric) {
  const normalized = normalizeMetricKey(metric);
  return normalized === 'soilmoistureraw' || normalized === 'soilmoisturedry';
}

function getPrimaryMetricKey(points) {
  const preferred = ['temperature', 'humidity', 'pressure', 'co2', 'iaq', 'tvoc', 'light', 'illuminance'];
  for (const key of preferred) {
    if (points.some((point) => typeof point?.[key] === 'number')) return key;
  }

  const sample = points.find((point) => point && typeof point === 'object');
  if (!sample) return null;
  return Object.keys(sample).find((key) => key !== 'timestamp' && typeof sample[key] === 'number') ?? null;
}

// Downsample to at most maxPoints while preserving local peaks in the primary metric.
function downsample(points, maxPoints) {
  if (points.length <= maxPoints) return points;

  const metricKey = getPrimaryMetricKey(points);
  if (!metricKey) {
    const bucketSize = points.length / maxPoints;
    const fallback = [];
    for (let i = 0; i < maxPoints; i++) {
      const start = Math.floor(i * bucketSize);
      const end = Math.min(Math.floor((i + 1) * bucketSize), points.length);
      fallback.push(points[Math.floor((start + end) / 2)]);
    }
    return fallback;
  }

  const bucketCount = Math.max(1, Math.floor(maxPoints / 2));
  const bucketSize = points.length / bucketCount;
  const selectedIndices = new Set([0, points.length - 1]);

  for (let i = 0; i < bucketCount; i++) {
    const start = Math.floor(i * bucketSize);
    const end = Math.min(Math.floor((i + 1) * bucketSize), points.length);
    if (end <= start) continue;

    let minIndex = start;
    let maxIndex = start;
    let minValue = Number.POSITIVE_INFINITY;
    let maxValue = Number.NEGATIVE_INFINITY;

    for (let j = start; j < end; j++) {
      const value = points[j]?.[metricKey];
      if (typeof value !== 'number') continue;
      if (value < minValue) {
        minValue = value;
        minIndex = j;
      }
      if (value > maxValue) {
        maxValue = value;
        maxIndex = j;
      }
    }

    selectedIndices.add(minIndex);
    selectedIndices.add(maxIndex);
  }

  return Array.from(selectedIndices)
    .sort((a, b) => a - b)
    .slice(0, maxPoints)
    .map((index) => points[index]);
}

const RANGES = [
  { key: '1h',  label: '1h',  hours: 1,      maxPoints: null  },  // no downsample
  { key: '3h',  label: '3h',  hours: 3,      maxPoints: null  },  // no downsample
  { key: '6h',  label: '6h',  hours: 6,      maxPoints: 500   },
  { key: '24h', label: '24h', hours: 24,     maxPoints: 720   },
  { key: '7d',  label: '7d',  hours: 24 * 7, maxPoints: 1008  },
];

/**
 * Content panel for a single probe tab.
 *
 * Props:
 *   probeLabel      – string, displayed in chart header
 *   probeLastSeenRelative – relative probe last-seen label (e.g. 3m ago)
 *   probeLastSeenAbsolute – absolute probe last-seen label (localized)
 *   measurements    – object of metric → number (e.g. { temperature: 24.1, humidity: 65 })
 *   targets         – { temperature: { min, max, unit }, humidity: { min, max, unit } }
 *   chartPoints     – array of { timestamp, temperature?, humidity? }
 *   isLoadingChart  – boolean
 *   range           – active range key ('6h' | '24h' | '7d')
 *   onRangeChange   – (key: string) => void
 *   chartHeight     – number (default 280)
 */
export default function ProbeTabPanel({
  probeLabel,
  probeLastSeenRelative,
  probeLastSeenAbsolute,
  measurements = {},
  targets,
  chartPoints = [],
  isLoadingChart = false,
  range,
  onRangeChange,
  chartHeight = 280,
}) {
  // Defer heavy filtering+rendering so tab/range buttons respond instantly
  const deferredPoints = useMemo(() => {
    const rangeCfg = RANGES.find((item) => item.key === range) || RANGES[3];
    const latestTimestampMs = chartPoints.reduce((maxTs, point) => {
      if (!point?.timestamp) return maxTs;
      const ts = new Date(point.timestamp).getTime();
      return Number.isFinite(ts) ? Math.max(maxTs, ts) : maxTs;
    }, Number.NEGATIVE_INFINITY);

    const fromMs = Number.isFinite(latestTimestampMs)
      ? latestTimestampMs - rangeCfg.hours * 60 * 60 * 1000
      : Number.NEGATIVE_INFINITY;

    const filtered = chartPoints.filter((point) => {
      if (!point?.timestamp) return false;
      const ts = new Date(point.timestamp).getTime();
      return Number.isFinite(ts) && ts >= fromMs;
    });
    return rangeCfg.maxPoints ? downsample(filtered, rangeCfg.maxPoints) : filtered;
  }, [chartPoints, range]);

  const visibleChartPoints = deferredPoints;
  const isStale = false;

  // Order: metrics that have a target entry first (in targets order), then remaining measurements
  const targetKeys = targets ? Object.keys(targets).sort(compareMetricKeys) : [];
  const measuredMetrics = Object.entries(measurements).filter(
    ([metric, value]) => typeof value === 'number' && !isHiddenSoilAuxMetric(metric)
  );
  const measuredKeys = measuredMetrics.map(([k]) => k).sort(compareMetricKeys);
  const measuredKeysLower = measuredKeys.map((k) => normalizeMetricKey(k));
  const orderedKeys = [
    ...targetKeys
      .filter((k) => measuredKeysLower.includes(normalizeMetricKey(k)))
      .map((k) => measuredKeys[measuredKeysLower.indexOf(normalizeMetricKey(k))]),
    ...measuredKeys.filter((k) => !targetKeys.some((targetKey) => normalizeMetricKey(targetKey) === normalizeMetricKey(k))),
  ];
  const metricEntries = orderedKeys.map((k) => [k, measurements[k]]);
  const chartMetricSet = new Set(orderedKeys);
  for (const point of visibleChartPoints) {
    for (const [key, pointValue] of Object.entries(point)) {
      if (key !== 'timestamp' && typeof pointValue === 'number' && !isHiddenSoilAuxMetric(key)) {
        chartMetricSet.add(key);
      }
    }
  }
  const chartMetricKeys = Array.from(chartMetricSet).sort(compareMetricKeys);

  return (
    <div>
      {/* Metric cards (fully dynamic for all numeric telemetry values) */}
      <div className={styles.biosystemMetricsRow} style={{ marginBottom: '16px' }}>
        {metricEntries.length === 0 ? (
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}>Metrics</p>
            <p className={styles.miniValue}>—</p>
            <p className={styles.miniMeta}>No readings yet</p>
          </article>
        ) : metricEntries.map(([metric, val]) => (
          <MetricCard
            key={metric}
            icon={getIcon(metric)}
            metricKey={metric}
            label={toMetricLabel(metric)}
            value={val}
            unit={targets?.[metric.toLowerCase()]?.unit ?? ''}
            unitFactor={targets?.[metric.toLowerCase()]?.unitFactor ?? 1}
            target={targets?.[metric.toLowerCase()]}
            format={targets?.[metric.toLowerCase()]?.precision ?? 1}
          />
        ))}
      </div>

      {/* Telemetry chart */}
      <article className={styles.chartCard}>
        <header className={styles.chartHead}>
          <div>
            <p className={styles.panelTitle}>Telemetry · {probeLabel}</p>
            <p className={styles.probeLastSeenText}>
              Last seen {probeLastSeenRelative} ({probeLastSeenAbsolute})
            </p>
          </div>
          <div className={styles.rangeRow} role="tablist" aria-label="Time range">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                role="tab"
                aria-selected={range === r.key}
                onClick={() => onRangeChange(r.key)}
                className={`${styles.rangeButton} ${range === r.key ? styles.rangeButtonActive : ''}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </header>
        {isLoadingChart ? (
          <Spinner />
        ) : chartMetricKeys.length === 0 ? (
          <p className={styles.message}>No telemetry in selected range.</p>
        ) : (
          <div className={styles.metricChartsStack} style={isStale ? { opacity: 0.5, transition: 'opacity 0.15s' } : { opacity: 1, transition: 'opacity 0.15s' }}>
            {chartMetricKeys.map((metric) => (
              <section key={metric} className={styles.metricChartCard}>
                <p className={styles.metricChartTitle}>{toMetricLabel(metric)}</p>
                <SingleMetricTelemetryChart
                  points={visibleChartPoints}
                  targets={targets}
                  metricKey={metric}
                  height={chartHeight}
                />
              </section>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}
