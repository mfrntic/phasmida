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

    const [items, total, categories, productLines, compatibleSkuDocs] = await Promise.all([
      products
        .find(filter)
        .sort({ updatedAt: -1, createdAt: -1 })
        .limit(query.limit)
        .skip(query.offset)
        .toArray(),
      products.countDocuments(filter),
      products.distinct('category', { locale: 'en' }),
      products.distinct('productLine', { locale: 'en' }),
      products
        .find(
          { locale: 'en', category: 'smart-components' },
          { projection: { _id: 0, sku: 1, name: 1 } }
        )
        .toArray(),
    ]);

    const categorySet = new Set(PRODUCT_CATEGORY_OPTIONS);
    const productLineSet = new Set(PRODUCT_LINE_OPTIONS);

    for (const entry of categories) {
      if (entry) categorySet.add(String(entry));
    }

    for (const entry of productLines) {
      if (entry) productLineSet.add(String(entry));
    }

    const compatibleSkuOptionMap = new Map();
    for (const doc of compatibleSkuDocs) {
      const optionSku = String(doc?.sku || '').trim().toUpperCase();
      if (!optionSku) continue;
      const optionName = String(doc?.name || '').trim();
      compatibleSkuOptionMap.set(optionSku, {
        sku: optionSku,
        name: optionName,
      });
    }

    const compatibleSkuOptions = Array.from(compatibleSkuOptionMap.values()).sort((a, b) => {
      const nameA = a.name || a.sku;
      const nameB = b.name || b.sku;
      const compareByName = nameA.localeCompare(nameB);
      if (compareByName !== 0) return compareByName;
      return a.sku.localeCompare(b.sku);
    });

    return Response.json(
      createSuccessResponse(
        {
          items: items.map(toProductDto),
          categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b)),
          productLines: Array.from(productLineSet).sort((a, b) => a.localeCompare(b)),
          compatibleSkuOptions,
          skus: compatibleSkuOptions.map((entry) => entry.sku),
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