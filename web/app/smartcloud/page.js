import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import Button from '@/app/components/Button';
import styles from './page.module.css';

export const metadata = {
  title: 'Smart Cloud — Phasmida',
  description: 'Real-time terrarium monitoring from anywhere. Live sensor data, email alerts and camera stream — all in one web dashboard built for serious keepers.',
};

// ─── DATA ─────────────────────────────────────────────────────────────────────

const dashboardFeatures = [
  {
    image: '/assets/images/product-sensor-pro.webp',
    title: 'Temperature — live and trended',
    text: 'Current reading, 24-hour min/max and a trend graph per device. Know your substrate temp separately from air with the Combo module.',
  },
  {
    image: '/assets/images/pillar-insights.jpg',
    title: 'Humidity — always in range',
    text: 'Real-time relative humidity with daily trend. Set your target range per terrarium and get an email the moment it drifts.',
  },
  {
    image: '/assets/images/product-live-camera.jpg',
    title: 'Live camera stream',
    text: 'MJPEG stream from your enclosure, visible only to you. Check on a molt, a hatching, or a feeding — from anywhere with a browser.',
  },
  {
    image: '/assets/images/usecase-advanced.jpg',
    title: 'Multi-device overview',
    text: 'One page for every paired gadget. Status at a glance: online, last reading, alerts active. Collections, not just single terrariums.',
  },
];

const dashTiles = [
  { label: 'Temperature',    value: '26.4°',    sub: 'min 24.1 · max 27.8 today', bar: 72  },
  { label: 'Humidity',       value: '78%',      sub: 'min 61% · max 83% today',   bar: 78  },
  { label: 'Substrate temp', value: '23.1°',    sub: 'DS18B20 · stable',          bar: 55  },
  { label: 'Device uptime',  value: '14 d',     sub: 'Last restart 13 Apr',       bar: 96  },
  { label: 'Active alerts',  value: '1',        sub: 'Temp above range · Terrarium 3', color: '#f0a44a' },
  { label: 'Last reading',   value: '38 s ago', sub: null, status: 'All devices reporting' },
];

const dashDevices = [
  'Medauroidea colony — main',
  'Isopod bioactive — shelf B',
  'Springtail culture — backup',
  'Armadillidium colony — shelf A',
  'Nymph rearing box — batch 3',
];

const alertItems = [
  { ok: false, label: 'Temperature above threshold', sub: '29.1 °C · limit 28.0 °C · since 14:22' },
  { ok: true,  label: 'Humidity within range',       sub: '76% · range 60–85% · OK' },
  { ok: true,  label: 'Device online',               sub: 'Last heartbeat 38 s ago' },
];

const plans = [
  {
    name: 'Free',
    price: '0 €',
    per: '/ month, always',
    features: ['1 paired device', '7-day sensor history', 'Email alerts', 'Web dashboard'],
    cta: { label: 'Get started free', href: '/register', variant: 'ghostDark' },
  },
  {
    name: 'Keeper',
    price: '3–5 €',
    per: '/ month · exact price set at launch',
    badge: 'Most popular',
    featured: true,
    features: [
      'Up to 5 devices',
      '30-day sensor history',
      'Live camera stream',
      'Email alerts',
      'Free for 6 months with any gadget purchase',
    ],
    cta: { label: 'Get a gadget — start free', href: '/shop', variant: 'primary' },
    note: 'Pairing code in the box activates 6 months of Keeper automatically.',
  },
  {
    name: 'Advanced',
    price: '8–10 €',
    per: '/ month · exact price set at launch',
    features: [
      'Unlimited devices',
      '90-day sensor history',
      'Live camera stream',
      'Email alerts',
      'For serious breeders and collections',
    ],
    cta: { label: 'Join the waitlist', href: '/register', variant: 'ghostDark' },
  },
];

const coreHub = {
  sku: 'GAD-CORE-01',
  name: 'Core Hub',
  tagline: 'M5Stack CoreS3 — the brain of every Phasmida terrarium',
  desc:
    'A small touchscreen controller that sits next to the enclosure. It powers and reads all your sensors, runs the camera, talks to Smart Cloud over WiFi, and shows live readings on its own display — even when the internet is down. One Core per terrarium. Sensors and the camera plug into it.',
  bullets: [
    'Powers and reads up to 4 sensors per hub',
    '2-inch touchscreen with live local readout',
    'Pre-flashed firmware — no setup tools needed',
    'WiFi + MQTT/TLS — no separate gateway',
    'OTA firmware updates from the dashboard',
  ],
  price: '79–99 €',
  img: '/assets/images/product-smart-controller.webp',
};

const gadgets = [
  { sku: 'GAD-TEMP-01',  name: 'Temp Probe',      desc: 'Waterproof DS18B20 — plugs into the Core hub',           price: '15–19 €', img: '/assets/images/product-sensor-dlight.webp' },
  { sku: 'GAD-HUM-01',   name: 'Humidity Sensor', desc: 'DHT22 — temperature + relative humidity probe',          price: '19–25 €', img: '/assets/images/product-sensor-env3.jpg'    },
  { sku: 'GAD-COMBO-01', name: 'Climate Probe',   desc: 'DHT22 + DS18B20 — full climate picture in one probe',    price: '29–35 €', img: '/assets/images/product-sensor-pro.webp'    },
  { sku: 'GAD-CAM-01',   name: 'Live Camera',     desc: 'ESP32-CAM — 480p MJPEG stream, paired to your Core hub', price: '29–39 €', img: '/assets/images/product-live-camera.jpg'    },
];

const pairingSteps = [
  {
    n: '1',
    title: 'Receive your Core kit',
    text: 'Every kit ships with a pre-flashed Core hub and the sensors you ordered. A unique pairing code is printed on the box insert.',
    illustration: (
      <svg viewBox="0 0 160 120" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%' }}>
        <rect x="25" y="54" width="110" height="58" rx="3" fill="#f7f5f1" stroke="#1c1c1a" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="25,54 80,32 80,54" fill="#dedad3" stroke="#1c1c1a" strokeWidth="1.5" strokeLinejoin="round" />
        <polygon points="135,54 80,32 80,54" fill="#eae7e0" stroke="#1c1c1a" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="43" y="68" width="74" height="34" rx="4" fill="white" stroke="#3d5a3e" strokeWidth="1.5" />
        <rect x="52" y="75" width="18" height="18" rx="3" fill="#3d5a3e" />
        <line x1="52" y1="79" x2="46" y2="79" stroke="#3d5a3e" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="52" y1="84" x2="46" y2="84" stroke="#3d5a3e" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="52" y1="89" x2="46" y2="89" stroke="#3d5a3e" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="70" y1="79" x2="76" y2="79" stroke="#3d5a3e" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="70" y1="84" x2="76" y2="84" stroke="#3d5a3e" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="86" cy="80" r="4" fill="#3d5a3e" fillOpacity="0.4" />
        <circle cx="98" cy="80" r="3" fill="#3d5a3e" fillOpacity="0.4" />
        <rect x="104" y="76" width="6" height="8" rx="1" fill="#b8a98a" />
        <rect x="52" y="95" width="54" height="6" rx="2" fill="#f7f5f1" stroke="#b8a98a" strokeWidth="1" />
        <text x="79" y="101" textAnchor="middle" fontSize="5.5" fontFamily="monospace" fill="#3d5a3e" fontWeight="700">CODE: PH-4829</text>
      </svg>
    ),
  },
  {
    n: '2',
    title: 'Claim your Core hub',
    text: 'Log into your account, click "Add Device" and enter the pairing code. The Core hub — and any sensors plugged into it — are claimed to your account instantly.',
    illustration: (
      <svg viewBox="0 0 160 120" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%' }}>
        <path d="M18 106 L142 106 L148 116 L12 116 Z" fill="#b8a98a" stroke="#1c1c1a" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="20" y="8" width="120" height="98" rx="6" fill="#1c1c1a" />
        <rect x="26" y="16" width="108" height="82" rx="3" fill="white" />
        <circle cx="34" cy="21" r="2.5" fill="rgba(255,255,255,0.3)" />
        <circle cx="42" cy="21" r="2.5" fill="rgba(255,255,255,0.3)" />
        <circle cx="50" cy="21" r="2.5" fill="rgba(255,255,255,0.3)" />
        <line x1="26" y1="28" x2="134" y2="28" stroke="#e8e5e0" strokeWidth="1" />
        <text x="80" y="42" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1c1c1a">Add Device</text>
        <rect x="32" y="50" width="96" height="16" rx="3" fill="#f7f5f1" stroke="#b8a98a" strokeWidth="1.5" />
        <text x="80" y="61" textAnchor="middle" fontSize="8" fontFamily="monospace" fill="#3d5a3e" fontWeight="600">PH-4829</text>
        <rect x="42" y="74" width="76" height="16" rx="4" fill="#3d5a3e" />
        <text x="80" y="85" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="white">Claim Device</text>
        <path d="M116 50 L111 63 L115 60 L117 67 L120 66 L118 59 L123 56 Z" fill="#1c1c1a" fillOpacity="0.6" />
      </svg>
    ),
  },
  {
    n: '3',
    title: 'Connect to your WiFi',
    text: 'On first boot the hub opens a setup hotspot. Connect your phone, enter your home WiFi credentials — done.',
    illustration: (
      <svg viewBox="0 0 160 120" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%' }}>
        <rect x="46" y="6" width="52" height="96" rx="10" fill="#1c1c1a" />
        <rect x="51" y="14" width="42" height="76" rx="6" fill="white" />
        <rect x="65" y="95" width="14" height="3" rx="1.5" fill="rgba(255,255,255,0.25)" />
        <path d="M51 28 L51 20 Q51 14 57 14 L87 14 Q93 14 93 20 L93 28 Z" fill="#2a2a26" />
        <text x="72" y="24" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="white">WiFi Setup</text>
        <path d="M59 54 Q72 42 85 54" stroke="#3d5a3e" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M63 62 Q72 53 81 62" stroke="#3d5a3e" strokeWidth="2" fill="none" strokeLinecap="round" />
        <circle cx="72" cy="70" r="4" fill="#3d5a3e" />
        <rect x="57" y="80" width="4" height="5" rx="1" fill="#3d5a3e" fillOpacity="0.3" />
        <rect x="63" y="77" width="4" height="8" rx="1" fill="#3d5a3e" fillOpacity="0.55" />
        <rect x="69" y="74" width="4" height="11" rx="1" fill="#3d5a3e" />
        <line x1="98" y1="52" x2="116" y2="52" stroke="#3d5a3e" strokeWidth="1.5" strokeDasharray="4 2" strokeLinecap="round" />
        <rect x="116" y="40" width="30" height="24" rx="4" fill="rgba(61,90,62,0.12)" stroke="#3d5a3e" strokeWidth="1.5" />
        <rect x="123" y="48" width="8" height="10" rx="2" fill="#3d5a3e" fillOpacity="0.5" />
        <circle cx="138" cy="53" r="4" fill="#3d5a3e" fillOpacity="0.35" />
        <line x1="131" y1="40" x2="131" y2="32" stroke="#1c1c1a" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="127" y1="34" x2="135" y2="34" stroke="#1c1c1a" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    n: '4',
    title: 'Live in 60 seconds',
    text: 'The hub appears in your dashboard with the first reading from every connected sensor. From this point it reports every 60 seconds over MQTT/TLS.',
    illustration: (
      <svg viewBox="0 0 160 120" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%' }}>
        <rect x="12" y="6" width="136" height="108" rx="8" fill="#1c1c1a" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1="12" y1="38" x2="148" y2="38" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
        <circle cx="28" cy="22" r="5" fill="#5cb87a" />
        <circle cx="28" cy="22" r="9" fill="#5cb87a" fillOpacity="0.18" />
        <text x="42" y="26.5" fontSize="8" fontWeight="700" fill="white">LIVE</text>
        <text x="140" y="26.5" textAnchor="end" fontSize="7" fill="rgba(255,255,255,0.35)">Terrarium 1</text>
        <text x="80" y="74" textAnchor="middle" fontSize="38" fontWeight="700" fill="#f0ede8">26.4°</text>
        <text x="80" y="88" textAnchor="middle" fontSize="8" fill="rgba(255,255,255,0.4)">Temperature · air</text>
        <polyline points="20,108 36,103 53,106 70,99 88,102 108,97 138,100" stroke="#3d5a3e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <line x1="20" y1="112" x2="138" y2="112" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
      </svg>
    ),
  },
];

// ─── SUB-COMPONENTS ───────────────────────────────────────────────────────────

function DashTile({ label, value, sub, bar, color, status }) {
  return (
    <div className={styles.dashTile}>
      <p className={styles.dashTileLabel}>{label}</p>
      <p className={styles.dashTileValue} style={color ? { color } : undefined}>{value}</p>
      {sub && <p className={styles.dashTileSub}>{sub}</p>}
      {status && (
        <p className={styles.dashTileStatus}>
          <span className={styles.dashDeviceDot} /> {status}
        </p>
      )}
      {bar != null && (
        <div className={styles.dashTileBar}>
          <div className={styles.dashTileBarFill} style={{ width: `${bar}%` }} />
        </div>
      )}
    </div>
  );
}

function DashDeviceRow({ name }) {
  return (
    <div className={styles.dashDeviceRow}>
      <span className={styles.dashDeviceName}>{name}</span>
      <span className={styles.dashDeviceStatus}>
        <span className={styles.dashDeviceDot} /> Online
      </span>
    </div>
  );
}

function AlertItem({ ok, label, sub }) {
  return (
    <div className={styles.alertItem}>
      <div className={`${styles.alertIcon} ${ok ? styles.alertIconOk : styles.alertIconWarn}`}>
        {ok ? '✅' : '⚠️'}
      </div>
      <div>
        <p className={styles.alertLabel}>{label}</p>
        <p className={styles.alertSub}>{sub}</p>
      </div>
    </div>
  );
}

function PricingCard({ plan }) {
  const cardClass = plan.featured
    ? `${styles.pricingCard} ${styles.pricingCardFeatured}`
    : styles.pricingCard;
  return (
    <div className={cardClass}>
      <div className={styles.pricingHeader}>
        {plan.badge && <span className={styles.pricingBadge}>{plan.badge}</span>}
        <p className={styles.pricingName}>{plan.name}</p>
        <p className={styles.pricingPrice}>{plan.price}</p>
        <p className={styles.pricingPer}>{plan.per}</p>
      </div>
      <div className={styles.pricingBody}>
        <ul className={styles.pricingList}>
          {plan.features.map((f) => <li key={f}>{f}</li>)}
        </ul>
        <Button variant={plan.cta.variant} size="md" href={plan.cta.href} fullWidth>
          {plan.cta.label}
        </Button>
        {plan.note && <p className={styles.pricingNote}>{plan.note}</p>}
      </div>
    </div>
  );
}

function GadgetCard({ gadget }) {
  return (
    <article className={styles.gadgetCard}>
      <div className={styles.gadgetImage} style={{ backgroundImage: `url(${gadget.img})` }} />
      <div className={styles.gadgetBody}>
        <p className={styles.gadgetSku}>{gadget.sku}</p>
        <h3 className={styles.gadgetName}>{gadget.name}</h3>
        <p className={styles.gadgetDesc}>{gadget.desc}</p>
        <p className={styles.gadgetPrice}>From {gadget.price}</p>
      </div>
    </article>
  );
}

// ─── PAGE ─────────────────────────────────────────────────────────────────────

export default function SmartCloudPage() {
  return (
    <div className={styles.page}>
      <Header />

      {/* ── PAGE HERO ───────────────────────────────── */}
      <section className={styles.pageHero}>
        <div className={styles.pageHeroMedia} />
        <div className={styles.pageHeroContent}>
          <p className={styles.eyebrow}>PHASMIDA SMART CLOUD</p>
          <h1 className={styles.pageHeroTitle}>Your terrarium. From anywhere.</h1>
        </div>
      </section>
      {/* ── CORE HUB — THE FOUNDATION ────────── */}
      <section className={`${styles.section} ${styles.sectionDark}`}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>START HERE</p>
          <h2 className={styles.sectionTitle}>Every terrarium starts with a Core hub.</h2>
          <p className={styles.sectionBody}>
            Without it, nothing else works. The Core hub is the brain of every Phasmida
            enclosure — it powers the sensors, runs the camera, talks to Smart Cloud over WiFi,
            and shows live readings on its own touchscreen. One Core per terrarium.
            Everything else on this page plugs into it.
          </p>

          <article className={styles.coreCard}>
            <div
              className={styles.coreCardImage}
              style={{ backgroundImage: `url(${coreHub.img})` }}
            />
            <div className={styles.coreCardBody}>
              <div className={styles.coreCardHeader}>
                <span className={styles.coreCardBadge}>REQUIRED · ONE PER TERRARIUM</span>
                <p className={styles.coreCardSku}>{coreHub.sku}</p>
              </div>
              <h3 className={styles.coreCardName}>{coreHub.name}</h3>
              <p className={styles.coreCardTagline}>{coreHub.tagline}</p>
              <p className={styles.coreCardDesc}>{coreHub.desc}</p>
              <ul className={styles.coreCardList}>
                {coreHub.bullets.map((b) => <li key={b}>{b}</li>)}
              </ul>
              <div className={styles.coreCardFooter}>
                <p className={styles.coreCardPrice}>From {coreHub.price}</p>
                <Button variant="primary" size="md" href="/shop">Get a Core hub</Button>
              </div>
            </div>
          </article>

          {/* Accessories — plug into the Core hub */}
          <p className={styles.sectionLabel} style={{ marginTop: '72px' }}>SENSORS & CAMERA</p>
          <h3 className={styles.subsectionTitle}>Plug in only what you need.</h3>
          <p className={styles.sectionBody}>
            Every Core hub takes up to four probes plus one camera.
            Mix and match per enclosure — a single temperature probe for a beginner setup,
            or full climate + camera for breeding tanks.
          </p>
          <div className={styles.grid4} style={{ marginTop: '28px' }}>
            {gadgets.map((g) => <GadgetCard key={g.sku} gadget={g} />)}
          </div>
          <div style={{ marginTop: '40px', textAlign: 'center' }}>
            <Button variant="ghostLight" size="lg" href="/shop">See all hardware in the shop</Button>
          </div>
        </div>
      </section>
      {/* ── DASHBOARD FEATURES ───────────────────── */}
      <section className={styles.section}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>WHAT YOU SEE</p>
          <h2 className={styles.sectionTitle}>One dashboard. Every reading that matters.</h2>
          <p className={styles.sectionBody}>
            Each paired gadget gets its own card. Every card shows live data, a daily trend graph,
            and your configured alert range. Multiple devices live side-by-side on one screen.
          </p>
          <div className={styles.grid4}>
            {dashboardFeatures.map((f) => (
              <article className={styles.card} key={f.title}>
                <div className={styles.cardImage} style={{ backgroundImage: `url(${f.image})` }} />
                <div className={styles.cardBody}>
                  <h3 className={styles.cardTitle}>{f.title}</h3>
                  <p className={styles.cardText}>{f.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── DASHBOARD MOCKUP ─────────────────────── */}
      <section className={`${styles.section} ${styles.sectionAlt}`}>
        <div className={styles.container}>
          <div className={styles.split}>
            <div>
              <p className={styles.sectionLabel}>THE DASHBOARD</p>
              <h2 className={styles.sectionTitle}>Data in front of you the moment you need it.</h2>
              <p className={styles.sectionBody}>
                Designed for keepers who maintain more than one enclosure. The overview page lists
                all your devices with their current status — online, reading, alert state.
                Drill into any device for the full 24-hour trend and alert configuration.
              </p>
              <p className={styles.sectionBody} style={{ marginTop: '16px' }}>
                Free tier keeps 7 days of history. Keeper plan extends that to 30 days —
                long enough to track seasonal cycles and see how a molt correlates with
                the humidity curve that preceded it.
              </p>
            </div>
            <div className={styles.dashMockup}>
              <p className={styles.dashMockupTitle}>My enclosures — 5 online</p>
              <div className={styles.dashRow}>
                <DashTile {...dashTiles[0]} />
                <DashTile {...dashTiles[1]} />
              </div>
              <div className={styles.dashRow}>
                <DashTile {...dashTiles[2]} />
                <DashTile {...dashTiles[3]} />
              </div>
              <div className={styles.dashRow}>
                <DashTile {...dashTiles[4]} />
                <DashTile {...dashTiles[5]} />
              </div>
              <div>
                {dashDevices.map((name) => <DashDeviceRow key={name} name={name} />)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ─────────────────────────── */}
      <section className={styles.section}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>HOW IT WORKS</p>
          <h2 className={styles.sectionTitle}>Plug in. Pair. Live in 60 seconds.</h2>
          <p className={styles.sectionBody}>
            No soldering. No configuration files. Every gadget ships pre-flashed — you just connect
            it to your WiFi and it appears in your dashboard automatically.
          </p>
          <div className={styles.steps}>
            {pairingSteps.map((s) => (
              <div className={styles.stepPanel} key={s.n}>
                <div className={styles.stepIllustration}>{s.illustration}</div>
                <div className={styles.stepNumberBadge}>{s.n}</div>
                <div className={styles.stepPanelBody}>
                  <h3 className={styles.stepTitle}>{s.title}</h3>
                  <p className={styles.stepText}>{s.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── ALERTS ───────────────────────────────── */}
      <section className={`${styles.section} ${styles.sectionAlt}`}>
        <div className={styles.container}>
          <div className={styles.split}>
            <div className={styles.alertMockup}>
              <div className={styles.alertMockupHeader}>Active alerts — Medauroidea colony</div>
              {alertItems.map((a) => <AlertItem key={a.label} {...a} />)}
            </div>
            <div>
              <p className={styles.sectionLabel}>EMAIL ALERTS</p>
              <h2 className={styles.sectionTitle}>Know before it becomes a problem.</h2>
              <p className={styles.sectionBody}>
                Set a temperature and humidity range per device. The moment a reading leaves your
                configured window, Smart Cloud sends you an email — once per event, no spam.
              </p>
              <p className={styles.sectionBody} style={{ marginTop: '16px' }}>
                Also alerts you when a device goes offline for more than 5 minutes.
                Useful if the power goes out or the gadget loses WiFi.
                Alerts are included in all plans.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── PRICING ──────────────────────────────── */}
      <section className={styles.section}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>PLANS</p>
          <h2 className={styles.sectionTitle}>Start free. Grow when you need more.</h2>
          <p className={styles.sectionBody}>
            Every Phasmida gadget purchase includes a 6-month Keeper plan — free, no card required.
            After that, stay free or subscribe.
          </p>
          <div className={styles.pricingGrid}>
            {plans.map((plan) => <PricingCard key={plan.name} plan={plan} />)}
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ────────────────────────────── */}
      <section className={styles.ctaFinal}>
        <div className={styles.container}>
          <p className={styles.sectionLabel} style={{ color: 'rgba(255,255,255,0.4)' }}>GET STARTED</p>
          <h2 className={styles.sectionTitle}>
            Create your account.<br />Pair your first gadget. See it live.
          </h2>
          <p className={styles.sectionBody} style={{ maxWidth: '560px', margin: '0 auto 8px' }}>
            Free account. No credit card. Every gadget purchase includes 6 months of Keeper plan
            so you can experience the full platform before deciding to subscribe.
          </p>
          <div className={styles.ctaRow}>
            <Button variant="primary" size="lg" href="/register">Create free account</Button>
            <Button variant="ghostLight" size="lg" href="/shop">Browse hardware</Button>
          </div>
          <p className={styles.ctaNote}>
            Beta launching Autumn 2026 · EU infrastructure · GDPR compliant · Built in Croatia
          </p>
        </div>
      </section>

      <Footer />
    </div>
  );
}
