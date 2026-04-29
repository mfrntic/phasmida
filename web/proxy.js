import { NextResponse } from 'next/server';
import { AUTH_SESSION_COOKIE_NAME } from './lib/auth-session-constants';

export function proxy(request) {
  const pathname = request.nextUrl.pathname;

  // Zaštita /admin i /portal ruta - zahtijeva autentifikaciju
  if (pathname.startsWith('/admin') || pathname.startsWith('/portal')) {
    const hasAuthSession = Boolean(request.cookies.get(AUTH_SESSION_COOKIE_NAME)?.value);

    if (!hasAuthSession) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Zaštita /api/internal ruta - zahtijeva API ključ
  if (pathname.startsWith('/api/internal')) {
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
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/portal/:path*', '/api/internal/:path*'],
};