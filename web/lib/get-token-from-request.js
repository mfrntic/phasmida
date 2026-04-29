import { cookies } from 'next/headers';

/**
 * Extract JWT token from request in server components.
 * The token is passed as the Authorization header by the client.
 * 
 * Note: In this implementation, the client stores token in sessionStorage
 * and passes it as Authorization header in requests, so we need to 
 * extract it from cookies or from middleware that forwarded it.
 * 
 * For now, this returns null as the token is client-side only.
 * Future: If we implement server-to-server token forwarding, 
 * we can extract it from request headers or a special cookie.
 * 
 * @returns {Promise<string|null>} JWT token or null if not found
 */
export async function getTokenFromRequest() {
  // Currently token is stored in client-side sessionStorage
  // Future implementation when we add token forwarding:
  // 
  // const cookieStore = await cookies();
  // const token = cookieStore.get('phasmida.auth.token')?.value;
  // return token || null;

  return null;
}

/**
 * Alternative: Extract token from Authorization header in middleware/routes
 * Use this if you pass token in headers from client
 * 
 * @param {Request} request NextJS request object
 * @returns {string|null} JWT token from Authorization header or null
 */
export function getTokenFromAuthHeader(request) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader) return null;

  const match = authHeader.match(/^Bearer\s+(.+)$/);
  if (!match) return null;

  return match[1];
}
