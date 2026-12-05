// Default target ranges offered as one-click presets. min/max are in raw
// source units; unitFactor scales them (and readings) for display.
export const TARGET_PRESETS = [
  { metric: 'temperature', min: 20, max: 30, unit: '°C', unitFactor: 1, precision: 1 },
  { metric: 'humidity', min: 40, max: 80, unit: '%', unitFactor: 1, precision: 0 },
  { metric: 'soilmoisture', min: 30, max: 60, unit: '%', unitFactor: 1, precision: 0 },
  { metric: 'light', min: 0, max: 1000, unit: 'lx', unitFactor: 1, precision: 0 },
  { metric: 'pressure', min: 90000, max: 120000, unit: 'hPa', unitFactor: 0.01, precision: 2 },
  { metric: 'gasresistance', min: 0, max: 0, unit: 'kOhm', unitFactor: 0.01, precision: 2 },
  { metric: 'iaq', min: 0, max: 0, unit: '', unitFactor: 1, precision: 0 },
];

function toNumberOrNull(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function toEditableTargets(targets) {
  return Array.isArray(targets)
    ? targets.map((t) => ({
      metric: t.metric ?? '',
      min: t.min ?? '',
      max: t.max ?? '',
      unit: t.unit ?? '',
      unitFactor: t.unitFactor ?? null,
      precision: t.precision ?? null,
    }))
    : [];
}

export function cleanTargets(targets) {
  return targets
    .map((t) => ({
      metric: String(t.metric || '').trim(),
      min: toNumberOrNull(t.min),
      max: toNumberOrNull(t.max),
      unit: String(t.unit || '').trim() || null,
      unitFactor: toNumberOrNull(t.unitFactor),
      precision: t.precision != null && Number.isInteger(Number(t.precision)) ? Number(t.precision) : null,
    }))
    .filter((t) => t.metric);
}
