/**
 * Add images[] array to blog posts and backfill legacy cover image.
 *
 * Run:
 *   node --env-file=.env scripts/migrate-add-blog-images-array.js
 *
 * Optional env vars:
 *   MONGODB_URI
 *   MONGO_DB
 *   MIGRATION_DRY_RUN=true
 */

const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://phasmida:K9pL2%21nZ8%24vM1qR@mongodb.monachus-informatika.hr:27017/?tls=true&authSource=phasmida';
const DB_NAME = process.env.MONGO_DB || 'phasmida';
const DRY_RUN = process.env.MIGRATION_DRY_RUN === 'true';

function asDate(value) {
  return value instanceof Date ? value : new Date();
}

function normalizeLegacyImage(doc) {
  const imageUrl = String(doc?.image || '').trim();
  if (!imageUrl) return null;

  const imageName = String(doc?.imageName || '').trim();
  return {
    url: imageUrl,
    name: imageName || null,
    alt: null,
    isCover: true,
    uploadedAt: asDate(doc?.updatedAt || doc?.createdAt || new Date()),
  };
}

function normalizeImagesArray(images) {
  if (!Array.isArray(images)) return [];

  const normalized = [];
  for (const entry of images) {
    if (!entry || typeof entry !== 'object') continue;
    const url = String(entry.url || '').trim();
    if (!url || normalized.some((item) => item.url === url)) continue;

    normalized.push({
      url,
      name: entry.name ? String(entry.name).trim() : null,
      alt: entry.alt ? String(entry.alt).trim() : null,
      isCover: Boolean(entry.isCover),
      uploadedAt: asDate(entry.uploadedAt || new Date()),
    });

    if (normalized.length >= 10) break;
  }

  if (normalized.length > 0) {
    const coverIndex = normalized.findIndex((item) => item.isCover);
    const selectedCoverIndex = coverIndex >= 0 ? coverIndex : 0;
    for (let index = 0; index < normalized.length; index += 1) {
      normalized[index].isCover = index === selectedCoverIndex;
    }
  }

  return normalized;
}

async function main() {
  const client = new MongoClient(MONGO_URI);

  try {
    await client.connect();
    const db = client.db(DB_NAME);
    const posts = db.collection('web.blog_posts');

    console.log(`[BlogImagesMigration] Connected to DB ${DB_NAME}`);
    console.log(`[BlogImagesMigration] DRY_RUN=${DRY_RUN}`);

    const total = await posts.countDocuments({});
    const missingImagesField = await posts.countDocuments({ images: { $exists: false } });

    console.log(`[BlogImagesMigration] Total posts: ${total}`);
    console.log(`[BlogImagesMigration] Missing images field: ${missingImagesField}`);

    if (DRY_RUN) {
      const sample = await posts
        .find({}, { projection: { title: 1, image: 1, imageName: 1, images: 1, updatedAt: 1, createdAt: 1 } })
        .limit(25)
        .toArray();

      let willChange = 0;
      for (const doc of sample) {
        const current = normalizeImagesArray(doc.images);
        const legacy = normalizeLegacyImage(doc);
        const merged = current.length > 0 ? current : legacy ? [legacy] : [];
        if (!Array.isArray(doc.images) || current.length !== merged.length) {
          willChange += 1;
        }
      }

      console.log(`[BlogImagesMigration] Dry-run sample potential updates: ${willChange}/${sample.length}`);
      return;
    }

    const cursor = posts.find({}, { projection: { image: 1, imageName: 1, images: 1, updatedAt: 1, createdAt: 1 } });
    let updated = 0;

    for await (const doc of cursor) {
      const current = normalizeImagesArray(doc.images);
      const legacy = normalizeLegacyImage(doc);
      const merged = current.length > 0 ? current : legacy ? [legacy] : [];

      const shouldWrite = !Array.isArray(doc.images) || JSON.stringify(current) !== JSON.stringify(merged);
      if (!shouldWrite) continue;

      await posts.updateOne({ _id: doc._id }, { $set: { images: merged } });
      updated += 1;
    }

    await posts.createIndex({ 'images.isCover': 1 });
    console.log(`[BlogImagesMigration] Updated posts: ${updated}`);
    console.log('[BlogImagesMigration] Done');
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('[BlogImagesMigration] Failed:', err);
  process.exitCode = 1;
});
