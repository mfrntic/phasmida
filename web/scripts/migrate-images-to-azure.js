/**
 * Migrate local/static image URLs in web.blog_posts and web.products to Azure Blob Storage.
 *
 * Run:
 *   node --env-file=.env scripts/migrate-images-to-azure.js
 *
 * Optional env vars:
 *   MONGODB_URI
 *   MONGO_DB
 *   AZURE_STORAGE_CONNECTION_STRING
 *   AZURE_STORAGE_CONTAINER
 *   IMAGE_MIGRATION_DRY_RUN=true
 */

const path = require('node:path');
const crypto = require('node:crypto');
const { promises: fs } = require('node:fs');
const { MongoClient } = require('mongodb');
const { BlobServiceClient } = require('@azure/storage-blob');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://phasmida:K9pL2%21nZ8%24vM1qR@mongodb.monachus-informatika.hr:27017/?tls=true&authSource=phasmida';
const DB_NAME = process.env.MONGO_DB || 'phasmida';
const DRY_RUN = process.env.IMAGE_MIGRATION_DRY_RUN === 'true';

const AZURE_CONNECTION_STRING = process.env.AZURE_STORAGE_CONNECTION_STRING;
const AZURE_CONTAINER = process.env.AZURE_STORAGE_CONTAINER || 'phasmida';

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function parseAzureBlobInfo(url) {
  if (!url) return false;
  try {
    const parsed = new URL(String(url));
    if (!parsed.hostname.endsWith('.blob.core.windows.net')) {
      return null;
    }

    const pathname = parsed.pathname.replace(/^\/+/, '');
    const firstSlash = pathname.indexOf('/');
    if (firstSlash < 0) {
      return null;
    }

    const container = pathname.slice(0, firstSlash);
    const blobName = decodeURIComponent(pathname.slice(firstSlash + 1));
    return {
      container,
      blobName,
      url: parsed.toString(),
    };
  } catch {
    return null;
  }
}

function normalizeRelativeAssetPath(imageUrl) {
  const raw = String(imageUrl || '').trim();
  if (!raw) return null;

  if (raw.startsWith('/')) {
    return raw.replace(/^\//, '');
  }

  if (raw.startsWith('assets/')) {
    return raw;
  }

  return null;
}

function buildBlobName(prefix, originalPath) {
  const extension = path.extname(originalPath).toLowerCase();
  const safeExt = MIME_BY_EXT[extension] ? extension : '.jpg';
  return `${prefix}/${Date.now()}-${crypto.randomUUID()}${safeExt}`;
}

async function uploadLocalImage({ containerClient, localRelativePath, prefix }) {
  const localAbsolutePath = path.join(PUBLIC_DIR, localRelativePath);

  const fileBuffer = await fs.readFile(localAbsolutePath);
  if (!fileBuffer || fileBuffer.length === 0) {
    throw new Error(`Image file is empty: ${localRelativePath}`);
  }

  const blobName = buildBlobName(prefix, localRelativePath);
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);
  const ext = path.extname(localRelativePath).toLowerCase();
  const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';

  await blockBlobClient.uploadData(fileBuffer, {
    blobHTTPHeaders: {
      blobContentType: contentType,
    },
  });

  return {
    imageUrl: blockBlobClient.url,
    imageName: path.basename(blobName),
    blobName,
  };
}

async function uploadFromExistingAzureBlob({ containerClient, existingBlobName, prefix }) {
  const sourceBlobClient = containerClient.getBlobClient(existingBlobName);
  const downloadResponse = await sourceBlobClient.download();
  const contentType = downloadResponse.contentType || 'application/octet-stream';

  const chunks = [];
  for await (const chunk of downloadResponse.readableStreamBody) {
    chunks.push(chunk);
  }
  const fileBuffer = Buffer.concat(chunks);

  const originalExtension = path.extname(existingBlobName).toLowerCase();
  const blobName = `${prefix}/${Date.now()}-${crypto.randomUUID()}${MIME_BY_EXT[originalExtension] ? originalExtension : '.jpg'}`;
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  await blockBlobClient.uploadData(fileBuffer, {
    blobHTTPHeaders: {
      blobContentType: contentType,
    },
  });

  return {
    imageUrl: blockBlobClient.url,
    imageName: path.basename(blobName),
    blobName,
  };
}

async function migrateCollectionImages({
  db,
  collectionName,
  prefix,
  updateImageName,
  containerClient,
  uploadCache,
}) {
  const collection = db.collection(collectionName);
  const cursor = collection.find({ image: { $exists: true, $ne: null, $ne: '' } });

  let total = 0;
  let alreadyAzure = 0;
  let migrated = 0;
  let skippedExternal = 0;
  let missingFile = 0;
  let failed = 0;

  for await (const doc of cursor) {
    total += 1;
    const imageUrl = String(doc.image || '').trim();

    if (!imageUrl) {
      continue;
    }

    const azureInfo = parseAzureBlobInfo(imageUrl);
    if (azureInfo) {
      const expectedPrefix = `${prefix}/`;
      if (azureInfo.container === AZURE_CONTAINER && azureInfo.blobName.startsWith(expectedPrefix)) {
        alreadyAzure += 1;
        continue;
      }

      if (!DRY_RUN && azureInfo.container === AZURE_CONTAINER) {
        try {
          const migratedAzure = await uploadFromExistingAzureBlob({
            containerClient,
            existingBlobName: azureInfo.blobName,
            prefix,
          });

          await collection.updateOne(
            { _id: doc._id },
            {
              $set: {
                image: migratedAzure.imageUrl,
                imageName: migratedAzure.imageName,
                updatedAt: new Date(),
              },
            }
          );

          migrated += 1;
          console.log(`[${collectionName}] Re-prefixed ${doc._id} -> ${migratedAzure.blobName}`);
          continue;
        } catch (error) {
          failed += 1;
          console.error(`[${collectionName}] Failed re-prefix ${doc._id}: ${error.message}`);
          continue;
        }
      }
    }

    const localRelativePath = normalizeRelativeAssetPath(imageUrl);
    if (!localRelativePath) {
      skippedExternal += 1;
      console.log(`[${collectionName}] Skip non-local URL for ${doc._id}: ${imageUrl}`);
      continue;
    }

    const localAbsolutePath = path.join(PUBLIC_DIR, localRelativePath);
    const exists = await fs.access(localAbsolutePath).then(() => true).catch(() => false);
    if (!exists) {
      missingFile += 1;
      console.warn(`[${collectionName}] Missing file for ${doc._id}: ${localRelativePath}`);
      continue;
    }

    try {
      const cacheKey = `${prefix}:${localRelativePath}`;
      let uploaded = uploadCache.get(cacheKey);
      if (!uploaded && !DRY_RUN) {
        uploaded = await uploadLocalImage({
          containerClient,
          localRelativePath,
          prefix,
        });
        uploadCache.set(cacheKey, uploaded);
      }

      if (DRY_RUN) {
        migrated += 1;
        continue;
      }

      const set = {
        image: uploaded.imageUrl,
        updatedAt: new Date(),
      };

      if (updateImageName) {
        set.imageName = uploaded.imageName;
      }

      await collection.updateOne({ _id: doc._id }, { $set: set });
      migrated += 1;
      console.log(`[${collectionName}] Migrated ${doc._id} -> ${uploaded.blobName}`);
    } catch (error) {
      failed += 1;
      console.error(`[${collectionName}] Failed ${doc._id}: ${error.message}`);
    }
  }

  return {
    collectionName,
    total,
    alreadyAzure,
    migrated,
    skippedExternal,
    missingFile,
    failed,
  };
}

async function main() {
  if (!DRY_RUN && !AZURE_CONNECTION_STRING) {
    throw new Error('AZURE_STORAGE_CONNECTION_STRING is required unless IMAGE_MIGRATION_DRY_RUN=true');
  }

  const mongoClient = new MongoClient(MONGO_URI);

  try {
    await mongoClient.connect();
    const db = mongoClient.db(DB_NAME);
    console.log(`[ImageMigration] Connected to MongoDB (${DB_NAME})`);
    console.log(`[ImageMigration] DRY_RUN=${DRY_RUN}`);

    let containerClient = null;
    if (!DRY_RUN) {
      const blobServiceClient = BlobServiceClient.fromConnectionString(AZURE_CONNECTION_STRING);
      containerClient = blobServiceClient.getContainerClient(AZURE_CONTAINER);
      await containerClient.createIfNotExists();
      console.log(`[ImageMigration] Azure container ready: ${AZURE_CONTAINER}`);
    }

    const uploadCache = new Map();

    const [blogResult, productsResult] = await Promise.all([
      migrateCollectionImages({
        db,
        collectionName: 'web.blog_posts',
        prefix: 'blog',
        updateImageName: true,
        containerClient,
        uploadCache,
      }),
      migrateCollectionImages({
        db,
        collectionName: 'web.products',
        prefix: 'products',
        updateImageName: true,
        containerClient,
        uploadCache,
      }),
    ]);

    const results = [blogResult, productsResult];

    console.log('\n[ImageMigration] Summary');
    for (const result of results) {
      console.log(
        `- ${result.collectionName}: total=${result.total}, migrated=${result.migrated}, alreadyAzure=${result.alreadyAzure}, skippedExternal=${result.skippedExternal}, missingFile=${result.missingFile}, failed=${result.failed}`
      );
    }
  } finally {
    await mongoClient.close();
  }
}

main().catch((error) => {
  console.error('[ImageMigration] Failed:', error);
  process.exitCode = 1;
});