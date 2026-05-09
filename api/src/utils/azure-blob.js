'use strict'

const { BlobServiceClient } = require('@azure/storage-blob')

let cachedClient = null

function getConnectionString (config) {
  const value = config?.AZURE_STORAGE_CONNECTION_STRING || process.env.AZURE_STORAGE_CONNECTION_STRING
  if (!value) {
    throw new Error('AZURE_STORAGE_CONNECTION_STRING is not configured')
  }
  return value
}

function getContainerName (config) {
  const value = config?.AZURE_STORAGE_CONTAINER || process.env.AZURE_STORAGE_CONTAINER
  if (!value) {
    throw new Error('AZURE_STORAGE_CONTAINER is not configured')
  }
  return value
}

function getContainerClient (config) {
  const connectionString = getConnectionString(config)
  const containerName = getContainerName(config)

  if (
    cachedClient &&
    cachedClient.connectionString === connectionString &&
    cachedClient.containerName === containerName
  ) {
    return cachedClient.containerClient
  }

  const serviceClient = BlobServiceClient.fromConnectionString(connectionString)
  const containerClient = serviceClient.getContainerClient(containerName)
  cachedClient = { connectionString, containerName, containerClient }
  return containerClient
}

async function uploadBlobBuffer ({ config, blobName, buffer, contentType }) {
  const containerClient = getContainerClient(config)
  await containerClient.createIfNotExists()
  const blockBlobClient = containerClient.getBlockBlobClient(blobName)

  await blockBlobClient.uploadData(buffer, {
    blobHTTPHeaders: {
      blobContentType: contentType
    }
  })

  return {
    url: blockBlobClient.url,
    sizeBytes: buffer.length
  }
}

function getBlobUrl ({ config, blobName }) {
  const containerClient = getContainerClient(config)
  return containerClient.getBlockBlobClient(blobName).url
}

async function deleteBlobIfExists ({ config, blobName }) {
  if (!blobName) return
  const containerClient = getContainerClient(config)
  await containerClient.deleteBlob(blobName).catch(() => {})
}

module.exports = {
  getContainerName,
  uploadBlobBuffer,
  getBlobUrl,
  deleteBlobIfExists
}
