import { errorJson, json, readJson } from '../http.ts';
import type { Env } from '../types.ts';
import { authenticateApiKey } from './apiKeys.ts';
import { fetchTodayRatesToBRL } from './currency.ts';

const MCP_PROTOCOL_VERSION = '2025-03-26';
const SERVER_INFO = {
  name: 'my-precious',
  version: '1.0.0',
};

interface JsonRpcRequest {
  jsonrpc: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const TOOLS: McpToolDefinition[] = [
  {
    name: 'get_portfolio_summary',
    description:
      'Returns the user net worth summary based on the latest balance snapshot, grouped by account and currency, converted to the user main currency using live exchange rates (with fallback to snapshot rates).',
    inputSchema: {
      type: 'object',
      properties: {
        useLiveRates: {
          type: 'boolean',
          description: 'Whether to fetch live exchange rates from upstream (default: true).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_accounts',
    description: 'Lists all financial accounts, brokers, and crypto wallets configured by the user.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'get_snapshots',
    description:
      'Returns balance snapshots ordered from newest to oldest. Use from/to (YYYY-MM-DD) and limit to narrow results.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Optional start date (YYYY-MM-DD, inclusive).' },
        to: { type: 'string', description: 'Optional end date (YYYY-MM-DD, inclusive).' },
        limit: { type: 'number', description: 'Maximum snapshots to return (default: 12, max: 100).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_transactions',
    description:
      'Lists transactions filtered by date range, type, status, category, or search term. Ordered by date descending.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Optional start date (YYYY-MM-DD, inclusive).' },
        to: { type: 'string', description: 'Optional end date (YYYY-MM-DD, inclusive).' },
        type: { type: 'string', enum: ['INCOME', 'EXPENSE'], description: 'Filter by transaction type.' },
        status: { type: 'string', description: 'Filter by status (e.g. CONFIRMED, PENDING).' },
        categoryId: { type: 'string', description: 'Filter by category ID.' },
        search: { type: 'string', description: 'Case-insensitive substring match against title.' },
        limit: { type: 'number', description: 'Maximum transactions to return (default: 50, max: 200).' },
        offset: { type: 'number', description: 'Pagination offset (default: 0).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_fixed_items',
    description: 'Lists recurring/fixed income and expense items configured by the user.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['INCOME', 'EXPENSE'], description: 'Filter by item type.' },
        status: { type: 'string', description: 'Optional status filter.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_categories',
    description: 'Lists all custom income and expense categories with IDs, names, colors, types, and icons.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
];

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function jsonRpcResult(id: string | number | null, result: unknown): Response {
  return json({ jsonrpc: '2.0', id, result });
}

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  status = 200,
): Response {
  return json({ jsonrpc: '2.0', id, error: { code, message } }, status);
}

function toolTextResult(data: unknown, isError = false) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

function convertToMainCurrency(
  amount: number,
  fromCurrency: string,
  mainCurrency: string,
  ratesToBRL: Record<string, number>,
): { value: number; converted: boolean } {
  const from = fromCurrency.toUpperCase();
  const to = mainCurrency.toUpperCase();
  if (from === to) return { value: amount, converted: true };

  const fromRate = from === 'BRL' ? 1 : Number(ratesToBRL[from] ?? 0);
  const toRate = to === 'BRL' ? 1 : Number(ratesToBRL[to] ?? 0);
  if (fromRate <= 0 || toRate <= 0) return { value: 0, converted: false };

  return { value: (amount * fromRate) / toRate, converted: true };
}

async function runTool(
  name: string,
  args: Record<string, unknown>,
  userId: string,
  env: Env,
): Promise<ReturnType<typeof toolTextResult>> {
  switch (name) {
    case 'list_accounts': {
      const res = await env.DB.prepare(
        `SELECT id, name, type, currency, created_at
         FROM accounts
         WHERE user_id = ?
         ORDER BY name ASC`,
      )
        .bind(userId)
        .all<{
          id: string;
          name: string;
          type: string;
          currency: string;
          created_at: string | null;
        }>();

      return toolTextResult({
        count: res.results?.length ?? 0,
        accounts: (res.results ?? []).map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          currency: r.currency,
          ...(r.created_at ? { createdAt: r.created_at } : {}),
        })),
      });
    }

    case 'list_categories': {
      const res = await env.DB.prepare(
        `SELECT id, name, color, type, icon
         FROM categories
         WHERE user_id = ?
         ORDER BY name ASC`,
      )
        .bind(userId)
        .all<{
          id: string;
          name: string;
          color: string;
          type: string;
          icon: string | null;
        }>();

      return toolTextResult({
        count: res.results?.length ?? 0,
        categories: (res.results ?? []).map((r) => ({
          id: r.id,
          name: r.name,
          color: r.color,
          type: r.type,
          ...(r.icon ? { icon: r.icon } : {}),
        })),
      });
    }

    case 'get_snapshots': {
      const from = typeof args.from === 'string' && args.from.trim() ? args.from.trim() : null;
      const to = typeof args.to === 'string' && args.to.trim() ? args.to.trim() : null;
      const limit = clampInt(args.limit, 12, 1, 100);

      const conditions = ['user_id = ?'];
      const binds: unknown[] = [userId];
      if (from) {
        conditions.push('date >= ?');
        binds.push(from);
      }
      if (to) {
        conditions.push('date <= ?');
        binds.push(to);
      }
      binds.push(limit);

      const res = await env.DB.prepare(
        `SELECT id, date, balances_json, rates_json
         FROM snapshots
         WHERE ${conditions.join(' AND ')}
         ORDER BY date DESC
         LIMIT ?`,
      )
        .bind(...binds)
        .all<{
          id: string;
          date: string;
          balances_json: string;
          rates_json: string;
        }>();

      return toolTextResult({
        count: res.results?.length ?? 0,
        snapshots: (res.results ?? []).map((r) => ({
          id: r.id,
          date: r.date,
          balances: parseJsonSafe<Record<string, number>>(r.balances_json, {}),
          rates: parseJsonSafe<Record<string, number>>(r.rates_json, {}),
        })),
      });
    }

    case 'list_transactions': {
      const from = typeof args.from === 'string' && args.from.trim() ? args.from.trim() : null;
      const to = typeof args.to === 'string' && args.to.trim() ? args.to.trim() : null;
      const type = typeof args.type === 'string' && args.type.trim() ? args.type.trim().toUpperCase() : null;
      const status = typeof args.status === 'string' && args.status.trim() ? args.status.trim().toUpperCase() : null;
      const categoryId =
        typeof args.categoryId === 'string' && args.categoryId.trim() ? args.categoryId.trim() : null;
      const search = typeof args.search === 'string' && args.search.trim() ? args.search.trim() : null;
      const limit = clampInt(args.limit, 50, 1, 200);
      const offset = clampInt(args.offset, 0, 0, 100_000);

      const conditions = ['user_id = ?'];
      const binds: unknown[] = [userId];
      if (from) {
        conditions.push('date >= ?');
        binds.push(from);
      }
      if (to) {
        conditions.push('date <= ?');
        binds.push(to);
      }
      if (type) {
        conditions.push('UPPER(type) = ?');
        binds.push(type);
      }
      if (status) {
        conditions.push('UPPER(status) = ?');
        binds.push(status);
      }
      if (categoryId) {
        conditions.push('category_id = ?');
        binds.push(categoryId);
      }
      if (search) {
        conditions.push('LOWER(title) LIKE ?');
        binds.push(`%${search.toLowerCase()}%`);
      }

      const whereClause = conditions.join(' AND ');
      const [rowsRes, countRow] = await Promise.all([
        env.DB.prepare(
          `SELECT id, title, amount, type, date, category_id, status, card_name, card_last_digits, installment
           FROM transactions
           WHERE ${whereClause}
           ORDER BY date DESC, id DESC
           LIMIT ? OFFSET ?`,
        )
          .bind(...binds, limit, offset)
          .all<{
            id: string;
            title: string;
            amount: number;
            type: string;
            date: string;
            category_id: string | null;
            status: string;
            card_name: string | null;
            card_last_digits: string | null;
            installment: string | null;
          }>(),
        env.DB.prepare(`SELECT COUNT(*) AS total FROM transactions WHERE ${whereClause}`)
          .bind(...binds)
          .first<{ total: number }>(),
      ]);

      return toolTextResult({
        total: countRow?.total ?? 0,
        limit,
        offset,
        transactions: (rowsRes.results ?? []).map((r) => ({
          id: r.id,
          title: r.title,
          amount: r.amount,
          type: r.type,
          date: r.date,
          ...(r.category_id ? { categoryId: r.category_id } : {}),
          status: r.status,
          ...(r.card_name !== null ? { cardName: r.card_name } : {}),
          ...(r.card_last_digits !== null ? { cardLastDigits: r.card_last_digits } : {}),
          ...(r.installment !== null ? { installment: r.installment } : {}),
        })),
      });
    }

    case 'list_fixed_items': {
      const type = typeof args.type === 'string' && args.type.trim() ? args.type.trim().toUpperCase() : null;
      const status = typeof args.status === 'string' && args.status.trim() ? args.status.trim().toUpperCase() : null;

      const conditions = ['user_id = ?'];
      const binds: unknown[] = [userId];
      if (type) {
        conditions.push('UPPER(type) = ?');
        binds.push(type);
      }
      if (status) {
        conditions.push('UPPER(status) = ?');
        binds.push(status);
      }

      const res = await env.DB.prepare(
        `SELECT id, title, amount, type, category_id, status, is_recurring, frequency, start_date, end_date, is_variable, skipped_dates_json
         FROM fixed_items
         WHERE ${conditions.join(' AND ')}
         ORDER BY title ASC`,
      )
        .bind(...binds)
        .all<{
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
        }>();

      return toolTextResult({
        count: res.results?.length ?? 0,
        fixedItems: (res.results ?? []).map((r) => ({
          id: r.id,
          title: r.title,
          amount: r.amount,
          type: r.type,
          ...(r.category_id ? { categoryId: r.category_id } : {}),
          ...(r.status ? { status: r.status } : {}),
          isRecurring: Boolean(r.is_recurring),
          frequency: r.frequency,
          startDate: r.start_date,
          ...(r.end_date ? { endDate: r.end_date } : {}),
          isVariable: Boolean(r.is_variable),
          skippedDates: parseJsonSafe<string[]>(r.skipped_dates_json, []),
        })),
      });
    }

    case 'get_portfolio_summary': {
      const useLiveRates = args.useLiveRates !== false;

      const [settingsRow, accountsRes, latestSnapshot] = await Promise.all([
        env.DB.prepare('SELECT main_currency FROM user_settings WHERE user_id = ? LIMIT 1')
          .bind(userId)
          .first<{ main_currency: string }>(),
        env.DB.prepare('SELECT id, name, type, currency FROM accounts WHERE user_id = ? ORDER BY name ASC')
          .bind(userId)
          .all<{ id: string; name: string; type: string; currency: string }>(),
        env.DB.prepare(
          `SELECT id, date, balances_json, rates_json
           FROM snapshots
           WHERE user_id = ?
           ORDER BY date DESC
           LIMIT 1`,
        )
          .bind(userId)
          .first<{ id: string; date: string; balances_json: string; rates_json: string }>(),
      ]);

      const mainCurrency = (settingsRow?.main_currency || 'BRL').toUpperCase();
      const accounts = accountsRes.results ?? [];

      if (!latestSnapshot) {
        return toolTextResult({
          mainCurrency,
          snapshotDate: null,
          totalNetWorth: 0,
          currencyBreakdown: {},
          accounts: accounts.map((a) => ({ ...a, balance: 0, balanceInMainCurrency: 0 })),
          ratesSource: 'none',
        });
      }

      const balances = parseJsonSafe<Record<string, number>>(latestSnapshot.balances_json, {});
      const snapshotRates = parseJsonSafe<Record<string, number>>(latestSnapshot.rates_json, {});
      const currenciesNeeded = [
        ...new Set(
          [mainCurrency, ...accounts.map((a) => a.currency.toUpperCase())].filter((c) => c !== 'BRL'),
        ),
      ];

      let ratesToBRL: Record<string, number> = { ...snapshotRates };
      let ratesSource: 'live' | 'snapshot' | 'mixed' = 'snapshot';

      if (useLiveRates && currenciesNeeded.length > 0) {
        try {
          const liveRates = await fetchTodayRatesToBRL(currenciesNeeded, env);
          if (Object.keys(liveRates).length > 0) {
            ratesToBRL = { ...snapshotRates, ...liveRates };
            ratesSource = currenciesNeeded.every((c) => liveRates[c] > 0) ? 'live' : 'mixed';
          }
        } catch (err) {
          console.error('MCP live rates fallback to snapshot rates:', err);
        }
      }

      let totalNetWorth = 0;
      const currencyBreakdown: Record<string, { nativeTotal: number; convertedTotal: number }> = {};
      const missingRateCurrencies = new Set<string>();

      const enrichedAccounts = accounts.map((acc) => {
        const rawBalance = Number(balances[acc.id] ?? 0);
        const curr = acc.currency.toUpperCase();
        const conv = convertToMainCurrency(rawBalance, curr, mainCurrency, ratesToBRL);
        if (!conv.converted) missingRateCurrencies.add(curr);

        totalNetWorth += conv.value;
        if (!currencyBreakdown[curr]) {
          currencyBreakdown[curr] = { nativeTotal: 0, convertedTotal: 0 };
        }
        currencyBreakdown[curr].nativeTotal += rawBalance;
        currencyBreakdown[curr].convertedTotal += conv.value;

        return {
          id: acc.id,
          name: acc.name,
          type: acc.type,
          currency: curr,
          balance: rawBalance,
          balanceInMainCurrency: Number(conv.value.toFixed(2)),
        };
      });

      return toolTextResult({
        mainCurrency,
        snapshotDate: latestSnapshot.date,
        totalNetWorth: Number(totalNetWorth.toFixed(2)),
        ratesSource,
        ratesToBRL,
        ...(missingRateCurrencies.size > 0
          ? { missingRateCurrencies: [...missingRateCurrencies] }
          : {}),
        currencyBreakdown,
        accounts: enrichedAccounts,
      });
    }

    default:
      return toolTextResult({ error: `Unknown tool: ${name}` }, true);
  }
}

export async function handleMcpRoutes(
  request: Request,
  url: URL,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response | null> {
  if (url.pathname !== '/api/mcp') return null;

  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Mcp-Session-Id',
      },
    });
  }

  if (method !== 'POST') {
    return errorJson('Method not allowed. Use POST with JSON-RPC 2.0 payload.', 405);
  }

  const auth = await authenticateApiKey(request, env, ctx);
  if (!auth) {
    return errorJson('Invalid or missing API key', 401, 'auth/invalid-api-key');
  }

  if (!auth.scopes.includes('read')) {
    return errorJson('API key lacks required scope: read', 403, 'auth/insufficient-scope');
  }

  const rpc = await readJson<JsonRpcRequest>(request);
  if (!rpc || rpc.jsonrpc !== '2.0' || typeof rpc.method !== 'string') {
    return jsonRpcError(null, -32600, 'Invalid JSON-RPC 2.0 request', 400);
  }

  const hasId = rpc.id !== undefined;
  const id = rpc.id ?? null;

  // Notifications (no id) require no JSON-RPC response body
  if (!hasId || rpc.method.startsWith('notifications/')) {
    return new Response(null, { status: 202 });
  }

  switch (rpc.method) {
    case 'initialize':
      return jsonRpcResult(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: SERVER_INFO,
      });

    case 'ping':
      return jsonRpcResult(id, {});

    case 'tools/list':
      return jsonRpcResult(id, { tools: TOOLS });

    case 'tools/call': {
      const toolName = typeof rpc.params?.name === 'string' ? rpc.params.name : '';
      const rawArgs = rpc.params?.arguments;
      const toolArgs =
        rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
          ? (rawArgs as Record<string, unknown>)
          : {};

      if (!toolName || !TOOLS.some((t) => t.name === toolName)) {
        return jsonRpcError(id, -32602, `Unknown tool: ${toolName}`);
      }

      try {
        const result = await runTool(toolName, toolArgs, auth.userId, env);
        return jsonRpcResult(id, result);
      } catch (err) {
        console.error(`MCP tool "${toolName}" failed:`, err);
        return jsonRpcResult(id, toolTextResult({ error: 'Tool execution failed' }, true));
      }
    }

    default:
      return jsonRpcError(id, -32601, `Method not found: ${rpc.method}`);
  }
}
