/**
 * GET /api/v1/products
 * Returns paginated products with optional filters
 * 
 * Query Parameters:
 * - locale: 'hr' | 'en' (default: 'en')
 * - category: string (optional, filter by category)
 * - limit: number (default: 20, max: 100)
 * - skip: number (default: 0, for pagination)
 */

import { getDatabase } from '@/lib/mongo';
import { ProductFiltersSchema, createSuccessResponse, createErrorResponse } from '@/lib/validation';

export async function GET(request) {
  try {
    // Parse and validate query parameters
    const { searchParams } = new URL(request.url);
    const params = {
      locale: searchParams.get('locale') || 'en',
      category: searchParams.get('category') || undefined,
      limit: parseInt(searchParams.get('limit') || '20'),
      skip: parseInt(searchParams.get('skip') || '0'),
    };

    // Validate parameters
    const validatedParams = ProductFiltersSchema.parse(params);

    // Cap limit to 100
    const limit = Math.min(validatedParams.limit, 100);
    const skip = Math.max(validatedParams.skip, 0);

    const db = await getDatabase();

    // Build query filter
    const filter = {
      locale: validatedParams.locale,
      available: true,
    };

    if (validatedParams.category) {
      filter.category = validatedParams.category;
    }

    // Execute query
    const [products, total] = await Promise.all([
      db
        .collection('web.products')
        .find(filter)
        .limit(limit)
        .skip(skip)
        .toArray(),
      db.collection('web.products').countDocuments(filter),
    ]);

    return Response.json(
      createSuccessResponse(products, {
        total,
        limit,
        skip,
        hasMore: skip + limit < total,
      }),
      { status: 200 }
    );
  } catch (error) {
    console.error('[API] /products error:', error.message);

    // Handle validation errors
    if (error.name === 'ZodError') {
      return Response.json(
        createErrorResponse('Invalid query parameters', 'VALIDATION_ERROR', error.errors),
        { status: 400 }
      );
    }

    return Response.json(
      createErrorResponse('Failed to fetch products', 'DB_ERROR'),
      { status: 500 }
    );
  }
}
