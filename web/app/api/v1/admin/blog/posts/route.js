import { createErrorResponse, createSuccessResponse } from '@/lib/validation';
import {
  buildPostFilter,
  buildPostPayload,
  ensureSlugUnique,
  getBlogCollections,
  parseQueryParams,
  requireAdminUser,
  toPostDto,
  validatePostInput,
} from '../_lib';

export async function GET(request) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  try {
    const { posts, categories } = await getBlogCollections();
    const query = parseQueryParams(request);
    const filter = buildPostFilter(query);

    const [items, total, categoryItems] = await Promise.all([
      posts
        .find(filter)
        .sort({ updatedAt: -1, createdAt: -1 })
        .limit(query.limit)
        .skip(query.offset)
        .toArray(),
      posts.countDocuments(filter),
      categories.find({}).sort({ name: 1 }).toArray(),
    ]);

    return Response.json(
      createSuccessResponse(
        {
          items: items.map(toPostDto),
          categories: categoryItems.map((entry) => ({
            id: String(entry._id),
            name: entry.name,
            slug: entry.slug,
            description: entry.description || null,
          })),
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
    return Response.json(createErrorResponse('Failed to load admin blog posts', 'DB_ERROR'), { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  try {
    const body = await request.json();
    const errors = validatePostInput(body, { partial: false });
    if (errors.length > 0) {
      return Response.json(createErrorResponse('Validation failed', 'VALIDATION_ERROR', errors), { status: 400 });
    }

    const { posts } = await getBlogCollections();
    const payload = buildPostPayload(body, admin.user);

    if (!payload.slug) {
      return Response.json(createErrorResponse('Slug is invalid', 'INVALID_SLUG'), { status: 400 });
    }

    const isUnique = await ensureSlugUnique(posts, payload.slug);
    if (!isUnique) {
      return Response.json(createErrorResponse('Another post already uses this slug', 'SLUG_CONFLICT'), { status: 409 });
    }

    const result = await posts.insertOne(payload);
    const created = await posts.findOne({ _id: result.insertedId });

    return Response.json(createSuccessResponse(toPostDto(created)), { status: 201 });
  } catch {
    return Response.json(createErrorResponse('Failed to create blog post', 'DB_ERROR'), { status: 500 });
  }
}
