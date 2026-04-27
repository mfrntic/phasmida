import Button from '@/app/components/Button';
import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import ProtoModal from '@/app/components/ProtoModal';
import { getDatabase } from '@/lib/mongo';
import styles from './page.module.css';

// ISR: revalidate homepage data from DB every hour
export const revalidate = 3600;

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

export default async function HomePage() {
  // Fetch live data from MongoDB directly (server component - no HTTP round-trip)
  let products = [];
  let bioProducts = [];
  let blogPostsFromDb = [];

  try {
    const db = await getDatabase();
    const [smartComponents, bioShop, posts] = await Promise.all([
      db.collection('products').find({ category: 'smart-components', available: true }).limit(4).toArray(),
      db.collection('products').find({ category: 'bio-shop', available: true }).limit(4).toArray(),
      db.collection('blog_posts').find({ published: true }).sort({ publishedAt: -1 }).limit(3).toArray(),
    ]);
    products = smartComponents;
    bioProducts = bioShop;
    blogPostsFromDb = posts;
  } catch {
    // DB not available - fall back to static placeholder data
    products = [
      { _id: '1', name: 'Smart Controller', description: 'Live telemetry and reliable enclosure awareness.', image: '/assets/images/product-smart-controller.webp', price: null },
      { _id: '2', name: 'Sensor Pro', description: 'Live telemetry and reliable enclosure awareness.', image: '/assets/images/product-sensor-pro.webp', price: null },
      { _id: '3', name: 'Live Camera', description: 'Live telemetry and reliable enclosure awareness.', image: '/assets/images/product-live-camera.jpg', price: null },
      { _id: '4', name: 'Smart Controller', description: 'Live telemetry and reliable enclosure awareness.', image: '/assets/images/product-smart-controller.webp', price: null },
    ];
    bioProducts = [
      { _id: 'b1', name: 'Forest Floor Premium Substrate', description: 'Ready-to-use mix for tropical and temperate setups.', image: '/assets/images/bio-substrate.jpg', price: 14 },
      { _id: 'b2', name: 'Oak Leaf Litter - Clean & Dried', description: 'Hand-sorted leaves for humidity buffering and natural cover.', image: '/assets/images/bio-oak-leaf.jpg', price: 9 },
      { _id: 'b3', name: 'Springtail Culture Boost Pack', description: 'Active colony for mold control in bioactive setups.', image: '/assets/images/bio-springtails.jpg', price: 11 },
      { _id: 'b4', name: 'Isopods - Dwarf White Starter', description: 'Trichorhina tomentosa starter for cleanup crew and substrate health.', image: '/assets/images/bio-isopods-dwarf-white.jpg', price: 16 },
    ];
    blogPostsFromDb = blogPosts.slice(0, 3).map((image, idx) => ({
      _id: String(idx),
      title: `Knowledge Article #${idx + 1}`,
      excerpt: 'Practical terrarium guidance with clear steps and no noise.',
      image,
      slug: null,
    }));
  }

  return (
    <div className={styles.page}>
      <Header />

      <main>
        <section className={styles.hero} id="home">
          <div className={styles.heroMedia} />
          <div className={styles.container}>
            <div className={styles.heroContent}>
              <p className={styles.eyebrow}>SMART CLOUD - SMART TERRARIUM MONITORING</p>
              <h1 className={styles.heroTitle}>Your Terrarium, Understood.</h1>
              <p className={styles.heroSub}>Real-time terrarium telemetry. Clear insights. No guesswork.</p>
              <div className={styles.heroCta}>
                <Button variant="primary" size="lg" href="/smartcloud">
                  Explore Smart Cloud
                </Button>
                <ProtoModal label="See How It Works" target="How it works page" variant="ghostLight" size="lg" />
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
            <div style={{ textAlign: 'center', marginTop: '32px' }}>
              <Button variant="primary" size="md" href="/smartcloud">Explore Smart Cloud</Button>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionAlt}`}>
          <div className={`${styles.container} ${styles.split}`}>
            <div>
              <p className={styles.sectionLabel}>THE PROBLEM</p>
              <h2 className={styles.sectionTitle}>Without Internet Access, You Only See Your Terrarium When You Are Home.</h2>
              <p className={styles.sectionBody}>Local-only setups keep your enclosure blind the moment you leave home.</p>
              <Button variant="ghostDark" size="md" href="/smartcloud">
                See remote monitoring
              </Button>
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
            <div style={{ textAlign: 'center', marginTop: '32px' }}>
              <Button variant="ghostDark" size="md" href="/smartcloud">See All Features</Button>
            </div>
          </div>
        </section>

        <section className={styles.section} id="blog">
          <div className={styles.container}>
            <p className={styles.sectionLabel}>FROM THE KNOWLEDGE HUB</p>
            <h2 className={styles.sectionTitle}>Education Is How We Earn Trust.</h2>
            <div className={styles.grid3}>
              {blogPostsFromDb.map((post) => (
                <article className={styles.card} key={String(post._id)}>
                  {post.image && <div className={styles.cardImage} style={{ backgroundImage: `url(${post.image})` }} />}
                  <div className={styles.cardBody}>
                    <h3 className={styles.cardTitle}>{post.title}</h3>
                    <p className={styles.sectionBody}>{post.excerpt}</p>
                  </div>
                </article>
              ))}
            </div>
            <div style={{ textAlign: 'center', marginTop: '32px' }}>
              <Button variant="ghostDark" size="md" href="/blog">Browse Knowledge Hub</Button>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionDark}`} id="shop">
          <div className={styles.container}>
            <p className={styles.sectionLabel}>SMART COMPONENTS</p>
            <h2 className={styles.sectionTitle}>The Hardware. Built for What Is Inside the Glass.</h2>
            <p className={styles.sectionBody}>Phasmida firmware. Smart Cloud-ready. Pre-release waitlist is open.</p>
            <div className={styles.grid4}>
              {products.map((product) => (
                <article className={styles.darkCard} key={String(product._id)}>
                  {product.image && <div className={styles.cardImage} style={{ backgroundImage: `url(${product.image})` }} />}
                  <h3 className={styles.cardTitle}>{product.name}</h3>
                  <p className={styles.sectionBody}>{product.description}</p>
                </article>
              ))}
            </div>
            <div style={{ textAlign: 'center', marginTop: '40px' }}>
              <Button variant="ghostLight" size="lg" href="/shop">Browse Devices &amp; Join Waitlist</Button>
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
                <article className={styles.bioCard} key={String(item._id)}>
                  {item.image && <div className={styles.cardImage} style={{ backgroundImage: `url(${item.image})` }} />}
                  <div className={styles.cardBody}>
                    <h3 className={styles.cardTitle}>{item.name}</h3>
                    <p className={styles.sectionBody}>{item.description}</p>
                    {item.price != null && <p className={styles.priceTag}>From {item.price} EUR</p>}
                  </div>
                </article>
              ))}
            </div>

            <div style={{ textAlign: 'center', marginTop: '40px' }}>
              <Button variant="primary" size="lg" href="/shop">Browse All Products</Button>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.developersSection}`} id="developers">
          <div className={`${styles.container} ${styles.split}`}>
            <div>
              <p className={styles.sectionLabel}>FOR DEVELOPERS</p>
              <h2 className={styles.sectionTitle}>Build on Top of Smart Cloud.</h2>
              <p className={styles.sectionBody}>A focused API for telemetry, integrations, and controlled BYOH onboarding.</p>
              <Button variant="ghostDark" size="md" href="/developers">
                Explore API Docs
              </Button>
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
              <div style={{ marginTop: '24px' }}>
                <Button variant="ghostDark" size="md" href="/about">Read Our Story</Button>
              </div>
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
              <Button variant="primary" size="lg" href="/smartcloud">Explore Smart Cloud</Button>
              <Button variant="ghostLight" size="lg" href="/shop">Join Components Waitlist</Button>
              <Button variant="ghostLight" size="lg" href="/developers">Developers & API Docs</Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
