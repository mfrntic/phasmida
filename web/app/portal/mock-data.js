// Mock-only data for the portal dashboard. No backend wired yet.
// Telemetry for the primary terrarium is generated for the last 24 hours so
// the chart looks realistic. Other terraria use shorter mocked series.

function generateSeries({ baseTemp, baseHumidity, points = 48, stepMinutes = 30 }) {
  const out = [];
  const now = Date.now();
  for (let i = points - 1; i >= 0; i -= 1) {
    const ts = new Date(now - i * stepMinutes * 60 * 1000);
    const dayPhase = Math.sin((ts.getHours() + ts.getMinutes() / 60) / 24 * Math.PI * 2);
    const noise = (Math.sin(i * 0.7) + Math.cos(i * 1.3)) * 0.25;
    out.push({
      timestamp: ts.toISOString(),
      temperature: +(baseTemp + dayPhase * 1.6 + noise).toFixed(1),
      humidity: Math.round(baseHumidity - dayPhase * 4 + noise * 2)
    });
  }
  return out;
}

export const mockTerraria = [
  {
    id: 'dvc-terrarium-living-01',
    label: 'ChamberOne · Living Room',
    species: 'Phyllium philippinicum',
    device_type: 'GAD-CLIMATE-01',
    status: 'online',
    last_seen_at: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    targets: {
      temperature: { min: 22, max: 26, unit: '°C' },
      humidity: { min: 65, max: 80, unit: '%' }
    },
    current: { temperature: 24.6, humidity: 72 },
    lighting: { mode: 'Day cycle', on: true, nextChangeIn: '4h 12m' },
    fogger: { on: false, lastBurst: '07:42' },
    lastFed: '2 days ago',
    cameraStreamLabel: 'Live · 1080p'
  },
  {
    id: 'dvc-gecko-rack-02',
    label: 'Gecko Rack A2',
    species: 'Correlophus ciliatus',
    device_type: 'GAD-CLIMATE-01',
    status: 'offline',
    last_seen_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    targets: {
      temperature: { min: 21, max: 25, unit: '°C' },
      humidity: { min: 60, max: 75, unit: '%' }
    },
    current: { temperature: 21.8, humidity: 54 },
    lighting: { mode: 'Night cycle', on: false, nextChangeIn: '7h 02m' },
    fogger: { on: false, lastBurst: '22:15' },
    lastFed: 'yesterday',
    cameraStreamLabel: 'Stream offline'
  },
  {
    id: 'dvc-incubator-03',
    label: 'Incubator Shelf 03',
    species: 'Eggs · multiple clutches',
    device_type: 'GAD-CLIMATE-01',
    status: 'online',
    last_seen_at: new Date(Date.now() - 1 * 60 * 1000).toISOString(),
    targets: {
      temperature: { min: 26, max: 28, unit: '°C' },
      humidity: { min: 70, max: 80, unit: '%' }
    },
    current: { temperature: 27.3, humidity: 74 },
    lighting: { mode: 'Dark', on: false, nextChangeIn: '—' },
    fogger: { on: true, lastBurst: 'just now' },
    lastFed: '—',
    cameraStreamLabel: 'Live · 720p'
  }
];

// Slim alias used by other portal pages.
export const mockMyDevices = mockTerraria.map(({ id, label, device_type, status, last_seen_at }) => ({
  id, label, device_type, status, last_seen_at
}));

export const mockTelemetryByDeviceId = {
  'dvc-terrarium-living-01': generateSeries({ baseTemp: 24.5, baseHumidity: 72, points: 48, stepMinutes: 30 }),
  'dvc-gecko-rack-02': generateSeries({ baseTemp: 22.0, baseHumidity: 56, points: 24, stepMinutes: 60 }),
  'dvc-incubator-03': generateSeries({ baseTemp: 27.2, baseHumidity: 74, points: 24, stepMinutes: 60 })
};

export const mockAlerts = [
  {
    id: 'alr-01',
    severity: 'warning',
    deviceId: 'dvc-gecko-rack-02',
    title: 'Humidity below target',
    detail: 'Gecko Rack A2 dropped to 54% (target 60–75%).',
    at: new Date(Date.now() - 35 * 60 * 1000).toISOString()
  },
  {
    id: 'alr-02',
    severity: 'info',
    deviceId: 'dvc-terrarium-living-01',
    title: 'Fogger cycle completed',
    detail: 'ChamberOne · 12s burst at 07:42.',
    at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
  },
  {
    id: 'alr-03',
    severity: 'critical',
    deviceId: 'dvc-gecko-rack-02',
    title: 'Device offline',
    detail: 'Last contact 3h ago. Check power and Wi-Fi.',
    at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString()
  }
];

export const mockAdminUsers = [
  { id: 'usr-01', email: 'owner@phasmida.eu', role: 'admin', email_verified: true, created_at: '2026-03-03T09:00:00.000Z' },
  { id: 'usr-02', email: 'keeper.ana@example.com', role: 'user', email_verified: true, created_at: '2026-03-18T14:10:00.000Z' },
  { id: 'usr-03', email: 'hobby.marko@example.com', role: 'user', email_verified: false, created_at: '2026-04-02T17:45:00.000Z' }
];

export const mockAdminDevices = [
  { id: 'adm-001', label: 'Living Room Terrarium', owner_email: 'keeper.ana@example.com', status: 'active', pairing_code: 'AB3D7KQZ', last_seen_at: '2026-04-29T09:26:00.000Z' },
  { id: 'adm-002', label: 'Gecko Rack A2', owner_email: 'hobby.marko@example.com', status: 'active', pairing_code: 'CD8L5NRT', last_seen_at: '2026-04-29T07:11:00.000Z' },
  { id: 'adm-003', label: 'Spare Unit', owner_email: null, status: 'active', pairing_code: 'FG2P9HMX', last_seen_at: null }
];

// ─── Biosystems (GET /biosystem/) ────────────────────────────────────────────
// Matches OpenAPI schema: id (ObjectId string), label, species, targets (array),
// biosystem_type, description, device_count, created_at, updated_at.

export const mockBiosystems = [
  {
    id: '6639f1a2b4e2c80012a001aa',
    label: 'ChamberOne · Living Room',
    name: 'ChamberOne · Living Room',
    species: 'Phyllium philippinicum',
    biosystem_type: 'tropical_terrarium',
    description: 'High-humidity tropical setup for Phyllium philippinicum adults.',
    targets: [
      { metric: 'temperature', min: 22, max: 26, unit: '°C' },
      { metric: 'humidity', min: 65, max: 80, unit: '%' }
    ],
    device_count: 1,
    created_at: '2026-03-10T08:00:00.000Z',
    updated_at: '2026-04-20T11:22:00.000Z'
  },
  {
    id: '6639f1a2b4e2c80012a002bb',
    label: 'Gecko Rack A2',
    name: 'Gecko Rack A2',
    species: 'Correlophus ciliatus',
    biosystem_type: 'rack_system',
    description: 'Crested gecko rack, three tubs, night-cycle active.',
    targets: [
      { metric: 'temperature', min: 21, max: 25, unit: '°C' },
      { metric: 'humidity', min: 60, max: 75, unit: '%' }
    ],
    device_count: 1,
    created_at: '2026-03-15T14:00:00.000Z',
    updated_at: '2026-04-18T09:05:00.000Z'
  },
  {
    id: '6639f1a2b4e2c80012a003cc',
    label: 'Incubator Shelf 03',
    name: 'Incubator Shelf 03',
    species: 'Eggs · multiple clutches',
    biosystem_type: 'incubator',
    description: 'Dark incubation shelf, constant temp and humidity.',
    targets: [
      { metric: 'temperature', min: 26, max: 28, unit: '°C' },
      { metric: 'humidity', min: 70, max: 80, unit: '%' }
    ],
    device_count: 1,
    created_at: '2026-03-20T10:30:00.000Z',
    updated_at: '2026-05-01T07:45:00.000Z'
  }
];

// ─── Physical devices (GET /devices/) ────────────────────────────────────────
// Matches OpenAPI schema: id (ObjectId string), device_type (hardware model id),
// key_type, status ("active"|"revoked"), mac_address, biosystem_id, label,
// claimed_at, last_seen_at, created_at.
// Online/offline is derived: last_seen_at within last 5 minutes = online.

export const ENV_DEVICE_LABELS = {
  'ENV-PRO-01': 'ENV PRO UNIT',
  'ENV-III-01': 'ENV III UNIT'
};

export const mockDevices = [
  {
    id: '6639f2c3d5f3d90023b001dd',
    device_type: 'ENV-PRO-01',
    key_type: 'bundled',
    status: 'active',
    mac_address: 'A4:CF:12:2E:77:01',
    biosystem_id: '6639f1a2b4e2c80012a001aa',
    label: 'ChamberOne Probe',
    claimed_at: '2026-03-10T08:05:00.000Z',
    last_seen_at: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    created_at: '2026-03-01T00:00:00.000Z'
  },
  {
    id: '6639f2c3d5f3d90023b002ee',
    device_type: 'ENV-III-01',
    key_type: 'bundled',
    status: 'active',
    mac_address: 'A4:CF:12:2E:77:02',
    biosystem_id: '6639f1a2b4e2c80012a002bb',
    label: 'Gecko Rack Probe',
    claimed_at: '2026-03-15T14:10:00.000Z',
    last_seen_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    created_at: '2026-03-05T00:00:00.000Z'
  },
  {
    id: '6639f2c3d5f3d90023b003ff',
    device_type: 'ENV-PRO-01',
    key_type: 'bundled',
    status: 'active',
    mac_address: 'A4:CF:12:2E:77:03',
    biosystem_id: '6639f1a2b4e2c80012a003cc',
    label: 'Incubator Probe',
    claimed_at: '2026-03-20T10:35:00.000Z',
    last_seen_at: new Date(Date.now() - 90 * 1000).toISOString(),
    created_at: '2026-03-08T00:00:00.000Z'
  }
];

// ─── Device latest telemetry (GET /devices/:id/telemetry/latest) ──────────────
// Returns array of probe readings. shape: { probe, sensorType, timestamp,
// received_at, measurements: { [metric]: value } }

function deviceLatest({ temp, humidity, soilMoisture, probeId, sensorType }) {
  const now = new Date().toISOString();
  return [
    {
      probe: probeId,
      sensorType,
      timestamp: new Date(Date.now() - 45 * 1000).toISOString(),
      received_at: now,
      measurements: {
        temperature: temp,
        humidity,
        ...(soilMoisture != null ? { soil_moisture: soilMoisture } : {})
      }
    }
  ];
}

export const mockDeviceLatestTelemetry = {
  '6639f2c3d5f3d90023b001dd': deviceLatest({ temp: 24.6, humidity: 72, probeId: 'probe-1', sensorType: 'climate' }),
  '6639f2c3d5f3d90023b003ff': deviceLatest({ temp: 27.3, humidity: 74, probeId: 'probe-1', sensorType: 'climate' })
};

// ─── Device telemetry range (GET /devices/:id/telemetry/) ─────────────────────
// shape: { data: [{ id, timestamp, meta: { device_id, probe, sensorType, received_at },
//   measurements: { temperature, humidity } }], nextCursor: null }

function generateDeviceRangeSeries({ deviceId, baseTemp, baseHumidity, probe, sensorType, points = 48, stepMinutes = 30 }) {
  const now = Date.now();
  const data = [];
  for (let i = points - 1; i >= 0; i -= 1) {
    const ts = new Date(now - i * stepMinutes * 60 * 1000);
    const dayPhase = Math.sin((ts.getHours() + ts.getMinutes() / 60) / 24 * Math.PI * 2);
    const noise = (Math.sin(i * 0.7) + Math.cos(i * 1.3)) * 0.25;
    data.push({
      id: `mock-${deviceId}-${i}`,
      timestamp: ts.toISOString(),
      meta: { device_id: deviceId, probe, sensorType, received_at: ts.toISOString() },
      measurements: {
        temperature: +(baseTemp + dayPhase * 1.6 + noise).toFixed(1),
        humidity: Math.round(baseHumidity - dayPhase * 4 + noise * 2)
      }
    });
  }
  return { data, nextCursor: null };
}

export const mockDeviceTelemetryRange = {
  '6639f2c3d5f3d90023b001dd': generateDeviceRangeSeries({ deviceId: '6639f2c3d5f3d90023b001dd', baseTemp: 24.5, baseHumidity: 72, probe: 'probe-1', sensorType: 'climate', points: 48, stepMinutes: 30 }),
  '6639f2c3d5f3d90023b003ff': generateDeviceRangeSeries({ deviceId: '6639f2c3d5f3d90023b003ff', baseTemp: 27.2, baseHumidity: 74, probe: 'probe-1', sensorType: 'climate', points: 24, stepMinutes: 60 })
};

// ─── Dashboard convenience: maps legacy terrarium id → biosystem id ───────────
export const mockTerrariumBiosystemId = {
  'dvc-terrarium-living-01': '6639f1a2b4e2c80012a001aa',
  'dvc-gecko-rack-02':       '6639f1a2b4e2c80012a002bb',
  'dvc-incubator-03':        '6639f1a2b4e2c80012a003cc'
};
