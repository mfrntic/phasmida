import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import Button from '@/app/components/Button';
import { getDatabase } from '@/lib/mongo';
import { ObjectId } from 'mongodb';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

function formatPrice(product) {
  if (product.priceLabel) {
    return product.priceLabel;
  }

  if (typeof product.price === 'number') {
    return `${product.price} ${product.currency || 'EUR'}`;
  }

  return 'Price on request';
}

async function loadProduct(id) {
  let objectId;

  try {
    objectId = new ObjectId(id);
  } catch {
    notFound();
  }

  const db = await getDatabase();
  const product = await db.collection('products').findOne({
    _id: objectId,
    locale: 'en',
    available: true,
  });

  if (!product) {
    notFound();
  }

  return product;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const product = await loadProduct(id);

  return {
    title: `${product.name} - Shop - Phasmida`,
    description: product.longDescription || product.description || `Details for ${product.name}`,
  };
}

export default async function ShopProductPage({ params }) {
  const { id } = await params;
  const product = await loadProduct(id);
  const bullets = Array.isArray(product.bullets) ? product.bullets : [];
  const specs = Array.isArray(product.specs) ? product.specs : [];

  return (
    <>
      <Header />
      <main style={{ minHeight: '100vh', background: '#f6f1e8', color: '#1f1f1a' }}>
        <div style={{ maxWidth: '1180px', margin: '0 auto', padding: '48px 24px 80px' }}>
          <div style={{ marginBottom: '18px' }}>
            <Button href="/shop" variant="ghostDark" size="sm">Back to shop</Button>
          </div>

          <section style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1fr) minmax(320px, 1fr)', gap: '32px', alignItems: 'start' }}>
            <div style={{ borderRadius: '18px', overflow: 'hidden', background: '#fff', border: '1px solid rgba(31,31,26,0.08)' }}>
              <div
                style={{ aspectRatio: '1 / 1', backgroundImage: `url(${product.image})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
              />
            </div>

            <div>
              <p style={{ margin: '0 0 10px', fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(31,31,26,0.5)', fontWeight: 700 }}>{product.sku}</p>
              <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(34px, 5vw, 56px)', lineHeight: 1.02, fontWeight: 500 }}>{product.name}</h1>
              <p style={{ margin: '0 0 18px', fontSize: '18px', lineHeight: 1.7, color: 'rgba(31,31,26,0.8)' }}>
                {product.longDescription || product.description}
              </p>
              <p style={{ margin: '0 0 26px', fontSize: '24px', fontWeight: 700, color: '#3d5a3e' }}>From {formatPrice(product)}</p>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '24px' }}>
                <Button href="/register" variant="primary" size="md">Join waitlist</Button>
                <Button href="/smartcloud" variant="ghostDark" size="md">See Smart Cloud</Button>
              </div>
            </div>
          </section>

          {(bullets.length > 0 || specs.length > 0) && (
            <section style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 0.9fr) minmax(280px, 1.1fr)', gap: '24px', marginTop: '40px' }}>
              <div style={{ background: '#fff', borderRadius: '16px', padding: '24px', border: '1px solid rgba(31,31,26,0.08)' }}>
                <h2 style={{ margin: '0 0 16px', fontSize: '24px' }}>Features</h2>
                {bullets.length > 0 ? (
                  <ul style={{ margin: 0, paddingLeft: '20px', display: 'grid', gap: '12px', color: 'rgba(31,31,26,0.82)', lineHeight: 1.6 }}>
                    {bullets.map((bullet, index) => <li key={`${product.sku}-feature-${index}`}>{bullet}</li>)}
                  </ul>
                ) : (
                  <p style={{ margin: 0, color: 'rgba(31,31,26,0.6)' }}>No feature list available for this product yet.</p>
                )}
              </div>

              <div style={{ background: '#fff', borderRadius: '16px', padding: '24px', border: '1px solid rgba(31,31,26,0.08)' }}>
                <h2 style={{ margin: '0 0 16px', fontSize: '24px' }}>Tech specs</h2>
                {specs.length > 0 ? (
                  <dl style={{ margin: 0 }}>
                    {specs.map((spec, index) => (
                      <div key={`${product.sku}-spec-${index}`} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 0.85fr) minmax(0, 1.15fr)', gap: '14px', padding: '12px 0', borderBottom: index === specs.length - 1 ? 'none' : '1px solid rgba(31,31,26,0.08)' }}>
                        <dt style={{ margin: 0, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(31,31,26,0.5)', fontWeight: 700 }}>{spec.label}</dt>
                        <dd style={{ margin: 0, lineHeight: 1.55, color: 'rgba(31,31,26,0.82)' }}>{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p style={{ margin: 0, color: 'rgba(31,31,26,0.6)' }}>No technical specifications available for this product yet.</p>
                )}
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
