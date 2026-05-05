// Mock data used by the portal dashboard homepage (app/portal/page.js).
// Device label constants shared with devices pages.

export const ENV_DEVICE_LABELS = {
  'ENV-III-01': 'SmartCloud ENV 3',
  'ENV-PRO-01': 'SmartCloud ENV Pro',
};

// ---------------------------------------------------------------------------
// Helper: generate a telemetry series
// ---------------------------------------------------------------------------
function generateSeries({ deviceId, count = 96, tempBase, tempRange, humBase, humRange, endMs }) {
  const end = endMs || Date.now();
  const stepMs = (7 * 24 * 60 * 60 * 1000) / count;
  const points = [];
  for (let i = 0; i < count; i++) {
    const ts = end - (count - i) * stepMs;
    const noise = (v, r) => parseFloat((v + (Math.random() - 0.5) * r).toFixed(1));
    points.push({
      timestamp: new Date(ts).toISOString(),
      device_id: deviceId,
      temperature: noise(tempBase, tempRange),
      humidity: noise(humBase, humRange),
    });
  }
  return points;
}

// ---------------------------------------------------------------------------
// Terraria (demo biosystems)
// ---------------------------------------------------------------------------
export const mockTerraria = [
  {
    id: 'demo-t1',
    label: 'Terrarium Alpha',
    species: 'Anolis carolinensis',
    device_type: 'ENV-III-01',
    status: 'online',
    last_seen_at: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    current: { temperature: 26.4, humidity: 71 },
    targets: {
      temperature: { min: 24, max: 30, unit: '°C' },
      humidity:    { min: 60, max: 80, unit: '%' },
    },
    lighting: { mode: 'Day cycle', nextChangeIn: '4h 20m' },
    fogger:   { on: false, lastBurst: '18 min ago' },
    lastFed:  '2 days ago',
  },
  {
    id: 'demo-t2',
    label: 'Terrarium Beta',
    species: 'Chamaeleo calyptratus',
    device_type: 'ENV-PRO-01',
    status: 'online',
    last_seen_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    current: { temperature: 28.1, humidity: 65 },
    targets: {
      temperature: { min: 26, max: 32, unit: '°C' },
      humidity:    { min: 55, max: 75, unit: '%' },
    },
    lighting: { mode: 'UVB active', nextChangeIn: '2h 10m' },
    fogger:   { on: true,  lastBurst: '3 min ago' },
    lastFed:  '1 day ago',
  },
  {
    id: 'demo-t3',
    label: 'Terrarium Gamma',
    species: 'Pogona vitticeps',
    device_type: 'ENV-III-01',
    status: 'offline',
    last_seen_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    current: { temperature: 32.0, humidity: 38 },
    targets: {
      temperature: { min: 28, max: 38, unit: '°C' },
      humidity:    { min: 30, max: 50, unit: '%' },
    },
    lighting: { mode: 'Night cycle', nextChangeIn: '6h 45m' },
    fogger:   { on: false, lastBurst: '4h ago' },
    lastFed:  '3 days ago',
  },
];

// ---------------------------------------------------------------------------
// Telemetry series keyed by terrarium id
// ---------------------------------------------------------------------------
export const mockTelemetryByDeviceId = {
  'demo-t1': generateSeries({ deviceId: 'demo-t1', tempBase: 26.5, tempRange: 3, humBase: 71, humRange: 10 }),
  'demo-t2': generateSeries({ deviceId: 'demo-t2', tempBase: 28.0, tempRange: 3, humBase: 65, humRange: 12 }),
  'demo-t3': generateSeries({ deviceId: 'demo-t3', tempBase: 32.0, tempRange: 4, humBase: 38, humRange: 8  }),
};

// ---------------------------------------------------------------------------
// Map terrarium id → biosystem id (for "Biosystem detail" link)
// ---------------------------------------------------------------------------
export const mockTerrariumBiosystemId = {
  'demo-t1': 'demo-bs1',
  'demo-t2': 'demo-bs2',
  'demo-t3': 'demo-bs3',
};

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------
export const mockAlerts = [
  {
    id: 'a1',
    severity: 'warning',
    title: 'Humidity below target',
    detail: 'Terrarium Beta — 52 % (target ≥ 55 %)',
    at: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
  },
  {
    id: 'a2',
    severity: 'critical',
    title: 'Device offline',
    detail: 'Terrarium Gamma has not reported for 3 hours',
    at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'a3',
    severity: 'info',
    title: 'Firmware update available',
    detail: 'SmartCloud ENV 3 · v1.4.2 → v1.5.0',
    at: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
  },
];
