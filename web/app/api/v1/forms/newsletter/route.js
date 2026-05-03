import { getDatabase } from '@/lib/mongo';
import { checkRateLimit, createRateLimitHeaders } from '@/lib/rate-limit';
import { sanitizeObject, getClientIp } from '@/lib/sanitize';
import {
  NewsletterSubmissionSchema,
  createSuccessResponse,
  createErrorResponse,
} from '@/lib/validation';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rateLimit = checkRateLimit(`forms:newsletter:${ip}`, 10, 60_000);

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
    const payload = NewsletterSubmissionSchema.parse(sanitizedBody);

    const db = await getDatabase();

    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existing = await db.collection('web.newsletter_subscriptions').findOne({
      email: payload.email,
      createdAt: { $gte: dayAgo },
    });

    if (existing) {
      return Response.json(
        createErrorResponse(
          'This email is already subscribed in the last 24 hours.',
          'DUPLICATE_SUBMISSION'
        ),
        { status: 409, headers: createRateLimitHeaders(rateLimit) }
      );
    }

    const result = await db.collection('web.newsletter_subscriptions').insertOne({
      ...payload,
      ip,
      userAgent: request.headers.get('user-agent') || null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return Response.json(
      createSuccessResponse({
        id: result.insertedId,
        message: 'Successfully subscribed to newsletter.',
      }),
      {
        status: 201,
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

    console.error('[API] /forms/newsletter error:', error);
    return Response.json(createErrorResponse('Failed to submit newsletter form', 'DB_ERROR'), {
      status: 500,
    });
  }
}
