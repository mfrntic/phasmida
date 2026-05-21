import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import PageHero from '@/app/components/PageHero';
import Button from '@/app/components/Button';
import page from '../page.module.css';
import s from './developers.module.css';
import ShopDisclaimer from '../shop/ShopDisclaimer';

export const metadata = {
  title: 'For Developers — Phasmida Exotics',
  description:
    'Phasmida Developers: connect your own hardware to Smart Cloud with an API key, device identity protection, and an API designed for bioactive monitoring.',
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

/* ---------- Content ---------- */
const pillars = [
  {
    icon: <IconCloud />,
    title: 'Cloud visibility for custom enclosures',
    body: 'Your own hardware becomes structured cloud telemetry you can inspect in Smart Cloud and route into your own software.',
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
];

const steps = [
  {
    num: '01',
    title: 'Get your API key',
    body: 'Request a key for your setup. Register and we issue the key manually.',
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

const introPoints = [
  'One API key per device identity',
  'MQTT over TLS with MAC-based auth',
  'Claim flow that binds hardware to the account',
];

const protocolNotes = [
  'MQTT credentials: username = <mac_slug>, password = <api_key>, clientId = phasmida-<mac_slug>',
  'MQTT topics: telemetry, status, events, and command subscribe on phasmida/<mac_slug>/*',
  'Claim flow: POST /devices/claim with an 8-character pairing code',
  'Cloud read path: latest, range, and probe telemetry endpoints',
];

const keyTypes = [
  {
    label: 'FREE',
    title: 'BYOH — Bring Your Own Hardware',
    body: 'For makers, tinkerers, and developers who build their own ESP32-based setup and want to connect it to Phasmida Cloud.',
    points: [
      'API key per device',
      'Manual key issuance',
      'MQTT over TLS + telemetry ingest',
      'Device claim via pairing code',
    ],
    cta: 'Get a Free key',
    href: '/register',
  },
  {
    label: 'BUNDLED',
    title: 'Phasmida hardware users',
    body: 'Every Phasmida-manufactured device ships with a pre-issued bundled key — flashed and ready on arrival.',
    points: [
      'Included in hardware price',
      'Pre-flashed at factory',
      'Automatic MAC binding',
      'Full dashboard access',
    ],
    cta: 'Browse hardware',
    href: '/shop',
    bundled: true,
  },
];

export default function DevelopersPage() {
  return (
    <div className={page.page}>
      <Header />
      <main>

          <PageHero
          eyebrow="FOR DEVELOPERS"
          title="Build your own hardware. Plug it into Phasmida Cloud."
          imageUrl="/assets/images/hero03.jpg"
        />

        <section className={`${page.sectionAlt} ${s.topSection}`}>
          <div className={page.container}>
            <ShopDisclaimer className={s.disclaimerFlush} />

            <div className={page.split}>
            
            <div>
              <p className={page.sectionLabel}>OWN YOUR STACK</p>
              <h2 className={page.sectionTitle}>A clean BYOH path with an actual visual anchor.</h2>
              <p className={page.sectionBody} style={{ maxWidth: 700 }}>
                The developers flow is intentionally simple: request a key, connect your controller,
                claim it in Smart Cloud, then build against the same platform used for production
                telemetry. No fake sandbox path, no hidden hand-off.
              </p>
              <div className={s.introPoints}>
                {introPoints.map((point) => (
                  <div className={s.introPoint} key={point}>
                    <span className={s.introPointDot} />
                    <span>{point}</span>
                  </div>
                ))}
              </div>
              <div className={page.ctaRow} style={{ marginTop: 24 }}>
                <Button variant="primary" size="md" href="/register">
                  Get a Free key
                </Button>
                <Button variant="ghostDark" size="md" href="/smartcloud">
                  See Smart Cloud
                </Button>
              </div>
            </div>

            <div className={page.card}>
              <div
                className={page.cardImage}
                style={{ backgroundImage: "url('/assets/images/phasmida002_terrarium_diy.jpg')" }}
              />
              <div className={s.visualCardBody}>
                <p className={s.visualCardLabel}>Built for real hardware</p>
                <h3>Bring your controller, keep your key, and see it in cloud.</h3>
                <p>
                  The developer story stays close to the hardware: one device identity, one claim
                  flow, one place to inspect telemetry and status once it is online.
                </p>
              </div>
            </div>

            </div>
          </div>
        </section>

        {/* Why this exists */}
        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>WHY THIS EXISTS</p>
            <h2 className={page.sectionTitle}>Bring your own hardware. Keep real cloud control.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 760, marginBottom: 0 }}>
              Phasmida is built for people who want more than a closed gadget. Run your own
              ESP32-based setup, send data to our cloud, observe everything in Smart Cloud, and
              keep API-level control for your own tooling. Designed around an API key per device,
              MQTT over TLS, and a disciplined claim flow.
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
 

        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>API KEY TYPES</p>
            <h2 className={page.sectionTitle}>Free key for BYOH. Bundled key for Phasmida hardware.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 940 }}>
              One key, one active device. You request a key once, set it as your device credential,
              and authenticate each integration path with that device identity. Need to move the key
              to a different device? Unbind it from Smart Cloud and rebind it on the next valid connection.
            </p>

            <div className={s.keyTypesGrid}>
              {keyTypes.map((item) => (
                <article className={`${s.keyTypeCard} ${item.bundled ? s.keyTypeCardBundled : ''}`} key={item.title}>
                  <span className={s.keyTypeBadge}>{item.label}</span>
                  <h3 className={s.keyTypeTitle}>{item.title}</h3>
                  <p className={s.keyTypeBody}>{item.body}</p>
                  <ul className={s.keyTypeList}>
                    {item.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                  <div className={s.keyTypeAction}>
                    <Button variant={item.bundled ? 'primary' : 'ghostDark'} size="md" href={item.href}>
                      {item.cta}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* API — code + auth codes */}
        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={page.container}>
            <p className={page.sectionLabel}>API TODAY</p>
            <h2 className={page.sectionTitle}>Device identity, telemetry, and claim — live now.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 760 }}>
              v1 backend is production-shaped: stable enough to build against,
              intentionally narrow in scope, and expanding in documented iterations.
            </p>

            <div className={s.apiLayoutSimple}>
              <div className={s.apiLeftColumnSimple}>
                <div className={s.apiReferenceStrip}>
                  <div className={s.apiReferenceCopy}>
                    <p className={s.apiReferenceEyebrow}>API REFERENCE</p>
                    <h3>Use Swagger as the implementation source of truth.</h3>
                    <p>
                      The reference covers auth requirements, request shapes, and response examples
                      you can test while wiring firmware or backend integrations.
                    </p>
                  </div>
                  <div className={s.apiReferenceActions}>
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

                <ul className={s.protocolNotes}>
                  {protocolNotes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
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

        {/* Final CTA */}
        <section className={page.ctaFinal}>
          <div className={page.container}>
            <p className={page.sectionLabel}>START BUILDING</p>
            <h2 className={page.sectionTitle}>Take a free key. Connect. Ship.</h2>
            <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 18, marginBottom: 0 }}>
              API key access available now. If you are building a serious deployment, talk to us.
            </p>
            <div className={page.ctaRow}>
              <Button variant="primary" size="lg" href="/register">
                Get API key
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
