'use client';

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

function toMetricLabel(metric) {
  return metric
    .replace(/[_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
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

function toChartData(points) {
  return points.map((point) => ({
    ...point,
    time: new Date(point.timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  }));
}

export default function TelemetryChart({ points, targets, height = 320 }) {
  const rawTempTarget = targets?.temperature;
  const rawHumidityTarget = targets?.humidity;
  const tempFactor = getUnitFactor(rawTempTarget);
  const humidityFactor = getUnitFactor(rawHumidityTarget);
  const tempTarget = scaleTarget(rawTempTarget, tempFactor);
  const humidityTarget = scaleTarget(rawHumidityTarget, humidityFactor);
  const tempUnit = rawTempTarget?.unit ?? '°C';
  const humidityUnit = rawHumidityTarget?.unit ?? '%';

  const data = toChartData(points).map((point) => ({
    ...point,
    temperature: typeof point.temperature === 'number' ? point.temperature * tempFactor : point.temperature,
    humidity: typeof point.humidity === 'number' ? point.humidity * humidityFactor : point.humidity,
  }));

  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--portal-grid)" />
          <XAxis dataKey="time" stroke="var(--portal-text-dim)" tick={{ fontSize: 12 }} />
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
              borderRadius: '10px',
              color: 'var(--portal-text)'
            }}
            formatter={(value, name) => {
              if (name === `Temp (${tempUnit})`) return [`${value}${tempUnit}`, name];
              if (name === `Humidity (${humidityUnit})`) return [`${value}${humidityUnit}`, name];
              return [value, name];
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line yAxisId="temp" type="monotone" dataKey="temperature" name={`Temp (${tempUnit})`} stroke="#4dbd88" strokeWidth={2.2} dot={false} isAnimationActive={false} />
          <Line yAxisId="humidity" type="monotone" dataKey="humidity" name={`Humidity (${humidityUnit})`} stroke="#66a6ff" strokeWidth={2.2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SingleMetricTelemetryChart({ points, targets, metricKey, height = 260 }) {
  const color = getMetricColor(metricKey);
  const rawTarget = resolveTargetForMetric(targets, metricKey);
  const factor = getUnitFactor(rawTarget);
  const target = scaleTarget(rawTarget, factor);
  const unit = rawTarget?.unit ?? '';
  const label = toMetricLabel(metricKey);
  const showTarget = hasTargetRange(target);
  const data = toChartData(points).map((point) => ({
    ...point,
    [metricKey]: typeof point[metricKey] === 'number' ? point[metricKey] * factor : point[metricKey],
  }));

  const yDomain = (() => {
    const values = data.map((d) => d[metricKey]).filter((v) => typeof v === 'number');
    if (values.length === 0) return ['auto', 'auto'];
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    if (showTarget) {
      lo = Math.min(lo, target.min);
      hi = Math.max(hi, target.max);
    }
    const pad = (hi - lo) * 0.1 || 1;
    return [parseFloat((lo - pad).toFixed(2)), parseFloat((hi + pad).toFixed(2))];
  })();

  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--portal-grid)" />
          <XAxis dataKey="time" stroke="var(--portal-text-dim)" tick={{ fontSize: 12 }} />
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
              borderRadius: '10px',
              color: 'var(--portal-text)'
            }}
            formatter={(value) => [`${value}${unit}`, label]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line
            type="monotone"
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
}
