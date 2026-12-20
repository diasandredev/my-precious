import { errorJson, json, readJson } from '../http.ts';
import type { Env, SessionUser } from '../types.ts';

const API_KEY_PREFIX = 'mp_live_';
const MAX_KEY_NAME_LENGTH = 80;
const DAY_MS = 24 * 60 * 60 * 1000;
const ALLOWED_EXPIRY_DAYS = new Set([30, 90, 180, 365]);

export interface ApiKeyRow {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  scopes: string;
  last_used_at: number | null;
  expires_at: number | null;
  revoked_at: number | null;
  created_at: number;
}

export interface ApiKeyAuth {
  keyId: string;
  userId: string;
  scopes: string[];
}

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return [...(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  return new Uint8Array((hex.match(/../g) ?? []).map((b) => parseInt(b, 16)));
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function hashApiKey(rawKey: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawKey));
  return toHex(digest);
}

async function generateApiKey(): Promise<{ rawKey: string; prefix: string; hash: string }> {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  const rawKey = `${API_KEY_PREFIX}${toBase64Url(randomBytes)}`;
  const prefix = `${rawKey.slice(0, 14)}...`;
  const hash = await hashApiKey(rawKey);
  return { rawKey, prefix, hash };
}

function serializeKey(row: ApiKeyRow) {
  return {
    id: row.id,
    name: row.name,
    keyPrefix: row.key_prefix,
    scopes: row.scopes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    lastUsedAt: row.last_used_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  };
}

export async function authenticateApiKey(
  request: Request,
  env: Env,
  ctx?: ExecutionContext,
): Promise<ApiKeyAuth | null> {
  const authHeader = request.headers.get('Authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const rawKey = match?.[1]?.trim() ?? '';

  if (!rawKey.startsWith(API_KEY_PREFIX) || rawKey.length < API_KEY_PREFIX.length + 16) {
    return null;
  }

  const keyHash = await hashApiKey(rawKey);
  const row = await env.DB.prepare(
    `SELECT id, user_id, key_hash, scopes, expires_at, revoked_at
     FROM api_keys
     WHERE key_hash = ?
     LIMIT 1`,
  )
    .bind(keyHash)
    .first<{
      id: string;
      user_id: string;
      key_hash: string;
      scopes: string;
      expires_at: number | null;
      revoked_at: number | null;
    }>();

  if (!row) return null;

  // Constant-time verification against stored SHA-256 hex digest
  const expected = fromHex(row.key_hash);
  const actual = fromHex(keyHash);
  if (expected.length !== actual.length || !crypto.subtle.timingSafeEqual(actual, expected)) {
    return null;
  }

  const now = Date.now();
  if (row.revoked_at !== null) return null;
  if (row.expires_at !== null && row.expires_at <= now) return null;

  const touch = env.DB.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?')
    .bind(now, row.id)
    .run()
    .catch((err) => console.error('Failed to update api_keys.last_used_at:', err));

  if (ctx) {
    ctx.waitUntil(touch);
  } else {
    await touch;
  }

  return {
    keyId: row.id,
    userId: row.user_id,
    scopes: row.scopes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

export async function handleApiKeyRoutes(
  request: Request,
  url: URL,
  env: Env,
  user: SessionUser,
): Promise<Response | null> {
  const { pathname } = url;
  const method = request.method.toUpperCase();

  // GET /api/api-keys — list user's API keys (metadata only)
  if (pathname === '/api/api-keys' && method === 'GET') {
    const res = await env.DB.prepare(
      `SELECT id, user_id, name, key_prefix, scopes, last_used_at, expires_at, revoked_at, created_at
       FROM api_keys
       WHERE user_id = ?
       ORDER BY created_at DESC`,
    )
      .bind(user.uid)
      .all<ApiKeyRow>();

    return json({ keys: (res.results ?? []).map(serializeKey) });
  }

  // POST /api/api-keys — create a new read-only API key (secret returned once)
  if (pathname === '/api/api-keys' && method === 'POST') {
    const body = await readJson<{ name?: string; expiresInDays?: number | null }>(request);
    if (!body) {
      return errorJson('Invalid JSON payload', 400);
    }

    const name = String(body.name ?? '').trim();
    if (!name) {
      return errorJson('API key name is required', 400);
    }
    if (name.length > MAX_KEY_NAME_LENGTH) {
      return errorJson(`API key name must be at most ${MAX_KEY_NAME_LENGTH} characters`, 400);
    }

    let expiresAt: number | null = null;
    if (body.expiresInDays !== null && body.expiresInDays !== undefined) {
      const days = Number(body.expiresInDays);
      if (!ALLOWED_EXPIRY_DAYS.has(days)) {
        return errorJson('Invalid expiresInDays value (allowed: 30, 90, 180, 365, or null)', 400);
      }
      expiresAt = Date.now() + days * DAY_MS;
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    const { rawKey, prefix, hash } = await generateApiKey();
    const scopes = 'read';

    await env.DB.prepare(
      `INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash, scopes, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, user.uid, name, prefix, hash, scopes, expiresAt, now)
      .run();

    return json(
      {
        key: rawKey,
        apiKey: {
          id,
          name,
          keyPrefix: prefix,
          scopes: ['read'],
          lastUsedAt: null,
          expiresAt,
          revokedAt: null,
          createdAt: now,
        },
      },
      201,
    );
  }

  // DELETE /api/api-keys/:id — revoke an API key
  const deleteMatch = pathname.match(/^\/api\/api-keys\/([^/]+)$/);
  if (deleteMatch && method === 'DELETE') {
    const keyId = decodeURIComponent(deleteMatch[1]);
    const now = Date.now();
    const result = await env.DB.prepare(
      `UPDATE api_keys
       SET revoked_at = COALESCE(revoked_at, ?)
       WHERE id = ? AND user_id = ?`,
    )
      .bind(now, keyId, user.uid)
      .run();

    if (!result.meta.changes) {
      return errorJson('API key not found', 404);
    }

    return json({ ok: true, id: keyId, revokedAt: now });
  }

  return null;
}
