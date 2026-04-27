export async function GET() {
  return Response.json(
    {
      status: 'ok',
      service: 'internal-api',
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
