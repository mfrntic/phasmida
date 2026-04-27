import { NextResponse } from 'next/server';

export function middleware(request) {
  const internalApiKey = process.env.INTERNAL_API_KEY;

  if (!internalApiKey) {
    return NextResponse.json(
      {
        status: 'error',
        error: {
          code: 'INTERNAL_API_NOT_CONFIGURED',
          message: 'Internal API key is not configured.',
        },
      },
      { status: 503 }
    );
  }

  const providedKey = request.headers.get('x-internal-api-key');

  if (providedKey !== internalApiKey) {
    return NextResponse.json(
      {
        status: 'error',
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid internal API key.',
        },
      },
      { status: 401 }
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/internal/:path*'],
};
