export const dashboardFeatures = [
  {
    image: '/assets/images/screenshot01.jpg',
    title: 'Workspace overview with live status',
    text: 'See every biosystem in one place, with online/offline counters, open alerts, and the latest readings on the same screen.',
  },
  {
    image: '/assets/images/screenshot02.jpg',
    title: 'Per-device detail and 24h telemetry',
    text: 'Open any device for live cards and a full telemetry chart with 1h, 3h, 6h, 24h, and 7d windows for quick troubleshooting.',
  },
  {
    image: '/assets/images/screenshot03.jpg',
    title: 'Biosystem catalog and probe readiness',
    text: 'Manage biosystems with search and status filters, then inspect available probes and target ranges before opening a live view.',
  },
  {
    image: '/assets/images/screenshot04.jpg',
    title: 'Combined temperature and humidity trends',
    text: 'Track temperature and humidity together in a single trend chart to spot drift, correlate events, and confirm enclosure stability.',
  },
];

export const dashTiles = [
  { label: 'Temperature', value: '26.4°', sub: 'min 24.1 · max 27.8 today', bar: 72 },
  { label: 'Humidity', value: '78%', sub: 'min 61% · max 83% today', bar: 78 },
  { label: 'Pressure / Air quality', value: '1008 hPa', sub: 'ENV III / ENV Pro · stable', bar: 55 },
  { label: 'Device uptime', value: '14 d', sub: 'Last restart 13 Apr', bar: 96 },
  { label: 'Active alerts', value: '1', sub: 'Temp above range · Terrarium 3', color: '#f0a44a' },
  { label: 'Last reading', value: '38 s ago', sub: null, status: 'All devices reporting' },
];

export const dashDevices = [
  'Medauroidea colony — main',
  'Isopod bioactive — shelf B',
  'Springtail culture — backup',
  'Armadillidium colony — shelf A',
  'Nymph rearing box — batch 3',
];

export const alertHeader = 'Active alerts — Medauroidea colony';

export const alertItems = [
  { ok: false, label: 'Temperature above threshold', sub: '29.1 °C · limit 28.0 °C · since 14:22' },
  { ok: true, label: 'Humidity within range', sub: '76% · range 60–85% · OK' },
  { ok: true, label: 'Device online', sub: 'Last heartbeat 38 s ago' },
];

// Phasmida Smart Cloud is free. Limits are fair-use guards against abuse,
// kept in sync with api/src/services/plan-catalog.js.
export const plans = [
  {
    name: 'Smart Cloud',
    price: '0 €',
    per: 'free, no subscription',
    badge: 'FREE FOR EVERYONE',
    featured: true,
    features: [
      'Up to 20 devices',
      'Sensor history and charts',
      'Live camera stream',
      'Range and offline alerts in the portal',
      'Web dashboard and care log',
      'Up to 20 API keys for integrations',
    ],
    cta: { label: 'Create free account', href: '/register', variant: 'primary' },
    note: 'No card, no trial, no paid tier. Limits are fair use only; ask us if you need more.',
  },
];

export const pairingSteps = [
  {
    n: '1',
    title: 'Power on your Core Module',
    text: 'Plug the module into power. It boots immediately and starts setup mode for first-time connection.',
  },
  {
    n: '2',
    title: 'Connect to your WiFi',
    text: 'On first boot the module opens a setup hotspot. Connect your phone, enter your home WiFi credentials — done.',
  },
  {
    n: '3',
    title: 'Claim your Core Module',
    text: 'Log into Smart Cloud, click "Add Device" and enter the pairing code from the box insert to link it to your account.',
  },
  {
    n: '4',
    title: 'Live in 60 seconds',
    text: 'The module appears in your dashboard with the first reading from every connected sensor. From this point it reports every 60 seconds over MQTT/TLS.',
  },
];
