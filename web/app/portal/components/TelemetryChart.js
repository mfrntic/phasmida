'use client';

import { memo, useMemo } from 'react';

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceArea,
  ResponsiveContainer
} from 'recharts';
import styles from '../portal.module.css';
import { toMetricLabel } from '../utils/metrics';

const METRIC_COLORS = {
  temperature: '#4dbd88',
  humidity: '#66a6ff',
  co2: '#f6a623',
  pressure: '#a08af8',
};

function getMetricColor(metric) {
  return METRIC_COLORS[metric] ?? '#5b8dd6';
}

function normalizeMetricKey(metric) {
  if (typeof metric !== 'string') return null;
  const trimmed = metric.trim();
  if (!trimmed) return null;
  const canonical = trimmed.replace(/[\s_.-]+/g, '').toLowerCase();
  if (canonical === 'soilmoisture') return 'soilmoisture';
  return trimmed.toLowerCase();
}

function resolveTargetForMetric(targets, metricKey) {
  if (!targets || typeof targets !== 'object') return null;
  const normalizedMetric = normalizeMetricKey(metricKey);
  if (!normalizedMetric) return null;

  for (const [targetKey, targetValue] of Object.entries(targets)) {
    if (normalizeMetricKey(targetKey) === normalizedMetric) {
      return targetValue;
    }
  }

  return null;
}

function hasTargetRange(target) {
  const min = target?.min;
  const max = target?.max;
  return min != null && max != null && !(min === 0 && max === 0);
}

function getUnitFactor(target) {
  return Number.isFinite(target?.unitFactor) ? target.unitFactor : 1;
}

function scaleTarget(target, factor) {
  if (!target) return null;
  return {
    ...target,
    min: target.min != null ? target.min * factor : null,
    max: target.max != null ? target.max * factor : null,
  };
}

function formatChartTime(value, withSeconds = false) {
  const date = new Date(value);
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {})
  });
}

function formatMetricValue(value, precision, unit = '') {
  const resolvedPrecision = Number.isInteger(precision) && precision >= 0 ? precision : 1;
  if (typeof value !== 'number' || !Number.isFinite(value)) return `${value}${unit}`;
  return `${value.toFixed(resolvedPrecision)}${unit}`;
}

function toChartData(points) {
  return points.map((point) => ({
    ...point,
    timestampMs: new Date(point.timestamp).getTime(),
  }));
}

function TelemetryChart({ points, targets, height = 320 }) {
  const rawTempTarget = targets?.temperature;
  const rawHumidityTarget = targets?.humidity;
  const tempFactor = getUnitFactor(rawTempTarget);
  const humidityFactor = getUnitFactor(rawHumidityTarget);
  const tempUnitFactor = Number.isFinite(rawTempTarget?.unitFactor) ? rawTempTarget.unitFactor : 1;
  const humidityUnitFactor = Number.isFinite(rawHumidityTarget?.unitFactor) ? rawHumidityTarget.unitFactor : 1;
  const tempTarget = scaleTarget(rawTempTarget, tempFactor);
  const humidityTarget = scaleTarget(rawHumidityTarget, humidityFactor);
  const tempUnit = rawTempTarget?.unit ?? '°C';
  const humidityUnit = rawHumidityTarget?.unit ?? '%';
  const tempPrecision = Number.isInteger(rawTempTarget?.precision) ? rawTempTarget.precision : 1;
  const humidityPrecision = Number.isInteger(rawHumidityTarget?.precision) ? rawHumidityTarget.precision : 1;

  const data = useMemo(
    () => toChartData(points)
      .filter((point) => Number.isFinite(point.timestampMs))
      .map((point) => ({
        ...point,
        temperature: typeof point.temperature === 'number' ? point.temperature * tempUnitFactor : point.temperature,
        humidity: typeof point.humidity === 'number' ? point.humidity * humidityUnitFactor : point.humidity,
      })),
    [points, tempUnitFactor, humidityUnitFactor]
  );

  const xDomain = useMemo(() => {
    if (data.length === 0) return ['auto', 'auto'];
    const first = data[0]?.timestampMs;
    const last = data[data.length - 1]?.timestampMs;
    if (!Number.isFinite(first) || !Number.isFinite(last)) return ['auto', 'auto'];
    return [first, last];
  }, [data]);

  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--portal-grid)" />
          <XAxis
            dataKey="timestampMs"
            type="number"
            domain={xDomain}
            scale="time"
            stroke="var(--portal-text-dim)"
            tick={{ fontSize: 12 }}
            tickFormatter={(value) => formatChartTime(value)}
          />
          <YAxis
            yAxisId="temp"
            stroke="var(--portal-text-dim)"
            domain={['auto', 'auto']}
            tick={{ fontSize: 12 }}
            label={{ value: tempUnit, angle: 0, position: 'insideTopLeft', fill: 'var(--portal-text-dim)', fontSize: 11 }}
          />
          <YAxis
            yAxisId="humidity"
            orientation="right"
            stroke="var(--portal-text-dim)"
            domain={['auto', 'auto']}
            tick={{ fontSize: 12 }}
            label={{ value: humidityUnit, angle: 0, position: 'insideTopRight', fill: 'var(--portal-text-dim)', fontSize: 11 }}
          />
          {hasTargetRange(tempTarget) ? (
            <ReferenceArea
              yAxisId="temp"
              y1={tempTarget.min}
              y2={tempTarget.max}
              fill="#4dbd88"
              fillOpacity={0.13}
              stroke="#4dbd88"
              strokeOpacity={0.5}
              label={{ value: `${tempTarget.min}–${tempTarget.max}${tempUnit}`, position: 'insideTopRight', fill: '#4dbd88', fontSize: 10, opacity: 0.7 }}
            />
          ) : null}
          {hasTargetRange(humidityTarget) ? (
            <ReferenceArea
              yAxisId="humidity"
              y1={humidityTarget.min}
              y2={humidityTarget.max}
              fill="#66a6ff"
              fillOpacity={0.1}
              stroke="#66a6ff"
              strokeOpacity={0.45}
              label={{ value: `${humidityTarget.min}–${humidityTarget.max}${humidityUnit}`, position: 'insideTopLeft', fill: '#66a6ff', fontSize: 10, opacity: 0.7 }}
            />
          ) : null}
          <Tooltip
            contentStyle={{
              background: 'var(--portal-card-bg)',
              border: '1px solid var(--portal-border)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--portal-text)'
            }}
            formatter={(value, name) => {
              if (name === `Temp (${tempUnit})`) return [formatMetricValue(value, tempPrecision, tempUnit), name];
              if (name === `Humidity (${humidityUnit})`) return [formatMetricValue(value, humidityPrecision, humidityUnit), name];
              return [value, name];
            }}
            labelFormatter={(value) => formatChartTime(value, true)}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line yAxisId="temp" type="linear" dataKey="temperature" name={`Temp (${tempUnit})`} stroke="#4dbd88" strokeWidth={2.2} dot={false} isAnimationActive={false} />
          <Line yAxisId="humidity" type="linear" dataKey="humidity" name={`Humidity (${humidityUnit})`} stroke="#66a6ff" strokeWidth={2.2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export const SingleMetricTelemetryChart = memo(function SingleMetricTelemetryChart({ points, targets, metricKey, height = 260 }) {
  const color = getMetricColor(metricKey);
  const rawTarget = resolveTargetForMetric(targets, metricKey);
  const factor = getUnitFactor(rawTarget);
  const unitFactor = Number.isFinite(rawTarget?.unitFactor) ? rawTarget.unitFactor : 1;
  const target = scaleTarget(rawTarget, factor);
  const unit = rawTarget?.unit ?? '';
  const precision = Number.isInteger(rawTarget?.precision) ? rawTarget.precision : 1;
  const label = toMetricLabel(metricKey);
  const showTarget = hasTargetRange(target);
  const targetMin = target?.min;
  const targetMax = target?.max;
  const data = useMemo(
    () => toChartData(points)
      .filter((point) => Number.isFinite(point.timestampMs))
      .map((point) => ({
        ...point,
        [metricKey]: typeof point[metricKey] === 'number' ? point[metricKey] * unitFactor : point[metricKey],
      })),
    [points, metricKey, unitFactor]
  );

  const xDomain = useMemo(() => {
    if (data.length === 0) return ['auto', 'auto'];
    const first = data[0]?.timestampMs;
    const last = data[data.length - 1]?.timestampMs;
    if (!Number.isFinite(first) || !Number.isFinite(last)) return ['auto', 'auto'];
    return [first, last];
  }, [data]);

  const yDomain = useMemo(() => {
    const values = data.map((d) => d[metricKey]).filter((v) => typeof v === 'number');
    if (values.length === 0) return ['auto', 'auto'];
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    if (showTarget) {
      lo = Math.min(lo, targetMin);
      hi = Math.max(hi, targetMax);
    }
    const pad = (hi - lo) * 0.1 || 1;
    return [parseFloat((lo - pad).toFixed(2)), parseFloat((hi + pad).toFixed(2))];
  }, [data, metricKey, showTarget, targetMin, targetMax]);

  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--portal-grid)" />
          <XAxis
            dataKey="timestampMs"
            type="number"
            domain={xDomain}
            scale="time"
            stroke="var(--portal-text-dim)"
            tick={{ fontSize: 12 }}
            tickFormatter={(value) => formatChartTime(value)}
          />
          <YAxis
            stroke="var(--portal-text-dim)"
            domain={yDomain}
            tick={{ fontSize: 12 }}
            label={{
              value: unit,
              angle: 0,
              position: 'insideTopLeft',
              fill: 'var(--portal-text-dim)',
              fontSize: 11
            }}
          />
          {showTarget ? (
            <ReferenceArea
              y1={target.min}
              y2={target.max}
              fill={color}
              fillOpacity={0.13}
              stroke={color}
              strokeOpacity={0.5}
              label={{ value: `${target.min}–${target.max}${unit ? ` ${unit}` : ''}`, position: 'insideTopRight', fill: color, fontSize: 10, opacity: 0.7 }}
            />
          ) : null}
          <Tooltip
            contentStyle={{
              background: 'var(--portal-card-bg)',
              border: '1px solid var(--portal-border)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--portal-text)'
            }}
            formatter={(value) => [formatMetricValue(value, precision, unit), label]}
            labelFormatter={(value) => formatChartTime(value, true)}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line
            type="linear"
            dataKey={metricKey}
            name={`${label}${unit ? ` (${unit})` : ''}`}
            stroke={color}
            strokeWidth={2.2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
});

export default memo(TelemetryChart);
