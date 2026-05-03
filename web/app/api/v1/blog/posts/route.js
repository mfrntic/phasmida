/**
 * GET /api/v1/blog/posts
 * Returns paginated blog posts with optional filters
 * 
 * Query Parameters:
 * - locale: 'hr' | 'en' (default: 'en')
 * - category: string (optional, filter by category slug)
 * - limit: number (default: 10, max: 100)
 * - skip: number (default: 0, for pagination)
 * - search: string (optional, search in title/excerpt)
 */

import { getDatabase } from '@/lib/mongo';
import { BlogPostFiltersSchema, createSuccessResponse, createErrorResponse } from '@/lib/validation';

export async function GET(request) {
  try {
    // Parse and validate query parameters
    const { searchParams } = new URL(request.url);
    const params = {
      locale: searchParams.get('locale') || 'en',
      category: searchParams.get('category') || undefined,
      limit: parseInt(searchParams.get('limit') || '10'),
      skip: parseInt(searchParams.get('skip') || '0'),
      search: searchParams.get('search') || undefined,
    };

    // Validate parameters
    const validatedParams = BlogPostFiltersSchema.parse(params);

    // Cap limit to 100
    const limit = Math.min(validatedParams.limit, 100);
    const skip = Math.max(validatedParams.skip, 0);

    const db = await getDatabase();

    // Build query filter
    const filter = {
      locale: validatedParams.locale,
      published: true,
    };

    if (validatedParams.category) {
      filter.category = validatedParams.category;
    }

    if (validatedParams.search) {
      filter.$text = { $search: validatedParams.search };
    }

    // Execute query
    const [posts, total] = await Promise.all([
      db
        .collection('web.blog_posts')
        .find(filter)
        .sort({ publishedAt: -1 })
        .limit(limit)
        .skip(skip)
        .toArray(),
      db.collection('web.blog_posts').countDocuments(filter),
    ]);

    return Response.json(
      createSuccessResponse(posts, {
        total,
        limit,
        skip,
        hasMore: skip + limit < total,
      }),
      { status: 200 }
    );
  } catch (error) {
    console.error('[API] /blog/posts error:', error.message);

    // Handle validation errors
    if (error.name === 'ZodError') {
      return Response.json(
        createErrorResponse('Invalid query parameters', 'VALIDATION_ERROR', error.errors),
        { status: 400 }
      );
    }

    return Response.json(
      createErrorResponse('Failed to fetch posts', 'DB_ERROR'),
      { status: 500 }
    );
  }
}
