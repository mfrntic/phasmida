import Button from '@/app/components/Button';
import styles from '../page.module.css';

function pseudoRandomScore(value) {
  const source = typeof value === 'string' && value.length > 0 ? value : 'fallback';
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) % 2147483647;
  }
  return hash;
}

export default function HardwareSection({ products, homeDataAvailable }) {
  const productList = Array.isArray(products) ? products : [];
  const bundles = productList.filter((product) => product.productGroup === 'bundle');
  const accessories = productList.filter((product) => product.productGroup === 'accessory');

  const featuredBundles = bundles.slice(0, 2);
  const featuredAccessories = [...accessories]
    .sort((left, right) => pseudoRandomScore(left.sku) - pseudoRandomScore(right.sku))
    .slice(0, 2);

  const selectedIds = new Set([...featuredBundles, ...featuredAccessories].map((product) => String(product._id)));
  const fallbackProducts = productList.filter((product) => !selectedIds.has(String(product._id)));
  const featuredProducts = [...featuredBundles, ...featuredAccessories, ...fallbackProducts].slice(0, 4);

  return (
    <section className={`${styles.section} ${styles.sectionDark}`} id="shop">
      <div className={styles.container}>
        <p className={styles.sectionLabel}>THE HARDWARE — BYOH FRIENDLY</p>
        <h2 className={styles.sectionTitle}>Bring Your Own Hardware. Or Tinker With Ours.</h2>
        <p className={styles.sectionBody}>
          Smart Cloud is designed to play nicely with what you already have. We also tinker on our own sensors and controllers — sharing what we build, learning as we go. Nothing here is a finished product line; it is a workbench you are welcome to join.
        </p>
        {featuredProducts.length > 0 ? (
          <div className={styles.grid4}>
            {featuredProducts.map((product) => (
              <article className={styles.darkCard} key={String(product._id)}>
                {product.image && (
                  <div
                    className={`${styles.cardImage} ${styles.hardwareImageSquare}`}
                    style={{ backgroundImage: `url(${product.image})` }}
                  />
                )}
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
          <Button variant="ghostLight" size="lg" href="/shop">
            Peek at what we&apos;re tinkering with
          </Button>
        </div>
      </div>
    </section>
  );
}
