/**
 * Health Check Endpoint
 * GET /api/v1/health
 * 
 * Returns application and MongoDB health status
 */

import { healthCheck } from '@/lib/mongo';

export async function GET(request) {
  try {
    const mongoHealthy = await healthCheck();

    return Response.json(
      {
        status: mongoHealthy ? 'healthy' : 'degraded',
        timestamp: new Date().toISOString(),
        services: {
          mongodb: mongoHealthy ? 'ok' : 'error',
        },
      },
      {
        status: mongoHealthy ? 200 : 503,
      }
    );
  } catch (error) {
    console.error('[Health] Check failed:', error.message);
    return Response.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: error.message,
      },
      { status: 503 }
    );
  }
}
