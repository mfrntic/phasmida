import { createErrorResponse, createSuccessResponse } from '@/lib/validation';
import { decodeImageDataUrl, requireAdminUser, storeProductImage } from '../_lib';

export async function POST(request) {
  const admin = await requireAdminUser(request);
  if (!admin.ok) return admin.response;

  try {
    const body = await request.json();
    const imageDataUrl = body?.image_data_url;

    if (!imageDataUrl) {
      return Response.json(createErrorResponse('image_data_url is required', 'VALIDATION_ERROR'), { status: 400 });
    }

    const decoded = await decodeImageDataUrl(imageDataUrl);
    if (!decoded.ok) {
      return Response.json(createErrorResponse(decoded.message, 'INVALID_IMAGE_DATA_URL'), { status: 400 });
    }

    const stored = await storeProductImage(decoded.buffer, decoded.mimeType);
    if (!stored.ok) {
      return Response.json(createErrorResponse(stored.message, 'UNSUPPORTED_IMAGE_TYPE'), { status: 400 });
    }

    return Response.json(
      createSuccessResponse({
        image_url: stored.imageUrl,
        image_name: stored.imageName,
        mime_type: stored.mimeType,
        size_bytes: stored.sizeBytes,
      }),
      { status: 201 }
    );
  } catch (error) {
    console.error('[Product Image Upload Error]', error);
    return Response.json(
      createErrorResponse(`Failed to upload image: ${error?.message || 'Unknown error'}`, 'IMAGE_UPLOAD_ERROR'),
      { status: 500 }
    );
  }
}