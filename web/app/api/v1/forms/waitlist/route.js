import { getDatabase } from '@/lib/mongo';
import { checkRateLimit, createRateLimitHeaders } from '@/lib/rate-limit';
import { sanitizeObject, getClientIp } from '@/lib/sanitize';
import {
  WaitlistSubmissionSchema,
  createSuccessResponse,
  createErrorResponse,
} from '@/lib/validation';
import { getInterestType, normalizeInterestKey } from '@/lib/waitlist';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rateLimit = checkRateLimit(`forms:waitlist:${ip}`, 10, 60_000);

    if (!rateLimit.allowed) {
      return Response.json(
        createErrorResponse('Too many requests. Please try again later.', 'RATE_LIMITED'),
        {
          status: 429,
          headers: createRateLimitHeaders(rateLimit),
        }
      );
    }

    const body = await request.json();
    const sanitizedBody = sanitizeObject(body);
    const payload = WaitlistSubmissionSchema.parse(sanitizedBody);

    const db = await getDatabase();
    const collection = db.collection('web.waitlist_entries');

    const normalizedEmail = payload.email.trim().toLowerCase();
    const normalizedInterestKey = normalizeInterestKey(payload.interestKey);
    const now = new Date();
    const baseRecord = {
      email: normalizedEmail,
      fullName: payload.fullName.trim(),
      country: payload.country.trim(),
      locale: payload.locale,
      consent: payload.consent,
      interestKey: normalizedInterestKey,
      interestLabel: payload.interestLabel.trim(),
      interestType: getInterestType(normalizedInterestKey),
      source: payload.source || 'waitlist-page',
      productRef: payload.productRef || null,
      tier: payload.tier,
      pledgeAmount: typeof payload.pledgeAmount === 'number' ? payload.pledgeAmount : null,
      ip,
      userAgent: request.headers.get('user-agent') || null,
      updatedAt: now,
    };

    const upsertResult = await collection.updateOne(
      {
        email: normalizedEmail,
        interestKey: normalizedInterestKey,
      },
      {
        $set: baseRecord,
        $setOnInsert: {
          createdAt: now,
          joinedAt: now,
        },
      },
      { upsert: true }
    );

    const entry = await collection.findOne({
      email: normalizedEmail,
      interestKey: normalizedInterestKey,
    });

    if (!entry) {
      throw new Error('Waitlist entry not found after upsert');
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

    const created = Boolean(upsertResult.upsertedId);

    return Response.json(
      createSuccessResponse({
        id: entry._id,
        queuePosition,
        interestKey: normalizedInterestKey,
        tier: entry.tier,
        pledgeAmount: entry.pledgeAmount,
        message: created
          ? 'Successfully joined the waitlist.'
          : 'You are already on this waitlist.',
      }),
      {
        status: created ? 201 : 200,
        headers: createRateLimitHeaders(rateLimit),
      }
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json(createErrorResponse('Invalid JSON body', 'INVALID_JSON'), { status: 400 });
    }

    if (error.name === 'ZodError') {
      return Response.json(
        createErrorResponse('Invalid form data', 'VALIDATION_ERROR', error.issues),
        { status: 400 }
      );
    }

    console.error('[API] /forms/waitlist error:', error);
    return Response.json(createErrorResponse('Failed to submit waitlist form', 'DB_ERROR'), {
      status: 500,
    });
  }
}
