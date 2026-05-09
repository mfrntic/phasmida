import { BlobServiceClient } from '@azure/storage-blob';

const DEFAULT_CONTAINER_NAME = 'phasmida';
let cachedClient = null;

function getConnectionString() {
  const value = process.env.AZURE_STORAGE_CONNECTION_STRING;
  if (!value) {
    throw new Error('AZURE_STORAGE_CONNECTION_STRING is not configured');
  }
  return value;
}

export function getContainerName() {
  return process.env.AZURE_STORAGE_CONTAINER || DEFAULT_CONTAINER_NAME;
}

function getContainerClient() {
  const connectionString = getConnectionString();
  const containerName = getContainerName();

  if (
    cachedClient &&
    cachedClient.connectionString === connectionString &&
    cachedClient.containerName === containerName
  ) {
    return cachedClient.containerClient;
  }

  const serviceClient = BlobServiceClient.fromConnectionString(connectionString);
  const containerClient = serviceClient.getContainerClient(containerName);
  cachedClient = { connectionString, containerName, containerClient };
  return containerClient;
}

export async function uploadBlobFromBuffer({ blobName, buffer, contentType }) {
  const containerClient = getContainerClient();
  await containerClient.createIfNotExists();
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  await blockBlobClient.uploadData(buffer, {
    blobHTTPHeaders: {
      blobContentType: contentType,
    },
  });

  return {
    url: blockBlobClient.url,
    sizeBytes: buffer.length,
  };
}

export async function deleteBlobByPublicUrl(url, { requiredPrefix = '' } = {}) {
  if (!url) return;

  let parsed;
  try {
    parsed = new URL(String(url));
  } catch {
    return;
  }

  const pathname = parsed.pathname.replace(/^\/+/, '');
  const firstSlash = pathname.indexOf('/');
  if (firstSlash < 0) return;

  const containerName = pathname.slice(0, firstSlash);
  const blobName = decodeURIComponent(pathname.slice(firstSlash + 1));

  if (containerName !== getContainerName()) return;
  if (requiredPrefix && !blobName.startsWith(requiredPrefix)) return;

  const containerClient = getContainerClient();
  await containerClient.deleteBlob(blobName).catch(() => {});
}
