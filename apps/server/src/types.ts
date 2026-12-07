export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  CURRENCY_API_URL?: string;
  CURRENCY_API_TOKEN?: string;
}

export interface SessionUser {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
}

export type CollectionName =
  | 'accounts'
  | 'snapshots'
  | 'fixedItems'
  | 'transactions'
  | 'categories'
  | 'settings';

export type BatchAction =
  | { type: 'create'; collection: CollectionName; id?: string; data: Record<string, unknown> }
  | { type: 'update'; collection: CollectionName; id: string; data: Record<string, unknown> }
  | { type: 'delete'; collection: CollectionName; id: string };
