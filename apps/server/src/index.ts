import { cleanupExpiredAuth, getSessionUser, handleAuthRoutes } from './auth.ts';
import { errorJson, isAllowedOrigin, json } from './http.ts';
import { handleApiKeyRoutes } from './routes/apiKeys.ts';
import { handleCurrencyRoutes } from './routes/currency.ts';
import { handleMcpRoutes } from './routes/mcp.ts';
import { handleSyncRoutes } from './routes/sync.ts';
import type { Env } from './types.ts';

function withSecurityHeaders(response: Response, isHttps: boolean): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isHttps) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const isHttps = url.protocol === 'https:';

    // Health check
    if (url.pathname === '/api/health' && request.method === 'GET') {
      return withSecurityHeaders(json({ ok: true }), isHttps);
    }

    // All API routes
    if (url.pathname.startsWith('/api/')) {
      try {
        // 1. Remote MCP endpoint (/api/mcp) — authenticated via Bearer API key (no cookies/CSRF)
        const mcpResponse = await handleMcpRoutes(request, url, env, ctx);
        if (mcpResponse) return withSecurityHeaders(mcpResponse, isHttps);

        // 2. Better Auth routes (/api/auth/*)
        const authResponse = await handleAuthRoutes(request, url, env);
        if (authResponse) return withSecurityHeaders(authResponse, isHttps);

        // 3. CSRF origin check for app mutation routes
        if (!isAllowedOrigin(request, env.BETTER_AUTH_URL)) {
          return withSecurityHeaders(errorJson('Origin not allowed', 403), isHttps);
        }

        // 4. Authenticated app routes
        const user = await getSessionUser(request, env);
        if (!user) {
          return withSecurityHeaders(errorJson('Unauthorized', 401, 'auth/unauthorized'), isHttps);
        }

        const apiKeyResponse = await handleApiKeyRoutes(request, url, env, user);
        if (apiKeyResponse) return withSecurityHeaders(apiKeyResponse, isHttps);

        const syncResponse = await handleSyncRoutes(request, url, env, user);
        if (syncResponse) return withSecurityHeaders(syncResponse, isHttps);

        const currencyResponse = await handleCurrencyRoutes(request, url, env);
        if (currencyResponse) return withSecurityHeaders(currencyResponse, isHttps);

        return withSecurityHeaders(errorJson('Not found', 404), isHttps);
      } catch (error) {
        console.error('Unhandled API error:', error);
        return withSecurityHeaders(errorJson('Internal server error', 500), isHttps);
      }
    }

    // Serve static frontend assets (Vite SPA) when deployed with Workers Assets
    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      return withSecurityHeaders(assetRes, isHttps);
    }

    return withSecurityHeaders(errorJson('Not found', 404), isHttps);
  },

  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(cleanupExpiredAuth(env.DB));
  },
};
