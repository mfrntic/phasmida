import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import PageHero from '@/app/components/PageHero';
import Button from '@/app/components/Button';
import TrustBarSection from '@/app/components/TrustBarSection';
import page from '../page.module.css';
import s from './about.module.css';

export const metadata = {
  title: 'About — Phasmida Exotics',
  description:
    'Phasmida Exotics is a solo project bridging bioactive systems and IT — building hardware, software, and an open API for terrarium monitoring. New, open, and looking for partners.',
};

/* ---------- Inline icons ---------- */
const IconCloud = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
  </svg>
);

const IconChip = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="7" y="7" width="10" height="10" rx="1" />
    <path d="M7 9H3M7 12H3M7 15H3M17 9h4M17 12h4M17 15h4M9 7V3M12 7V3M15 7V3M9 17v4M12 17v4M15 17v4" />
  </svg>
);

const IconCode = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M16 18l6-6-6-6M8 6l-6 6 6 6" />
  </svg>
);

const IconLeaf = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
    <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
  </svg>
);

const IconSpark = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4" />
  </svg>
);

const IconOpen = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 9.9-1" />
  </svg>
);

const IconShield = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

const IconHandshake = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M11 17l2 2a1 1 0 1 0 3-3" />
    <path d="M14 14l2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a2 2 0 0 1-2.83 0l-.59-.59a2 2 0 0 1 0-2.83l3.06-3.06A4 4 0 0 1 14 3" />
    <path d="M3 14l3-3 3 3" />
  </svg>
);

const IconHeart = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
  </svg>
);

const IconCompass = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
  </svg>
);

/* ---------- Content ---------- */
const whatWeDo = [
  {
    icon: <IconCloud />,
    title: 'Smart Cloud',
    body: 'A monitoring platform built specifically for terrariums and bioactive systems. Live data, trends, and meaningful alerts.',
    link: { label: 'Explore Smart Cloud →', href: '/smartcloud' },
  },
  {
    icon: <IconChip />,
    title: 'Smart Hardware',
    body: 'Sensors and devices engineered for the real conditions inside an enclosure — humidity, heat, biology.',
    link: { label: 'Browse hardware →', href: '/shop' },
  },
  {
    icon: <IconCode />,
    title: 'Open API & BYOH',
    body: 'A documented platform for developers and tinkerers — connect your own hardware and extend the system.',
    link: { label: 'For developers →', href: '/developers' },
  },
  {
    icon: <IconLeaf />,
    title: 'Bio Shop & Knowledge',
    body: 'Curated bioactive products and field-tested guidance, paired with the platform to close the loop.',
    link: { label: 'Visit the shop →', href: '/shop' },
  },
];

const principles = [
  {
    icon: <IconCompass />,
    title: 'Pioneering',
    body: 'We are first movers at the intersection of bioactive systems and IT. There is no playbook — we are writing one.',
  },
  {
    icon: <IconShield />,
    title: 'Uncompromising engineering',
    body: 'Standards are not negotiable. Firmware, hardware, and software are built to hold up in real keeper conditions.',
  },
  {
    icon: <IconOpen />,
    title: 'Open by design',
    body: 'Open API, BYOH path, and transparent communication. We do not hide the system — we invite people in.',
  },
  {
    icon: <IconSpark />,
    title: 'Always innovating',
    body: 'Constantly searching, prototyping, refining. New ideas are not a side activity — they are the work.',
  },
];

const audiences = [
  {
    tag: 'Keepers',
    name: 'Reliable monitoring',
    description: 'From a first terrarium to advanced multi-setup environments — clear data, no guesswork.',
    image: '/assets/images/hero05.jpg',
  },
  {
    tag: 'Education',
    name: 'Living systems in class',
    description: 'Hands-on bioactive learning with real-time data, ready for science programs and workshops.',
    image: '/assets/images/phasmida002_terrarium_diy.jpg',
  },
  {
    tag: 'Developers',
    name: 'Build on our platform',
    description: 'Open API and BYOH path — integrate, extend, or bring your own hardware into Smart Cloud.',
    image: '/assets/images/screen_bio_001.jpg',
  },
  {
    tag: 'Partners',
    name: 'Build with us',
    description: 'We are looking for breeders, makers, retailers, and researchers to grow the ecosystem together.',
    image: '/assets/images/phasmida001_night.jpg',
  },
];

const trustItems = [
  {
    icon: <IconHeart />,
    title: 'Built from passion',
    body: 'Driven by love for the craft, not by quarterly targets.',
  },
  {
    icon: <IconCompass />,
    title: 'Pioneer mindset',
    body: 'Bridging biology and IT in a space no one has fully built yet.',
  },
  {
    icon: <IconShield />,
    title: 'No compromise',
    body: 'Engineering standards held across every layer of the stack.',
  },
  {
    icon: <IconHandshake />,
    title: 'Open to partners',
    body: 'New, transparent, and actively looking for the right collaborators.',
  },
];

export default function AboutPage() {
  return (
    <div className={page.page}>
      <Header />

      <main>
        <PageHero
          eyebrow="ABOUT PHASMIDA EXOTICS"
          title="Built by a lifelong keeper and software developer."
          imageUrl="/assets/images/hero04.jpg"
        />

        {/* What we do */}
        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>WHAT WE DO</p>
            <h2 className={page.sectionTitle}>One platform. Hardware, software, API.</h2>
            <p className={page.sectionBody} style={{ maxWidth: 720, marginBottom: 0 }}>
              I bring the world of bioactive systems and terrarium keeping into modern IT — with my
              own monitoring platform, my own engineered hardware, and an open API for anyone who
              wants to build alongside me.
            </p>
            <div className={s.whatGrid}>
              {whatWeDo.map((item) => (
                <article className={s.whatCard} key={item.title}>
                  <div className={s.whatIcon}>{item.icon}</div>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <a href={item.link.href}>{item.link.label}</a>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Who we are */}
        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={`${page.container} ${page.split}`}>
            <div
              className={page.cardImage}
              style={{
                minHeight: 360,
                borderRadius: 'var(--radius-card)',
                backgroundImage: "url('/assets/images/founder.jpg')",
              }}
            />
            <div>
              <p className={page.sectionLabel}>WHO I AM</p>
              <h2 className={page.sectionTitle}>A solo builder, driven by love.</h2>
              <p className={page.sectionBody}>
                Phasmida is a young, independent project standing at a crossroads few have explored —
                where living bioactive systems meet sensors, software, and the cloud.
              </p>
              <p className={page.sectionBody} style={{ marginTop: 14 }}>
                I am just getting started. Everything I ship is built from genuine love for the
                craft, hands-on experience with real enclosures, and a deep respect for engineering
                quality. Small operation, big ambition, no shortcuts.
              </p>
              <div style={{ marginTop: 22, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <Button variant="primary" size="md" href="/smartcloud">
                  Explore Smart Cloud
                </Button>
                <Button variant="ghostDark" size="md" href="/contact">
                  Get in touch
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* What we stand for */}
        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>WHAT WE STAND FOR</p>
            <h2 className={page.sectionTitle}>Four things, no compromise.</h2>
            <div className={s.principlesGrid}>
              {principles.map((p) => (
                <article className={s.principleCard} key={p.title}>
                  <div className={s.principleIcon}>{p.icon}</div>
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Partners CTA */}
        <section className={`${page.section} ${page.sectionAlt}`}>
          <div className={`${page.container} ${page.split}`}>
            <div>
              <p className={page.sectionLabel}>OPEN FOR PARTNERS</p>
              <h2 className={page.sectionTitle}>Let&apos;s build the ecosystem together.</h2>
              <p className={page.sectionBody}>
                I am new, openly so — and that is part of the invitation. I am actively looking
                for breeders, hardware makers, retailers, educators, and researchers who want to
                co-shape what bioactive monitoring becomes.
              </p>
              <p className={page.sectionBody} style={{ marginTop: 14 }}>
                If my direction resonates with yours, I want to talk.
              </p>
              <div style={{ marginTop: 22, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <Button variant="primary" size="md" href="/contact">
                  Become a partner
                </Button>
                <Button variant="ghostDark" size="md" href="/developers">
                  Developer platform
                </Button>
              </div>
            </div>
            <div
              className={page.cardImage}
              style={{
                minHeight: 320,
                borderRadius: 'var(--radius-card)',
                backgroundImage: "url('/assets/images/hero02.jpg')",
              }}
            />
          </div>
        </section>

        {/* Who it's for */}
        <section className={page.section}>
          <div className={page.container}>
            <p className={page.sectionLabel}>WHO IT IS FOR</p>
            <h2 className={page.sectionTitle}>Made for the curious and the serious.</h2>
            <div className={s.audienceGrid}>
              {audiences.map((a) => (
                <article className={s.audienceCard} key={a.name}>
                  <div className={s.audienceImage} style={{ backgroundImage: `url(${a.image})` }} />
                  <div className={s.audienceTag}>{a.tag}</div>
                  <h3 className={s.audienceName}>{a.name}</h3>
                  <p className={s.audienceDesc}>{a.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Trust bar (rotating) */}
        <TrustBarSection items={trustItems} />

        {/* Final CTA */}
        <section className={page.ctaFinal}>
          <div className={page.container}>
            <p className={page.sectionLabel}>JOIN US</p>
            <h2 className={page.sectionTitle}>Pick your way in.</h2>
            <div className={page.ctaRow}>
              <Button variant="primary" size="lg" href="/smartcloud">
                Explore Smart Cloud
              </Button>
              <Button variant="ghostLight" size="lg" href="/developers">
                Developers & API
              </Button>
              <Button variant="ghostLight" size="lg" href="/contact">
                Partner with us
              </Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
