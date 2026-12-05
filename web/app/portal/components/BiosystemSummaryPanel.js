'use client';

import { useEffect, useMemo, useState } from 'react';
import { FiAlertTriangle, FiCheckCircle, FiInfo } from 'react-icons/fi';
import { normalizeMetricKey, toMetricLabel } from '../utils/metrics';
import { relativeTime } from '../biosystems/utils';
import styles from '../portal.module.css';

const RANGE_MS = 24 * 60 * 60 * 1000;
// 15-minute buckets over 24 h.
const TARGET_POINTS = 96;
const DEFAULT_BUCKET_MS = 15 * 60 * 1000;
const REFRESH_MS = 5 * 60 * 1000;
const ALERT_FETCH_LIMIT = 200;
const ALERT_GROUPS_SHOWN = 4;

// Calibration values the soil probe sends alongside soilMoisture; not something
// a keeper reads (the rest of the portal hides them too).
const HIDDEN_METRICS = new Set(['soilmoistureraw', 'soilmoisturedry']);

// Unit to show when the biosystem has no target (and so no unit) for a metric.
const FALLBACK_UNITS = {
  temperature: '°C',
  humidity: '%',
  soilmoisture: '%',
  illuminance: 'lx',
  light: 'lx',
};

const METRIC_ORDER = ['temperature', 'humidity', 'soilmoisture', 'pressure', 'iaq', 'co2', 'co2eq', 'tvoc', 'gasresistance', 'illuminance', 'light'];

function hasRange(target) {
  return Boolean(target)
    && typeof target.min === 'number'
    && typeof target.max === 'number'
    && target.max > target.min;
}

function formatValue(value, target) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const factor = typeof target?.unitFactor === 'number' ? target.unitFactor : 1;
  const precision = Number.isInteger(target?.precision) ? target.precision : 1;
  return (value * factor).toFixed(precision);
}

function unitFor(key, target) {
  const unit = target?.unit || FALLBACK_UNITS[key] || '';
  return unit ? ` ${unit}` : '';
}

function metricRank(key) {
  const index = METRIC_ORDER.indexOf(key);
  return index === -1 ? METRIC_ORDER.length : index;
}

function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
}

/** Device events store their payload as a JSON string; pull out something readable. */
function describeAlertDetail(alert) {
  const raw = alert?.detail;
  if (!raw) return '';
  if (typeof raw === 'string' && raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.probe) return `Probe ${parsed.probe}`;
      return Object.entries(parsed).map(([k, v]) => `${k}: ${v}`).join(', ');
    } catch {
      return raw;
    }
  }
  return String(raw);
}

/**
 * Last-24h overview for the active biosystem.
 *
 * - Open alerts on its devices, grouped so 15 repeats of one threshold alert
 *   read as one line with a count.
 * - Per metric: min / avg / max and time in target range, from 15-minute
 *   averaged buckets. Only probes that are reporting right now are included,
 *   so an unplugged sensor (e.g. SOIL stuck at 100 %) does not skew the table.
 *
 * Values stay raw until display (unitFactor applied there), same as MetricCard,
 * and are compared against the raw target min/max.
 */
export default function BiosystemSummaryPanel({
  biosystemId,
  devices,
  targets,
  authedFetch,
  coreApiBaseUrl,
}) {
  const [summary, setSummary] = useState(null); // { samples, alerts, hasMoreAlerts }
  const [loadError, setLoadError] = useState('');

  const deviceIds = useMemo(
    () => (Array.isArray(devices) ? devices : [])
      .filter((d) => d?.id && d.status !== 'revoked' && String(d.device_type || '').toLowerCase() !== 'camera')
      .map((d) => String(d.id)),
    [devices]
  );
  const deviceKey = deviceIds.join(',');

  useEffect(() => {
    if (!biosystemId || !coreApiBaseUrl) return undefined;

    let cancelled = false;

    async function fetchJson(url) {
      try {
        const res = await authedFetch(url);
        if (!res.ok) return null;
        return await res.json().catch(() => null);
      } catch {
        return null;
      }
    }

    async function load() {
      const to = new Date();
      const from = new Date(to.getTime() - RANGE_MS);
      const rangeParams = new URLSearchParams({
        from: from.toISOString(),
        to: to.toISOString(),
        targetPoints: String(TARGET_POINTS),
      }).toString();

      const alertParams = new URLSearchParams({
        resolved: 'false',
        biosystemId,
        limit: String(ALERT_FETCH_LIMIT),
      }).toString();

      const [alertsPayload, ...perDevice] = await Promise.all([
        fetchJson(`${coreApiBaseUrl}/alerts?${alertParams}`),
        ...deviceIds.map(async (id) => {
          const [history, latest] = await Promise.all([
            fetchJson(`${coreApiBaseUrl}/devices/${id}/telemetry/aggregated?${rangeParams}`),
            fetchJson(`${coreApiBaseUrl}/devices/${id}/telemetry/latest`),
          ]);
          // Probes reporting right now (server-side is_active on received_at).
          const activeProbes = new Set(
            (Array.isArray(latest) ? latest : [])
              .filter((entry) => entry?.is_active !== false)
              .map((entry) => entry?.probe ?? '__legacy')
          );
          const records = Array.isArray(history?.data) ? history.data : [];
          const bucketMs = Number(history?.bucketMs) > 0 ? Number(history.bucketMs) : DEFAULT_BUCKET_MS;
          return records
            .filter((record) => activeProbes.has(record?.probe ?? '__legacy'))
            .map((record) => ({ ...record, bucketMs }));
        }),
      ]);

      const samples = {};
      perDevice.flat().forEach((record) => {
        Object.entries(record?.measurements || {}).forEach(([metric, value]) => {
          if (typeof value !== 'number' || !Number.isFinite(value)) return;
          const key = normalizeMetricKey(metric);
          if (HIDDEN_METRICS.has(key)) return;
          if (!samples[key]) samples[key] = { metric, values: [], buckets: new Set(), bucketMs: record.bucketMs };
          samples[key].values.push(value);
          // Two probes measuring the same metric share a time bucket; count it once.
          samples[key].buckets.add(record.timestamp);
        });
      });

      if (cancelled) return;
      setSummary({
        samples,
        alerts: Array.isArray(alertsPayload?.alerts) ? alertsPayload.alerts : [],
        hasMoreAlerts: Boolean(alertsPayload?.nextCursor),
      });
      setLoadError(alertsPayload === null && deviceIds.length > 0 ? 'Some data could not be loaded.' : '');
    }

    void load();
    const timer = setInterval(() => { void load(); }, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // deviceKey stands in for deviceIds (a new array on every render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authedFetch, biosystemId, coreApiBaseUrl, deviceKey]);

  const targetByKey = useMemo(() => {
    const map = {};
    Object.entries(targets || {}).forEach(([metric, target]) => {
      map[normalizeMetricKey(metric)] = target;
    });
    return map;
  }, [targets]);

  const rows = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.samples)
      .map(([key, { metric, values, buckets, bucketMs }]) => {
        const target = targetByKey[key];
        let min = Infinity;
        let max = -Infinity;
        let sum = 0;
        let inside = 0;
        const ranged = hasRange(target);
        values.forEach((v) => {
          if (v < min) min = v;
          if (v > max) max = v;
          sum += v;
          if (ranged && v >= target.min && v <= target.max) inside += 1;
        });
        return {
          key,
          metric,
          target: ranged ? target : (target || null),
          ranged,
          min,
          max,
          avg: sum / values.length,
          inRange: ranged ? Math.round((inside / values.length) * 100) : null,
          coveredMinutes: Math.round((buckets.size * bucketMs) / 60000),
        };
      })
      .sort((a, b) => {
        // Metrics with a target first, then the usual metric order.
        if (a.ranged !== b.ranged) return a.ranged ? -1 : 1;
        return metricRank(a.key) - metricRank(b.key) || a.metric.localeCompare(b.metric);
      });
  }, [summary, targetByKey]);

  const alertGroups = useMemo(() => {
    const groups = new Map();
    (summary?.alerts || []).forEach((alert) => {
      const isThreshold = alert?.type === 'threshold-violation' && alert?.metric;
      const groupKey = isThreshold
        ? `metric:${normalizeMetricKey(alert.metric)}:${alert.deviceId}`
        : `event:${alert?.title}:${alert?.detail}:${alert?.deviceId}`;
      const times = Number.isInteger(alert?.occurrences) && alert.occurrences > 0 ? alert.occurrences : 1;
      const existing = groups.get(groupKey);
      if (existing) {
        existing.count += times;
        return;
      }
      groups.set(groupKey, { key: groupKey, latest: alert, count: times, isThreshold });
    });
    // Alerts come newest first, so each group's first alert is its latest.
    return [...groups.values()];
  }, [summary]);

  const alertCount = summary?.alerts.length ?? 0;
  const alertCountLabel = `${alertCount}${summary?.hasMoreAlerts ? '+' : ''}`;

  return (
    <section className={styles.summaryPanel} aria-label="Last 24 hours">
      <header className={styles.summaryHead}>
        <p className={styles.summaryTitle}>Last 24 hours</p>
        {summary === null ? null : alertCount > 0 ? (
          <span className={styles.summaryAlertBadge}>
            <FiAlertTriangle aria-hidden="true" />
            {alertCountLabel} open {alertCount === 1 ? 'alert' : 'alerts'}
          </span>
        ) : (
          <span className={styles.summaryOkBadge}>
            <FiCheckCircle aria-hidden="true" /> No open alerts
          </span>
        )}
      </header>

      {alertGroups.length > 0 ? (
        <ul className={styles.summaryAlertList}>
          {alertGroups.slice(0, ALERT_GROUPS_SHOWN).map(({ key, latest, count, isThreshold }) => {
            const metricKey = normalizeMetricKey(latest.metric);
            const target = targetByKey[metricKey];
            const what = isThreshold ? toMetricLabel(latest.metric) : (latest.title || 'Alert');
            const detail = isThreshold && typeof latest.value === 'number'
              ? `${formatValue(latest.value, target)}${unitFor(metricKey, target)}${hasRange(target)
                ? ` · target ${formatValue(target.min, target)}–${formatValue(target.max, target)}${unitFor(metricKey, target)}`
                : ''}`
              : describeAlertDetail(latest);
            return (
              <li key={key}>
                <span className={styles.summaryAlertWhat}>{what}</span>
                {detail ? <span className={styles.summaryMuted}>{detail}</span> : null}
                {count > 1 ? <span className={styles.summaryAlertCount}>×{count}</span> : null}
                <span className={styles.summaryMuted}>{latest.at ? relativeTime(latest.at) : ''}</span>
              </li>
            );
          })}
          {alertGroups.length > ALERT_GROUPS_SHOWN ? (
            <li className={styles.summaryMuted}>
              +{alertGroups.length - ALERT_GROUPS_SHOWN} more in notifications
            </li>
          ) : null}
        </ul>
      ) : null}

      {summary === null ? (
        <p className={styles.summaryMuted}>Loading history…</p>
      ) : rows.length === 0 ? (
        <p className={styles.summaryMuted}>
          {deviceIds.length === 0 ? 'No sensor devices in this biosystem.' : 'No readings from active probes in the last 24 hours.'}
        </p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.summaryTable}>
            <thead>
              <tr>
                <th scope="col">Metric</th>
                <th scope="col">Min</th>
                <th scope="col">Avg</th>
                <th scope="col">Max</th>
                <th scope="col">
                  <span
                    className={styles.summaryHelp}
                    title="Share of the last 24 hours (in 15-minute averages) the reading stayed inside the biosystem's target range. Periods without data are not counted."
                  >
                    Time in range <FiInfo aria-hidden="true" />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const unit = unitFor(row.key, row.target);
                const tone = row.inRange == null
                  ? ''
                  : row.inRange >= 90 ? styles.summaryGood : row.inRange >= 60 ? styles.summaryWarn : styles.summaryBad;
                const hours = Math.round((row.inRange ?? 0) * row.coveredMinutes / 100 / 6) / 10;
                return (
                  <tr key={row.key}>
                    <th scope="row">
                      {toMetricLabel(row.metric)}
                      {row.ranged ? (
                        <span className={styles.summaryTarget}>
                          {formatValue(row.target.min, row.target)}–{formatValue(row.target.max, row.target)}{unit}
                        </span>
                      ) : null}
                    </th>
                    <td>{formatValue(row.min, row.target)}{unit}</td>
                    <td>{formatValue(row.avg, row.target)}{unit}</td>
                    <td>{formatValue(row.max, row.target)}{unit}</td>
                    <td>
                      {row.inRange == null ? (
                        <span className={styles.summaryMuted}>No target</span>
                      ) : (
                        <span
                          className={`${styles.summaryInRange} ${tone}`}
                          title={`${hours} h of ${formatDuration(row.coveredMinutes)} with data`}
                        >
                          <span className={styles.summaryBar} aria-hidden="true">
                            <span style={{ width: `${row.inRange}%` }} />
                          </span>
                          {row.inRange}%
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {loadError ? <p className={styles.summaryMuted}>{loadError}</p> : null}
    </section>
  );
}
