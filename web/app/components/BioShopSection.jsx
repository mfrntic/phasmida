import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function BioShopSection({ bioProducts, homeDataAvailable }) {
  return (
    <section className={`${styles.section} ${styles.bioShopSection}`} id="bio-shop">
      <div className={styles.container}>
        <div className={styles.bioIntro}>
          <p className={styles.sectionLabel}>BIO SUPPLIES — STUFF WE ACTUALLY USE</p>
          <h2 className={styles.sectionTitle}>Sharing what works in our own terrariums.</h2>
          <p className={styles.sectionBody}>
            This is not a megastore — it is a small, honest selection of bio supplies we keep in our own enclosures. We add things slowly, only when we genuinely trust them. If you know a producer or supply we should try, write to us.
          </p>
        </div>

        {bioProducts.length > 0 ? (
          <div className={styles.bioGrid}>
            {bioProducts.map((item) => (
              <article className={styles.bioCard} key={String(item._id)}>
                {item.image && (
                  <div
                    className={`${styles.cardImage} ${styles.bioImageSquare}`}
                    style={{ backgroundImage: `url(${item.image})` }}
                  />
                )}
                <div className={styles.cardBody}>
                  <h3 className={styles.cardTitle}>{item.name}</h3>
                  <p className={styles.sectionBody}>{item.description}</p>
                  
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
          <Button variant="primary" size="lg" href="/shop">
            Have a look around
          </Button>
        </div>
      </div>
    </section>
  );
}
