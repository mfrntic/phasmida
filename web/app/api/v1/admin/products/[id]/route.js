import { createErrorResponse, createSuccessResponse } from '@/lib/validation';
import {
  buildProductPayload,
  deleteLocalProductImage,
  ensureSkuUnique,
  getProductImageUrls,
  getProductCollection,
  parseObjectId,
  requireAdminUser,
  toProductDto,
  validateProductInput,
} from '../_lib';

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
    return Response.json(createErrorResponse('Invalid product id', 'INVALID_PRODUCT_ID'), { status: 400 });
  }

  try {
    const products = await getProductCollection();
    const product = await products.findOne({ _id: id, locale: 'en' });

    if (!product) {
      return Response.json(createErrorResponse('Product not found', 'NOT_FOUND'), { status: 404 });
    }

    return Response.json(createSuccessResponse(toProductDto(product)), { status: 200 });
  } catch {
    return Response.json(createErrorResponse('Failed to load product', 'DB_ERROR'), { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  const id = await getId(params);
  if (!id) {
    return Response.json(createErrorResponse('Invalid product id', 'INVALID_PRODUCT_ID'), { status: 400 });
  }

  try {
    const body = await request.json();
    if (!body || Object.keys(body).length === 0) {
      return Response.json(createErrorResponse('Provide at least one field to update', 'EMPTY_UPDATE'), { status: 400 });
    }

    const errors = validateProductInput(body, { partial: true });
    if (errors.length > 0) {
      return Response.json(createErrorResponse('Validation failed', 'VALIDATION_ERROR', errors), { status: 400 });
    }

    const products = await getProductCollection();
    const existing = await products.findOne({ _id: id, locale: 'en' });
    if (!existing) {
      return Response.json(createErrorResponse('Product not found', 'NOT_FOUND'), { status: 404 });
    }

    const payload = buildProductPayload({ ...existing, ...body }, admin.user, existing);
    const previousImageUrls = new Set(getProductImageUrls(existing));
    const nextImageUrls = new Set(getProductImageUrls(payload));
    const removedImageUrls = Array.from(previousImageUrls).filter((url) => !nextImageUrls.has(url));

    if (!payload.sku) {
      return Response.json(createErrorResponse('SKU is invalid', 'INVALID_SKU'), { status: 400 });
    }

    const isUnique = await ensureSkuUnique(products, payload.sku, id);
    if (!isUnique) {
      return Response.json(createErrorResponse('Another product already uses this SKU', 'SKU_CONFLICT'), { status: 409 });
    }

    await products.updateOne({ _id: id, locale: 'en' }, { $set: payload });
    const cleanupResults = await Promise.allSettled(removedImageUrls.map((url) => deleteLocalProductImage(url)));
    for (const result of cleanupResults) {
      if (result.status === 'rejected') {
        console.error('[ADMIN_PRODUCTS_PATCH_IMAGE_DELETE_ERROR]', result.reason);
      }
    }
    const updated = await products.findOne({ _id: id, locale: 'en' });

    return Response.json(createSuccessResponse(toProductDto(updated)), { status: 200 });
  } catch {
    return Response.json(createErrorResponse('Failed to update product', 'DB_ERROR'), { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  const id = await getId(params);
  if (!id) {
    return Response.json(createErrorResponse('Invalid product id', 'INVALID_PRODUCT_ID'), { status: 400 });
  }

  try {
    const products = await getProductCollection();
    const existing = await products.findOne({ _id: id, locale: 'en' });

    if (!existing) {
      return Response.json(createErrorResponse('Product not found', 'NOT_FOUND'), { status: 404 });
    }

    await products.deleteOne({ _id: id, locale: 'en' });
    const imageUrls = getProductImageUrls(existing);
    const deleteResults = await Promise.allSettled(imageUrls.map((url) => deleteLocalProductImage(url)));
    for (const result of deleteResults) {
      if (result.status === 'rejected') {
        console.error('[ADMIN_PRODUCTS_DELETE_IMAGE_ERROR]', result.reason);
      }
    }

    return Response.json(createSuccessResponse({ success: true, id: String(id) }), { status: 200 });
  } catch {
    return Response.json(createErrorResponse('Failed to delete product', 'DB_ERROR'), { status: 500 });
  }
}