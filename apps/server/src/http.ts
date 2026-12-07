const MAX_JSON_BODY_BYTES = 5 * 1024 * 1024; // 5 MB (supports full backup imports)

export function json(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export function errorJson(message: string, status = 400, code?: string): Response {
  return json(code ? { error: message, code } : { error: message }, status);
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (contentLength > MAX_JSON_BODY_BYTES) {
    return null;
  }
  try {
    const text = await request.text();
    if (text.length > MAX_JSON_BODY_BYTES) return null;
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/**
 * CSRF protection for cookie-authenticated mutating API requests.
 */
export function isAllowedOrigin(request: Request, siteUrl?: string): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  const requestOrigin = new URL(request.url).origin;
  const allowedOrigins = new Set<string>([requestOrigin]);
  if (siteUrl) {
    try {
      allowedOrigins.add(new URL(siteUrl).origin);
    } catch {
      // ignore invalid URL
    }
  }

  const origin = request.headers.get('Origin');
  if (origin) {
    return allowedOrigins.has(origin);
  }

  const referer = request.headers.get('Referer');
  if (referer) {
    try {
      return allowedOrigins.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  if (
    secFetchSite &&
    secFetchSite !== 'same-origin' &&
    secFetchSite !== 'same-site' &&
    secFetchSite !== 'none'
  ) {
    return false;
  }

  return true;
}
