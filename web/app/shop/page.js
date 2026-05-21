import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import PageHero from '@/app/components/PageHero';
import { getDatabase } from '@/lib/mongo';
import ProductItem from './ProductItem';
import ShopDisclaimer from './ShopDisclaimer';
import styles from './page.module.css';

export const metadata = {
  title: 'Shop - Phasmida',
  description: 'Smart Cloud devices and premium bio supplies for terrarium monitoring.',
};

export const dynamic = 'force-dynamic';

function toClientSafe(value) {
  return JSON.parse(JSON.stringify(value));
}

async function loadProductsByCategory(category) {
  const db = await getDatabase();
  const products = await db
    .collection('web.products')
    .find({ category, locale: 'en' })
    .sort({ sortOrder: 1, createdAt: -1 })
    .toArray();
  return toClientSafe(products);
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
          <ShopDisclaimer />

          {smartComponents.length > 0 && (
            <section className={styles.category}>
              <h2 className={styles.categoryTitle}>Smart Components</h2>
              <p className={styles.categoryDescription}>
                Phasmida firmware. Smart Cloud-ready. Pre-release waitlist is open.
              </p>
              <div className={styles.grid}>
                {smartComponents.map((product) => (
                  <ProductItem key={String(product._id || product.sku)} product={product} />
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
                  <ProductItem key={String(product._id || product.sku)} product={product} />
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
