import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import Button from '@/app/components/Button';
import PageHero from '@/app/components/PageHero';
import {
  featureTour,
  featureCards,
  alsoIncluded,
  pairingSteps as pairingStepsContent,
  pillars,
  fairUseNote,
  m5stackPoints,
  m5stackAnatomy,
  partGroups,
  starterKit,
  hardwarePaths,
  openPoints,
  sponsorHref,
  FIRMWARE_REPO_URL,
} from './content';
import PairingStepsSection from './PairingStepsSection';
import CloudCta from './CloudCta';
import DashboardScreenshotLightbox from './DashboardScreenshotLightbox';
import styles from './page.module.css';

export const metadata = {
  title: 'Smart Cloud — Phasmida',
  description:
    'Build your own terrarium monitor from off-the-shelf M5Stack modules, flash the public Phasmida firmware, and use Smart Cloud for free.',
};

// ─── DATA ─────────────────────────────────────────────────────────────────────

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
    n: '3',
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
    n: '2',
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

// ─── HELPERS ──────────────────────────────────────────────────────────────────

const ROLE_LABELS = {
  required: 'Required',
  recommended: 'Recommended',
  alternative: 'Alternative',
  optional: 'Optional',
};

function buildPairingSteps(steps) {
  const illustrations = new Map(DEFAULT_PAIRING_STEPS.map((item) => [item.n, item.illustration]));
  return steps.map((step) => {
    const illustration = illustrations.get(step.n);
    if (!illustration) {
      throw new Error(`[SmartCloudPage] Missing pairing illustration for step n=${step.n}`);
    }
    return { ...step, illustration };
  });
}

function ExternalLink({ href, className, children }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function PartCard({ part }) {
  return (
    <article className={styles.partCard}>
      {part.image ? (
        <div className={styles.partImage} style={{ backgroundImage: `url(${part.image})` }} role="img" aria-label={`M5Stack ${part.name}`} />
      ) : (
        <div className={`${styles.partImage} ${styles.partImagePlaceholder}`} aria-hidden="true">
          <span>M5Stack</span>
          <strong>{part.name}</strong>
        </div>
      )}
      <div className={styles.partBody}>
        <div className={styles.partMeta}>
          <span className={`${styles.partRole} ${styles[`partRole_${part.role}`]}`}>
            {ROLE_LABELS[part.role]}
            {part.roleNote ? ` · ${part.roleNote}` : ''}
          </span>
          {part.sku ? <span className={styles.partSku}>SKU {part.sku}</span> : null}
        </div>
        <h4 className={styles.partName}>
          <span className={styles.partBrand}>M5Stack</span> {part.name}
        </h4>
        <p className={styles.partText}>{part.text}</p>
        <div className={styles.partLinks}>
          <ExternalLink className={styles.partLink} href={part.shop}>Find in M5Stack shop ↗</ExternalLink>
          {part.docs ? <ExternalLink className={styles.partLinkMuted} href={part.docs}>Docs ↗</ExternalLink> : null}
        </div>
      </div>
    </article>
  );
}

// ─── PAGE ─────────────────────────────────────────────────────────────────────

export default function SmartCloudPage() {
  const pairingSteps = buildPairingSteps(pairingStepsContent);

  return (
    <div className={styles.page}>
      <Header />

      <PageHero
        eyebrow="PHASMIDA SMART CLOUD · FREE & OPEN"
        title="Build it yourself. The cloud is on us."
        imageUrl="/assets/images/hero04.jpg"
      />

      {/* ── THE DEAL ─────────────────────────────── */}
      <section className={`${styles.section} ${styles.sectionDark}`}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>THE DEAL</p>
          <h2 className={styles.sectionTitle}>Have the hardware? Smart Cloud is free.</h2>
          <p className={`${styles.sectionBody} ${styles.leadBody}`}>
            Phasmida is a terrarium monitor anyone can build. It runs on standard M5Stack modules
            you can buy yourself, the firmware is public, and the cloud dashboard costs nothing.
            No subscription, no paid tier, no lock-in.
          </p>

          <div className={styles.pillars}>
            {pillars.map((pillar) => (
              <div className={styles.pillar} key={pillar.n}>
                <span className={styles.pillarNum}>{pillar.n}</span>
                <h3 className={styles.pillarTitle}>{pillar.title}</h3>
                <p className={styles.pillarText}>{pillar.text}</p>
              </div>
            ))}
          </div>

          <div className={styles.ctaRowLeft}>
            <CloudCta showSignIn />
            <Button variant="ghostLight" size="lg" href="#parts">See the parts list</Button>
          </div>
          <p className={styles.fairUse}>{fairUseNote}</p>
        </div>
      </section>

      {/* ── FEATURE TOUR ─────────────────────────── */}
      <section id="features" className={`${styles.section} ${styles.sectionAlt}`}>
        <div className={styles.container}>
          <div className={styles.dashboardShowcaseIntro}>
            <p className={styles.sectionLabel}>WHAT YOU GET, FREE</p>
            <h2 className={styles.dashboardShowcaseTitle}>Everything Smart Cloud does.</h2>
            <p className={styles.dashboardShowcaseBody}>
              Real screens from the live portal. Every account gets all of it. Click any screen to
              see it full size.
            </p>
          </div>

          <div className={styles.dashboardShowcaseRows}>
            {featureTour.map((feature, index) => (
              <div
                className={`${styles.split} ${index % 2 === 1 ? styles.splitReverse : ''} ${styles.dashboardShowcaseRow}`}
                key={feature.label}
              >
                <div className={styles.dashboardShowcaseCopy}>
                  <p className={styles.dashboardScreenLabel}>{feature.label}</p>
                  <h3 className={styles.dashboardScreenTitle}>{feature.title}</h3>
                  <p className={styles.dashboardScreenBody}>{feature.text}</p>
                </div>
                <DashboardScreenshotLightbox src={feature.image} alt={`Smart Cloud ${feature.label.toLowerCase()} screen`} priority={index === 0} />
              </div>
            ))}
          </div>

          <div className={styles.featureCardGrid}>
            {featureCards.map((card) => (
              <article className={styles.featureCard} key={card.title}>
                <DashboardScreenshotLightbox src={card.image} alt={`Smart Cloud ${card.title.toLowerCase()} screen`} />
                <h3 className={styles.featureCardTitle}>{card.title}</h3>
                <p className={styles.featureCardText}>{card.text}</p>
              </article>
            ))}
          </div>

          <div className={styles.alsoBox}>
            <p className={styles.starterLabel}>Also included</p>
            <ul className={styles.alsoList}>
              {alsoIncluded.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </div>
      </section>

      {/* ── SIGN-UP CTA ──────────────────────────── */}
      <section className={styles.signupBand}>
        <div className={`${styles.container} ${styles.signupInner}`}>
          <div>
            <h2 className={styles.signupTitle}>All of this is free. Start now.</h2>
            <p className={styles.signupText}>
              Create your account today and explore the portal. Add your first device as soon as
              the hardware arrives.
            </p>
          </div>
          <div className={styles.signupActions}>
            <CloudCta primaryClassName={styles.signupPrimary} />
            <Button variant="ghostLight" size="lg" href="#parts">What hardware do I need?</Button>
          </div>
        </div>
      </section>

      {/* ── WHY M5STACK ──────────────────────────── */}
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.split}>
            <div>
              <p className={styles.sectionLabel}>BUILT ON M5STACK</p>
              <h2 className={styles.sectionTitle}>Premium Arduino, in LEGO bricks.</h2>
              <p className={styles.sectionBody}>
                You may know Arduino: the open electronics platform hobbyists use to build their own
                gadgets. It is brilliant, but it usually means bare circuit boards, breadboards,
                jumper wires and a soldering iron.
              </p>
              <p className={styles.sectionBody} style={{ marginTop: 14 }}>
                M5Stack takes the same idea and finishes it. Every part is a small, neat module in
                its own case: a controller with a touchscreen, sensors, cameras, lights, relays.
                Controllers stack onto bases (hence the name) and everything else clicks in with
                one kind of cable. It works like LEGO bricks for electronics, which is exactly why
                we built Phasmida on it: anyone can put a monitor together on the kitchen table.
              </p>

              <ol className={styles.anatomy}>
                {m5stackAnatomy.map((item) => (
                  <li className={styles.anatomyItem} key={item.n}>
                    <span className={styles.anatomyNum}>{item.n}</span>
                    <div>
                      <strong>{item.title}</strong>
                      <span>{item.text}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <div className={styles.m5Visual} style={{ backgroundImage: "url('/assets/images/core-basic.jpg')" }} role="img" aria-label="M5Stack CoreS3 controller with an ENV sensor unit connected by a Grove cable" />
              <p className={styles.m5Caption}>A CoreS3 controller and an ENV sensor unit, joined by one Grove cable. That is a working Phasmida monitor.</p>
            </div>
          </div>

          <ul className={styles.m5Points}>
            {m5stackPoints.map((point) => (
              <li key={point.lead}>
                <strong>{point.lead}</strong> {point.text}
              </li>
            ))}
          </ul>
          <p className={styles.smallNote}>
            Phasmida is an independent project and is not affiliated with M5Stack. We build on
            their hardware because it works.
          </p>
        </div>
      </section>

      {/* ── PARTS LIST ───────────────────────────── */}
      <section id="parts" className={`${styles.section} ${styles.sectionAlt}`}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>PARTS LIST</p>
          <h2 className={styles.sectionTitle}>Everything we use. Buy it anywhere.</h2>
          <p className={styles.sectionBody}>
            These are the exact modules the Phasmida firmware supports and we test on. Order them
            from the M5Stack shop or any distributor near you.
          </p>

          <div className={styles.starterBox}>
            <p className={styles.starterLabel}>Smallest working setup</p>
            <p className={styles.starterText}>
              {starterKit.join(' + ')}. That gives you live temperature, humidity and pressure in
              Smart Cloud. Add the rest whenever you like.
            </p>
          </div>

          {partGroups.map((group) => (
            <div className={styles.partGroup} key={group.id}>
              <div className={styles.partGroupHead}>
                <h3 className={styles.partGroupTitle}>{group.label}</h3>
                <p className={styles.partGroupIntro}>{group.intro}</p>
              </div>
              <div className={styles.partGrid}>
                {group.parts.map((part) => <PartCard key={part.name} part={part} />)}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── TWO WAYS TO GET HARDWARE ─────────────── */}
      <section className={styles.section}>
        <div className={styles.container}>
          <p className={styles.sectionLabel}>GETTING THE HARDWARE</p>
          <h2 className={styles.sectionTitle}>Build it, or let us build it for you.</h2>
          <div className={styles.pathGrid}>
            {hardwarePaths.map((path) => (
              <article className={styles.pathCard} key={path.id}>
                <p className={styles.pathLabel}>{path.label}</p>
                <h3 className={styles.pathTitle}>{path.title}</h3>
                <p className={styles.pathText}>{path.text}</p>
                <div className={styles.pathLinks}>
                  {path.links.map((link) => (link.external ? (
                    <ExternalLink key={link.label} className={styles.pathTextLink} href={link.href}>{link.label} ↗</ExternalLink>
                  ) : (
                    <Button key={link.label} variant={link.variant || 'ghostDark'} size="md" href={link.href}>{link.label}</Button>
                  )))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <PairingStepsSection pairingSteps={pairingSteps} />

      {/* ── OPEN DIRECTION + CALL ────────────────── */}
      <section className={styles.ctaFinal}>
        <div className={styles.container}>
          <p className={styles.sectionLabel} style={{ color: 'rgba(255,255,255,0.4)' }}>FREE · OPEN · COMMUNITY-BUILT</p>
          <h2 className={styles.sectionTitle}>Help us build an open terrarium platform.</h2>
          <p className={styles.sectionBody} style={{ maxWidth: '640px', margin: '0 auto' }}>
            Phasmida is a small project with a big idea: monitoring that any keeper can build,
            understand and own. We are looking for people to join in.
          </p>

          <div className={styles.openGrid}>
            {openPoints.map((point) => (
              <div className={styles.openItem} key={point.title}>
                <p className={styles.openTitle}>{point.title}</p>
                <p className={styles.openText}>{point.text}</p>
              </div>
            ))}
          </div>

          <div className={styles.ctaRow}>
            <CloudCta />
            <Button variant="ghostLight" size="lg" href={sponsorHref}>Become a sponsor</Button>
            <Button variant="ghostLight" size="lg" href="/developers">Build with us</Button>
          </div>
          <p className={styles.ctaNote}>
            <ExternalLink className={styles.ctaNoteLink} href={FIRMWARE_REPO_URL}>Firmware on GitHub</ExternalLink>
            {' '}· EU infrastructure · GDPR compliant · Built in Croatia
          </p>
        </div>
      </section>

      <Footer />
    </div>
  );
}
