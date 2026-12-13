import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import PageHero from '@/app/components/PageHero';
import Button from '@/app/components/Button';
import page from '../page.module.css';
import s from './developers.module.css';
import FreeCloudNotice from './FreeCloudNotice';

export const metadata = {
  title: 'For Developers — Phasmida Exotics',
  description:
    'Install Phasmida firmware on supported M5Stack hardware, connect with a device API key, and contribute to the public firmware release on GitHub.',
};

const IconBoard = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="5" width="16" height="14" rx="2" />
    <path d="M8 9h8M8 13h5M2 9h2M2 13h2M20 9h2M20 13h2" />
  </svg>
);

const IconCamera = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2" y="7" width="14" height="10" rx="2" />
    <path d="m16 10 6-3v10l-6-3z" />
  </svg>
);

const IconTools = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14.7 6.3a4 4 0 0 0-5.66 5.66l-6.3 6.3 2 2 6.3-6.3a4 4 0 0 0 5.66-5.66z" />
    <path d="m16 2 6 6" />
  </svg>
);

const introPoints = [
  'Start with supported M5Stack hardware: CoreS3, AtomS3 Lite and Timer Camera F.',
  'Use one device API key per physical identity and complete claim in Smart Cloud.',
];

const hardwareTargets = [
  {
    icon: <IconBoard />,
    label: 'PRIMARY HUB',
    title: 'M5Stack CoreS3 + ENV III / ENV PRO',
    body: 'Main firmware target for enclosure monitoring. Includes touchscreen UX, provisioning flow, telemetry publishing, and command handling.',
    points: ['ESP32-S3 + touchscreen', 'Grove I2C probe support', 'Runtime probe hot-plug', 'Smart Cloud claim-ready'],
  },
  {
    icon: <IconBoard />,
    label: 'COMPACT NODE',
    title: 'M5Stack AtomS3 Lite (optional Atomic PortABC Base)',
    body: 'Screenless, low-cost controller running the same firmware. On its own it is a single-job node: sensors on its Grove port, or a dedicated light or heater-relay controller. Add the PortABC base when one Atom should do several jobs.',
    points: ['ESP32-S3, 24 × 24 mm', 'Standalone: env atoms3_lite', 'With PortABC: env atoms3_lite_portabc', 'Smart Cloud claim-ready'],
  },
  {
    icon: <IconCamera />,
    label: 'CAMERA NODE',
    title: 'M5Stack Timer Camera F',
    body: 'Companion camera firmware for live terrarium visuals. Ships as a focused stream path that can evolve independently from sensor nodes.',
    points: ['ESP32 camera path', 'WebSocket JPEG stream flow', 'Designed for paired deployment'],
  },
];

const installSteps = [
  {
    num: '01',
    title: 'Get your API key',
    body: 'Request BYOH access and receive one key for one device identity.',
  },
  {
    num: '02',
    title: 'Clone and flash firmware',
    body: 'Use the public repository README and flash over USB with PlatformIO.',
  },
  {
    num: '03',
    title: 'Claim and monitor in Smart Cloud',
    body: 'Connect device, complete pairing code claim, and verify telemetry flow.',
  },
];

const protocolNotes = [
  'MQTT credentials: username = <mac_slug>, password = <api_key>, clientId = phasmida-<mac_slug>',
  'MQTT topics: publish and subscribe under phasmida/<mac_slug>/*',
  'Claim flow: POST /devices/claim with an 8-character pairing code',
];

const contributionSteps = [
  {
    num: '01',
    title: 'Pick one issue with hardware impact',
    body: 'Start small. One board behavior, one probe bug, or one install pain point.',
  },
  {
    num: '02',
    title: 'Validate on real hardware',
    body: 'Test your fix on CoreS3, AtomS3 Lite or Timer Camera F and record exact validation steps.',
  },
  {
    num: '03',
    title: 'Open focused PR with notes',
    body: 'Keep PR scope tight and include what changed, why, and how you verified it.',
  },
];

export default function DevelopersPage() {
  return (
    <div className={page.page}>
      <Header />
      <main>
        <PageHero
          eyebrow="FOR DEVELOPERS"
          title="Install firmware on M5Stack hardware. Build with us in public."
          imageUrl="/assets/images/hero03.jpg"
        />

        <section className={`${page.sectionAlt} ${s.topSection}`}>
          <div className={page.container}>
            <FreeCloudNotice className={s.disclaimerFlush} />

            <div className={page.split}>
              <div>
                <p className={page.sectionLabel}>FIRMWARE-FIRST ONBOARDING</p>
                <h2 className={page.sectionTitle}>Bring your own M5Stack setup and ship real telemetry.</h2>
                <p className={page.sectionBody} style={{ maxWidth: 700 }}>
                  Start with firmware install on supported hardware. Then claim your device and ship
                  telemetry into Smart Cloud. No long onboarding maze.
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
                    Get API key
                  </Button>
                  <a
                    className={s.swaggerPrimary}
                    href="https://github.com/mfrntic/phasmida-firmware#readme"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Install firmware
                  </a>
                </div>
              </div>

              <div className={page.card}>
                <div
                  className={page.cardImage}
                  style={{ backgroundImage: "url('/assets/images/phasmida002_terrarium_diy.jpg')" }}
                />
                <div className={s.visualCardBody}>
                  <p className={s.visualCardLabel}>Public firmware release</p>
                  <h3>Focused scope, clear setup, real hardware only.</h3>
                  <p>
                    CoreS3, AtomS3 Lite and Timer Camera F are the current path. We are expanding hardware support
                    with contributors in public.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>SUPPORTED HARDWARE</p>
            <h2 className={page.sectionTitle}>Supported now: three hardware targets.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 820, marginBottom: 0 }}>
              We are keeping the first release narrow on purpose so setup is predictable and easier to
              support. The full list of sensors, cables and add-ons, with links to buy them, is on the{' '}
              <a href="/smartcloud#parts" style={{ color: 'var(--accent-forest)', fontWeight: 600 }}>Smart Cloud parts list</a>.
            </p>
            <div className={s.hardwareGrid}>
              {hardwareTargets.map((item) => (
                <article className={s.hardwareCard} key={item.title}>
                  <div className={s.hardwareIcon}>{item.icon}</div>
                  <span className={s.hardwareBadge}>{item.label}</span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <ul>
                    {item.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={page.container}>
            <p className={page.sectionLabel}>INSTALL PATH</p>
            <h2 className={page.sectionTitle}>Three steps from board to cloud.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 820 }}>
              Current release is USB-first. Treat README on GitHub as canonical installation guide.
            </p>

            <div className={s.installLayout}>
              <div className={s.stepsGrid}>
                {installSteps.map((step) => (
                  <article className={s.stepCard} key={step.title}>
                    <span className={s.stepNum}>{step.num}</span>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </article>
                ))}
              </div>

              <div className={s.codeWrap}>
                <p className={s.codeLabel}>Canonical local flash command</p>
                <pre>{`platformio run -e core_s3 -t upload -t monitor`}</pre>
                <div className={s.codeDivider} />
                <p className={s.codeLabel}>Starter targets</p>
                <pre>{`platformio run -e core_s3
platformio run -e atoms3_lite
platformio run -e atoms3_lite_portabc
platformio run -e timer_camera_f`}</pre>
                <p className={s.codeHint}>
                  Keep secrets in include/secrets.local.h only. Do not commit keys, Wi-Fi
                  credentials, or local provisioning values.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>CONTRIBUTE</p>
            <h2 className={page.sectionTitle}>Contribute in one evening, not one month.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 860 }}>
              Firmware repo is public and ready for focused contributions. If you can test on real
              hardware, you can ship useful improvements quickly.
            </p>

            <div className={s.contribPanel}>
              <div>
                <div className={s.contribHead}>
                  <div className={s.releaseIcon}><IconTools /></div>
                  <h3>Fast contribution flow</h3>
                </div>
                <div className={s.contribSteps}>
                  {contributionSteps.map((step) => (
                    <article className={s.contribStepCard} key={step.title}>
                      <span className={s.contribStepNum}>{step.num}</span>
                      <h4>{step.title}</h4>
                      <p>{step.body}</p>
                    </article>
                  ))}
                </div>
              </div>

              <aside className={s.contribNeed}>
                <h3>Best first contributions</h3>
                <ul className={s.contribList}>
                  <li>Board support and probe compatibility</li>
                  <li>Install reliability and update ergonomics</li>
                  <li>Docs improvements and issue triage</li>
                </ul>
                <div className={s.releaseLinks}>
                  <a href="https://github.com/mfrntic/phasmida-firmware/issues" target="_blank" rel="noopener noreferrer" className={s.releaseLink}>
                    Open issues
                  </a>
                  <a href="https://github.com/mfrntic/phasmida-firmware/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer" className={s.releaseLink}>
                    Contribution guide
                  </a>
                  <a href="https://github.com/mfrntic/phasmida-firmware/pulls" target="_blank" rel="noopener noreferrer" className={s.releaseLink}>
                    Submit PR
                  </a>
                </div>
              </aside>
            </div>
            <p className={s.contribHint}>
              Rule of thumb: one problem per PR and include hardware validation notes.
            </p>
          </div>
        </section>

        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={page.container}>
            <p className={page.sectionLabel}>API BRIDGE</p>
            <h2 className={page.sectionTitle}>After install, wire your device into Smart Cloud.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 760 }}>
              Keep this simple: validate auth in Swagger and follow the three protocol rules below.
            </p>

            <div className={s.apiLayoutSimple}>
              <div className={s.apiLeftColumnSimple}>
                <div className={s.apiReferenceStrip}>
                  <div className={s.apiReferenceCopy}>
                    <p className={s.apiReferenceEyebrow}>API REFERENCE</p>
                    <h3>Validate auth and payloads in live Swagger.</h3>
                    <p>
                      Keep integration aligned with current backend behavior and auth requirements.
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
            </div>
          </div>
        </section>

        <section className={page.ctaFinal}>
          <div className={page.container}>
            <p className={page.sectionLabel}>START BUILDING</p>
            <h2 className={page.sectionTitle}>Install firmware, then contribute what you improve.</h2>
            <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 18, marginBottom: 0 }}>
              Keep it focused: one install path, one claim flow, one public repo for collaboration.
            </p>
            <div className={page.ctaRow}>
              <Button variant="primary" size="lg" href="/register">
                Get API key
              </Button>
              <a
                className={s.finalLinkLight}
                href="https://github.com/mfrntic/phasmida-firmware#readme"
                target="_blank"
                rel="noopener noreferrer"
              >
                Install firmware
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
