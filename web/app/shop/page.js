import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import Button from '@/app/components/Button';
import PageHero from '@/app/components/PageHero';
import { getDatabase } from '@/lib/mongo';
import styles from './page.module.css';

export const metadata = {
  title: 'Shop - Phasmida',
  description: 'Smart Cloud devices and premium bio supplies for terrarium monitoring.',
};

export const dynamic = 'force-dynamic';

async function loadProductsByCategory(category) {
  const db = await getDatabase();
  const products = await db
    .collection('web.products')
    .find({ category, locale: 'en' })
    .sort({ sortOrder: 1, createdAt: -1 })
    .toArray();
  return products;
}

function formatPrice(product) {
  if (typeof product.price === 'number') {
    return `${product.price.toFixed(2)} ${product.currency || 'EUR'}`;
  }
  return product.priceLabel || 'Price on request';
}

function getProductCta(product) {
  if (product.waitlistOnly) {
    return {
      label: 'Join waitlist',
      variant: 'ghostDark',
    };
  }
  if (product.available) {
    return {
      label: 'View product',
      variant: 'primary',
    };
  }
  return {
    label: 'View details',
    variant: 'ghostDark',
  };
}

export default async function ShopPage() {
  const [smartComponents, bioSupplies] = await Promise.all([
    loadProductsByCategory('smart-components'),
    loadProductsByCategory('bio-shop'),
  ]);

  return (
    <>
      <Header />
      <PageHero 
        eyebrow="PHASMIDA SHOP"
        title="Everything you need for your terrariums"
      />
      <main className={styles.main}>
        <div className={styles.container}>
          {smartComponents.length > 0 && (
            <section className={styles.category}>
              <h2 className={styles.categoryTitle}>Smart Components</h2>
              <p className={styles.categoryDescription}>
                Phasmida firmware. Smart Cloud-ready. Pre-release waitlist is open.
              </p>
              <div className={styles.grid}>
                {smartComponents.map((product) => (
                  <article key={String(product._id)} className={styles.card}>
                    {product.image && (
                      <div
                        className={styles.cardImage}
                        style={{ backgroundImage: `url(${product.image})` }}
                      />
                    )}
                    <div className={styles.cardContent}>
                      <p className={styles.cardSku}>{product.sku}</p>
                      <h3 className={styles.cardTitle}>{product.name}</h3>
                      <p className={styles.cardDescription}>
                        {product.longDescription || product.description}
                      </p>
                      <div className={styles.cardFooter}>
                        <span className={styles.price}>{formatPrice(product)}</span>
                        <Button
                          href={`/shop/${encodeURIComponent(product.sku)}`}
                          variant={getProductCta(product).variant}
                          size="sm"
                        >
                          {getProductCta(product).label}
                        </Button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {bioSupplies.length > 0 && (
            <section className={styles.category}>
              <h2 className={styles.categoryTitle}>Bio Supplies</h2>
              <p className={styles.categoryDescription}>
                Premium substrates, oak leaf litter, springtails, and isopods. Carefully selected and tested for quality.
              </p>
              <div className={styles.grid}>
                {bioSupplies.map((product) => (
                  <article key={String(product._id)} className={styles.card}>
                    {product.image && (
                      <div
                        className={styles.cardImage}
                        style={{ backgroundImage: `url(${product.image})` }}
                      />
                    )}
                    <div className={styles.cardContent}>
                      <p className={styles.cardSku}>{product.sku}</p>
                      <h3 className={styles.cardTitle}>{product.name}</h3>
                      <p className={styles.cardDescription}>
                        {product.longDescription || product.description}
                      </p>
                      <div className={styles.cardFooter}>
                        <span className={styles.price}>{formatPrice(product)}</span>
                        <Button
                          href={`/shop/${encodeURIComponent(product.sku)}`}
                          variant={getProductCta(product).variant}
                          size="sm"
                        >
                          {getProductCta(product).label}
                        </Button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
