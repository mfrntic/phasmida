/**
 * GET /api/v1/blog/posts/[slug]
 * Returns a single blog post by slug and locale
 * 
 * Query Parameters:
 * - locale: 'hr' | 'en' (default: 'en')
 */

import { getDatabase } from '@/lib/mongo';
import { createSuccessResponse, createErrorResponse } from '@/lib/validation';

export async function GET(request, { params }) {
  try {
    const { slug } = await params;
    const { searchParams } = new URL(request.url);
    const locale = searchParams.get('locale') || 'en';

    if (!slug) {
      return Response.json(
        createErrorResponse('Slug parameter is required', 'MISSING_PARAMETER'),
        { status: 400 }
      );
    }

    if (!['hr', 'en'].includes(locale)) {
      return Response.json(
        createErrorResponse('Invalid locale', 'INVALID_LOCALE'),
        { status: 400 }
      );
    }

    const db = await getDatabase();

    const post = await db.collection('web.blog_posts').findOne({
      slug,
      locale,
      published: true,
    });

    if (!post) {
      return Response.json(
        createErrorResponse('Blog post not found', 'NOT_FOUND'),
        { status: 404 }
      );
    }

    return Response.json(createSuccessResponse(post), { status: 200 });
  } catch (error) {
    console.error('[API] /blog/posts/[slug] error:', error);
    return Response.json(
      createErrorResponse('Internal server error', 'SERVER_ERROR'),
      { status: 500 }
    );
  }
}
