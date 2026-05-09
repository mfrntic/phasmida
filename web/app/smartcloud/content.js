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

export const plans = [
  {
    name: 'Free',
    price: '0 €',
    per: '/ month, always',
    features: ['1 paired device', '7-day sensor history', 'Email alerts', 'Web dashboard', '1 API key for integrations'],
    cta: { label: 'Get started free', href: '/register', variant: 'ghostDark' },
  },
  {
    name: 'Hobby Keeper',
    price: '5,90 €',
    per: '/ month',
    badge: 'Most popular',
    featured: true,
    features: [
      'Up to 5 devices',
      '30-day sensor history',
      'Live camera stream',
      'Email alerts',
      'Free for 12 months with any gadget purchase',
      'Up to 3 API keys for integrations',
    ],
    cta: { label: 'Get a gadget — start free', href: '/shop', variant: 'primary' },
    note: 'Pairing code in the box activates 12 months of Keeper automatically.',
  },
  {
    name: 'Pro Keeper',
    price: '11,90 €',
    per: '/ month',
    features: [
      'Up to 20 devices',
      '120-day sensor history',
      'Live camera stream',
      'Email alerts',
      'For serious breeders and collections',
      '10 API keys for integrations included (additional keys on request)',
    ],
    cta: { label: 'Join the waitlist', href: '/waitlist?interest=topic:pro-keeper&label=Pro%20Keeper&source=smartcloud-plan', variant: 'ghostDark' },
  },
];

export const pairingSteps = [
  {
    n: '1',
    title: 'Receive your Bundle',
    text: 'Every kit ships with a pre-flashed Phasmida Core Module and the sensors you ordered. A unique pairing code is printed on the box insert.',
  },
  {
    n: '2',
    title: 'Claim your Core Module',
    text: 'Log into your account, click "Add Device" and enter the pairing code. The Core Module — and any sensors plugged into it — are claimed to your account instantly.',
  },
  {
    n: '3',
    title: 'Connect to your WiFi',
    text: 'On first boot the module opens a setup hotspot. Connect your phone, enter your home WiFi credentials — done.',
  },
  {
    n: '4',
    title: 'Live in 60 seconds',
    text: 'The module appears in your dashboard with the first reading from every connected sensor. From this point it reports every 60 seconds over MQTT/TLS.',
  },
];
