import { NextRequest, NextResponse } from 'next/server';

/**
 * Demo route to test Bearer token authentication
 * Usage: fetch('/api/internal/auth/verify', {
 *   headers: { Authorization: 'Bearer <token>' }
 * })
 * 
 * In production, this would validate the JWT against Core API's JWT secret.
 * For now, it just demonstrates the pattern.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');

  if (!authHeader) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Missing Authorization header',
      },
      { status: 401 }
    );
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/);
  if (!match) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Invalid Authorization header format',
      },
      { status: 401 }
    );
  }

  const token = match[1];

  // TODO: In production, validate token with Core API
  // For now, just echo back that we received it
  return NextResponse.json({
    ok: true,
    message: 'Authorization header received',
    tokenLength: token.length,
    // In production: return user data decoded from JWT
  });
}
