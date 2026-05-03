/**
 * GET /api/v1/products/[id]
 * Returns a single product by MongoDB ObjectId
 * 
 * Query Parameters:
 * - locale: 'hr' | 'en' (default: 'en')
 */

import { getDatabase } from '@/lib/mongo';
import { createSuccessResponse, createErrorResponse } from '@/lib/validation';
import { ObjectId } from 'mongodb';

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const locale = searchParams.get('locale') || 'en';

    if (!id) {
      return Response.json(
        createErrorResponse('Product ID parameter is required', 'MISSING_PARAMETER'),
        { status: 400 }
      );
    }

    if (!['hr', 'en'].includes(locale)) {
      return Response.json(
        createErrorResponse('Invalid locale', 'INVALID_LOCALE'),
        { status: 400 }
      );
    }

    // Validate ObjectId format
    let objectId;
    try {
      objectId = new ObjectId(id);
    } catch (err) {
      return Response.json(
        createErrorResponse('Invalid product ID format', 'INVALID_ID'),
        { status: 400 }
      );
    }

    const db = await getDatabase();

    const product = await db.collection('web.products').findOne({
      _id: objectId,
      locale,
      available: true,
    });

    if (!product) {
      return Response.json(
        createErrorResponse('Product not found', 'NOT_FOUND'),
        { status: 404 }
      );
    }

    return Response.json(createSuccessResponse(product), { status: 200 });
  } catch (error) {
    console.error('[API] /products/[id] error:', error);
    return Response.json(
      createErrorResponse('Internal server error', 'SERVER_ERROR'),
      { status: 500 }
    );
  }
}
