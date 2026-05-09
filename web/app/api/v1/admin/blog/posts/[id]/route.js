import { createErrorResponse, createSuccessResponse } from '@/lib/validation';
import {
  buildPostPayload,
  extractMarkdownImageUrls,
  deleteLocalBlogImage,
  ensureSlugUnique,
  getBlogCollections,
  getBlogCoverImage,
  isLocalBlogImageUrl,
  normalizeBlogImages,
  parseObjectId,
  requireAdminUser,
  toPostDto,
  validatePostInput,
} from '../../_lib';

function uniqueImageUrls(images = []) {
  return Array.from(
    new Set(
      (Array.isArray(images) ? images : [])
        .map((item) => String(item?.url || '').trim())
        .filter(Boolean)
    )
  );
}

async function getId(paramsPromise) {
  const params = await paramsPromise;
  const rawId = params?.id;
  return parseObjectId(rawId);
}

export async function GET(request, { params }) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  const id = await getId(params);
  if (!id) {
    return Response.json(createErrorResponse('Invalid blog post id', 'INVALID_BLOG_POST_ID'), { status: 400 });
  }

  try {
    const { posts } = await getBlogCollections();
    const post = await posts.findOne({ _id: id, locale: 'en' });

    if (!post) {
      return Response.json(createErrorResponse('Blog post not found', 'NOT_FOUND'), { status: 404 });
    }

    return Response.json(createSuccessResponse(toPostDto(post)), { status: 200 });
  } catch {
    return Response.json(createErrorResponse('Failed to load blog post', 'DB_ERROR'), { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  const id = await getId(params);
  if (!id) {
    return Response.json(createErrorResponse('Invalid blog post id', 'INVALID_BLOG_POST_ID'), { status: 400 });
  }

  try {
    const body = await request.json();
    if (!body || Object.keys(body).length === 0) {
      return Response.json(createErrorResponse('Provide at least one field to update', 'EMPTY_UPDATE'), { status: 400 });
    }

    const errors = validatePostInput(body, { partial: true });
    if (errors.length > 0) {
      return Response.json(createErrorResponse('Validation failed', 'VALIDATION_ERROR', errors), { status: 400 });
    }

    const { posts } = await getBlogCollections();
    const existing = await posts.findOne({ _id: id, locale: 'en' });
    if (!existing) {
      return Response.json(createErrorResponse('Blog post not found', 'NOT_FOUND'), { status: 404 });
    }

    const nextBody = Object.prototype.hasOwnProperty.call(body, 'body') ? body.body : existing.body;
    const incomingImages = Object.prototype.hasOwnProperty.call(body, 'images')
      ? body.images
      : Object.prototype.hasOwnProperty.call(body, 'image') || Object.prototype.hasOwnProperty.call(body, 'imageName')
        ? undefined
        : existing.images;
    const normalizedNextImages = normalizeBlogImages(incomingImages, body.image ?? existing.image, body.imageName ?? existing.imageName);
    const existingNormalized = normalizeBlogImages(existing.images, existing.image, existing.imageName);

    const markdownUrls = extractMarkdownImageUrls(nextBody);
    const nextUrls = new Set(uniqueImageUrls(normalizedNextImages));
    const removedUrls = uniqueImageUrls(existingNormalized).filter((url) => !nextUrls.has(url));

    const removedReferenced = removedUrls.find((url) => markdownUrls.has(url));
    if (removedReferenced) {
      return Response.json(
        createErrorResponse('Cannot remove an image that is used in markdown content', 'IMAGE_IN_USE'),
        { status: 400 }
      );
    }

    const payload = buildPostPayload({ ...existing, ...body }, admin.user, existing);

    if (!payload.slug) {
      return Response.json(createErrorResponse('Slug is invalid', 'INVALID_SLUG'), { status: 400 });
    }

    const isUnique = await ensureSlugUnique(posts, payload.slug, id);
    if (!isUnique) {
      return Response.json(createErrorResponse('Another post already uses this slug', 'SLUG_CONFLICT'), { status: 409 });
    }

    await posts.updateOne({ _id: id, locale: 'en' }, { $set: payload });

    if (removedUrls.length > 0) {
      await Promise.allSettled(
        removedUrls.filter((url) => isLocalBlogImageUrl(url)).map((url) => deleteLocalBlogImage(url))
      );
    }

    const updated = await posts.findOne({ _id: id, locale: 'en' });

    return Response.json(createSuccessResponse(toPostDto(updated)), { status: 200 });
  } catch {
    return Response.json(createErrorResponse('Failed to update blog post', 'DB_ERROR'), { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  const id = await getId(params);
  if (!id) {
    return Response.json(createErrorResponse('Invalid blog post id', 'INVALID_BLOG_POST_ID'), { status: 400 });
  }

  try {
    const { posts } = await getBlogCollections();
    const existing = await posts.findOne({ _id: id, locale: 'en' });

    if (!existing) {
      return Response.json(createErrorResponse('Blog post not found', 'NOT_FOUND'), { status: 404 });
    }

    await posts.deleteOne({ _id: id, locale: 'en' });
    const { images, image } = getBlogCoverImage(existing.images, existing.image, existing.imageName);
    const imageUrls = uniqueImageUrls(images);
    if (image && !imageUrls.includes(image)) {
      imageUrls.push(image);
    }

    await Promise.allSettled(
      imageUrls.filter((url) => isLocalBlogImageUrl(url)).map((url) => deleteLocalBlogImage(url))
    );

    return Response.json(createSuccessResponse({ success: true, id: String(id) }), { status: 200 });
  } catch {
    return Response.json(createErrorResponse('Failed to delete blog post', 'DB_ERROR'), { status: 500 });
  }
}
