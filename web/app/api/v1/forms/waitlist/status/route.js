import { getDatabase } from '@/lib/mongo';
import {
  WaitlistStatusQuerySchema,
  createSuccessResponse,
  createErrorResponse,
} from '@/lib/validation';
import { normalizeInterestKey } from '@/lib/waitlist';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = WaitlistStatusQuerySchema.parse({
      email: searchParams.get('email') || '',
      interestKey: searchParams.get('interestKey') || '',
    });

    const normalizedEmail = query.email.trim().toLowerCase();
    const normalizedInterestKey = normalizeInterestKey(query.interestKey);

    const db = await getDatabase();
    const collection = db.collection('web.waitlist_entries');

    const entry = await collection.findOne({
      email: normalizedEmail,
      interestKey: normalizedInterestKey,
    });

    if (!entry) {
      return Response.json(
        createErrorResponse('No waitlist entry found for this email and interest.', 'NOT_FOUND'),
        { status: 404 }
      );
    }

    const queuePosition = await collection.countDocuments({
      interestKey: normalizedInterestKey,
      $or: [
        { joinedAt: { $lt: entry.joinedAt } },
        {
          joinedAt: entry.joinedAt,
          _id: { $lte: entry._id },
        },
      ],
    });

    return Response.json(
      createSuccessResponse({
        email: entry.email,
        interestKey: entry.interestKey,
        interestLabel: entry.interestLabel,
        queuePosition,
      })
    );
  } catch (error) {
    if (error.name === 'ZodError') {
      return Response.json(
        createErrorResponse('Invalid query parameters', 'VALIDATION_ERROR', error.issues),
        { status: 400 }
      );
    }

    console.error('[API] /forms/waitlist/status error:', error);
    return Response.json(createErrorResponse('Failed to read waitlist status', 'DB_ERROR'), {
      status: 500,
    });
  }
}
