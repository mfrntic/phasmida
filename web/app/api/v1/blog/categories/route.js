/**
 * GET /api/v1/blog/categories
 * Returns all blog post categories
 */

import { getDatabase } from '@/lib/mongo';
import { createSuccessResponse, createErrorResponse } from '@/lib/validation';

export async function GET(request) {
  try {
    const db = await getDatabase();
    const categories = await db
      .collection('web.blog_categories')
      .find({})
      .toArray();

    return Response.json(
      createSuccessResponse(categories, {
        total: categories.length,
      }),
      { status: 200 }
    );
  } catch (error) {
    console.error('[API] /blog/categories error:', error.message);
    return Response.json(
      createErrorResponse('Failed to fetch categories', 'DB_ERROR'),
      { status: 500 }
    );
  }
}
