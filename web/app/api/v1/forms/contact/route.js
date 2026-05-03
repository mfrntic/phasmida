import { getDatabase } from '@/lib/mongo';
import { sendContactSubmissionNotification } from '@/lib/mailer';
import { checkRateLimit, createRateLimitHeaders } from '@/lib/rate-limit';
import { sanitizeObject, getClientIp } from '@/lib/sanitize';
import {
  ContactSubmissionSchema,
  createSuccessResponse,
  createErrorResponse,
} from '@/lib/validation';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rateLimit = checkRateLimit(`forms:contact:${ip}`, 10, 60_000);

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
    const payload = ContactSubmissionSchema.parse(sanitizedBody);

    const db = await getDatabase();
    const now = new Date();
    const userAgent = request.headers.get('user-agent') || null;

    const result = await db.collection('web.contact_submissions').insertOne({
      ...payload,
      ip,
      userAgent,
      createdAt: now,
      updatedAt: now,
    });

    await sendContactSubmissionNotification({
      ...payload,
      ip,
      userAgent,
      createdAt: now,
    });

    return Response.json(
      createSuccessResponse({
        id: result.insertedId,
        message: 'Contact request received successfully.',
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

    if (error.name === 'EmailDeliveryError') {
      return Response.json(
        createErrorResponse('Contact form saved but email delivery failed.', 'EMAIL_DELIVERY_FAILED'),
        { status: 502 }
      );
    }

    if (error.message?.startsWith('Contact email is not configured')) {
      return Response.json(
        createErrorResponse('Contact email delivery is not configured on the server.', 'EMAIL_NOT_CONFIGURED'),
        { status: 500 }
      );
    }

    console.error('[API] /forms/contact error:', error);
    return Response.json(createErrorResponse('Failed to submit contact form', 'DB_ERROR'), {
      status: 500,
    });
  }
}
