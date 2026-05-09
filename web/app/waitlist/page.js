import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import { getDatabase } from '@/lib/mongo';
import { ObjectId } from 'mongodb';
import WaitlistExperience from './WaitlistExperience';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Waitlist & Founders Program â€” Phasmida',
  description:
    'Back the next generation of Phasmida hardware. Reserve early access, claim founder rewards, and help us bring the platform to life.',
};

function extractImageUrl(value) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return null;
  if (typeof value.url === 'string') return value.url;
  if (typeof value.src === 'string') return value.src;
  if (typeof value.image === 'string') return value.image;
  return null;
}

function getProductImages(product) {
  if (!product) return [];
  const images = [];
  const primary = extractImageUrl(product.image) || extractImageUrl(product.img);
  if (primary) images.push(primary);
  if (Array.isArray(product.images)) {
    product.images.forEach((value) => {
      const url = extractImageUrl(value);
      if (url) images.push(url);
    });
  }
  if (Array.isArray(product.imgs)) {
    product.imgs.forEach((value) => {
      const url = extractImageUrl(value);
      if (url) images.push(url);
    });
  }
  return Array.from(new Set(images));
}

async function loadProductSafe(productRef) {
  if (!productRef || typeof productRef !== 'string') return null;

  try {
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

    if (!product) return null;

    return {
      sku: product.sku || null,
      name: product.name || 'Phasmida Product',
      description: product.description || '',
      longDescription: product.longDescription || '',
      bullets: Array.isArray(product.bullets) ? product.bullets : [],
      price: typeof product.price === 'number' ? product.price : null,
      currency: product.currency || 'EUR',
      priceLabel: product.priceLabel || null,
      images: getProductImages(product),
      category: product.category || null,
      waitlistOnly: Boolean(product.waitlistOnly),
    };
  } catch (error) {
    console.error('[waitlist] failed to load product', error);
    return null;
  }
}

export default async function WaitlistPage({ searchParams }) {
  const params = (await searchParams) || {};
  const queryProduct = typeof params.product === 'string' ? params.product : '';
  const queryInterest = typeof params.interest === 'string' ? params.interest : '';
  const queryLabel = typeof params.label === 'string' ? params.label : '';
  const querySource = typeof params.source === 'string' ? params.source : '';
  const queryTier = typeof params.tier === 'string' ? params.tier : '';

  const product = await loadProductSafe(queryProduct);

  return (
    <>
      <Header />
      <WaitlistExperience
        product={product}
        queryInterest={queryInterest}
        queryLabel={queryLabel}
        queryProduct={queryProduct}
        querySource={querySource}
        queryTier={queryTier}
      />
      <Footer />
    </>
  );
}

