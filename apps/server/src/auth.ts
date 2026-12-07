import { betterAuth } from 'better-auth';
import { D1Dialect } from 'kysely-d1';
import { json } from './http.ts';
import type { Env, SessionUser } from './types.ts';

const PBKDF2_ITERATIONS = 100_000;

const toHex = (bytes: ArrayBuffer | Uint8Array): string =>
  [...(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

const fromHex = (hex: string): Uint8Array =>
  new Uint8Array((hex.match(/../g) ?? []).map((b) => parseInt(b, 16)));

async function pbkdf2Hash(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return new Uint8Array(bits);
}

/**
 * Native Web Crypto PBKDF2 password hashing (<1ms CPU on Cloudflare Workers Free Tier).
 * Avoids JS scrypt exceeding the 10ms Free Tier CPU limit.
 */
async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await pbkdf2Hash(password, salt);
  return `pbkdf2:${toHex(salt)}:${toHex(derived)}`;
}

async function verifyPassword({ hash, password }: { hash: string; password: string }): Promise<boolean> {
  const parts = hash.split(':');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  const [, saltHex, expectedHex] = parts;
  if (saltHex.length !== 32 || expectedHex.length !== 64) return false;
  const computed = await pbkdf2Hash(password, fromHex(saltHex));
  const expected = fromHex(expectedHex);
  return crypto.subtle.timingSafeEqual(computed, expected);
}

export function isGoogleConfigured(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function createAuth(env: Env, request: Request) {
  const reqUrl = new URL(request.url);
  const requestOrigin = reqUrl.origin;
  const isHttps = reqUrl.protocol === 'https:';
  const configuredUrl = env.BETTER_AUTH_URL?.replace(/\/+$/, '');
  const isPreviewHost = isHttps && reqUrl.hostname.includes('-my-precious.');
  const baseURL = isPreviewHost ? requestOrigin : (configuredUrl || requestOrigin);
  const trustedOrigins = Array.from(new Set([requestOrigin, baseURL, ...(configuredUrl ? [configuredUrl] : [])]));

  if (isHttps && (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32)) {
    throw new Error('BETTER_AUTH_SECRET must be configured with at least 32 characters in production');
  }

  return betterAuth({
    database: {
      dialect: new D1Dialect({ database: env.DB }),
      type: 'sqlite',
    },
    secret: env.BETTER_AUTH_SECRET || 'dev-only-insecure-secret-change-in-production',
    baseURL,
    trustedOrigins,
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      password: {
        hash: hashPassword,
        verify: verifyPassword,
      },
    },
    ...(isGoogleConfigured(env)
      ? {
          socialProviders: {
            google: {
              clientId: env.GOOGLE_CLIENT_ID!,
              clientSecret: env.GOOGLE_CLIENT_SECRET!,
            },
          },
        }
      : {}),
    advanced: {
      useSecureCookies: isHttps,
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip'],
      },
    },
  });
}

export async function getSessionUser(request: Request, env: Env): Promise<SessionUser | null> {
  const auth = createAuth(env, request);
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return null;

  return {
    uid: session.user.id,
    email: session.user.email,
    displayName: session.user.name ?? null,
    photoURL: session.user.image ?? null,
  };
}

export async function handleAuthRoutes(
  request: Request,
  url: URL,
  env: Env,
): Promise<Response | null> {
  if (url.pathname === '/api/auth/providers' && request.method.toUpperCase() === 'GET') {
    return json({
      google: isGoogleConfigured(env),
    });
  }

  if (url.pathname.startsWith('/api/auth/')) {
    const auth = createAuth(env, request);
    return auth.handler(request);
  }

  return null;
}

export async function cleanupExpiredAuth(db: D1Database): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.batch([
    db.prepare('DELETE FROM session WHERE expiresAt <= ?').bind(nowIso),
    db.prepare('DELETE FROM verification WHERE expiresAt <= ?').bind(nowIso),
  ]);
}
