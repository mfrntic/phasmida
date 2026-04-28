/**
 * MongoDB Connection Manager
 * 
 * Provides a singleton MongoDB connection with:
 * - Lazy connection (connects on first use)
 * - Connection pooling
 * - Automatic retry on transient failures
 * - Proper error handling
 */

import { MongoClient } from 'mongodb';
import { config } from './config.js';

let mongoClient = null;
let database = null;

async function createIndexSafely(collection, keys, options = {}) {
  try {
    await collection.createIndex(keys, options);
  } catch (err) {
    if (err?.codeName === 'IndexOptionsConflict' || err?.codeName === 'IndexKeySpecsConflict') {
      console.warn(`[Mongo] Keeping existing index on ${collection.collectionName}: ${err.message}`);
      return;
    }

    throw err;
  }
}

async function ensureCollections(db) {
  const collections = await db.listCollections().toArray();
  const existing = new Set(collections.map((c) => c.name));

  const toCreate = [
    'blog_posts',
    'blog_categories',
    'products',
    'smartcloud_content',
    'waitlist_entries',
    'contact_submissions',
    'newsletter_subscriptions',
    'byoh_leads',
  ];

  for (const name of toCreate) {
    if (!existing.has(name)) {
      await db.createCollection(name);
      console.log(`[Mongo] Created collection: ${name}`);
    }
  }

  await createIndexSafely(db.collection('blog_posts'), { slug: 1 }, { unique: true });
  await createIndexSafely(db.collection('blog_posts'), { published: 1, publishedAt: -1 });
  await createIndexSafely(db.collection('blog_posts'), { category: 1, published: 1 });
  await createIndexSafely(
    db.collection('blog_posts'),
    { title: 'text', excerpt: 'text', body: 'text' },
    { default_language: 'none' }
  );
  await createIndexSafely(db.collection('blog_categories'), { slug: 1 }, { unique: true });
  await createIndexSafely(db.collection('products'), { sku: 1 }, { unique: true });
  await createIndexSafely(db.collection('products'), { category: 1, available: 1 });
  await createIndexSafely(
    db.collection('products'),
    { productLine: 1, productGroup: 1, locale: 1, available: 1, sortOrder: 1 }
  );
  await createIndexSafely(db.collection('smartcloud_content'), { key: 1, locale: 1 }, { unique: true });
  await createIndexSafely(db.collection('waitlist_entries'), { email: 1 }, { unique: true });
  await createIndexSafely(db.collection('newsletter_subscriptions'), { email: 1 }, { unique: true });
}

/**
 * Get MongoDB database instance
 * Creates connection on first call, reuses on subsequent calls
 * 
 * @returns {Promise<Db>} MongoDB database instance
 * @throws {Error} If connection fails after retries
 */
async function getDatabase() {
  if (database) {
    return database;
  }

  const databaseName = config.mongoDb;

  if (!mongoClient) {
    mongoClient = new MongoClient(config.mongoUri, {
      maxPoolSize: 10,
      minPoolSize: 2,
      socketTimeoutMS: 45000,
      serverSelectionTimeoutMS: 5000,
      retryWrites: true,
    });
  }

  try {
    // Connect with retry logic (up to 3 attempts)
    let lastError;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        console.log(`[Mongo] Connecting (attempt ${attempt}/3)...`);
        await mongoClient.connect();
        database = mongoClient.db(databaseName);
        await ensureCollections(database);
        console.log(`[Mongo] Connected to database: ${databaseName}`);
        return database;
      } catch (err) {
        lastError = err;
        if (attempt < 3) {
          const backoffMs = Math.pow(2, attempt - 1) * 1000;
          console.warn(`[Mongo] Connection attempt ${attempt} failed, retrying in ${backoffMs}ms...`);
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
        }
      }
    }

    throw new Error(
      `MongoDB connection failed after 3 attempts: ${lastError?.message || 'Unknown error'}\n` +
      `Check MONGODB_URI and ensure MongoDB is running at: ${config.mongoUri}`
    );
  } catch (err) {
    console.error('[Mongo] Fatal connection error:', err.message);
    throw err;
  }
}

/**
 * Check MongoDB connection health
 * 
 * @returns {Promise<boolean>} True if connection is healthy
 */
async function healthCheck() {
  try {
    const db = await getDatabase();
    const result = await db.admin().ping();
    return result && result.ok === 1;
  } catch (err) {
    console.error('[Mongo] Health check failed:', err.message);
    return false;
  }
}

/**
 * Close MongoDB connection
 * Call on application shutdown
 */
async function closeConnection() {
  if (mongoClient) {
    await mongoClient.close();
    mongoClient = null;
    database = null;
    console.log('[Mongo] Connection closed');
  }
}

export { getDatabase, healthCheck, closeConnection };
