'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MdCloudOff } from 'react-icons/md';
import styles from './page.module.css';
import { useCoreApiAvailability } from '@/lib/use-core-api-availability';

const pillars = [
  {
    title: 'Terrarium-specific sensing',
    text: 'Calibrated for the micro-climate inside your enclosure. Not generic room air.',
    image: '/assets/images/pillar-sensing.jpg',
  },
  {
    title: 'Reliable daily insights',
    text: 'Clear readings on a visual timeline. No log files or configuration overhead.',
    image: '/assets/images/pillar-insights.jpg',
  },
  {
    title: 'Easy pairing, zero friction',
    text: 'Power on. Connect to Wi-Fi. Your device is in Smart Cloud automatically.',
    image: '/assets/images/pillar-pairing.jpg',
  },
  {
    title: 'Calm, continuous awareness',
    text: 'A living picture of your terrarium health, week over week.',
    image: '/assets/images/pillar-awareness.jpg',
  },
];

const useCases = [
  {
    title: 'Start confident. Stay informed.',
    text: 'Know what matters from day one with plain-language insights.',
    image: '/assets/images/usecase-beginner.jpg',
  },
  {
    title: 'A living science lesson.',
    text: 'Turn every enclosure into real-time classroom data.',
    image: '/assets/images/usecase-classroom.jpg',
  },
  {
    title: 'Full visibility across every enclosure.',
    text: 'One workspace. Multiple enclosures. Faster intervention.',
    image: '/assets/images/usecase-advanced.jpg',
  },
];

const blogPosts = [
  '/assets/images/blog-1.jpg',
  '/assets/images/blog-2.jpg',
  '/assets/images/blog-3.jpg',
  '/assets/images/blog-4.jpg',
  '/assets/images/blog-5.jpg',
  '/assets/images/blog-6.jpg',
];

const products = [
  '/assets/images/product-smart-controller.webp',
  '/assets/images/product-sensor-pro.webp',
  '/assets/images/product-live-camera.jpg',
  '/assets/images/product-smart-controller.webp',
];

const bioProducts = [
  {
    title: 'Forest Floor Premium Substrate',
    text: 'Ready-to-use mix for tropical and temperate setups.',
    note: 'Yellow pouch + clear window + 3 cm Phasmida sticker',
    price: 'From 14 EUR',
    image: '/assets/images/bio-substrate.jpg',
    ctaLabel: 'Open Bio Shop',
    target: 'Prepared substrates catalog',
  },
  {
    title: 'Oak Leaf Litter - Clean & Dried',
    text: 'Hand-sorted leaves for humidity buffering and natural cover.',
    note: 'Yellow pouch + clear window + 3 cm Phasmida sticker',
    price: 'From 9 EUR',
    image: '/assets/images/bio-oak-leaf.jpg',
    ctaLabel: 'Open Bio Shop',
    target: 'Prepared substrates catalog',
  },
  {
    title: 'Springtail Culture Boost Pack',
    text: 'Active colony for mold control in bioactive setups.',
    note: 'Yellow pouch + clear window + 3 cm Phasmida sticker',
    price: 'From 11 EUR',
    image: '/assets/images/bio-springtails.jpg',
    ctaLabel: 'Join Waitlist',
    target: 'Springtails waitlist',
  },
  {
    title: 'Isopods - Dwarf White Starter',
    text: 'Trichorhina tomentosa starter for cleanup crew and substrate health.',
    note: 'Yellow pouch + clear window + 3 cm Phasmida sticker',
    price: 'From 16 EUR',
    image: '/assets/images/bio-isopods-dwarf-white.jpg',
    ctaLabel: 'Join Waitlist',
    target: 'Dwarf white isopods waitlist',
  },
];

export default function HomePage() {
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [protoTarget, setProtoTarget] = useState('');
  const { coreApiAvailable } = useCoreApiAvailability({ pollIntervalMs: 60000 });

  useEffect(() => {
    function onScroll() {
      setHeaderScrolled(window.scrollY > 24);
    }

    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function openProto(target) {
    setProtoTarget(target);
  }

  return (
    <div className={styles.page}>
      <header className={`${styles.header} ${headerScrolled ? styles.headerScrolled : ''}`}>
        <div className={`${styles.container} ${styles.headerRow}`}>
          <a href="#home" className={styles.wordmark}>
            <img src="/phasmida_sticker_new.png" alt="Phasmida logo" />
            Phasmida
          </a>

          <nav className={styles.mainNav}>
            <a href="#home">Home</a>
            <a href="#smart-cloud">Smart Cloud</a>
            <a href="#developers">Developers</a>
            <a href="#blog">Blog</a>
            <a href="#shop">Shop</a>
            <a href="#about">About</a>
          </nav>

          <div className={styles.utility}>
            <a href="#footer-contact">Contact</a>
            {coreApiAvailable ? (
              <Link href="/login" className={styles.loginBtn}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
                Sign in
              </Link>
            ) : (
              <div className={styles.availabilityWrap}>
                <button
                  type="button"
                  className={styles.statusIndicator}
                  aria-label="Smart Cloud is currently unavailable"
                  aria-describedby="smart-cloud-status-tooltip"
                >
                  <MdCloudOff aria-hidden="true" />
                  <span>Smart Cloud</span>
                </button>
                <span id="smart-cloud-status-tooltip" role="tooltip" className={styles.statusTooltip}>
                  Smart Cloud is currently unavailable. Sign in appears here only when the service is enabled.
                </span>
              </div>
            )}
          </div>

          <button className={styles.mobileMenuButton} onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      <div className={`${styles.mobileDrawer} ${mobileOpen ? styles.mobileDrawerOpen : ''}`} onClick={() => setMobileOpen(false)}>
        <div className={styles.mobileDrawerPanel} onClick={(e) => e.stopPropagation()}>
          <div className={styles.wordmark}>
            <img src="/phasmida_sticker_new.png" alt="Phasmida logo" />
            Phasmida
          </div>
          <div className={styles.mobileLinks}>
            <a href="#home" onClick={() => setMobileOpen(false)}>Home</a>
            <a href="#smart-cloud" onClick={() => setMobileOpen(false)}>Smart Cloud</a>
            <a href="#developers" onClick={() => setMobileOpen(false)}>Developers</a>
            <a href="#blog" onClick={() => setMobileOpen(false)}>Blog</a>
            <a href="#shop" onClick={() => setMobileOpen(false)}>Shop</a>
            <a href="#about" onClick={() => setMobileOpen(false)}>About</a>
          </div>
          {coreApiAvailable ? (
            <Link href="/login" className={`${styles.button} ${styles.primary}`}>Login to Smart Cloud</Link>
          ) : (
            <div className={styles.mobileStatusNote}>
              <MdCloudOff aria-hidden="true" />
              <span>Smart Cloud is currently unavailable</span>
            </div>
          )}
        </div>
      </div>

      <main>
        <section className={styles.hero} id="home">
          <div className={styles.heroMedia} />
          <div className={styles.container}>
            <div className={styles.heroContent}>
              <p className={styles.eyebrow}>SMART CLOUD - SMART TERRARIUM MONITORING</p>
              <h1 className={styles.heroTitle}>Your Terrarium, Understood.</h1>
              <p className={styles.heroSub}>Real-time terrarium telemetry. Clear insights. No guesswork.</p>
              <div className={styles.heroCta}>
                <button className={`${styles.button} ${styles.primary}`} onClick={() => openProto('Smart Cloud page')}>
                  Explore Smart Cloud
                </button>
                <button className={`${styles.button} ${styles.ghostLight}`} onClick={() => openProto('How it works page')}>
                  See How It Works
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section} id="smart-cloud">
          <div className={styles.container}>
            <p className={styles.sectionLabel}>WHY SMART CLOUD</p>
            <h2 className={styles.sectionTitle}>Built for Terrarium Reality.</h2>
            <div className={styles.grid4}>
              {pillars.map((pillar) => (
                <article className={styles.card} key={pillar.title}>
                  <div className={styles.cardImage} style={{ backgroundImage: `url(${pillar.image})` }} />
                  <div className={styles.cardBody}>
                    <h3 className={styles.cardTitle}>{pillar.title}</h3>
                    <p className={styles.sectionBody}>{pillar.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionAlt}`}>
          <div className={`${styles.container} ${styles.split}`}>
            <div>
              <p className={styles.sectionLabel}>THE PROBLEM</p>
              <h2 className={styles.sectionTitle}>Without Internet Access, You Only See Your Terrarium When You Are Home.</h2>
              <p className={styles.sectionBody}>Local-only setups keep your enclosure blind the moment you leave home.</p>
              <button className={`${styles.button} ${styles.ghostDark}`} onClick={() => openProto('Remote monitoring features')}>
                See remote monitoring
              </button>
            </div>
            <div className={styles.visualSplit}>
              <div className={`${styles.visualPane} ${styles.visualWrong}`}>Local-only setup / viewable only at home</div>
              <div className={`${styles.visualPane} ${styles.visualRight}`}>Smart Cloud + camera / live on mobile and web</div>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.container}>
            <p className={styles.sectionLabel}>WHO IT IS FOR</p>
            <h2 className={styles.sectionTitle}>Smart Cloud Fits Where You Are.</h2>
            <div className={styles.grid3}>
              {useCases.map((item) => (
                <article className={styles.card} key={item.title}>
                  <div className={styles.cardImage} style={{ backgroundImage: `url(${item.image})` }} />
                  <div className={styles.cardBody}>
                    <h3 className={styles.cardTitle}>{item.title}</h3>
                    <p className={styles.sectionBody}>{item.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.section} id="blog">
          <div className={styles.container}>
            <p className={styles.sectionLabel}>FROM THE KNOWLEDGE HUB</p>
            <h2 className={styles.sectionTitle}>Education Is How We Earn Trust.</h2>
            <div className={styles.grid3}>
              {blogPosts.map((image, idx) => (
                <article className={styles.card} key={image}>
                  <div className={styles.cardImage} style={{ backgroundImage: `url(${image})` }} />
                  <div className={styles.cardBody}>
                    <h3 className={styles.cardTitle}>Knowledge Article #{idx + 1}</h3>
                    <p className={styles.sectionBody}>Practical terrarium guidance with clear steps and no noise.</p>
                    <button className={`${styles.button} ${styles.ghostDark}`} onClick={() => openProto('Blog article')}>
                      Read article
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionDark}`} id="shop">
          <div className={styles.container}>
            <p className={styles.sectionLabel}>SMART COMPONENTS</p>
            <h2 className={styles.sectionTitle}>The Hardware. Built for What Is Inside the Glass.</h2>
            <p className={styles.sectionBody}>Phasmida firmware. Smart Cloud-ready. Pre-release waitlist is open.</p>
            <div className={styles.scrollCards}>
              {products.map((image, idx) => (
                <article className={styles.darkCard} key={`${image}-${idx}`}>
                  <div className={styles.cardImage} style={{ backgroundImage: `url(${image})` }} />
                  <h3 className={styles.cardTitle}>Smart Device #{idx + 1}</h3>
                  <p className={styles.sectionBody}>Live telemetry and reliable enclosure awareness.</p>
                  <button className={`${styles.button} ${styles.ghostLight}`} onClick={() => openProto('Smart Components waitlist')}>
                    Join Waitlist
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.bioShopSection}`} id="bio-shop">
          <div className={styles.container}>
            <div className={styles.bioIntro}>
              <p className={styles.sectionLabel}>BIO SHOP ESSENTIALS</p>
              <h2 className={styles.sectionTitle}>Premium Bio Supplies for Healthy Enclosures.</h2>
              <p className={styles.sectionBody}>
                Substrates, oak leaf litter, springtails, and isopods. Packed in signature yellow stand-up pouches.
              </p>
            </div>

            <div className={styles.bioGrid}>
              {bioProducts.map((item) => (
                <article className={styles.bioCard} key={item.title}>
                  <div className={styles.cardImage} style={{ backgroundImage: `url(${item.image})` }} />
                  <div className={styles.cardBody}>
                    <h3 className={styles.cardTitle}>{item.title}</h3>
                    <p className={styles.sectionBody}>{item.text}</p>
                    <p className={styles.productNote}>{item.note}</p>
                    <p className={styles.priceTag}>{item.price}</p>
                    <button className={`${styles.button} ${styles.primary}`} onClick={() => openProto(item.target)}>
                      {item.ctaLabel}
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div className={styles.bioActions}>
              <button className={`${styles.button} ${styles.ghostDark}`} onClick={() => openProto('Prepared substrates catalog')}>
                Prepared Substrates
              </button>
              <button className={`${styles.button} ${styles.ghostDark}`} onClick={() => openProto('Microfauna waitlist')}>
                Springtails & Isopods Waitlist
              </button>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.developersSection}`} id="developers">
          <div className={`${styles.container} ${styles.split}`}>
            <div>
              <p className={styles.sectionLabel}>FOR DEVELOPERS</p>
              <h2 className={styles.sectionTitle}>Build on Top of Smart Cloud.</h2>
              <p className={styles.sectionBody}>A focused API for telemetry, integrations, and controlled BYOH onboarding.</p>
              <button className={`${styles.button} ${styles.ghostDark}`} onClick={() => openProto('API docs')}>
                Explore API Docs
              </button>
            </div>
            <pre className={styles.cardBody} style={{ background: '#1c1c1a', color: '#e8e6e1', borderRadius: 10 }}>
{`GET /v1/devices/{deviceId}/telemetry
Authorization: Bearer <api_key>

200 OK
{
  "temperature": 26.4,
  "humidity": 78.2,
  "timestamp": "2026-04-26T10:42:00Z"
}`}
            </pre>
          </div>
        </section>

        <section className={styles.section} id="about">
          <div className={`${styles.container} ${styles.split}`}>
            <div className={styles.cardImage} style={{ minHeight: 320, backgroundImage: "url('/assets/images/founder.jpg')" }} />
            <div>
              <p className={styles.sectionLabel}>THE STORY BEHIND PHASMIDA</p>
              <h2 className={styles.sectionTitle}>Built by Someone Who Actually Keeps Terrariums.</h2>
              <p className={styles.sectionBody}>Phasmida began with species-first field experience, not trend-chasing hardware.</p>
            </div>
          </div>
        </section>

        <section className={styles.trustBar}>
          <div className={`${styles.container} ${styles.trustGrid}`}>
            <article>
              <h3 className={styles.trustTitle}>EU-native orientation</h3>
              <p>Built and operated from within the EU.</p>
            </article>
            <article>
              <h3 className={styles.trustTitle}>Phasmida firmware</h3>
              <p>Every device ships with validated software.</p>
            </article>
            <article>
              <h3 className={styles.trustTitle}>Quality process</h3>
              <p>Devices are tested before shipping.</p>
            </article>
            <article>
              <h3 className={styles.trustTitle}>Real support</h3>
              <p>You are talking to the people who built it.</p>
            </article>
          </div>
        </section>

        <section className={styles.ctaFinal}>
          <div className={styles.container}>
            <p className={styles.sectionLabel}>GET STARTED</p>
            <h2 className={styles.sectionTitle}>Where Do You Want to Start?</h2>
            <div className={styles.ctaRow}>
              <button className={`${styles.button} ${styles.primary}`} onClick={() => openProto('Smart Cloud page')}>Explore Smart Cloud</button>
              <button className={`${styles.button} ${styles.ghostLight}`} onClick={() => openProto('Smart Components waitlist')}>Join Components Waitlist</button>
              <button className={`${styles.button} ${styles.ghostLight}`} onClick={() => openProto('Developers API docs')}>Developers & API Docs</button>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer} id="footer-contact">
        <div className={styles.container}>
          <div className={styles.footerGrid}>
            <div>
              <div className={styles.wordmark}>
                <img src="/phasmida_sticker_new.png" alt="Phasmida logo" />
                Phasmida
              </div>
              <p style={{ marginTop: 10 }}>Smart terrarium monitoring, rooted in ecology.</p>
            </div>
            <div>
              <h4 className={styles.footerTitle}>Explore</h4>
              <a className={styles.footerLink} href="#home">Home</a>
              <a className={styles.footerLink} href="#smart-cloud">Smart Cloud</a>
              <a className={styles.footerLink} href="#blog">Blog</a>
            </div>
            <div>
              <h4 className={styles.footerTitle}>Developers</h4>
              <button className={`${styles.button} ${styles.ghostLight}`} onClick={() => openProto('API Docs')}>API Docs</button>
            </div>
            <div>
              <h4 className={styles.footerTitle}>Company</h4>
              <a className={styles.footerLink} href="#about">About</a>
              <a className={styles.footerLink} href="#footer-contact">Contact</a>
            </div>
          </div>
          <div className={styles.footerBottom}>Copyright 2026 Phasmida Exotics. All rights reserved.</div>
        </div>
      </footer>

      <div className={`${styles.overlay} ${protoTarget ? styles.overlayOpen : ''}`} onClick={() => setProtoTarget('')}>
        <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
          <h3 className={styles.modalTitle}>Prototype Boundary</h3>
          <p>
            {protoTarget || 'This action is outside the current homepage prototype.'}
          </p>
          <div className={styles.modalActions}>
            <button className={`${styles.button} ${styles.ghostDark}`} onClick={() => setProtoTarget('')}>Close</button>
            <button className={`${styles.button} ${styles.primary}`} onClick={() => setProtoTarget('')}>Understood</button>
          </div>
        </div>
      </div>
    </div>
  );
}
