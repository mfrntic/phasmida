import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import Button from '@/app/components/Button';
import Link from 'next/link';
import { getDatabase } from '@/lib/mongo';
import GadgetRailSlider from './GadgetRailSlider';
import SmartProductCard from './SmartProductCard';
import PageHero from '@/app/components/PageHero';
import styles from './page.module.css';

export const metadata = {
  title: 'Smart Cloud — Phasmida',
  description: 'Real-time terrarium monitoring from anywhere. Live sensor data, email alerts and camera stream — all in one web dashboard built for serious keepers.',
};

export const dynamic = 'force-dynamic';

// ─── DATA ─────────────────────────────────────────────────────────────────────

const DEFAULT_PLANS = [
  {
    name: 'Free',
    price: '0 €',
    per: '/ month, always',
    features: ['1 paired device', '7-day sensor history', 'Email alerts', 'Web dashboard'],
    cta: { label: 'Get started free', href: '/register', variant: 'ghostDark' },
  },
  {
    name: 'Hobby Keeper',
    price: '5 €',
    per: '/ month',
    badge: 'Most popular',
    featured: true,
    features: [
      'Up to 5 devices',
      '30-day sensor history',
      'Live camera stream',
      'Email alerts',
      'Free for 12 months with any gadget purchase',
    ],
    cta: { label: 'Get a gadget — start free', href: '/shop', variant: 'primary' },
    note: 'Pairing code in the box activates 6 months of Keeper automatically.',
  },
  {
    name: 'Pro Keeper',
    price: '10 €',
    per: '/ month',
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

const DEFAULT_PAIRING_STEPS = [
  {
    n: '1',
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
        <p className={styles.pricingPrice}>{plan.price} <span className={styles.pricingPer}>{plan.per}</span></p>
        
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

function formatPriceLabel(product) {
  if (typeof product.price === 'number') {
    return `${product.price.toFixed(2)} ${product.currency || 'EUR'}`;
  }

  if (product.priceLabel) {
    return product.priceLabel;
  }

  if (product.pricingMessage) {
    return product.pricingMessage;
  }

  return '';
}

function mapCoreHub(product) {
  return {
    sku: product.sku,
    name: product.name,
    tagline: product.tagline || '',
    desc: product.longDescription || product.description || '',
    bullets: Array.isArray(product.bullets) ? product.bullets : [],
    specs: Array.isArray(product.specs) ? product.specs : [],
    price: formatPriceLabel(product),
    img: product.image,
    badge: product.badge,
    href: `/shop/${encodeURIComponent(product.sku)}`,
    available: Boolean(product.available),
    waitlistOnly: Boolean(product.waitlistOnly),
  };
}

function mapGadget(product) {
  return {
    sku: product.sku,
    name: product.name,
    desc: product.longDescription || product.description || '',
    bullets: Array.isArray(product.bullets) ? product.bullets : [],
    specs: Array.isArray(product.specs) ? product.specs : [],
    price: formatPriceLabel(product),
    img: product.image,
    href: `/shop/${encodeURIComponent(product.sku)}`,
    available: Boolean(product.available),
    waitlistOnly: Boolean(product.waitlistOnly),
  };
}

function mapSmartProduct(product) {
  return mapGadget(product);
}

function mapFeaturedProduct(product) {
  return mapCoreHub(product);
}

function buildPairingSteps(stepsFromDb) {
  if (!Array.isArray(stepsFromDb) || stepsFromDb.length === 0) {
    throw new Error('[SmartCloudPage] Missing pairingSteps in smartcloud_content');
  }

  const stepIllustrations = new Map(DEFAULT_PAIRING_STEPS.map((item) => [item.n, item.illustration]));

  return stepsFromDb.map((step, index) => {
    if (!step?.n || !step?.title || !step?.text) {
      throw new Error(`[SmartCloudPage] Invalid pairing step at index ${index}. Expected n, title and text from database`);
    }

    const illustration = stepIllustrations.get(step.n);
    if (!illustration) {
      throw new Error(`[SmartCloudPage] Missing local pairing illustration for step n=${step.n}`);
    }

    return {
      n: step.n,
      title: step.title,
      text: step.text,
      illustration,
    };
  });
}

async function loadSmartCloudData() {
  try {
    const db = await getDatabase();
    const [contentDoc, hardware] = await Promise.all([
      db.collection('smartcloud_content').findOne({ key: 'smartcloud-page', locale: 'en' }),
      db
        .collection('products')
        .find({
          locale: 'en',
          productLine: 'smart-cloud',
        })
        .sort({ sortOrder: 1 })
        .toArray(),
    ]);

    if (!contentDoc) {
      throw new Error('[SmartCloudPage] Missing smartcloud_content document for key=smartcloud-page locale=en');
    }

    if (!Array.isArray(hardware) || hardware.length === 0) {
      throw new Error('[SmartCloudPage] Missing smart-cloud products for locale=en');
    }

    const bundles = hardware.filter((product) => product.productGroup === 'bundle');
    const componentProducts = hardware.filter((product) => product.productGroup !== 'bundle');

    if (bundles.length === 0) {
      throw new Error('[SmartCloudPage] Missing bundle products for Smart Cloud featured section');
    }

    if (componentProducts.length === 0) {
      throw new Error('[SmartCloudPage] Missing Smart Cloud component products');
    }

    return {
      dashboardFeatures: Array.isArray(contentDoc?.dashboardFeatures) && contentDoc.dashboardFeatures.length > 0
        ? contentDoc.dashboardFeatures
        : (() => { throw new Error('[SmartCloudPage] Missing dashboardFeatures in smartcloud_content'); })(),
      dashTiles: Array.isArray(contentDoc?.dashTiles) && contentDoc.dashTiles.length > 0
        ? contentDoc.dashTiles
        : (() => { throw new Error('[SmartCloudPage] Missing dashTiles in smartcloud_content'); })(),
      dashDevices: Array.isArray(contentDoc?.dashDevices) && contentDoc.dashDevices.length > 0
        ? contentDoc.dashDevices
        : (() => { throw new Error('[SmartCloudPage] Missing dashDevices in smartcloud_content'); })(),
      alertHeader: contentDoc?.alertHeader || (() => { throw new Error('[SmartCloudPage] Missing alertHeader in smartcloud_content'); })(),
      alertItems: Array.isArray(contentDoc?.alertItems) && contentDoc.alertItems.length > 0
        ? contentDoc.alertItems
        : (() => { throw new Error('[SmartCloudPage] Missing alertItems in smartcloud_content'); })(),
      plans: DEFAULT_PLANS,
      pairingSteps: buildPairingSteps(contentDoc?.pairingSteps),
      featuredProducts: bundles.map(mapFeaturedProduct),
      componentProducts: componentProducts.map(mapSmartProduct),
    };
  } catch (error) {
    console.error('[SmartCloudPage] Failed to load MongoDB data:', error?.message || error);
    throw error;
  }
}

// ─── PAGE ─────────────────────────────────────────────────────────────────────

export default async function SmartCloudPage() {
  const {
    dashboardFeatures,
    dashTiles,
    dashDevices,
    alertHeader,
    alertItems,
    plans,
    pairingSteps,
    featuredProducts,
    componentProducts,
  } = await loadSmartCloudData();

  return (
    <div className={styles.page}>
      <Header />

      {/* ── PAGE HERO ───────────────────────────────── */}
      <PageHero 
        eyebrow="PHASMIDA SMART CLOUD" 
        title="Your terrarium. From anywhere." 
      />
      {/* ── CORE MODULE — THE FOUNDATION ────────── */}
      <section className={`${styles.section} ${styles.sectionDark}`}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>START HERE</p>
          <h2 className={styles.sectionTitle}>Every terrarium starts with a Core Module.</h2>
          <p className={styles.sectionBody}>
            Without it, nothing else works. The Core module is the brain of every Phasmida
            enclosure — it powers the sensors, runs the camera, talks to Smart Cloud over WiFi,
            and shows live readings on its own touchscreen. One Core per terrarium.
            Everything else on this page plugs into it.
          </p>

          <GadgetRailSlider variant="featured">
              {featuredProducts.map((product) => (
                <SmartProductCard
                  key={product.sku}
                  product={product}
                  variant="featured"
                  defaultBadge="REQUIRED · ONE PER TERRARIUM"
                />
              ))}
          </GadgetRailSlider>

          <p className={styles.sectionLabel} style={{ marginTop: '72px' }}>SENSORS, CAMERA & COMPONENTS</p>
          <h3 className={styles.subsectionTitle}>Plug in only what you need.</h3>
          <p className={styles.sectionBody}>
            Add sensors, camera modules, and support hardware around your core controller.
            Build a simple starter setup or a more advanced enclosure with targeted components.
          </p>
          <GadgetRailSlider>
              {componentProducts.map((product) => <SmartProductCard key={product.sku} product={product} variant="rail" />)}
          </GadgetRailSlider>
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
                  {f.href && (
                    <Link href={f.href} className={styles.cardLink}>
                      Read more →
                    </Link>
                  )}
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
              <div className={styles.alertMockupHeader}>{alertHeader}</div>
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
            Every Phasmida gadget purchase includes a 12-month Keeper plan — free, no card required.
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
