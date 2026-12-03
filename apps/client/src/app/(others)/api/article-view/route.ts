import { getApiRootUrl } from '@/lib/utils/url';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const requestUrl = new URL(request.url);
  const host =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    requestUrl.host;
  const protocol = (
    request.headers.get('x-forwarded-proto') ||
    requestUrl.protocol.replace(':', '')
  )
    .split(',')[0]
    .trim();
  if (
    !/^[a-zA-Z0-9.-]+(?::[0-9]+)?$/.test(host) ||
    !['https', 'http'].includes(protocol)
  )
    return new Response(null, { status: 400 });
  const origin = new URL(`${protocol}://${host}`);
  if (request.headers.get('origin') !== origin.origin)
    return new Response(null, { status: 403 });
  if (
    /bot|crawler|spider|headless|preview/i.test(
      request.headers.get('user-agent') || ''
    )
  )
    return new Response(null, { status: 204 });
  let body: { postId?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  if (typeof body.postId !== 'string' || !/^[\w-]{1,100}$/.test(body.postId))
    return new Response(null, { status: 400 });
  const secret = process.env.LETTERPAD_SSO_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  try {
    const response = await fetch(
      new URL('/api/article-view', getApiRootUrl()),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify({
          postId: body.postId,
          host: origin.hostname,
        }),
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      }
    );
    return new Response(null, { status: response.status });
  } catch {
    return new Response(null, { status: 503 });
  }
}
