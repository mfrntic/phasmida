import { NextResponse } from 'next/server';
import { AUTH_SESSION_COOKIE_NAME } from './lib/auth-session-constants';

export function middleware(request) {
  const pathname = request.nextUrl.pathname;

  // Zaštita /admin ruta
  if (pathname.startsWith('/admin')) {
    const hasAuthSession = Boolean(request.cookies.get(AUTH_SESSION_COOKIE_NAME)?.value);

    if (!hasAuthSession) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*'],
};
