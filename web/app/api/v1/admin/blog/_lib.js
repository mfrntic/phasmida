import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { deleteBlobByPublicUrl, getContainerName, uploadBlobFromBuffer } from '@/lib/azure-blob';
import { getDatabase } from '@/lib/mongo';
import { createErrorResponse } from '@/lib/validation';

const BLOG_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const BLOG_POST_MAX_IMAGES = 10;
const BLOG_IMAGE_MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function normalizeBlogImageEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;

  const url = String(entry.url || '').trim();
  if (!url) return null;

  const normalized = {
    url,
    name: entry.name ? String(entry.name).trim() : null,
    alt: entry.alt ? String(entry.alt).trim() : null,
    isCover: Boolean(entry.isCover),
  };

  if (!normalized.name) {
    try {
      const parsed = new URL(url);
      const segments = parsed.pathname.split('/').filter(Boolean);
      normalized.name = segments.length > 0 ? segments[segments.length - 1] : null;
    } catch {
      normalized.name = null;
    }
  }

  return normalized;
}

export function normalizeBlogImages(inputImages = [], fallbackImage = null, fallbackImageName = null) {
  const source = Array.isArray(inputImages) ? inputImages : [];
  const normalized = [];

  for (const rawEntry of source) {
    const entry = normalizeBlogImageEntry(rawEntry);
    if (!entry) continue;
    if (normalized.some((item) => item.url === entry.url)) continue;
    normalized.push(entry);
    if (normalized.length >= BLOG_POST_MAX_IMAGES) break;
  }

  if (normalized.length === 0 && fallbackImage) {
    const fallback = normalizeBlogImageEntry({
      url: fallbackImage,
      name: fallbackImageName || null,
      isCover: true,
    });
    if (fallback) normalized.push(fallback);
  }

  const explicitCoverIndex = normalized.findIndex((item) => item.isCover);
  const coverIndex = explicitCoverIndex >= 0 ? explicitCoverIndex : normalized.length > 0 ? 0 : -1;

  if (coverIndex >= 0) {
    for (let index = 0; index < normalized.length; index += 1) {
      normalized[index].isCover = index === coverIndex;
    }
  }

  return normalized;
}

export function getBlogCoverImage(images = [], fallbackImage = null, fallbackImageName = null) {
  const normalized = normalizeBlogImages(images, fallbackImage, fallbackImageName);
  if (normalized.length === 0) {
    return {
      image: null,
      imageName: null,
      images: [],
    };
  }

  const cover = normalized.find((item) => item.isCover) || normalized[0];
  return {
    image: cover.url,
    imageName: cover.name || null,
    images: normalized,
  };
}

export function extractMarkdownImageUrls(markdown) {
  const content = String(markdown || '');
  const urls = new Set();
  const imageRegex = /!\[[^\]]*\]\(([^)]+)\)/g;
  let match = imageRegex.exec(content);

  while (match) {
    const rawUrl = String(match[1] || '').trim();
    if (rawUrl) {
      const unwrapped = rawUrl.startsWith('<') && rawUrl.endsWith('>') ? rawUrl.slice(1, -1).trim() : rawUrl;
      const firstToken = unwrapped.split(/\s+"/)[0]?.trim();
      if (firstToken) {
        urls.add(firstToken);
      }
    }
    match = imageRegex.exec(content);
  }

  return urls;
}

function normalizeSlug(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function extractBearerToken(request) {
  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : null;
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
  const status = String(searchParams.get('status') || 'all');

  return {
    limit,
    offset,
    q,
    category,
    status: ['all', 'draft', 'published'].includes(status) ? status : 'all',
  };
}

export function buildPostFilter({ q, category, status }) {
  const filter = { locale: 'en' };

  if (category && category !== 'all') {
    filter.category = category;
  }

  if (status === 'published') {
    filter.published = true;
  }

  if (status === 'draft') {
    filter.published = { $ne: true };
  }

  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ title: regex }, { slug: regex }, { excerpt: regex }];
  }

  return filter;
}

export function toPostDto(doc) {
  const { image, imageName, images } = getBlogCoverImage(doc.images, doc.image, doc.imageName);

  return {
    id: String(doc._id),
    locale: doc.locale || 'en',
    title: doc.title,
    slug: doc.slug,
    category: doc.category,
    excerpt: doc.excerpt,
    body: doc.body,
    author: doc.author,
    image,
    imageName,
    images,
    status: doc.published ? 'published' : 'draft',
    published: Boolean(doc.published),
    publishedAt: doc.publishedAt || null,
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

export async function getBlogCollections() {
  const db = await getDatabase();
  return {
    posts: db.collection('web.blog_posts'),
    categories: db.collection('web.blog_categories'),
  };
}

export async function ensureSlugUnique(postsCollection, slug, excludeId = null) {
  const query = { slug };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  const existing = await postsCollection.findOne(query, { projection: { _id: 1 } });
  return !existing;
}

export function buildPostPayload(input, user, existing = null) {
  const now = new Date();
  const isPublished = input.status === 'published';
  const existingImage = existing?.image || null;
  const existingImageName = existing?.imageName || null;
  const requestedImages = Object.prototype.hasOwnProperty.call(input, 'images') ? input.images : existing?.images;
  const fallbackImage = Object.prototype.hasOwnProperty.call(input, 'image') ? input.image : existingImage;
  const fallbackImageName = Object.prototype.hasOwnProperty.call(input, 'imageName') ? input.imageName : existingImageName;
  const normalizedImages = normalizeBlogImages(requestedImages, fallbackImage, fallbackImageName);
  const cover = normalizedImages.find((item) => item.isCover) || normalizedImages[0] || null;

  const payload = {
    title: String(input.title || existing?.title || '').trim(),
    slug: normalizeSlug(input.slug || input.title || existing?.slug || ''),
    excerpt: String(input.excerpt || existing?.excerpt || '').trim(),
    body: String(input.body || existing?.body || ''),
    category: String(input.category || existing?.category || '').trim(),
    author: String(input.author || existing?.author || user?.email || 'Phasmida Team').trim(),
    image: cover?.url || null,
    imageName: cover?.name || null,
    images: normalizedImages,
    published: isPublished,
    publishedAt: isPublished ? (existing?.publishedAt || now) : null,
    updatedAt: now,
    updatedBy: String(user.id),
  };

  if (!existing) {
    payload.locale = 'en';
    payload.createdAt = now;
    payload.publishedBy = isPublished ? String(user.id) : null;
  } else {
    payload.publishedBy = isPublished ? String(user.id) : null;
  }

  return payload;
}

export function validatePostInput(input, { partial = false } = {}) {
  const requiredFields = ['title', 'excerpt', 'body', 'category'];
  const errors = [];

  if (!partial) {
    for (const field of requiredFields) {
      if (!String(input[field] || '').trim()) {
        errors.push(`${field} is required`);
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'title') && String(input.title || '').trim().length < 3) {
    errors.push('title must be at least 3 characters');
  }

  if (Object.prototype.hasOwnProperty.call(input, 'excerpt') && String(input.excerpt || '').trim().length < 10) {
    errors.push('excerpt must be at least 10 characters');
  }

  if (Object.prototype.hasOwnProperty.call(input, 'body') && String(input.body || '').trim().length < 10) {
    errors.push('body must be at least 10 characters');
  }

  if (Object.prototype.hasOwnProperty.call(input, 'status')) {
    const status = String(input.status || '');
    if (!['draft', 'published'].includes(status)) {
      errors.push('status must be draft or published');
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'images')) {
    if (!Array.isArray(input.images)) {
      errors.push('images must be an array');
    } else {
      if (input.images.length > BLOG_POST_MAX_IMAGES) {
        errors.push('images must contain at most 10 items');
      }

      const normalizedImages = input.images
        .map((entry) => normalizeBlogImageEntry(entry))
        .filter(Boolean);

      if (normalizedImages.length !== input.images.length) {
        errors.push('each image must include a valid url');
      }

      const coverCount = normalizedImages.filter((entry) => entry.isCover).length;
      if (coverCount > 1) {
        errors.push('only one image can be marked as cover');
      }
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

  if (buffer.length > BLOG_IMAGE_MAX_BYTES) {
    return { ok: false, message: 'Image is too large (max 5MB)' };
  }

  return { ok: true, mimeType: match[1].toLowerCase(), buffer };
}

export async function storeBlogImage(buffer, mimeType) {
  const extension = BLOG_IMAGE_MIME_TO_EXT[mimeType];
  if (!extension) {
    return { ok: false, message: 'Image type is not supported' };
  }

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const blobName = `blog/${fileName}`;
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

export function isLocalBlogImageUrl(url) {
  if (!url) return false;

  try {
    const parsed = new URL(String(url));
    const pathname = parsed.pathname.replace(/^\/+/, '');
    const firstSlash = pathname.indexOf('/');
    if (firstSlash < 0) return false;

    const containerName = pathname.slice(0, firstSlash);
    const blobName = decodeURIComponent(pathname.slice(firstSlash + 1));

    return containerName === getContainerName() && blobName.startsWith('blog/');
  } catch {
    return false;
  }
}

export async function deleteLocalBlogImage(url) {
  await deleteBlobByPublicUrl(url, { requiredPrefix: 'blog/' });
}
