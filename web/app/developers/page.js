import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import PageHero from '@/app/components/PageHero';
import Button from '@/app/components/Button';
import TrustBarSection from '@/app/components/TrustBarSection';
import VersionCompareSlider from './VersionCompareSlider';
import page from '../page.module.css';
import s from './developers.module.css';

export const metadata = {
  title: 'For Developers — Phasmida Exotics',
  description:
    'Phasmida Developers: connect your own hardware to Smart Cloud with an API key, device identity protection, and a beta API designed for bioactive monitoring.',
};

/* ---------- Inline icons ---------- */
const IconCloud = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
  </svg>
);

const IconChip = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="7" y="7" width="10" height="10" rx="1" />
    <path d="M7 9H3M7 12H3M7 15H3M17 9h4M17 12h4M17 15h4M9 7V3M12 7V3M15 7V3M9 17v4M12 17v4M15 17v4" />
  </svg>
);

const IconKey = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="7.5" cy="15.5" r="5.5" />
    <path d="m21 2-9.6 9.6M15.5 7.5l3 3" />
  </svg>
);

const IconCode = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M16 18l6-6-6-6M8 6l-6 6 6 6" />
  </svg>
);

const IconShield = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

const IconOpen = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 9.9-1" />
  </svg>
);

const IconSpark = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4" />
  </svg>
);

const IconEU = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 4v2M12 18v2M4 12h2M18 12h2" />
  </svg>
);

/* ---------- Content ---------- */
const pillars = [
  {
    icon: <IconCloud />,
    title: 'Bioactive + IT in one platform',
    body: 'Readings from your terrarium become cloud data you can inspect in our dashboard and process in your own software.',
  },
  {
    icon: <IconChip />,
    title: 'Bring Your Own Hardware',
    body: 'Build your own ESP32-based setup, request a key, and connect to Phasmida Cloud — no waiting for a closed ecosystem.',
  },
  {
    icon: <IconKey />,
    title: 'API key model with device protection',
    body: 'BYOH runs on API key per device: one credential for one active device identity, with strict ownership and access rules.',
  },
  {
    icon: <IconCode />,
    title: 'Developer-first beta',
    body: 'The platform is in beta and evolving fast, with device auth, telemetry ingestion, and claim flows already available.',
  },
];

const steps = [
  {
    num: '01',
    title: 'Get your API key',
    body: 'Request a key for your setup. Free tier is available in beta — register and we issue the key manually.',
  },
  {
    num: '02',
    title: 'Configure device credentials',
    body: 'Use one API key per device. For MQTT integrations, use MAC slug as username and API key as password over TLS.',
  },
  {
    num: '03',
    title: 'Connect and claim',
    body: 'After first successful device connection, claim the device in Smart Cloud with pairing code to attach ownership to your account.',
  },
  {
    num: '04',
    title: 'Build your integration',
    body: 'Use Smart Cloud for visibility, then build custom automations with the live Swagger reference and protocol docs.',
  },
];

const keyTypes = [
  {
    tag: 'Free (beta)',
    title: 'BYOH — Bring Your Own Hardware',
    body: 'For makers, tinkerers, and developers who build their own ESP32-based setup and want to connect it to Phasmida Cloud.',
    details: ['API key per device', 'Beta limitations apply', 'Manual key issuance', 'MQTT over TLS + telemetry ingest', 'Device claim via pairing code'],
    cta: { label: 'Get a Free key', href: '/register' },
    highlight: false,
  },
  {
    tag: 'Bundled',
    title: 'Phasmida hardware users',
    body: 'Every Phasmida-manufactured device ships with a pre-issued bundled key — flashed and ready on arrival.',
    details: ['Included in hardware price', 'Pre-flashed at factory', 'Automatic MAC binding', 'Full dashboard access', 'Roadmap features first'],
    cta: { label: 'Browse hardware', href: '/shop' },
    highlight: true,
  },
];

const trustItems = [
  {
    icon: <IconEU />,
    title: 'EU infrastructure',
    body: 'Backend hosted in the EU. Your sensor data stays in Europe.',
  },
  {
    icon: <IconShield />,
    title: 'Honest beta',
    body: 'We tell you what is in scope and what is not. No vague "coming soon" without a plan.',
  },
  {
    icon: <IconOpen />,
    title: 'Open by design',
    body: 'BYOH is not an afterthought. We built the API model to support third-party hardware from day one.',
  },
  {
    icon: <IconSpark />,
    title: 'Evolving with you',
    body: 'Roadmap shaped by what developers actually need. Talk to us and it gets on the list.',
  },
];

export default function DevelopersPage() {
  return (
    <div className={page.page}>
      <Header />
      <main>
        <PageHero
          eyebrow="FOR DEVELOPERS"
          title="Build your terrarium hardware. Plug it into Phasmida Cloud."
          imageUrl="/assets/images/hero03.jpg"
        />

        {/* Why this exists */}
        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>WHY THIS EXISTS</p>
            <h2 className={page.sectionTitle}>We connect bioactive measurement with real software.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 820 }}>
              Phasmida is built for people who want more than a closed gadget. Run your own hardware,
              send data to our cloud, observe everything in the dashboard, and keep API-level control
              for your own tooling.
            </p>
            <div className={s.pillarsGrid}>
              {pillars.map((pillar) => (
                <article className={s.pillarCard} key={pillar.title}>
                  <div className={s.pillarIcon}>{pillar.icon}</div>
                  <h3>{pillar.title}</h3>
                  <p>{pillar.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={page.container}>
            <p className={page.sectionLabel}>HOW IT WORKS</p>
            <h2 className={page.sectionTitle}>Simple path from hardware to cloud.</h2>
            <div className={s.stepsGrid}>
              {steps.map((step) => (
                <article className={s.stepCard} key={step.title}>
                  <span className={s.stepNum}>{step.num}</span>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Key types */}
        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>API KEY TYPES</p>
            <h2 className={page.sectionTitle}>Free beta key for BYOH. Bundled key for Phasmida hardware.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 780 }}>
              One key, one active device. You request a key once, set it as your device credential,
              and authenticate each integration path with that device identity (MQTT over TLS or
              device-authenticated HTTP endpoints). Need to move the key to a different device?
              Unbind it from Smart Cloud and rebind it on the next valid connection.
            </p>
            <div className={s.keyGrid}>
              {keyTypes.map((k) => (
                <article className={`${s.keyCard} ${k.highlight ? s.keyCardHighlight : ''}`} key={k.title}>
                  <span className={s.keyTag}>{k.tag}</span>
                  <h3>{k.title}</h3>
                  <p>{k.body}</p>
                  <ul className={s.keyDetails}>
                    {k.details.map((d) => <li key={d}>{d}</li>)}
                  </ul>
                  <div className={s.keyCtaWrap}>
                    <Button
                      variant={k.highlight ? 'primary' : 'ghostDark'}
                      size="md"
                      href={k.cta.href}
                    >
                      {k.cta.label}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Beta API — code + auth codes */}
        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={`${page.container} ${s.apiLayout}`}>
            <div>
              <p className={page.sectionLabel}>BETA API TODAY</p>
              <h2 className={page.sectionTitle}>Device identity, telemetry, and claim — live now.</h2>
              <p className={page.sectionBody}>
                v1 backend is production-shaped but still beta: stable enough to build against,
                intentionally narrow in scope, and expanding in documented iterations.
              </p>
              <table className={s.authTable}>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Meaning</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><code>200</code></td>
                    <td>Key valid, MAC matches — request accepted</td>
                  </tr>
                  <tr>
                    <td><code>401</code></td>
                    <td>Missing or malformed Authorization header; key not found</td>
                  </tr>
                  <tr>
                    <td><code>403</code></td>
                    <td>Key revoked, or MAC mismatch (different device)</td>
                  </tr>
                </tbody>
              </table>
              <p className={s.betaNote}>
                Telemetry ingestion and claim flow are available. Start with API key per device,
                then layer your own firmware and automation workflows on top.
              </p>

              <div className={s.swaggerPanel}>
                <p className={s.swaggerEyebrow}>API Reference</p>
                <h3 className={s.swaggerTitle}>Use Swagger as your implementation source of truth.</h3>
                <p className={s.swaggerBody}>
                  The Swagger UI includes request and response schemas, auth requirements, and
                  endpoint examples you can test interactively while building firmware and backend
                  integrations.
                </p>
                <div className={s.swaggerActions}>
                  <a
                    className={s.swaggerPrimary}
                    href="https://api.phasmida.eu/swagger"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open Swagger
                  </a>
                  <a
                    className={s.swaggerSecondary}
                    href="https://api.phasmida.eu/documentation/json"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open OpenAPI JSON
                  </a>
                </div>
              </div>
            </div>

            <div className={s.codeWrap}>
              <p className={s.codeLabel}>HTTP telemetry ingest (device-auth)</p>
              <pre>{`POST /telemetry
Authorization: Bearer <api_key>
Content-Type: application/json

{
  "apiVersion": 1,
  "macaddress": "AA:BB:CC:DD:EE:FF",
  "sensorType": "env-pro",
  "timestampMs": 1760000000000,
  "measurements": [
    { "metric": "temperature", "value": 26.4, "unit": "C" },
    { "metric": "humidity", "value": 78, "unit": "%" }
  ]
}`}</pre>
              <div className={s.codeDivider} />
              <p className={s.codeLabel}>MQTT device auth (recommended for firmware)</p>
              <pre>{`broker: mqtts://phasmida.eu:8883
username: <mac_slug>
password: <api_key>
clientId: phasmida-<mac_slug>

publish: phasmida/<mac_slug>/telemetry
publish: phasmida/<mac_slug>/status
publish: phasmida/<mac_slug>/events`}</pre>
              <p className={s.codeHint}>
                Key exposed only once at issuance — store it immediately, it is not recoverable.
              </p>
            </div>
          </div>
        </section>

        {/* Device lifecycle — unbind flow */}
        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>DEVICE LIFECYCLE</p>
            <h2 className={page.sectionTitle}>One key, one device — rebindable when you need it.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 780 }}>
              The MAC binding model ensures a single API key can only talk to one physical device at
              a time. If you replace a device or repurpose a key, you unbind via the Smart Cloud
              dashboard — no new key needed.
            </p>
            <div className={s.lifecycleWrap}>
              <div className={s.lifecycleFlow}>
                <div className={`${s.lcNode} ${s.lcIssued}`}>
                  <span className={s.lcNodeLabel}>Issued</span>
                  <span className={s.lcNodeSub}>mac_address: null</span>
                </div>
                <div className={s.lcArrow}>→</div>
                <div className={`${s.lcNode} ${s.lcActive}`}>
                  <span className={s.lcNodeLabel}>Active</span>
                  <span className={s.lcNodeSub}>MAC bound on first request</span>
                </div>
                <div className={s.lcArrow}>→</div>
                <div className={`${s.lcNode} ${s.lcRevoked}`}>
                  <span className={s.lcNodeLabel}>Revoked</span>
                  <span className={s.lcNodeSub}>Permanent — all requests rejected</span>
                </div>
              </div>
              <div className={s.lcUnbindRow}>
                <div className={s.lcUnbindLine} />
                <div className={`${s.lcNode} ${s.lcUnbind}`}>
                  <span className={s.lcNodeLabel}>Unbound</span>
                  <span className={s.lcNodeSub}>Via Smart Cloud dashboard — key re-bindable</span>
                </div>
                <div className={s.lcUnbindArrow}>↩ back to Active</div>
              </div>
            </div>
            <div className={s.lifecycleNotes}>
              <article className={s.lcNote}>
                <h3>Bind</h3>
                <p>Automatic on the first request. The MAC address reported by your firmware is stored and locked to this key.</p>
              </article>
              <article className={s.lcNote}>
                <h3>Unbind</h3>
                <p>Available from the Smart Cloud dashboard. Clears the MAC binding — the next valid request will bind to the new device&apos;s MAC.</p>
              </article>
              <article className={s.lcNote}>
                <h3>Revoke</h3>
                <p>Permanent disable. Use if a key is compromised or the device is decommissioned. Revocation cannot be undone — issue a new key instead.</p>
              </article>
            </div>
          </div>
        </section>

        {/* Roadmap */}
        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={page.container}>
            <p className={page.sectionLabel}>RELEASE TRACK</p>
            <h2 className={page.sectionTitle}>Browse shipped and upcoming versions in one place.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 760 }}>
              Instead of a static roadmap list, use this interactive timeline to see what is already live,
              what is currently active, and what is next in the Phasmida backend and portal stack.
            </p>
            <VersionCompareSlider activeTag="1.10" />
          </div>
        </section>

        {/* Trust bar */}
        <TrustBarSection items={trustItems} />

        {/* Final CTA */}
        <section className={page.ctaFinal}>
          <div className={page.container}>
            <p className={page.sectionLabel}>START BUILDING</p>
            <h2 className={page.sectionTitle}>Take a free key. Connect. Ship.</h2>
            <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 18, marginBottom: 0 }}>
              Free beta key available now. If you are building a serious deployment, talk to us.
            </p>
            <div className={page.ctaRow}>
              <Button variant="primary" size="lg" href="/register">
                Get API key (Free beta)
              </Button>
              <Button variant="ghostLight" size="lg" href="/contact">
                Talk to us
              </Button>
              <Button variant="ghostLight" size="lg" href="/smartcloud">
                Explore Smart Cloud
              </Button>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
