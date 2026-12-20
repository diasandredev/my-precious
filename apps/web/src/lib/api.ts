const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code: string | undefined;
    try {
      const data = (await res.json()) as { error?: string; code?: string };
      if (data.error) message = data.error;
      if (data.code) code = data.code;
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(message, res.status, code);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export type CollectionName =
  | 'accounts'
  | 'snapshots'
  | 'fixedItems'
  | 'transactions'
  | 'categories'
  | 'settings';

export type BatchAction =
  | { type: 'create'; collection: CollectionName | string; id?: string; data: Record<string, unknown> }
  | { type: 'update'; collection: CollectionName | string; id: string; data: Record<string, unknown> }
  | { type: 'delete'; collection: CollectionName | string; id: string };

export interface SyncPayload {
  accounts: any[];
  snapshots: any[];
  fixedItems: any[];
  transactions: any[];
  categories: any[];
  settings: Record<string, any>;
}

export interface ImportPayload {
  mode?: 'merge' | 'replace';
  accounts?: any[];
  snapshots?: any[];
  fixedItems?: any[];
  recurringTransactions?: any[];
  transactions?: any[];
  categories?: any[];
  settings?: Record<string, any>;
}

export interface ImportResult {
  ok: boolean;
  counts: {
    accounts: number;
    snapshots: number;
    fixedItems: number;
    transactions: number;
    categories: number;
    settings: number;
  };
}

export interface ApiKeyMetadata {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt: number | null;
  expiresAt: number | null;
  revokedAt: number | null;
  createdAt: number;
}

export interface CreateApiKeyResult {
  key: string;
  apiKey: ApiKeyMetadata;
}

export const api = {
  authProviders: () => request<{ google: boolean }>('/api/auth/providers'),

  sync: () => request<SyncPayload>('/api/sync'),

  syncBatch: (actions: BatchAction[]) =>
    request<{ ok: boolean; applied: number }>('/api/sync/batch', {
      method: 'POST',
      body: JSON.stringify({ actions }),
    }),

  importBackup: (payload: ImportPayload) =>
    request<ImportResult>('/api/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  exchangeRates: (date: string, currencies: string[]) => {
    const params = new URLSearchParams({
      date,
      currencies: currencies.join(','),
    });
    return request<{ rates: Record<string, number> }>(`/api/exchange-rates?${params.toString()}`);
  },

  listApiKeys: () => request<{ keys: ApiKeyMetadata[] }>('/api/api-keys'),

  createApiKey: (payload: { name: string; expiresInDays?: number | null }) =>
    request<CreateApiKeyResult>('/api/api-keys', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  revokeApiKey: (id: string) =>
    request<{ ok: boolean; id: string; revokedAt: number }>(
      `/api/api-keys/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
};
