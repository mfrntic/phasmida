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

const IconRgb = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="7" />
    <path d="M12 5v7l4 2" />
  </svg>
);

const IconTools = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14.7 6.3a4 4 0 0 0-5.66 5.66l-6.3 6.3 2 2 6.3-6.3a4 4 0 0 0 5.66-5.66z" />
    <path d="m16 2 6 6" />
  </svg>
);

const IconRelease = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3h9l3 3v15H6z" />
    <path d="M15 3v3h3M9 12h6M9 16h6" />
  </svg>
);

const IconCommunity = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9" cy="8" r="2.5" />
    <circle cx="16" cy="9" r="2" />
    <path d="M4.5 17a4.5 4.5 0 0 1 9 0M13 17a3 3 0 0 1 6 0" />
  </svg>
);

const introPoints = [
  'Supported hardware starts with M5Stack CoreS3, Timer Camera F, and optional RGB modules.',
  'Public firmware repository is live, with transparent progress and practical contribution paths.',
  'One device API key per physical identity keeps claim flow and ownership strict by design.',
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
    icon: <IconCamera />,
    label: 'CAMERA NODE',
    title: 'M5Stack Timer Camera F',
    body: 'Companion camera firmware for live terrarium visuals. Ships as a focused stream path that can evolve independently from sensor nodes.',
    points: ['ESP32 camera path', 'WebSocket JPEG stream flow', 'Designed for paired deployment', 'Firmware branch actively evolving'],
  },
  {
    icon: <IconRgb />,
    label: 'OPTIONAL I/O',
    title: 'RGB modules for local visual signaling',
    body: 'Current release includes optional RGB controls on supported modules so hardware states can be visible directly on enclosure hardware.',
    points: ['M5GO3 Bottom support', 'RGB Unit U003 support', 'Command-driven LED state', 'Can be disabled per build'],
  },
];

const installSteps = [
  {
    num: '01',
    title: 'Get your API key',
    body: 'Register once and request BYOH access. We issue the key manually so each device identity starts with a controlled enrollment path.',
  },
  {
    num: '02',
    title: 'Clone firmware and configure secrets.local.h',
    body: 'Use the public GitHub repository as source of truth. Keep API key and local Wi-Fi values in your local secrets file only.',
  },
  {
    num: '03',
    title: 'Build and flash by environment',
    body: 'Use PlatformIO target environments for CoreS3 or Timer Camera F. Initial setup and updates are currently USB-first.',
  },
  {
    num: '04',
    title: 'Provision, connect, and claim in Smart Cloud',
    body: 'Bring the device online, publish first valid telemetry, then complete claim flow with pairing code so ownership is linked to your account.',
  },
  {
    num: '05',
    title: 'Contribute improvements back upstream',
    body: 'When your integration is stable, open issues and PRs in firmware repo to help expand supported hardware and reliability.',
  },
];

const releaseHighlights = [
  {
    icon: <IconRelease />,
    title: 'Public firmware repository is now live',
    body: 'The full firmware codebase moved to public GitHub, including README setup flow, contribution rules, and security reporting policy.',
  },
  {
    icon: <IconTools />,
    title: 'Early MVP / Preview with explicit constraints',
    body: 'This release is intentionally transparent: USB-first updates, OTA planned, and active hardening around production security defaults.',
  },
  {
    icon: <IconCommunity />,
    title: 'Built to grow with contributors',
    body: 'Core support is shipping, but we need community help for broader hardware coverage, test depth, and better installer ergonomics.',
  },
];

const protocolNotes = [
  'MQTT credentials: username = <mac_slug>, password = <api_key>, clientId = phasmida-<mac_slug>',
  'MQTT topics: telemetry, status, events, and command subscribe on phasmida/<mac_slug>/*',
  'Claim flow: POST /devices/claim with an 8-character pairing code',
  'Cloud read path: latest, range, and probe telemetry endpoints',
];

const contributorTracks = [
  {
    label: 'HARDWARE ENABLEMENT',
    title: 'Add or improve device support',
    body: 'Expand board definitions, probe compatibility, and feature flags for more M5Stack-compatible modules and sensor combinations.',
    points: [
      'Board profile extensions',
      'Probe drivers and validation',
      'Command compatibility checks',
      'Documentation updates for setup paths',
    ],
    cta: 'Open firmware issues',
    href: 'https://github.com/mfrntic/phasmida-firmware/issues',
  },
  {
    label: 'RUNTIME RELIABILITY',
    title: 'Harden connectivity and update workflows',
    body: 'Help push firmware from early release to stronger production posture: reliability tests, better provisioning UX, and security hardening.',
    points: [
      'Connectivity resilience scenarios',
      'Install and upgrade ergonomics',
      'Validation for command safety',
      'CI coverage and reproducible checks',
    ],
    cta: 'Read contribution guide',
    href: 'https://github.com/mfrntic/phasmida-firmware/blob/main/CONTRIBUTING.md',
    bundled: true,
  },
];

const transparencyItems = [
  {
    state: 'WORKING NOW',
    title: 'Multi-probe telemetry and command path',
    body: 'Core telemetry publish, claim flow, and command handling are running in current public snapshot.',
  },
  {
    state: 'IN PROGRESS',
    title: 'Security and transport hardening',
    body: 'Protocol target is TLS-first transport profile. Public snapshot still includes transitional defaults while hardening work continues.',
  },
  {
    state: 'NEXT',
    title: 'Smoother update and install UX',
    body: 'OTA and friendlier installer surfaces are planned. Right now, USB flashing is the canonical update path.',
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
            <ShopDisclaimer className={s.disclaimerFlush} />

            <div className={page.split}>
              <div>
                <p className={page.sectionLabel}>FIRMWARE-FIRST ONBOARDING</p>
                <h2 className={page.sectionTitle}>Bring your own M5Stack setup and ship real telemetry.</h2>
                <p className={page.sectionBody} style={{ maxWidth: 700 }}>
                  Developers page now starts where real integrations start: firmware installation,
                  hardware compatibility, and public contribution flow. API key access stays central,
                  but this path is built around running firmware on actual hardware first.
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
                  <a
                    className={s.swaggerSecondary}
                    href="https://github.com/mfrntic/phasmida-firmware/blob/main/CONTRIBUTING.md"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Contribute
                  </a>
                </div>
              </div>

              <div className={page.card}>
                <div
                  className={page.cardImage}
                  style={{ backgroundImage: "url('/assets/images/phasmida002_terrarium_diy.jpg')" }}
                />
                <div className={s.visualCardBody}>
                  <p className={s.visualCardLabel}>Public release mode</p>
                  <h3>Firmware is open on GitHub and actively expanding.</h3>
                  <p>
                    Start with CoreS3 and Timer Camera F, then help us push support for more real
                    enclosures, modules, and installation workflows.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>SUPPORTED HARDWARE</p>
            <h2 className={page.sectionTitle}>Start with M5Stack hardware that is already validated.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 820, marginBottom: 0 }}>
              Hardware scope is intentionally explicit. We are not pretending universal support yet:
              this release focuses on the devices and modules we can validate continuously.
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
            <h2 className={page.sectionTitle}>From fresh board to claimed cloud device in five steps.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 820 }}>
              Public firmware release is USB-first right now. Follow this path as canonical until OTA
              rollout lands in a later milestone.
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
            <p className={page.sectionLabel}>PUBLIC FIRMWARE RELEASE</p>
            <h2 className={page.sectionTitle}>GitHub is now the primary source of truth for firmware work.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 860 }}>
              Repository is public with setup docs, contribution rules, and transparent issue flow.
              Treat this as an early public release: working core paths are available today while
              production hardening continues in open.
            </p>

            <div className={s.releaseGrid}>
              {releaseHighlights.map((item) => (
                <article className={s.releaseCard} key={item.title}>
                  <div className={s.releaseIcon}>{item.icon}</div>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              ))}
            </div>

            <div className={s.releaseLinks}>
              <a href="https://github.com/mfrntic/phasmida-firmware" target="_blank" rel="noopener noreferrer" className={s.releaseLink}>
                Open repository
              </a>
              <a href="https://github.com/mfrntic/phasmida-firmware#readme" target="_blank" rel="noopener noreferrer" className={s.releaseLink}>
                Read setup guide
              </a>
              <a href="https://github.com/mfrntic/phasmida-firmware/releases" target="_blank" rel="noopener noreferrer" className={s.releaseLink}>
                Track releases
              </a>
              <a href="https://github.com/mfrntic/phasmida-firmware/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer" className={s.releaseLink}>
                Security policy
              </a>
            </div>
          </div>
        </section>

        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={page.container}>
            <p className={page.sectionLabel}>CONTRIBUTORS WANTED</p>
            <h2 className={page.sectionTitle}>Help us scale hardware support and reliability faster.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 860 }}>
              We are expanding support aggressively and need contributors who can test on real
              hardware, tighten transport and provisioning flow, and submit precise PRs with
              validation notes.
            </p>

            <div className={s.keyTypesGrid}>
              {contributorTracks.map((item) => (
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
                    <a
                      className={item.bundled ? s.swaggerPrimary : s.swaggerSecondary}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {item.cta}
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>RELEASE TRANSPARENCY</p>
            <h2 className={page.sectionTitle}>What is stable today, what is actively being improved.</h2>
            <div className={s.transparencyGrid}>
              {transparencyItems.map((item) => (
                <article className={s.transparencyCard} key={item.title}>
                  <span className={s.transparencyState}>{item.state}</span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={page.container}>
            <p className={page.sectionLabel}>API BRIDGE</p>
            <h2 className={page.sectionTitle}>After install, wire your device into Smart Cloud APIs.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 760 }}>
              Firmware install comes first. Once online, use the same backend surfaces for telemetry,
              cloud read paths, and downstream automation integration.
            </p>

            <div className={s.apiLayoutSimple}>
              <div className={s.apiLeftColumnSimple}>
                <div className={s.apiReferenceStrip}>
                  <div className={s.apiReferenceCopy}>
                    <p className={s.apiReferenceEyebrow}>API REFERENCE</p>
                    <h3>Validate request models directly in live Swagger docs.</h3>
                    <p>
                      Keep firmware and backend integration aligned by validating payload shapes and
                      auth requirements against the live API reference.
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
                <p className={s.codeLabel}>MQTT device auth profile</p>
                <pre>{`username: <mac_slug>
password: <api_key>
clientId: phasmida-<mac_slug>

target profile: mqtts://phasmida.eu:8883
current firmware snapshot may use: mqtt://phasmida.eu:1883

publish: phasmida/<mac_slug>/telemetry
publish: phasmida/<mac_slug>/status
publish: phasmida/<mac_slug>/events`}</pre>
                <p className={s.codeHint}>
                  Always follow the latest repository docs for current transport defaults and hardening
                  timeline.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className={page.ctaFinal}>
          <div className={page.container}>
            <p className={page.sectionLabel}>START BUILDING</p>
            <h2 className={page.sectionTitle}>Install, claim, and improve the firmware with us.</h2>
            <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 18, marginBottom: 0 }}>
              Primary onboarding is live today. Join as builder or contributor and help us widen
              hardware support.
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
              <a
                className={s.finalLinkLight}
                href="https://github.com/mfrntic/phasmida-firmware/pulls"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open a PR
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
