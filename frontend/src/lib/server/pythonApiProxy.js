import { NextResponse } from 'next/server';

/** Where the FastAPI backend listens. Override with PYTHON_API_URL in .env.local. */
export const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://127.0.0.1:8000';

const FORWARD_REQUEST_HEADERS = ['cookie', 'authorization', 'user-agent', 'content-type'];
const FORWARD_RESPONSE_HEADERS = ['content-type', 'cache-control', 'content-disposition', 'x-content-type-options'];

/**
 * Forward a Next.js route-handler request to the Python API and stream the answer back
 * (JSON or binary such as profile photos and evidence files), including Set-Cookie for login/logout.
 */
export async function proxyToPython(request, targetPath) {
  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) headers.set('x-forwarded-for', forwardedFor);

  const search = new URL(request.url).search;
  const init = { method: request.method, headers, cache: 'no-store' };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    // Raw bytes, so file uploads (evidence attachments) arrive unchanged.
    init.body = await request.arrayBuffer();
  }

  let upstream;
  try {
    upstream = await fetch(`${PYTHON_API_URL}${targetPath}${search}`, init);
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'Backend Python (FastAPI :8000) belum aktif. Jalankan "npm run dev" agar web, API, dan MySQL menyala bersamaan.',
      },
      { status: 503 }
    );
  }

  const responseHeaders = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  const setCookies =
    typeof upstream.headers.getSetCookie === 'function'
      ? upstream.headers.getSetCookie()
      : [upstream.headers.get('set-cookie')].filter(Boolean);
  for (const cookie of setCookies) responseHeaders.append('set-cookie', cookie);

  return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers: responseHeaders });
}
