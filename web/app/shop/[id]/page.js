import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import Link from 'next/link';
import Button from '@/app/components/Button';
import ProductImageGallery from '@/app/shop/ProductImageGallery';
import GadgetRailSlider from '@/app/smartcloud/GadgetRailSlider';
import { FaCircleArrowLeft } from 'react-icons/fa6';
import { getDatabase } from '@/lib/mongo';
import { buildWaitlistHref } from '@/lib/waitlist';
import { ObjectId } from 'mongodb';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

function extractImageUrl(value) {
  if (typeof value === 'string') {
    return value;
  }

  if (!value || typeof value !== 'object') {
    return null;
  }

  if (typeof value.url === 'string') {
    return value.url;
  }

  if (typeof value.src === 'string') {
    return value.src;
  }

  if (typeof value.image === 'string') {
    return value.image;
  }

  return null;
}

function getProductImages(product) {
  const images = [];

  const primaryImage = extractImageUrl(product?.image) || extractImageUrl(product?.img);
  if (primaryImage) {
    images.push(primaryImage);
  }

  if (Array.isArray(product?.images)) {
    product.images.forEach((value) => {
      const imageUrl = extractImageUrl(value);
      if (imageUrl) {
        images.push(imageUrl);
      }
    });
  }

  if (Array.isArray(product?.imgs)) {
    product.imgs.forEach((value) => {
      const imageUrl = extractImageUrl(value);
      if (imageUrl) {
        images.push(imageUrl);
      }
    });
  }

  return Array.from(new Set(images));
}

function formatPrice(product) {
  if (typeof product.price === 'number') {
    return `${product.price.toFixed(2)} ${product.currency || 'EUR'}`;
  }

  if (product.priceLabel) {
    return product.priceLabel;
  }

  return 'Price on request';
}

function getShopPrimaryCta(product) {
  if (product.waitlistOnly) {
    return {
      label: 'Join waitlist',
      href: buildWaitlistHref({
        interestKey: `product:${String(product.sku || '').toLowerCase()}`,
        interestLabel: product.name,
        productRef: product.sku,
        source: 'shop-product-page',
      }),
    };
  }

  if (product.available) {
    return {
      label: 'Buy now',
      href: '/shop',
    };
  }

  return {
    label: 'View in shop',
    href: '/shop',
  };
}

function getProductCtaLabel(product) {
  if (product.waitlistOnly) {
    return {
      label: 'Join waitlist',
      variant: 'ghostDark',
      href: buildWaitlistHref({
        interestKey: `product:${String(product.sku || '').toLowerCase()}`,
        interestLabel: product.name,
        productRef: product.sku,
        source: 'shop-suggested',
      }),
    };
  }

  if (product.available) {
    return {
      label: 'View product',
      variant: 'primary',
      href: `/shop/${encodeURIComponent(product.sku)}`,
    };
  }

  return {
    label: 'View details',
    variant: 'ghostDark',
    href: `/shop/${encodeURIComponent(product.sku)}`,
  };
}

async function loadSuggestedProducts(currentProduct, limit = 6) {
  const db = await getDatabase();

  const suggested = await db.collection('web.products').find({
    locale: currentProduct.locale || 'en',
    category: currentProduct.category,
    _id: { $ne: currentProduct._id },
  })
    .sort({ sortOrder: 1, createdAt: -1 })
    .limit(limit)
    .toArray();

  return suggested;
}

async function loadProduct(productRef) {
  if (!productRef) {
    notFound();
  }

  const db = await getDatabase();
  let product = await db.collection('web.products').findOne({
    sku: productRef,
    locale: 'en',
  });

  if (!product && ObjectId.isValid(productRef)) {
    product = await db.collection('web.products').findOne({
      _id: new ObjectId(productRef),
      locale: 'en',
    });
  }

  if (!product) {
    notFound();
  }

  return product;
}

export async function generateMetadata({ params }) {
  const { id: productRef } = await params;
  const product = await loadProduct(productRef);

  return {
    title: `${product.name} - Shop - Phasmida`,
    description: product.longDescription || product.description || `Details for ${product.name}`,
  };
}

export default async function ShopProductPage({ params }) {
  const { id: productRef } = await params;
  const product = await loadProduct(productRef);
  const suggestedProducts = await loadSuggestedProducts(product);
  const bullets = Array.isArray(product.bullets) ? product.bullets : [];
  const specs = Array.isArray(product.specs) ? product.specs : [];
  const productImages = getProductImages(product);
  const primaryCta = getShopPrimaryCta(product);

  return (
    <>
      <Header />
      <main style={{ minHeight: '100vh', background: '#f6f1e8', color: '#1f1f1a' }}>
        <div style={{ maxWidth: '1180px', margin: '0 auto', padding: '48px 24px 80px' }}>
          <div style={{ marginBottom: '18px' }}>
            <Link
              href="/shop"
              aria-label="Back to shop"
              title="Back to shop"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#2a2a24',
                fontSize: '30px',
                lineHeight: 1,
              }}
            >
              <FaCircleArrowLeft aria-hidden="true" />
            </Link>
          </div>

          <section style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1fr) minmax(320px, 1fr)', gap: '32px', alignItems: 'start' }}>
            <ProductImageGallery images={productImages} productName={product.name} />

            <div>
              <p style={{ margin: '0 0 10px', fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(31,31,26,0.5)', fontWeight: 700 }}>{product.sku}</p>
              <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(34px, 5vw, 56px)', lineHeight: 1.02, fontWeight: 500 }}>{product.name}</h1>
              <p style={{ margin: '0 0 18px', fontSize: '18px', lineHeight: 1.7, color: 'rgba(31,31,26,0.8)' }}>
                {product.longDescription || product.description}
              </p>
              <div style={{ margin: '0 0 26px' }}>
                <p style={{ margin: '0 0 4px', fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(31,31,26,0.55)', fontWeight: 700 }}>Regular price</p>
                <p style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#3d5a3e' }}>{formatPrice(product)}</p>
              </div>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '24px' }}>
                <Button href={primaryCta.href} variant="primary" size="md">{primaryCta.label}</Button>
                <Button href="/smartcloud" variant="ghostDark" size="md">See Smart Cloud</Button>
              </div>
            </div>
          </section>

          {(bullets.length > 0 || specs.length > 0) && (
            <section style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 0.9fr) minmax(280px, 1.1fr)', gap: '24px', marginTop: '40px' }}>
              <div style={{ background: '#fff', borderRadius: 'var(--radius-md)', padding: '24px', border: '1px solid rgba(31,31,26,0.08)' }}>
                <h2 style={{ margin: '0 0 16px', fontSize: '24px' }}>Features</h2>
                {bullets.length > 0 ? (
                  <ul style={{ margin: 0, paddingLeft: '20px', display: 'grid', gap: '12px', color: 'rgba(31,31,26,0.82)', lineHeight: 1.6 }}>
                    {bullets.map((bullet, index) => <li key={`${product.sku}-feature-${index}`}>{bullet}</li>)}
                  </ul>
                ) : (
                  <p style={{ margin: 0, color: 'rgba(31,31,26,0.6)' }}>No feature list available for this product yet.</p>
                )}
              </div>

              <div style={{ background: '#fff', borderRadius: 'var(--radius-md)', padding: '24px', border: '1px solid rgba(31,31,26,0.08)' }}>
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

          {suggestedProducts.length > 0 && (
            <section style={{ marginTop: '56px' }}>
              <p style={{ margin: '0 0 8px', fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(31,31,26,0.5)', fontWeight: 700 }}>
                Suggested
              </p>
              <h2 style={{ margin: '0 0 16px', fontSize: '30px', lineHeight: 1.1, fontWeight: 600 }}>
                More from this category
              </h2>

              <GadgetRailSlider tone="light">
                {suggestedProducts.map((suggested) => {
                  const suggestedCta = getProductCtaLabel(suggested);

                  return (
                  <article
                    key={suggested.sku}
                    style={{
                      flex: '0 0 min(280px, 78vw)',
                      display: 'flex',
                      flexDirection: 'column',
                      background: '#fff',
                      border: '1px solid rgba(31,31,26,0.08)',
                      borderRadius: 'var(--radius-md)',
                      overflow: 'hidden',
                      scrollSnapAlign: 'start',
                    }}
                  >
                    <div
                      style={{
                        aspectRatio: '1 / 1',
                        backgroundImage: `url(${suggested.image})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        backgroundColor: '#f3efe7',
                      }}
                    />

                    <div style={{ padding: '14px 14px 16px', display: 'grid', gap: '8px' }}>
                      <p style={{ margin: 0, fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(31,31,26,0.45)', fontWeight: 700 }}>
                        {suggested.sku}
                      </p>
                      <h3 style={{ margin: 0, fontSize: '17px', lineHeight: 1.25, fontWeight: 700 }}>
                        {suggested.name}
                      </h3>
                      <div>
                        <p style={{ margin: '0 0 2px', fontSize: '10px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(31,31,26,0.55)', fontWeight: 700 }}>
                          Regular price
                        </p>
                        <p style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#3d5a3e' }}>
                          {formatPrice(suggested)}
                        </p>
                      </div>

                      <div style={{ marginTop: '4px' }}>
                        <Button 
                          href={suggestedCta.href}
                          variant={suggestedCta.variant}
                          size="sm"
                        >
                          {suggestedCta.label}
                        </Button>
                      </div>
                    </div>
                  </article>
                  );
                })}
              </GadgetRailSlider>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
