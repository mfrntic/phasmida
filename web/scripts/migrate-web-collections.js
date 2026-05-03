/**
 * Migrate legacy web collections to the `web.*` namespace.
 *
 * Run:
 *   node scripts/migrate-web-collections.js
 *
 * Optional env vars:
 *   MONGODB_URI
 *   MONGO_DB
 *   MIGRATION_DRY_RUN=true
 *   MIGRATION_DROP_OLD=false
 */

const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://phasmida:K9pL2%21nZ8%24vM1qR@mongodb.monachus-informatika.hr:27017/?tls=true&authSource=phasmida';
const DB_NAME = process.env.MONGO_DB || 'phasmida';
const DRY_RUN = process.env.MIGRATION_DRY_RUN === 'true';
const DROP_OLD = process.env.MIGRATION_DROP_OLD !== 'false';
const BATCH_SIZE = 500;

const mappings = [
  { from: 'blog_posts', to: 'web.blog_posts' },
  { from: 'blog_categories', to: 'web.blog_categories' },
  { from: 'products', to: 'web.products' },
  { from: 'waitlist_entries', to: 'web.waitlist_entries' },
  { from: 'contact_submissions', to: 'web.contact_submissions' },
  { from: 'newsletter_subscriptions', to: 'web.newsletter_subscriptions' },
];

async function getCollectionNames(db) {
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  return new Set(collections.map((c) => c.name));
}

async function mergeCollections(db, fromName, toName) {
  const from = db.collection(fromName);
  const to = db.collection(toName);

  let batch = [];
  let processed = 0;

  const flush = async () => {
    if (batch.length === 0) return;
    await to.bulkWrite(batch, { ordered: false });
    processed += batch.length;
    batch = [];
  };

  const cursor = from.find({});
  for await (const doc of cursor) {
    batch.push({
      replaceOne: {
        filter: { _id: doc._id },
        replacement: doc,
        upsert: true,
      },
    });

    if (batch.length >= BATCH_SIZE) {
      await flush();
    }
  }

  await flush();
  return processed;
}

async function migratePair(db, fromName, toName) {
  const names = await getCollectionNames(db);
  const fromExists = names.has(fromName);
  const toExists = names.has(toName);

  if (!fromExists) {
    console.log(`[Skip] ${fromName} not found`);
    return;
  }

  const fromCount = await db.collection(fromName).countDocuments({});
  const toCountBefore = toExists ? await db.collection(toName).countDocuments({}) : 0;

  console.log(`\n[Plan] ${fromName} (${fromCount}) -> ${toName} (${toCountBefore})`);

  if (DRY_RUN) {
    console.log('[DryRun] No changes applied');
    return;
  }

  if (!toExists) {
    await db.collection(fromName).rename(toName, { dropTarget: false });
    console.log(`[Done] Renamed ${fromName} -> ${toName}`);
    return;
  }

  if (toCountBefore === 0) {
    await db.collection(toName).drop();
    await db.collection(fromName).rename(toName, { dropTarget: false });
    console.log(`[Done] Replaced empty target via rename: ${fromName} -> ${toName}`);
    return;
  }

  const merged = await mergeCollections(db, fromName, toName);
  const toCountAfter = await db.collection(toName).countDocuments({});

  console.log(`[Done] Merged ${merged} docs into ${toName}; new count: ${toCountAfter}`);

  if (DROP_OLD) {
    await db.collection(fromName).drop();
    console.log(`[Cleanup] Dropped source collection ${fromName}`);
  } else {
    console.log(`[Cleanup] Kept source collection ${fromName} (MIGRATION_DROP_OLD=false)`);
  }
}

async function main() {
  const client = new MongoClient(MONGO_URI);

  try {
    await client.connect();
    console.log('[Migration] Connected to MongoDB');
    console.log(`[Migration] DB: ${DB_NAME}`);
    console.log(`[Migration] DRY_RUN=${DRY_RUN}, DROP_OLD=${DROP_OLD}`);

    const db = client.db(DB_NAME);

    for (const pair of mappings) {
      await migratePair(db, pair.from, pair.to);
    }

    console.log('\n[Migration] Completed');
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error('[Migration] Failed:', error);
  process.exitCode = 1;
});
