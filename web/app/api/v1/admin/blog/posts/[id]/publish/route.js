import { createErrorResponse, createSuccessResponse } from '@/lib/validation';
import { getBlogCollections, parseObjectId, requireAdminUser, toPostDto } from '../../../_lib';

export async function POST(request, { params }) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  const resolvedParams = await params;
  const id = parseObjectId(resolvedParams?.id);
  if (!id) {
    return Response.json(createErrorResponse('Invalid blog post id', 'INVALID_BLOG_POST_ID'), { status: 400 });
  }

  try {
    const { posts } = await getBlogCollections();
    const updatedAt = new Date();
    await posts.updateOne(
      { _id: id, locale: 'en' },
      {
        $set: {
          published: true,
          publishedAt: updatedAt,
          updatedAt,
          updatedBy: admin.user.id,
          publishedBy: admin.user.id,
        },
      }
    );

    const post = await posts.findOne({ _id: id, locale: 'en' });
    if (!post) {
      return Response.json(createErrorResponse('Blog post not found', 'NOT_FOUND'), { status: 404 });
    }

    return Response.json(createSuccessResponse(toPostDto(post)), { status: 200 });
  } catch {
    return Response.json(createErrorResponse('Failed to publish blog post', 'DB_ERROR'), { status: 500 });
  }
}
