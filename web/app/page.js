import Button from '@/app/components/Button';
import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import ProtoModal from '@/app/components/ProtoModal';
import { pillars, useCases } from '@/app/homepage-content';
import { getDatabase } from '@/lib/mongo';
import styles from './page.module.css';

// ISR: revalidate homepage data from DB every hour
export const revalidate = 3600;

export default async function HomePage() {
  // Fetch live data from MongoDB directly (server component - no HTTP round-trip)
  let products = [];
  let bioProducts = [];
  let blogPostsFromDb = [];
  let homeDataAvailable = true;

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
  } catch (error) {
    homeDataAvailable = false;
    console.error('[HomePage] Failed to load MongoDB homepage data:', error?.message || error);
  }

  return (
    <div className={styles.page}>
      <Header />

      <main>
        <section className={styles.hero} id="home">
          <div className={styles.heroMedia} />
          <div className={styles.container}>
            <div className={styles.heroContent}>
              <p className={styles.eyebrow}>SMART CLOUD — FOR SERIOUS KEEPERS</p>
              <h1 className={styles.heroTitle}>One Smart Cloud. For Every Terrarium You Keep.</h1>
              <p className={styles.heroSub}>A software studio building the dashboard, alerts and history layer your collection deserves. Reachable from any browser or phone. Backed by our own hardware - because nobody else made it right.</p>
              <div className={styles.heroCta}>
                <Button variant="primary" size="lg" href="/smartcloud">
                  See Smart Cloud
                </Button>
                <ProtoModal label="How it works" target="How it works page" variant="ghostLight" size="lg" />
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section} id="smart-cloud">
          <div className={styles.container}>
            <p className={styles.sectionLabel}>WHY SMART CLOUD</p>
            <h2 className={styles.sectionTitle}>Smart Cloud — Built Around Your Whole Collection.</h2>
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
              <p className={styles.sectionLabel}>WHY WE BUILT THIS</p>
              <h2 className={styles.sectionTitle}>Precise Readings. Live View. From Anywhere.</h2>
              <p className={styles.sectionBody}>We wanted to know what is actually happening inside our bioactive setups — exact temperature, exact humidity — and see it from wherever we are. That is the whole idea. Smart Cloud makes it work.</p>
              <div style={{ marginTop: '32px' }}>
                <Button variant="ghostDark" size="md" href="/smartcloud">
                  Explore Smart Cloud
                </Button>
              </div>
            </div>
            <div className={styles.visualCard}>
              <div className={styles.liveReadout}>
                <span className={styles.liveDot} />
                <span>26.4 °C</span>
                <span className={styles.liveReadoutSep}>·</span>
                <span>78% RH</span>
                <span className={styles.liveReadoutSep}>·</span>
                <span>Live</span>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.container}>
            <p className={styles.sectionLabel}>WHO IT IS FOR</p>
            <h2 className={styles.sectionTitle}>For Keepers Who Take It Seriously.</h2>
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
              <Button variant="ghostDark" size="md" href="/smartcloud">All Smart Cloud features</Button>
            </div>
          </div>
        </section>

        <section className={styles.section} id="blog">
          <div className={styles.container}>
            <p className={styles.sectionLabel}>FIELD NOTES</p>
            <h2 className={styles.sectionTitle}>What We Have Learned, Written Down.</h2>
            {blogPostsFromDb.length > 0 ? (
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
            ) : (
              <p className={styles.sectionBody}>
                {homeDataAvailable ? 'No published posts yet.' : 'Field notes are temporarily unavailable.'}
              </p>
            )}
            <div style={{ textAlign: 'center', marginTop: '32px' }}>
              <Button variant="ghostDark" size="md" href="/blog">Read the field notes</Button>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionDark}`} id="shop">
          <div className={styles.container}>
            <p className={styles.sectionLabel}>THE HARDWARE</p>
            <h2 className={styles.sectionTitle}>Devices That Speak Smart Cloud Out of the Box.</h2>
            <p className={styles.sectionBody}>We are a software studio first - but we make our own sensors and controllers because nobody else built them right for terrariums. Pre-release waitlist is open.</p>
            {products.length > 0 ? (
              <div className={styles.grid4}>
                {products.map((product) => (
                  <article className={styles.darkCard} key={String(product._id)}>
                    {product.image && <div className={styles.cardImage} style={{ backgroundImage: `url(${product.image})` }} />}
                    <h3 className={styles.cardTitle}>{product.name}</h3>
                    <p className={styles.sectionBody}>{product.description}</p>
                  </article>
                ))}
              </div>
            ) : (
              <p className={styles.sectionBody}>
                {homeDataAvailable ? 'No hardware products are published yet.' : 'Hardware catalog is temporarily unavailable.'}
              </p>
            )}
            <div style={{ textAlign: 'center', marginTop: '40px' }}>
              <Button variant="ghostLight" size="lg" href="/shop">See all devices</Button>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.bioShopSection}`} id="bio-shop">
          <div className={styles.container}>
            <div className={styles.bioIntro}>
              <p className={styles.sectionLabel}>BIO SUPPLIES</p>
              <h2 className={styles.sectionTitle}>The Other Half of a Healthy Enclosure.</h2>
              <p className={styles.sectionBody}>
                Substrates we mix ourselves. Cleanup crews we keep alive in our own colonies. Packed in our yellow pouches.
              </p>
            </div>

            {bioProducts.length > 0 ? (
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
            ) : (
              <p className={styles.sectionBody}>
                {homeDataAvailable ? 'No bio supplies are published yet.' : 'Bio supplies are temporarily unavailable.'}
              </p>
            )}

            <div style={{ textAlign: 'center', marginTop: '40px' }}>
              <Button variant="primary" size="lg" href="/shop">Open the shop</Button>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.developersSection}`} id="developers">
          <div className={`${styles.container} ${styles.split}`}>
            <div>
              <p className={styles.sectionLabel}>FOR DEVELOPERS</p>
              <h2 className={styles.sectionTitle}>Open API. Your Data Is Yours.</h2>
              <p className={styles.sectionBody}>Pull telemetry into your own dashboards. Bring your own hardware. We are developers too - we hate locked ecosystems as much as you do.</p>
              <Button variant="ghostDark" size="md" href="/developers">
                Read the API docs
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
              <p className={styles.sectionLabel}>WHO WE ARE</p>
              <h2 className={styles.sectionTitle}>A Software Studio. Run by Keepers.</h2>
              <p className={styles.sectionBody}>Phasmida is a small software company. We build Smart Cloud, write the firmware, design the hardware, and answer support emails ourselves. We keep terrariums and breed species - which is why we knew exactly what was missing.</p>
              <div style={{ marginTop: '24px' }}>
                <Button variant="ghostDark" size="md" href="/about">Meet the studio</Button>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.trustBar}>
          <div className={`${styles.container} ${styles.trustGrid}`}>
            <article>
              <h3 className={styles.trustTitle}>Made in the EU</h3>
              <p>Designed, assembled and shipped from within the EU.</p>
            </article>
            <article>
              <h3 className={styles.trustTitle}>Phasmida firmware</h3>
              <p>Our own software. No third-party cloud lock-in.</p>
            </article>
            <article>
              <h3 className={styles.trustTitle}>Tested before shipping</h3>
              <p>Each device runs through our bench before it leaves.</p>
            </article>
            <article>
              <h3 className={styles.trustTitle}>Talk to the makers</h3>
              <p>Support replies come from the people who built it.</p>
            </article>
          </div>
        </section>

        <section className={styles.ctaFinal}>
          <div className={styles.container}>
            <p className={styles.sectionLabel}>GET STARTED</p>
            <h2 className={styles.sectionTitle}>Pick Your Way In.</h2>
            <div className={styles.ctaRow}>
              <Button variant="primary" size="lg" href="/smartcloud">Open Smart Cloud</Button>
              <Button variant="ghostLight" size="lg" href="/shop">Browse the shop</Button>
              <Button variant="ghostLight" size="lg" href="/developers">Read the API</Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
