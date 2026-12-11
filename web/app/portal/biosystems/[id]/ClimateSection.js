'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FiAlertTriangle, FiArrowDownRight, FiArrowUpRight, FiMinus, FiMoon, FiSun } from 'react-icons/fi';
import portalStyles from '../../portal.module.css';
import styles from './ClimateSection.module.css';
import SectionHeaderRow from '../../components/SectionHeaderRow';
import { toMetricLabel } from '../../utils/metrics';
import { parseJsonSafe } from '../../utils/api';

/*
 * Climate tab: climatology, not live readings. How warm the days and nights
 * were over the last week, month, quarter or year, how much it swings, and how
 * often it stayed in target. Everything comes from one call to
 * /biosystem/:id/climate, which reads pre-computed hourly rollups.
 */

const PERIODS = [
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: '1y', label: '1 year' },
];

const PERIOD_STORAGE_KEY = 'portal_climate_period';

const METRIC_COLORS = {
  temperature: '#4dbd88',
  humidity: '#66a6ff',
  co2: '#f6a623',
  pressure: '#a08af8',
};
const NIGHT_COLOR = '#8f86e8';

function metricColor(metric) {
  return METRIC_COLORS[metric] ?? '#5b8dd6';
}

function factorOf(target) {
  return Number.isFinite(target?.unitFactor) ? target.unitFactor : 1;
}

function precisionOf(target) {
  return Number.isInteger(target?.precision) ? target.precision : 1;
}

function hasRange(target) {
  return target && target.min != null && target.max != null && !(target.min === 0 && target.max === 0);
}

function readStoredPeriod() {
  if (typeof window === 'undefined') return '30d';
  const stored = localStorage.getItem(PERIOD_STORAGE_KEY);
  return PERIODS.some((p) => p.key === stored) ? stored : '30d';
}

function formatDate(iso, opts = { day: 'numeric', month: 'short' }) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('hr-HR', opts);
}

function localIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Whole local days in the period with no readings at all, as ranges of dates.
// The first (partial) day of the period is skipped.
function findGaps(daily, fromIso, toIso) {
  const have = new Set((daily || []).map((d) => d.date));
  const start = new Date(fromIso);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + 1);
  const end = new Date(toIso);
  const gaps = [];
  let current = null;
  for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
    const iso = localIsoDate(day);
    if (have.has(iso)) {
      current = null;
    } else if (current) {
      current.to = iso;
      current.days += 1;
    } else {
      current = { from: iso, to: iso, days: 1 };
      gaps.push(current);
    }
  }
  return gaps;
}

function formatGap(gap) {
  if (gap.from === gap.to) return formatDate(gap.from);
  return `${formatDate(gap.from)} – ${formatDate(gap.to)}`;
}

function formatMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('hr-HR', { month: 'long', year: 'numeric' });
}

// Scale a raw value to display units and format it.
function useFormatter(target) {
  return useCallback((raw, { signed = false } = {}) => {
    if (raw == null || !Number.isFinite(raw)) return '—';
    const value = raw * factorOf(target);
    const text = value.toFixed(precisionOf(target));
    return signed && value > 0 ? `+${text}` : text;
  }, [target]);
}

function Delta({ current, previous, target }) {
  const fmt = useFormatter(target);
  if (current == null || previous == null) return null;
  const diff = current - previous;
  const threshold = 0.5 * 10 ** -precisionOf(target) / factorOf(target);
  const Icon = Math.abs(diff) < threshold ? FiMinus : diff > 0 ? FiArrowUpRight : FiArrowDownRight;
  return (
    <span className={styles.delta} title="Compared with the previous period of the same length">
      <Icon aria-hidden="true" /> {fmt(diff, { signed: true })}
    </span>
  );
}

function SummaryCard({ metric, target, summary, previous }) {
  const fmt = useFormatter(target);
  const unit = target?.unit || '';
  const s = summary;
  return (
    <article className={styles.card}>
      <header className={styles.cardHead}>
        <span className={styles.dot} style={{ background: metricColor(metric) }} aria-hidden="true" />
        <span className={styles.cardTitle}>{toMetricLabel(metric)}</span>
        {hasRange(target) ? (
          <span className={styles.cardTarget}>target {fmt(target.min)}–{fmt(target.max)} {unit}</span>
        ) : null}
      </header>

      <div className={styles.dayNight}>
        <div className={styles.dnBlock}>
          <span className={styles.dnLabel}><FiSun aria-hidden="true" /> Day</span>
          <span className={styles.dnValue}>{fmt(s.dayMean)}<span className={styles.unit}>{unit}</span></span>
          <Delta current={s.dayMean} previous={previous?.dayMean} target={target} />
        </div>
        <div className={styles.dnBlock}>
          <span className={styles.dnLabel}><FiMoon aria-hidden="true" /> Night</span>
          <span className={styles.dnValue}>{fmt(s.nightMean)}<span className={styles.unit}>{unit}</span></span>
          <Delta current={s.nightMean} previous={previous?.nightMean} target={target} />
        </div>
      </div>

      <dl className={styles.facts}>
        <div>
          <dt>Typical daily range</dt>
          <dd>{fmt(s.avgDailyMin)} – {fmt(s.avgDailyMax)} {unit}</dd>
        </div>
        <div>
          <dt>Day vs night</dt>
          <dd>{fmt(s.dayNightDiff, { signed: true })} {unit}</dd>
        </div>
        <div>
          <dt>Highest</dt>
          <dd>{fmt(s.highest?.value)} {unit} <span className={styles.when}>{formatDate(s.highest?.date)}</span></dd>
        </div>
        <div>
          <dt>Lowest</dt>
          <dd>{fmt(s.lowest?.value)} {unit} <span className={styles.when}>{formatDate(s.lowest?.date)}</span></dd>
        </div>
      </dl>

      {s.inTargetPct !== undefined ? (
        <div className={styles.targetShare}>
          <div className={styles.targetBar} aria-hidden="true">
            <span className={styles.targetBelow} style={{ width: `${s.belowTargetPct}%` }} />
            <span className={styles.targetIn} style={{ width: `${s.inTargetPct}%` }} />
            <span className={styles.targetAbove} style={{ width: `${s.aboveTargetPct}%` }} />
          </div>
          <p className={styles.targetText}>
            <strong>{Math.round(s.inTargetPct)}%</strong> of hours in target
            {s.belowTargetPct >= 0.5 ? ` · ${Math.round(s.belowTargetPct)}% below` : ''}
            {s.aboveTargetPct >= 0.5 ? ` · ${Math.round(s.aboveTargetPct)}% above` : ''}
            {previous?.inTargetPct !== undefined ? ` · previously ${Math.round(previous.inTargetPct)}%` : ''}
          </p>
        </div>
      ) : null}
    </article>
  );
}

// Daily points; for a year they are folded into weeks so the chart stays readable.
function buildTrend(daily, metric, factor, weekly) {
  const rows = daily
    .map((d) => ({ date: d.date, v: d.metrics?.[metric] }))
    .filter((d) => d.v?.all);
  const toPoint = (date, list) => {
    const mean = (key) => {
      const vals = list.map((x) => x[key]?.mean).filter((v) => typeof v === 'number');
      return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length) * factor : null;
    };
    const mins = list.map((x) => x.all?.min).filter((v) => typeof v === 'number');
    const maxs = list.map((x) => x.all?.max).filter((v) => typeof v === 'number');
    return {
      date,
      day: mean('day'),
      night: mean('night'),
      band: mins.length ? [Math.min(...mins) * factor, Math.max(...maxs) * factor] : null,
    };
  };
  if (!weekly) return rows.map((r) => toPoint(r.date, [r.v]));
  const weeks = [];
  for (let i = 0; i < rows.length; i += 7) {
    const chunk = rows.slice(i, i + 7);
    weeks.push(toPoint(chunk[0].date, chunk.map((c) => c.v)));
  }
  return weeks;
}

function TrendTooltip({ active, payload, target, weekly }) {
  if (!active || !payload?.length) return null;
  const p = payload[0]?.payload;
  if (!p) return null;
  const digits = precisionOf(target);
  const unit = target?.unit || '';
  const f = (v) => (typeof v === 'number' ? `${v.toFixed(digits)} ${unit}` : '—');
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTime}>{weekly ? `Week of ${formatDate(p.date)}` : formatDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
      <p><FiSun aria-hidden="true" /> Day {f(p.day)}</p>
      <p><FiMoon aria-hidden="true" /> Night {f(p.night)}</p>
      {p.band ? <p>Range {f(p.band[0])} – {f(p.band[1])}</p> : null}
    </div>
  );
}

function TrendChart({ metric, target, daily, weekly }) {
  const factor = factorOf(target);
  const data = useMemo(() => buildTrend(daily, metric, factor, weekly), [daily, metric, factor, weekly]);
  const color = metricColor(metric);
  const digits = precisionOf(target) > 0 ? 1 : 0;
  if (data.length === 0) return <p className={portalStyles.message}>No data in this period.</p>;
  return (
    <ResponsiveContainer width="100%" height={230}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--portal-border)" vertical={false} />
        <XAxis
          dataKey="date"
          tickFormatter={(d) => formatDate(d, weekly ? { month: 'short' } : { day: 'numeric', month: 'numeric' })}
          tick={{ fontSize: 11, fill: 'var(--portal-text-dim)' }}
          minTickGap={28}
          stroke="var(--portal-border)"
        />
        <YAxis width={44} domain={['auto', 'auto']} tickFormatter={(v) => Number(v).toFixed(digits)} tick={{ fontSize: 11, fill: 'var(--portal-text-dim)' }} stroke="var(--portal-border)" />
        {hasRange(target) ? (
          <ReferenceArea y1={target.min * factor} y2={target.max * factor} fill={color} fillOpacity={0.07} stroke={color} strokeOpacity={0.25} strokeDasharray="4 4" ifOverflow="extendDomain" />
        ) : null}
        <Area dataKey="band" stroke="none" fill={color} fillOpacity={0.14} isAnimationActive={false} />
        <Line dataKey="day" stroke={color} strokeWidth={2} dot={data.length <= 31 ? { r: 2.5 } : false} isAnimationActive={false} connectNulls />
        <Line dataKey="night" stroke={NIGHT_COLOR} strokeWidth={2} strokeDasharray="5 3" dot={data.length <= 31 ? { r: 2.5 } : false} isAnimationActive={false} connectNulls />
        <Tooltip content={<TrendTooltip target={target} weekly={weekly} />} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function ProfileChart({ metric, target, profile, dayWindow }) {
  const factor = factorOf(target);
  const color = metricColor(metric);
  const digits = precisionOf(target) > 0 ? 1 : 0;
  const data = profile
    .filter((h) => typeof h.metrics?.[metric] === 'number')
    .map((h) => ({ hour: h.hour, value: h.metrics[metric] * factor }));
  if (data.length < 3) return <p className={portalStyles.message}>Not enough data yet.</p>;
  const start = Number(String(dayWindow.start).split(':')[0]);
  const end = Number(String(dayWindow.end).split(':')[0]);
  const nightAreas = start < end ? [[0, start], [end, 23]] : [[end, start]];
  return (
    <ResponsiveContainer width="100%" height={170}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--portal-border)" vertical={false} />
        {nightAreas.map(([a, b]) => (
          <ReferenceArea key={`${a}-${b}`} x1={a} x2={b} fill={NIGHT_COLOR} fillOpacity={0.08} ifOverflow="hidden" />
        ))}
        <XAxis dataKey="hour" type="number" domain={[0, 23]} ticks={[0, 3, 6, 9, 12, 15, 18, 21]} tickFormatter={(h) => `${String(h).padStart(2, '0')}h`} tick={{ fontSize: 11, fill: 'var(--portal-text-dim)' }} stroke="var(--portal-border)" />
        <YAxis width={44} domain={['auto', 'auto']} tickFormatter={(v) => Number(v).toFixed(digits)} tick={{ fontSize: 11, fill: 'var(--portal-text-dim)' }} stroke="var(--portal-border)" />
        <Area dataKey="value" stroke={color} strokeWidth={2} fill={color} fillOpacity={0.15} isAnimationActive={false} baseValue="dataMin" />
        <Tooltip
          formatter={(v) => [`${Number(v).toFixed(precisionOf(target))} ${target?.unit || ''}`, 'Average']}
          labelFormatter={(h) => `${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59`}
          contentStyle={{ background: 'var(--portal-card-bg)', border: '1px solid var(--portal-border)', borderRadius: 8, fontSize: 12 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function MonthTable({ months, metrics, targets }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Month</th>
            {metrics.map((m) => (
              <th key={m} scope="colgroup" colSpan={hasRange(targets[m]) ? 4 : 3}>
                {toMetricLabel(m)}{targets[m]?.unit ? ` (${targets[m].unit})` : ''}
              </th>
            ))}
          </tr>
          <tr className={styles.subHead}>
            <th />
            {metrics.map((m) => [
              <th key={`${m}-d`}>Day</th>,
              <th key={`${m}-n`}>Night</th>,
              <th key={`${m}-r`}>Min – max</th>,
              hasRange(targets[m]) ? <th key={`${m}-t`}>In target</th> : null,
            ])}
          </tr>
        </thead>
        <tbody>
          {months.map((row) => (
            <tr key={row.month}>
              <th scope="row">{formatMonth(row.month)}</th>
              {metrics.map((m) => {
                const s = row.metrics?.[m];
                const t = targets[m];
                const f = (v) => (v == null ? '—' : (v * factorOf(t)).toFixed(precisionOf(t)));
                return [
                  <td key={`${m}-d`}>{f(s?.dayMean)}</td>,
                  <td key={`${m}-n`}>{f(s?.nightMean)}</td>,
                  <td key={`${m}-r`}>{s ? `${f(s.lowest?.value)} – ${f(s.highest?.value)}` : '—'}</td>,
                  hasRange(t) ? <td key={`${m}-t`}>{s?.inTargetPct !== undefined ? `${Math.round(s.inTargetPct)}%` : '—'}</td> : null,
                ];
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ClimateSection({
  authedFetch,
  coreApiBaseUrl,
  biosystemId,
  devicesWithActiveProbes,
  activeTargets,
}) {
  const [period, setPeriod] = useState(readStoredPeriod);
  const [result, setResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const cacheRef = useRef(new Map());

  // Only probes that report now: unplugged or outside sensors would skew history.
  const probesParam = devicesWithActiveProbes
    .flatMap((d) => d.activeProbeKeys.map((p) => `${d.deviceId}:${p}`))
    .sort()
    .join(',');
  const timezone = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' : 'UTC';
  const fetchKey = `${biosystemId}|${period}|${probesParam}|${timezone}`;

  const load = useCallback(async () => {
    if (!coreApiBaseUrl || !biosystemId) return;
    const cached = cacheRef.current.get(fetchKey);
    if (cached) {
      setResult(cached);
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const url = `${coreApiBaseUrl}/biosystem/${biosystemId}/climate?period=${period}&timezone=${encodeURIComponent(timezone)}${probesParam ? `&probes=${encodeURIComponent(probesParam)}` : ''}`;
      const response = await authedFetch(url);
      const payload = await parseJsonSafe(response);
      if (!response.ok) {
        setError(response.status === 404 ? 'Climate statistics are not available on this server yet.' : 'Could not load climate statistics.');
        return;
      }
      const next = { ...payload, key: fetchKey };
      cacheRef.current.set(fetchKey, next);
      setResult(next);
    } catch {
      setError('Could not load climate statistics.');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, biosystemId, coreApiBaseUrl, fetchKey, period, probesParam, timezone]);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  const selectPeriod = (key) => {
    setPeriod(key);
    localStorage.setItem(PERIOD_STORAGE_KEY, key);
  };

  const metrics = (result?.metrics || []).filter((m) => result?.summary?.[m]);
  const isStale = result && result.key !== fetchKey;
  const periodLabel = PERIODS.find((p) => p.key === period)?.label || period;
  const dayWindow = result?.dayWindow || { start: '08:00', end: '20:00' };
  // Two different things: history the server is still rolling up, and days
  // the devices simply did not report (offline, unplugged).
  const isProcessing = Boolean(result?.history && !result.history.complete && result.history.processedFrom && result?.from
    && new Date(result.history.processedFrom) > new Date(result.from));
  const gaps = useMemo(() => {
    if (!result?.from || !result?.to) return [];
    const all = findGaps(result.daily, result.from, result.to);
    if (!isProcessing) return all;
    // Days not processed yet are not gaps.
    const processedFrom = localIsoDate(new Date(result.history.processedFrom));
    return all.filter((g) => g.from > processedFrom);
  }, [result, isProcessing]);
  const missingDays = gaps.reduce((sum, g) => sum + g.days, 0);

  return (
    <section className={portalStyles.attachedDevicesSection}>
      <SectionHeaderRow label="Day, night and long-term averages" title="Climate" />

      <div className={styles.toolbar}>
        <p className={portalStyles.chartSub}>
          Day {dayWindow.start}–{dayWindow.end} · <Link href="#settings">change</Link>
          {isLoading ? ' · Loading…' : ''}
        </p>
        <div className={portalStyles.rangeRow} role="tablist" aria-label="Period">
          {PERIODS.map((option) => (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={period === option.key}
              onClick={() => selectPeriod(option.key)}
              className={`${portalStyles.rangeButton} ${period === option.key ? portalStyles.rangeButtonActive : ''}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className={portalStyles.message}>{error}</p> : null}

      {!result && isLoading ? (
        <p className={portalStyles.message}>Loading climate statistics…</p>
      ) : result && metrics.length === 0 ? (
        <p className={portalStyles.message}>No climate history for the last {periodLabel} yet.</p>
      ) : result ? (
        <div className={`${styles.body} ${isStale ? styles.stale : ''}`}>
          {isProcessing ? (
            <p className={styles.note} role="status">
              <FiAlertTriangle className={styles.noteIcon} aria-hidden="true" />
              <span>
                <strong>Older history is still being processed.</strong>{' '}
                Ready back to {formatDate(localIsoDate(new Date(result.history.processedFrom)), { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\.$/, '')}; the rest fills in over the next minutes.
              </span>
            </p>
          ) : null}
          {missingDays > 0 ? (
            <p className={styles.note} role="status">
              <FiAlertTriangle className={styles.noteIcon} aria-hidden="true" />
              <span>
                <strong>No readings on {missingDays} {missingDays === 1 ? 'day' : 'days'}</strong>{' '}
                ({gaps.slice(0, 3).map(formatGap).join(', ')}{gaps.length > 3 ? ', …' : ''}). Averages cover the days with data.
              </span>
            </p>
          ) : null}

          <div className={styles.cardRow}>
            {metrics.map((m) => (
              <SummaryCard key={m} metric={m} target={activeTargets[m]} summary={result.summary[m]} previous={result.previous?.[m]} />
            ))}
          </div>

          {metrics.map((m) => (
            <article key={m} className={portalStyles.chartCard}>
              <header className={styles.chartHeader}>
                <h4 className={styles.chartTitle}>
                  <span className={styles.dot} style={{ background: metricColor(m) }} aria-hidden="true" />
                  {toMetricLabel(m)} by {period === '1y' ? 'week' : 'day'}
                </h4>
                <p className={styles.legend}>
                  <span className={styles.legendLine} style={{ background: metricColor(m) }} /> day average
                  <span className={styles.legendLineDashed} style={{ borderColor: NIGHT_COLOR }} /> night average
                  <span className={styles.legendBand} style={{ background: metricColor(m) }} /> lowest–highest
                </p>
              </header>
              <TrendChart metric={m} target={activeTargets[m]} daily={result.daily} weekly={period === '1y'} />
            </article>
          ))}

          {(period === '90d' || period === '1y') && result.months?.length > 0 ? (
            <article className={portalStyles.chartCard}>
              <header className={styles.chartHeader}>
                <h4 className={styles.chartTitle}>By month</h4>
              </header>
              <MonthTable months={result.months} metrics={metrics} targets={activeTargets} />
            </article>
          ) : null}

          <article className={portalStyles.chartCard}>
            <header className={styles.chartHeader}>
              <h4 className={styles.chartTitle}>Typical day</h4>
              <p className={styles.legend}>Average for each hour over the last {periodLabel} · shaded hours are night</p>
            </header>
            <div className={styles.profileGrid}>
              {metrics.map((m) => (
                <div key={m}>
                  <p className={styles.profileLabel}>
                    <span className={styles.dot} style={{ background: metricColor(m) }} aria-hidden="true" />
                    {toMetricLabel(m)}
                  </p>
                  <ProfileChart metric={m} target={activeTargets[m]} profile={result.profile} dayWindow={dayWindow} />
                </div>
              ))}
            </div>
          </article>
        </div>
      ) : null}
    </section>
  );
}
