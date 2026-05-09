import { createErrorResponse, createSuccessResponse } from '@/lib/validation';
import {
  PRODUCT_CATEGORY_OPTIONS,
  PRODUCT_LINE_OPTIONS,
  buildProductFilter,
  buildProductPayload,
  ensureSkuUnique,
  getProductCollection,
  parseQueryParams,
  requireAdminUser,
  toProductDto,
  validateProductInput,
} from './_lib';

export async function GET(request) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  try {
    const products = await getProductCollection();
    const query = parseQueryParams(request);
    const filter = buildProductFilter(query);

    const [items, total, categories, productLines] = await Promise.all([
      products
        .find(filter)
        .sort({ updatedAt: -1, createdAt: -1 })
        .limit(query.limit)
        .skip(query.offset)
        .toArray(),
      products.countDocuments(filter),
      products.distinct('category', { locale: 'en' }),
      products.distinct('productLine', { locale: 'en' }),
    ]);

    const categorySet = new Set(PRODUCT_CATEGORY_OPTIONS);
    const productLineSet = new Set(PRODUCT_LINE_OPTIONS);

    for (const entry of categories) {
      if (entry) categorySet.add(String(entry));
    }

    for (const entry of productLines) {
      if (entry) productLineSet.add(String(entry));
    }

    return Response.json(
      createSuccessResponse(
        {
          items: items.map(toProductDto),
          categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b)),
          productLines: Array.from(productLineSet).sort((a, b) => a.localeCompare(b)),
        },
        {
          total,
          limit: query.limit,
          offset: query.offset,
        }
      ),
      { status: 200 }
    );
  } catch {
    return Response.json(createErrorResponse('Failed to load admin products', 'DB_ERROR'), { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  try {
    const body = await request.json();
    const errors = validateProductInput(body, { partial: false });
    if (errors.length > 0) {
      return Response.json(createErrorResponse('Validation failed', 'VALIDATION_ERROR', errors), { status: 400 });
    }

    const products = await getProductCollection();
    const payload = buildProductPayload(body, admin.user);

    if (!payload.sku) {
      return Response.json(createErrorResponse('SKU is invalid', 'INVALID_SKU'), { status: 400 });
    }

    const isUnique = await ensureSkuUnique(products, payload.sku);
    if (!isUnique) {
      return Response.json(createErrorResponse('Another product already uses this SKU', 'SKU_CONFLICT'), { status: 409 });
    }

    const result = await products.insertOne(payload);
    const created = await products.findOne({ _id: result.insertedId });

    return Response.json(createSuccessResponse(toProductDto(created)), { status: 201 });
  } catch {
    return Response.json(createErrorResponse('Failed to create product', 'DB_ERROR'), { status: 500 });
  }
}