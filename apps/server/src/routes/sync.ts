import { errorJson, json, readJson } from '../http.ts';
import type { BatchAction, CollectionName, Env, SessionUser } from '../types.ts';

const VALID_COLLECTIONS = new Set<CollectionName>([
  'accounts',
  'snapshots',
  'fixedItems',
  'transactions',
  'categories',
  'settings',
]);

const COLLECTION_TABLE: Record<Exclude<CollectionName, 'settings'>, string> = {
  accounts: 'accounts',
  snapshots: 'snapshots',
  fixedItems: 'fixed_items',
  transactions: 'transactions',
  categories: 'categories',
};

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeCollection(raw: string): CollectionName | null {
  const parts = String(raw ?? '').split('/').filter(Boolean);
  const last = parts[parts.length - 1] as CollectionName | undefined;
  if (last && VALID_COLLECTIONS.has(last)) return last;
  return null;
}

function extractExtra(data: Record<string, unknown>, knownKeys: Set<string>): string | null {
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (!knownKeys.has(k) && v !== undefined) {
      extra[k] = v;
    }
  }
  return Object.keys(extra).length > 0 ? JSON.stringify(extra) : null;
}

const ACCOUNT_KEYS = new Set(['id', 'name', 'type', 'currency', 'createdAt']);
const SNAPSHOT_KEYS = new Set(['id', 'date', 'balances', 'rates']);
const FIXED_ITEM_KEYS = new Set([
  'id',
  'title',
  'amount',
  'type',
  'categoryId',
  'status',
  'isRecurring',
  'frequency',
  'startDate',
  'endDate',
  'isVariable',
  'skippedDates',
]);
const TRANSACTION_KEYS = new Set([
  'id',
  'title',
  'amount',
  'type',
  'date',
  'categoryId',
  'status',
  'recurringTransactionId',
  'fixedItemId',
  'cardName',
  'cardLastDigits',
  'installment',
]);
const CATEGORY_KEYS = new Set(['id', 'name', 'color', 'type', 'icon']);
const SETTINGS_KEYS = new Set(['id', 'mainCurrency', 'insights']);

function buildUpsertStatement(
  db: D1Database,
  userId: string,
  collection: CollectionName,
  data: Record<string, unknown>,
  now: number,
  explicitId?: string,
): D1PreparedStatement | null {
  if (collection === 'settings') {
    const mainCurrency = data.mainCurrency !== undefined ? String(data.mainCurrency) : null;
    const insightsJson = data.insights !== undefined ? JSON.stringify(data.insights) : null;
    const extraJson = extractExtra(data, SETTINGS_KEYS);

    return db
      .prepare(
        `INSERT INTO user_settings (user_id, main_currency, insights_json, extra_json, updated_at)
         VALUES (?, COALESCE(?, 'BRL'), ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           main_currency = COALESCE(?, user_settings.main_currency),
           insights_json = COALESCE(?, user_settings.insights_json),
           extra_json = COALESCE(?, user_settings.extra_json),
           updated_at = excluded.updated_at`,
      )
      .bind(userId, mainCurrency, insightsJson, extraJson, now, mainCurrency, insightsJson, extraJson);
  }

  const id = String(explicitId || data.id || '').trim();
  if (!id) return null;

  switch (collection) {
    case 'accounts': {
      const extraJson = extractExtra(data, ACCOUNT_KEYS);
      return db
        .prepare(
          `INSERT INTO accounts (user_id, id, name, type, currency, created_at, extra_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name,
             type = excluded.type,
             currency = excluded.currency,
             created_at = COALESCE(excluded.created_at, accounts.created_at),
             extra_json = excluded.extra_json,
             updated_at = excluded.updated_at`,
        )
        .bind(
          userId,
          id,
          String(data.name ?? ''),
          String(data.type ?? 'Bank'),
          String(data.currency ?? 'BRL'),
          data.createdAt ? String(data.createdAt) : null,
          extraJson,
          now,
        );
    }

    case 'snapshots': {
      const extraJson = extractExtra(data, SNAPSHOT_KEYS);
      return db
        .prepare(
          `INSERT INTO snapshots (user_id, id, date, balances_json, rates_json, extra_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             date = excluded.date,
             balances_json = excluded.balances_json,
             rates_json = excluded.rates_json,
             extra_json = excluded.extra_json,
             updated_at = excluded.updated_at`,
        )
        .bind(
          userId,
          id,
          String(data.date ?? ''),
          JSON.stringify(data.balances ?? {}),
          JSON.stringify(data.rates ?? {}),
          extraJson,
          now,
        );
    }

    case 'fixedItems': {
      const extraJson = extractExtra(data, FIXED_ITEM_KEYS);
      return db
        .prepare(
          `INSERT INTO fixed_items (
             user_id, id, title, amount, type, category_id, status,
             is_recurring, frequency, start_date, end_date, is_variable,
             skipped_dates_json, extra_json, updated_at
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             title = excluded.title,
             amount = excluded.amount,
             type = excluded.type,
             category_id = excluded.category_id,
             status = excluded.status,
             is_recurring = excluded.is_recurring,
             frequency = excluded.frequency,
             start_date = excluded.start_date,
             end_date = excluded.end_date,
             is_variable = excluded.is_variable,
             skipped_dates_json = excluded.skipped_dates_json,
             extra_json = excluded.extra_json,
             updated_at = excluded.updated_at`,
        )
        .bind(
          userId,
          id,
          String(data.title ?? ''),
          Number(data.amount ?? 0),
          String(data.type ?? 'EXPENSE'),
          data.categoryId ? String(data.categoryId) : null,
          data.status ? String(data.status) : null,
          data.isRecurring === false ? 0 : 1,
          String(data.frequency ?? 'MONTHLY'),
          String(data.startDate ?? ''),
          data.endDate ? String(data.endDate) : null,
          data.isVariable ? 1 : 0,
          JSON.stringify(Array.isArray(data.skippedDates) ? data.skippedDates : []),
          extraJson,
          now,
        );
    }

    case 'transactions': {
      const extraJson = extractExtra(data, TRANSACTION_KEYS);
      return db
        .prepare(
          `INSERT INTO transactions (
             user_id, id, title, amount, type, date, category_id, status,
             recurring_transaction_id, fixed_item_id, card_name, card_last_digits,
             installment, extra_json, updated_at
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             title = excluded.title,
             amount = excluded.amount,
             type = excluded.type,
             date = excluded.date,
             category_id = excluded.category_id,
             status = excluded.status,
             recurring_transaction_id = excluded.recurring_transaction_id,
             fixed_item_id = excluded.fixed_item_id,
             card_name = excluded.card_name,
             card_last_digits = excluded.card_last_digits,
             installment = excluded.installment,
             extra_json = excluded.extra_json,
             updated_at = excluded.updated_at`,
        )
        .bind(
          userId,
          id,
          String(data.title ?? ''),
          Number(data.amount ?? 0),
          String(data.type ?? 'EXPENSE'),
          String(data.date ?? ''),
          data.categoryId ? String(data.categoryId) : null,
          String(data.status ?? 'CONFIRMED'),
          data.recurringTransactionId ? String(data.recurringTransactionId) : null,
          data.fixedItemId ? String(data.fixedItemId) : null,
          data.cardName ? String(data.cardName) : null,
          data.cardLastDigits ? String(data.cardLastDigits) : null,
          data.installment ? String(data.installment) : null,
          extraJson,
          now,
        );
    }

    case 'categories': {
      const extraJson = extractExtra(data, CATEGORY_KEYS);
      return db
        .prepare(
          `INSERT INTO categories (user_id, id, name, color, type, icon, extra_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name,
             color = excluded.color,
             type = excluded.type,
             icon = excluded.icon,
             extra_json = excluded.extra_json,
             updated_at = excluded.updated_at`,
        )
        .bind(
          userId,
          id,
          String(data.name ?? ''),
          String(data.color ?? '#6b7280'),
          String(data.type ?? 'EXPENSE'),
          data.icon ? String(data.icon) : null,
          extraJson,
          now,
        );
    }
  }
}

function buildPartialUpdateStatement(
  db: D1Database,
  userId: string,
  collection: CollectionName,
  id: string,
  data: Record<string, unknown>,
  now: number,
): D1PreparedStatement | null {
  if (collection === 'settings') {
    return buildUpsertStatement(db, userId, 'settings', data, now, id);
  }

  const setClauses: string[] = [];
  const params: unknown[] = [];

  const push = (col: string, val: unknown) => {
    setClauses.push(`${col} = ?`);
    params.push(val);
  };

  switch (collection) {
    case 'accounts':
      if ('name' in data) push('name', String(data.name ?? ''));
      if ('type' in data) push('type', String(data.type ?? 'Bank'));
      if ('currency' in data) push('currency', String(data.currency ?? 'BRL'));
      if ('createdAt' in data) push('created_at', data.createdAt ? String(data.createdAt) : null);
      break;

    case 'snapshots':
      if ('date' in data) push('date', String(data.date ?? ''));
      if ('balances' in data) push('balances_json', JSON.stringify(data.balances ?? {}));
      if ('rates' in data) push('rates_json', JSON.stringify(data.rates ?? {}));
      break;

    case 'fixedItems':
      if ('title' in data) push('title', String(data.title ?? ''));
      if ('amount' in data) push('amount', Number(data.amount ?? 0));
      if ('type' in data) push('type', String(data.type ?? 'EXPENSE'));
      if ('categoryId' in data) push('category_id', data.categoryId ? String(data.categoryId) : null);
      if ('status' in data) push('status', data.status ? String(data.status) : null);
      if ('isRecurring' in data) push('is_recurring', data.isRecurring === false ? 0 : 1);
      if ('frequency' in data) push('frequency', String(data.frequency ?? 'MONTHLY'));
      if ('startDate' in data) push('start_date', String(data.startDate ?? ''));
      if ('endDate' in data) push('end_date', data.endDate ? String(data.endDate) : null);
      if ('isVariable' in data) push('is_variable', data.isVariable ? 1 : 0);
      if ('skippedDates' in data) {
        push('skipped_dates_json', JSON.stringify(Array.isArray(data.skippedDates) ? data.skippedDates : []));
      }
      break;

    case 'transactions':
      if ('title' in data) push('title', String(data.title ?? ''));
      if ('amount' in data) push('amount', Number(data.amount ?? 0));
      if ('type' in data) push('type', String(data.type ?? 'EXPENSE'));
      if ('date' in data) push('date', String(data.date ?? ''));
      if ('categoryId' in data) push('category_id', data.categoryId ? String(data.categoryId) : null);
      if ('status' in data) push('status', String(data.status ?? 'CONFIRMED'));
      if ('recurringTransactionId' in data) {
        push('recurring_transaction_id', data.recurringTransactionId ? String(data.recurringTransactionId) : null);
      }
      if ('fixedItemId' in data) {
        push('fixed_item_id', data.fixedItemId ? String(data.fixedItemId) : null);
      }
      if ('cardName' in data) push('card_name', data.cardName ? String(data.cardName) : null);
      if ('cardLastDigits' in data) {
        push('card_last_digits', data.cardLastDigits ? String(data.cardLastDigits) : null);
      }
      if ('installment' in data) push('installment', data.installment ? String(data.installment) : null);
      break;

    case 'categories':
      if ('name' in data) push('name', String(data.name ?? ''));
      if ('color' in data) push('color', String(data.color ?? '#6b7280'));
      if ('type' in data) push('type', String(data.type ?? 'EXPENSE'));
      if ('icon' in data) push('icon', data.icon ? String(data.icon) : null);
      break;
  }

  if (setClauses.length === 0) return null;

  push('updated_at', now);
  const table = COLLECTION_TABLE[collection];
  params.push(userId, id);

  return db
    .prepare(`UPDATE ${table} SET ${setClauses.join(', ')} WHERE user_id = ? AND id = ?`)
    .bind(...params);
}

async function runBatched(db: D1Database, statements: D1PreparedStatement[], chunkSize = 80) {
  for (let i = 0; i < statements.length; i += chunkSize) {
    const chunk = statements.slice(i, i + chunkSize);
    if (chunk.length > 0) {
      await db.batch(chunk);
    }
  }
}

export async function handleSyncRoutes(
  request: Request,
  url: URL,
  env: Env,
  user: SessionUser,
): Promise<Response | null> {
  const { pathname } = url;
  const method = request.method.toUpperCase();

  // 1. GET /api/sync — fetch full user state in a single D1 batch
  if (pathname === '/api/sync' && method === 'GET') {
    const [accountsRes, snapshotsRes, fixedItemsRes, transactionsRes, categoriesRes, settingsRes] =
      await env.DB.batch([
        env.DB.prepare(
          `SELECT id, name, type, currency, created_at, extra_json
           FROM accounts WHERE user_id = ? ORDER BY created_at ASC, name ASC`,
        ).bind(user.uid),
        env.DB.prepare(
          `SELECT id, date, balances_json, rates_json, extra_json
           FROM snapshots WHERE user_id = ? ORDER BY date DESC`,
        ).bind(user.uid),
        env.DB.prepare(
          `SELECT id, title, amount, type, category_id, status, is_recurring, frequency,
                  start_date, end_date, is_variable, skipped_dates_json, extra_json
           FROM fixed_items WHERE user_id = ?`,
        ).bind(user.uid),
        env.DB.prepare(
          `SELECT id, title, amount, type, date, category_id, status,
                  recurring_transaction_id, fixed_item_id, card_name, card_last_digits,
                  installment, extra_json
           FROM transactions WHERE user_id = ? ORDER BY date DESC`,
        ).bind(user.uid),
        env.DB.prepare(
          `SELECT id, name, color, type, icon, extra_json
           FROM categories WHERE user_id = ?`,
        ).bind(user.uid),
        env.DB.prepare(
          `SELECT main_currency, insights_json, extra_json
           FROM user_settings WHERE user_id = ? LIMIT 1`,
        ).bind(user.uid),
      ]);

    const accounts = (
      (accountsRes.results ?? []) as Array<{
        id: string;
        name: string;
        type: string;
        currency: string;
        created_at: string | null;
        extra_json: string | null;
      }>
    ).map((row) => ({
      ...parseJsonSafe<Record<string, unknown>>(row.extra_json, {}),
      id: row.id,
      name: row.name,
      type: row.type,
      currency: row.currency,
      ...(row.created_at ? { createdAt: row.created_at } : {}),
    }));

    const snapshots = (
      (snapshotsRes.results ?? []) as Array<{
        id: string;
        date: string;
        balances_json: string;
        rates_json: string;
        extra_json: string | null;
      }>
    ).map((row) => ({
      ...parseJsonSafe<Record<string, unknown>>(row.extra_json, {}),
      id: row.id,
      date: row.date,
      balances: parseJsonSafe<Record<string, number>>(row.balances_json, {}),
      rates: parseJsonSafe<Record<string, number>>(row.rates_json, {}),
    }));

    const fixedItems = (
      (fixedItemsRes.results ?? []) as Array<{
        id: string;
        title: string;
        amount: number;
        type: string;
        category_id: string | null;
        status: string | null;
        is_recurring: number;
        frequency: string;
        start_date: string;
        end_date: string | null;
        is_variable: number;
        skipped_dates_json: string;
        extra_json: string | null;
      }>
    ).map((row) => ({
      ...parseJsonSafe<Record<string, unknown>>(row.extra_json, {}),
      id: row.id,
      title: row.title,
      amount: row.amount,
      type: row.type,
      ...(row.category_id ? { categoryId: row.category_id } : {}),
      ...(row.status ? { status: row.status } : {}),
      isRecurring: Boolean(row.is_recurring),
      frequency: row.frequency,
      startDate: row.start_date,
      endDate: row.end_date,
      isVariable: Boolean(row.is_variable),
      skippedDates: parseJsonSafe<string[]>(row.skipped_dates_json, []),
    }));

    const transactions = (
      (transactionsRes.results ?? []) as Array<{
        id: string;
        title: string;
        amount: number;
        type: string;
        date: string;
        category_id: string | null;
        status: string;
        recurring_transaction_id: string | null;
        fixed_item_id: string | null;
        card_name: string | null;
        card_last_digits: string | null;
        installment: string | null;
        extra_json: string | null;
      }>
    ).map((row) => ({
      ...parseJsonSafe<Record<string, unknown>>(row.extra_json, {}),
      id: row.id,
      title: row.title,
      amount: row.amount,
      type: row.type,
      date: row.date,
      ...(row.category_id ? { categoryId: row.category_id } : {}),
      status: row.status,
      ...(row.recurring_transaction_id ? { recurringTransactionId: row.recurring_transaction_id } : {}),
      ...(row.fixed_item_id ? { fixedItemId: row.fixed_item_id } : {}),
      ...(row.card_name !== null ? { cardName: row.card_name } : {}),
      ...(row.card_last_digits !== null ? { cardLastDigits: row.card_last_digits } : {}),
      ...(row.installment !== null ? { installment: row.installment } : {}),
    }));

    const categories = (
      (categoriesRes.results ?? []) as Array<{
        id: string;
        name: string;
        color: string;
        type: string;
        icon: string | null;
        extra_json: string | null;
      }>
    ).map((row) => ({
      ...parseJsonSafe<Record<string, unknown>>(row.extra_json, {}),
      id: row.id,
      name: row.name,
      color: row.color,
      type: row.type,
      ...(row.icon ? { icon: row.icon } : {}),
    }));

    const settingsRow = (settingsRes.results?.[0] ?? null) as {
      main_currency: string;
      insights_json: string | null;
      extra_json: string | null;
    } | null;

    const settings = settingsRow
      ? {
          ...parseJsonSafe<Record<string, unknown>>(settingsRow.extra_json, {}),
          id: 'general',
          mainCurrency: settingsRow.main_currency || 'BRL',
          ...(settingsRow.insights_json
            ? { insights: parseJsonSafe<Record<string, unknown>>(settingsRow.insights_json, {}) }
            : {}),
        }
      : { id: 'general', mainCurrency: 'BRL' };

    return json({
      accounts,
      snapshots,
      fixedItems,
      transactions,
      categories,
      settings,
    });
  }

  // 2. POST /api/sync/batch — apply queued optimistic mutations
  if (pathname === '/api/sync/batch' && method === 'POST') {
    const body = await readJson<{ actions?: BatchAction[] }>(request);
    if (!body || !Array.isArray(body.actions)) {
      return errorJson('Invalid batch payload', 400);
    }

    const now = Date.now();
    const statements: D1PreparedStatement[] = [];

    for (const action of body.actions) {
      const collection = normalizeCollection(action.collection);
      if (!collection) {
        return errorJson(`Unknown collection: ${String(action.collection)}`, 400);
      }

      if (action.type === 'create') {
        const stmt = buildUpsertStatement(env.DB, user.uid, collection, action.data ?? {}, now, action.id);
        if (stmt) statements.push(stmt);
      } else if (action.type === 'update') {
        const stmt = buildPartialUpdateStatement(
          env.DB,
          user.uid,
          collection,
          String(action.id ?? ''),
          action.data ?? {},
          now,
        );
        if (stmt) statements.push(stmt);
      } else if (action.type === 'delete') {
        if (collection === 'settings') {
          statements.push(env.DB.prepare('DELETE FROM user_settings WHERE user_id = ?').bind(user.uid));
        } else {
          const table = COLLECTION_TABLE[collection];
          statements.push(
            env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ? AND id = ?`).bind(
              user.uid,
              String(action.id ?? ''),
            ),
          );
        }
      }
    }

    await runBatched(env.DB, statements);
    return json({ ok: true, applied: statements.length });
  }

  // 3. POST /api/import — full backup import (from Firebase export or app JSON backup)
  if (pathname === '/api/import' && method === 'POST') {
    const body = await readJson<{
      mode?: 'merge' | 'replace';
      accounts?: Record<string, unknown>[];
      snapshots?: Record<string, unknown>[];
      fixedItems?: Record<string, unknown>[];
      recurringTransactions?: Record<string, unknown>[];
      transactions?: Record<string, unknown>[];
      categories?: Record<string, unknown>[];
      settings?: Record<string, unknown>;
    }>(request);

    if (!body) {
      return errorJson('Invalid JSON backup payload', 400);
    }

    const now = Date.now();
    const statements: D1PreparedStatement[] = [];

    if (body.mode === 'replace') {
      statements.push(
        env.DB.prepare('DELETE FROM accounts WHERE user_id = ?').bind(user.uid),
        env.DB.prepare('DELETE FROM snapshots WHERE user_id = ?').bind(user.uid),
        env.DB.prepare('DELETE FROM fixed_items WHERE user_id = ?').bind(user.uid),
        env.DB.prepare('DELETE FROM transactions WHERE user_id = ?').bind(user.uid),
        env.DB.prepare('DELETE FROM categories WHERE user_id = ?').bind(user.uid),
        env.DB.prepare('DELETE FROM user_settings WHERE user_id = ?').bind(user.uid),
      );
    }

    const accounts = Array.isArray(body.accounts) ? body.accounts : [];
    const snapshots = Array.isArray(body.snapshots) ? body.snapshots : [];
    const fixedItems = Array.isArray(body.fixedItems)
      ? body.fixedItems
      : Array.isArray(body.recurringTransactions)
        ? body.recurringTransactions
        : [];
    const transactions = Array.isArray(body.transactions) ? body.transactions : [];
    const categories = Array.isArray(body.categories) ? body.categories : [];

    for (const item of accounts) {
      const stmt = buildUpsertStatement(env.DB, user.uid, 'accounts', item, now);
      if (stmt) statements.push(stmt);
    }
    for (const item of snapshots) {
      const stmt = buildUpsertStatement(env.DB, user.uid, 'snapshots', item, now);
      if (stmt) statements.push(stmt);
    }
    for (const item of fixedItems) {
      const stmt = buildUpsertStatement(env.DB, user.uid, 'fixedItems', item, now);
      if (stmt) statements.push(stmt);
    }
    for (const item of transactions) {
      const stmt = buildUpsertStatement(env.DB, user.uid, 'transactions', item, now);
      if (stmt) statements.push(stmt);
    }
    for (const item of categories) {
      const stmt = buildUpsertStatement(env.DB, user.uid, 'categories', item, now);
      if (stmt) statements.push(stmt);
    }
    if (body.settings && typeof body.settings === 'object' && Object.keys(body.settings).length > 0) {
      const stmt = buildUpsertStatement(env.DB, user.uid, 'settings', body.settings, now);
      if (stmt) statements.push(stmt);
    }

    await runBatched(env.DB, statements);

    return json({
      ok: true,
      counts: {
        accounts: accounts.length,
        snapshots: snapshots.length,
        fixedItems: fixedItems.length,
        transactions: transactions.length,
        categories: categories.length,
        settings: body.settings ? 1 : 0,
      },
    });
  }

  return null;
}
