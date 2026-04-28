import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function BioShopSection({ bioProducts, homeDataAvailable }) {
  return (
    <section className={`${styles.section} ${styles.bioShopSection}`} id="bio-shop">
      <div className={styles.container}>
        <div className={styles.bioIntro}>
          <p className={styles.sectionLabel}>BIO SUPPLIES</p>
          <h2 className={styles.sectionTitle}>The Other Half of a Healthy Enclosure.</h2>
          <p className={styles.sectionBody}>
            We are building the shop alongside Smart Cloud because we want to make it easy to find the best supplies for your terrariums. We curate a selection of high-quality bio products that we trust and use ourselves - with more coming soon.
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
            Open the shop
          </Button>
        </div>
      </div>
    </section>
  );
}
