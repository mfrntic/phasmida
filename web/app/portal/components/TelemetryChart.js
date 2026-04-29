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

function toChartData(points) {
  return points.map((point) => ({
    ...point,
    time: new Date(point.timestamp).toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }));
}

export default function TelemetryChart({ points, targets, height = 320 }) {
  const data = toChartData(points);
  const tempTarget = targets?.temperature;
  const humidityTarget = targets?.humidity;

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
            label={{ value: '°C', angle: 0, position: 'insideTopLeft', fill: 'var(--portal-text-dim)', fontSize: 11 }}
          />
          <YAxis
            yAxisId="humidity"
            orientation="right"
            stroke="var(--portal-text-dim)"
            domain={[0, 100]}
            tick={{ fontSize: 12 }}
            label={{ value: '%', angle: 0, position: 'insideTopRight', fill: 'var(--portal-text-dim)', fontSize: 11 }}
          />
          {tempTarget ? (
            <ReferenceArea
              yAxisId="temp"
              y1={tempTarget.min}
              y2={tempTarget.max}
              fill="#4dbd88"
              fillOpacity={0.08}
              stroke="#4dbd88"
              strokeOpacity={0.25}
              strokeDasharray="3 3"
            />
          ) : null}
          {humidityTarget ? (
            <ReferenceArea
              yAxisId="humidity"
              y1={humidityTarget.min}
              y2={humidityTarget.max}
              fill="#66a6ff"
              fillOpacity={0.06}
              stroke="#66a6ff"
              strokeOpacity={0.2}
              strokeDasharray="3 3"
            />
          ) : null}
          <Tooltip
            contentStyle={{
              background: 'var(--portal-card-bg)',
              border: '1px solid var(--portal-border)',
              borderRadius: '10px',
              color: 'var(--portal-text)'
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line yAxisId="temp" type="monotone" dataKey="temperature" name="Temp (°C)" stroke="#4dbd88" strokeWidth={2.2} dot={false} />
          <Line yAxisId="humidity" type="monotone" dataKey="humidity" name="Humidity (%)" stroke="#66a6ff" strokeWidth={2.2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
