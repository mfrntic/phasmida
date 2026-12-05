export function normalizeMetricKey(metric) {
  if (typeof metric !== 'string') return '';
  return metric.replace(/[\s_.-]+/g, '').toLowerCase();
}

const METRIC_LABELS = {
  iaq: 'Indoor Air Quality',
  pressure: 'Air Pressure',
  gasresistance: 'Gas Resistance',
  co2eq: 'CO2 Equivalent',
  tvoc: 'Total VOC',
  voc: 'VOC',
  soilmoisture: 'Soil Moisture',
  illuminance: 'Illuminance',
};

export function toMetricLabel(metric) {
  const normalized = normalizeMetricKey(metric);
  if (METRIC_LABELS[normalized]) return METRIC_LABELS[normalized];

  return String(metric || '')
    .replace(/[_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function getMetricDescriptor({ metricKey, unit, value }) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;

  const normalizedMetricKey = normalizeMetricKey(metricKey);
  const normalizedUnit = String(unit || '').trim().toLowerCase();

  const isLuxMetric = normalizedUnit === 'lx' || normalizedMetricKey === 'light' || normalizedMetricKey === 'illuminance';
  if (isLuxMetric) {
    if (value < 200) return 'LOW · < 200 lx';
    if (value <= 2000) return 'MED · 200–2000 lx';
    return 'HIGH · > 2000 lx';
  }

  const isIaqMetric = normalizedMetricKey === 'iaq' || normalizedMetricKey === 'indoorairquality';
  if (isIaqMetric) {
    if (value <= 50) return 'EXCELLENT · 0–50';
    if (value <= 100) return 'GOOD · 51–100';
    if (value <= 150) return 'MODERATE · 101–150';
    if (value <= 200) return 'POOR · 151–200';
    if (value <= 250) return 'VERY POOR · 201–250';
    if (value <= 350) return 'SEVERE · 251–350';
    return 'EXTREME · 351+';
  }

  return null;
}