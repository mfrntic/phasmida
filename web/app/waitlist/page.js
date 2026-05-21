import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import { getDatabase } from '@/lib/mongo';
import { WAITLIST_TIERS, normalizeInterestKey } from '@/lib/waitlist';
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

async function loadWaitlistStats({ product, queryProduct }) {
  try {
    const db = await getDatabase();
    const collection = db.collection('web.waitlist_entries');

    const resolvedProductRef = String(product?.sku || queryProduct || '').trim();
    const normalizedProductInterest = resolvedProductRef
      ? normalizeInterestKey(`product:${resolvedProductRef.toLowerCase()}`)
      : null;

    const matchStage = normalizedProductInterest
      ? { interestKey: normalizedProductInterest }
      : {};

    const [aggregated] = await collection
      .aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            totalBackers: { $sum: 1 },
            firstBatchReservations: {
              $sum: {
                $cond: [{ $in: ['$tier', ['founder', 'early-bird']] }, 1, 0],
              },
            },
            founderReservations: {
              $sum: {
                $cond: [{ $eq: ['$tier', 'founder'] }, 1, 0],
              },
            },
          },
        },
      ])
      .toArray();

    return {
      totalBackers: aggregated?.totalBackers || 0,
      firstBatchReservations: aggregated?.firstBatchReservations || 0,
      founderReservations: aggregated?.founderReservations || 0,
      tierCount: WAITLIST_TIERS.length,
    };
  } catch (error) {
    console.error('[waitlist] failed to load stats', error);
    return {
      totalBackers: 0,
      firstBatchReservations: 0,
      founderReservations: 0,
      tierCount: WAITLIST_TIERS.length,
    };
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
  const waitlistStats = await loadWaitlistStats({ product, queryProduct });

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
        waitlistStats={waitlistStats}
      />
      <Footer />
    </>
  );
}

