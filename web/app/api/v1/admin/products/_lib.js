import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { deleteBlobByPublicUrl, getContainerName, uploadBlobFromBuffer } from '@/lib/azure-blob';
import { getDatabase } from '@/lib/mongo';
import { createErrorResponse } from '@/lib/validation';

const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const PRODUCT_IMAGES_MAX = 10;
const PRODUCT_IMAGE_MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const DEFAULT_CATEGORY_OPTIONS = ['smart-components', 'bio-shop'];
const DEFAULT_PRODUCT_LINE_OPTIONS = ['smart-cloud', 'bio-shop'];

function extractBearerToken(request) {
  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : null;
}

function parseBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
  }
  return fallback;
}

function parseNumber(value, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function parseStringArray(value, fallback = []) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => String(entry || '').trim())
      .filter(Boolean);
  }

  if (typeof value === 'string') {
    return value
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  return fallback;
}

function parseSpecsArray(value, fallback = []) {
  if (!Array.isArray(value)) return fallback;
  return value
    .map((entry) => ({
      label: String(entry?.label || '').trim(),
      value: String(entry?.value || '').trim(),
    }))
    .filter((entry) => entry.label && entry.value);
}

function normalizeProductImages(value, legacyImage = null, legacyImageName = null) {
  const parsed = Array.isArray(value)
    ? value
      .map((entry) => ({
        url: String(entry?.url || entry?.image || '').trim(),
        name: String(entry?.name || entry?.imageName || '').trim(),
      }))
      .filter((entry) => entry.url)
    : [];

  if (parsed.length > 0) {
    return parsed.slice(0, PRODUCT_IMAGES_MAX);
  }

  const fallbackUrl = String(legacyImage || '').trim();
  if (!fallbackUrl) return [];
  return [{ url: fallbackUrl, name: String(legacyImageName || '').trim() }];
}

function getPrimaryImage(images) {
  if (!Array.isArray(images) || images.length === 0) {
    return { url: null, name: null };
  }

  const first = images[0] || {};
  return {
    url: String(first.url || '').trim() || null,
    name: String(first.name || '').trim() || null,
  };
}

function normalizeSku(value) {
  return String(value || '')
    .toUpperCase()
    .trim();
}

function buildPriceLabel(price, currency) {
  const normalizedCurrency = String(currency || 'EUR').toUpperCase();
  if (normalizedCurrency === 'EUR') {
    return `${price} €`;
  }
  return `${price} ${normalizedCurrency}`;
}

async function fetchCurrentUser(token) {
  const coreApiBaseUrl = process.env.NEXT_PUBLIC_CORE_API_BASE_URL;
  if (!coreApiBaseUrl) {
    return { ok: false, status: 500, code: 'MISSING_CORE_API_CONFIG', message: 'Missing Core API base URL configuration' };
  }

  try {
    const response = await fetch(`${coreApiBaseUrl}/users/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return { ok: false, status: response.status, code: 'UNAUTHORIZED', message: 'Authentication failed' };
    }

    const payload = await response.json().catch(() => null);
    const role = payload?.role;
    const id = payload?.id;
    const email = payload?.email;

    if (!id || !role) {
      return { ok: false, status: 401, code: 'UNAUTHORIZED', message: 'Authentication failed' };
    }

    return {
      ok: true,
      user: { id: String(id), email: String(email || ''), role: String(role) },
    };
  } catch {
    return { ok: false, status: 503, code: 'AUTH_SERVICE_UNAVAILABLE', message: 'Authentication service is unavailable' };
  }
}

export async function requireAdminUser(request) {
  const token = extractBearerToken(request);
  if (!token) {
    return {
      ok: false,
      response: Response.json(createErrorResponse('Missing Authorization header', 'UNAUTHORIZED'), { status: 401 }),
    };
  }

  const authResult = await fetchCurrentUser(token);
  if (!authResult.ok) {
    return {
      ok: false,
      response: Response.json(createErrorResponse(authResult.message, authResult.code), { status: authResult.status }),
    };
  }

  if (authResult.user.role !== 'admin') {
    return {
      ok: false,
      response: Response.json(createErrorResponse('Access denied for this role', 'INSUFFICIENT_ROLE'), { status: 403 }),
    };
  }

  return { ok: true, user: authResult.user };
}

export function parseQueryParams(request) {
  const { searchParams } = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 20)));
  const offset = Math.max(0, Number(searchParams.get('offset') || 0));
  const q = String(searchParams.get('q') || '').trim();
  const category = String(searchParams.get('category') || '').trim();
  const productLine = String(searchParams.get('productLine') || '').trim();

  return {
    limit,
    offset,
    q,
    category,
    productLine,
  };
}

export function buildProductFilter({ q, category, productLine }) {
  const filter = { locale: 'en' };

  if (category && category !== 'all') {
    filter.category = category;
  }

  if (productLine && productLine !== 'all') {
    filter.productLine = productLine;
  }

  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { sku: regex }, { description: regex }];
  }

  return filter;
}

export function toProductDto(doc) {
  const images = normalizeProductImages(doc.images, doc.image, doc.imageName);
  const primaryImage = getPrimaryImage(images);

  return {
    id: String(doc._id),
    locale: doc.locale || 'en',
    name: doc.name,
    sku: doc.sku,
    category: doc.category,
    productLine: doc.productLine || '',
    productGroup: doc.productGroup || '',
    sortOrder: Number(doc.sortOrder || 0),
    price: Number(doc.price || 0),
    currency: doc.currency || 'EUR',
    priceLabel: doc.priceLabel || null,
    description: doc.description || '',
    longDescription: doc.longDescription || '',
    bullets: Array.isArray(doc.bullets) ? doc.bullets : [],
    specs: Array.isArray(doc.specs) ? doc.specs : [],
    images,
    image: primaryImage.url,
    imageName: primaryImage.name,
    available: Boolean(doc.available),
    smartComponent: Boolean(doc.smartComponent),
    waitlistOnly: Boolean(doc.waitlistOnly),
    sensors: Array.isArray(doc.sensors) ? doc.sensors : [],
    compatibleSkus: Array.isArray(doc.compatibleSkus) ? doc.compatibleSkus : [],
    requiresCoreUnit: Boolean(doc.requiresCoreUnit),
    createdAt: doc.createdAt || null,
    updatedAt: doc.updatedAt || null,
  };
}

export function parseObjectId(rawValue) {
  if (!ObjectId.isValid(rawValue)) {
    return null;
  }
  return new ObjectId(rawValue);
}

export async function getProductCollection() {
  const db = await getDatabase();
  return db.collection('web.products');
}

export async function ensureSkuUnique(productsCollection, sku, excludeId = null) {
  const query = { sku };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  const existing = await productsCollection.findOne(query, { projection: { _id: 1 } });
  return !existing;
}

export function buildProductPayload(input, user, existing = null) {
  const now = new Date();

  const merged = {
    ...existing,
    ...input,
  };
  const hasImagesInput = Object.prototype.hasOwnProperty.call(input || {}, 'images');
  const normalizedImages = normalizeProductImages(
    hasImagesInput ? input.images : existing?.images,
    hasImagesInput ? null : merged.image,
    hasImagesInput ? null : merged.imageName
  );
  const primaryImage = getPrimaryImage(normalizedImages);

  const price = parseNumber(merged.price, Number(existing?.price || 0));
  const currency = 'EUR';

  const payload = {
    locale: 'en',
    name: String(merged.name || existing?.name || '').trim(),
    sku: normalizeSku(merged.sku || existing?.sku || ''),
    category: String(merged.category || existing?.category || '').trim(),
    productLine: String(merged.productLine || existing?.productLine || '').trim(),
    productGroup: String(merged.productGroup || existing?.productGroup || '').trim(),
    sortOrder: parseNumber(merged.sortOrder, Number(existing?.sortOrder || 0)),
    price,
    currency,
    priceLabel: String(merged.priceLabel || '').trim() || buildPriceLabel(price, currency),
    description: String(merged.description || existing?.description || '').trim(),
    longDescription: String(merged.longDescription || existing?.longDescription || '').trim(),
    bullets: parseStringArray(merged.bullets, Array.isArray(existing?.bullets) ? existing.bullets : []),
    specs: parseSpecsArray(merged.specs, Array.isArray(existing?.specs) ? existing.specs : []),
    images: normalizedImages,
    image: primaryImage.url,
    imageName: primaryImage.name,
    available: parseBoolean(merged.available, Boolean(existing?.available)),
    smartComponent: parseBoolean(merged.smartComponent, Boolean(existing?.smartComponent)),
    waitlistOnly: parseBoolean(merged.waitlistOnly, Boolean(existing?.waitlistOnly)),
    sensors: parseStringArray(merged.sensors, Array.isArray(existing?.sensors) ? existing.sensors : []),
    compatibleSkus: parseStringArray(
      merged.compatibleSkus,
      Array.isArray(existing?.compatibleSkus) ? existing.compatibleSkus : []
    ),
    requiresCoreUnit: parseBoolean(merged.requiresCoreUnit, Boolean(existing?.requiresCoreUnit)),
    updatedAt: now,
    updatedBy: String(user.id),
  };

  if (!existing) {
    payload.createdAt = now;
    payload.createdBy = String(user.id);
  }

  return payload;
}

export function validateProductInput(input, { partial = false } = {}) {
  const requiredFields = ['name', 'sku', 'category', 'productLine', 'description'];
  const errors = [];

  if (!partial) {
    for (const field of requiredFields) {
      if (!String(input[field] || '').trim()) {
        errors.push(`${field} is required`);
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'name') && String(input.name || '').trim().length < 3) {
    errors.push('name must be at least 3 characters');
  }

  if (Object.prototype.hasOwnProperty.call(input, 'sku') && normalizeSku(input.sku).length < 3) {
    errors.push('sku must be at least 3 characters');
  }

  if (Object.prototype.hasOwnProperty.call(input, 'description') && String(input.description || '').trim().length < 10) {
    errors.push('description must be at least 10 characters');
  }

  if (Object.prototype.hasOwnProperty.call(input, 'price')) {
    const price = parseNumber(input.price, -1);
    if (price < 0) {
      errors.push('price must be 0 or greater');
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'category')) {
    const category = String(input.category || '').trim();
    if (category && !DEFAULT_CATEGORY_OPTIONS.includes(category)) {
      errors.push('category is invalid');
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'productLine')) {
    const productLine = String(input.productLine || '').trim();
    if (productLine && !DEFAULT_PRODUCT_LINE_OPTIONS.includes(productLine)) {
      errors.push('productLine is invalid');
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'images')) {
    if (!Array.isArray(input.images)) {
      errors.push('images must be an array');
    } else if (input.images.length > PRODUCT_IMAGES_MAX) {
      errors.push(`images can contain at most ${PRODUCT_IMAGES_MAX} entries`);
    }
  }

  return errors;
}

export async function decodeImageDataUrl(dataUrl) {
  const raw = String(dataUrl || '').trim();
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([a-zA-Z0-9+/=\r\n]+)$/.exec(raw);
  if (!match) {
    return { ok: false, message: 'Image must be a valid base64 image data URL' };
  }

  const base64 = match[2].replace(/\s+/g, '');
  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch {
    return { ok: false, message: 'Image encoding is invalid' };
  }

  if (!buffer || buffer.length === 0) {
    return { ok: false, message: 'Image is empty' };
  }

  if (buffer.length > PRODUCT_IMAGE_MAX_BYTES) {
    return { ok: false, message: 'Image is too large (max 5MB)' };
  }

  return { ok: true, mimeType: match[1].toLowerCase(), buffer };
}

export async function storeProductImage(buffer, mimeType) {
  const extension = PRODUCT_IMAGE_MIME_TO_EXT[mimeType];
  if (!extension) {
    return { ok: false, message: 'Image type is not supported' };
  }

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const blobName = `products/${fileName}`;
  const upload = await uploadBlobFromBuffer({
    blobName,
    buffer,
    contentType: mimeType,
  });

  return {
    ok: true,
    imageUrl: upload.url,
    imageName: fileName,
    mimeType,
    sizeBytes: upload.sizeBytes,
  };
}

export function isLocalProductImageUrl(url) {
  if (!url) return false;

  try {
    const parsed = new URL(String(url));
    const pathname = parsed.pathname.replace(/^\/+/, '');
    const firstSlash = pathname.indexOf('/');
    if (firstSlash < 0) return false;

    const containerName = pathname.slice(0, firstSlash);
    const blobName = decodeURIComponent(pathname.slice(firstSlash + 1));

    return containerName === getContainerName() && blobName.startsWith('products/');
  } catch {
    return false;
  }
}

export async function deleteLocalProductImage(url) {
  await deleteBlobByPublicUrl(url, { requiredPrefix: 'products/' });
}

export function getProductImageUrls(doc) {
  const images = normalizeProductImages(doc?.images, doc?.image, doc?.imageName);
  return images
    .map((entry) => String(entry.url || '').trim())
    .filter(Boolean);
}

export const PRODUCT_CATEGORY_OPTIONS = DEFAULT_CATEGORY_OPTIONS;
export const PRODUCT_LINE_OPTIONS = DEFAULT_PRODUCT_LINE_OPTIONS;