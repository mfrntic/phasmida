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

function getDatabaseName() {
  const connectionString = config.mongoUri;

  try {
    const normalizedUri = connectionString.startsWith('mongodb://') || connectionString.startsWith('mongodb+srv://')
      ? connectionString
      : `mongodb://${connectionString}`;
    const parsedUri = new URL(normalizedUri);
    const databaseName = parsedUri.pathname.replace(/^\//, '');

    if (!databaseName) {
      throw new Error('missing database name');
    }

    return decodeURIComponent(databaseName);
  } catch {
    throw new Error(
      'MONGODB_URI must include a database name, e.g. mongodb://localhost:27017/phasmida_public'
    );
  }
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

  const databaseName = getDatabaseName();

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
