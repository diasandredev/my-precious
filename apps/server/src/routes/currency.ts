import { errorJson, json } from '../http.ts';
import type { Env } from '../types.ts';

const DEFAULT_CURRENCY_API_URL = 'https://economia.awesomeapi.com.br';
const ALLOWED_CURRENCY_RE = /^[A-Z0-9]{2,10}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function fetchTodayRatesToBRL(
  currencies: string[],
  env: Env,
): Promise<Record<string, number>> {
  const targetCurrencies = [
    ...new Set(
      currencies
        .map((c) => c.trim().toUpperCase())
        .filter((c) => c && c !== 'BRL' && ALLOWED_CURRENCY_RE.test(c)),
    ),
  ];

  if (targetCurrencies.length === 0) {
    return {};
  }

  const apiBaseUrl = (env.CURRENCY_API_URL || DEFAULT_CURRENCY_API_URL).replace(/\/+$/, '');
  const headers: Record<string, string> = {};
  if (env.CURRENCY_API_TOKEN) {
    headers['x-api-key'] = env.CURRENCY_API_TOKEN;
  }

  const pairs = targetCurrencies.map((c) => `${c}-BRL`).join(',');
  const res = await fetch(`${apiBaseUrl}/last/${pairs}`, { method: 'GET', headers });
  if (!res.ok) {
    throw new Error(`Exchange rate upstream error (${res.status})`);
  }

  const data = (await res.json()) as Record<string, { bid?: string }>;
  const rates: Record<string, number> = {};
  for (const curr of targetCurrencies) {
    const key = `${curr}BRL`;
    if (data[key]?.bid) {
      rates[curr] = parseFloat(data[key].bid);
    }
  }
  return rates;
}

export async function handleCurrencyRoutes(
  request: Request,
  url: URL,
  env: Env,
): Promise<Response | null> {
  if (url.pathname !== '/api/exchange-rates' || request.method.toUpperCase() !== 'GET') {
    return null;
  }

  const dateStr = (url.searchParams.get('date') || '').trim();
  const currenciesRaw = (url.searchParams.get('currencies') || '').trim();

  if (!DATE_RE.test(dateStr)) {
    return errorJson('Invalid date format (expected YYYY-MM-DD)', 400);
  }

  const targetCurrencies = [
    ...new Set(
      currenciesRaw
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter((c) => c && c !== 'BRL' && ALLOWED_CURRENCY_RE.test(c)),
    ),
  ];

  if (targetCurrencies.length === 0) {
    return json({ rates: {} });
  }

  const apiBaseUrl = (env.CURRENCY_API_URL || DEFAULT_CURRENCY_API_URL).replace(/\/+$/, '');
  const headers: Record<string, string> = {};
  if (env.CURRENCY_API_TOKEN) {
    headers['x-api-key'] = env.CURRENCY_API_TOKEN;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const isToday = dateStr === todayStr;

  try {
    if (isToday) {
      const rates = await fetchTodayRatesToBRL(targetCurrencies, env);
      return json({ rates });
    }

    // Historical lookup with fallback up to 7 days back (weekends/holidays)
    const fetchWithFallback = async (
      curr: string,
      targetDate: Date,
      attempts = 0,
    ): Promise<{ curr: string; rate: number }> => {
      if (attempts > 7) return { curr, rate: 0 };

      const yyyymmdd = targetDate.toISOString().slice(0, 10).replace(/-/g, '');
      try {
        const res = await fetch(
          `${apiBaseUrl}/json/daily/${curr}-BRL/?start_date=${yyyymmdd}&end_date=${yyyymmdd}`,
          { method: 'GET', headers },
        );
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as Array<{ bid?: string }>;
        if (!Array.isArray(data) || data.length === 0 || !data[0]?.bid) {
          const prevDate = new Date(targetDate);
          prevDate.setUTCDate(prevDate.getUTCDate() - 1);
          return fetchWithFallback(curr, prevDate, attempts + 1);
        }
        return { curr, rate: parseFloat(data[0].bid) };
      } catch {
        const prevDate = new Date(targetDate);
        prevDate.setUTCDate(prevDate.getUTCDate() - 1);
        return fetchWithFallback(curr, prevDate, attempts + 1);
      }
    };

    const dateObj = new Date(`${dateStr}T12:00:00Z`);
    const results = await Promise.all(targetCurrencies.map((curr) => fetchWithFallback(curr, dateObj)));
    const rates: Record<string, number> = {};
    for (const { curr, rate } of results) {
      if (rate > 0) rates[curr] = rate;
    }

    return json({ rates });
  } catch (error) {
    console.error('Failed to fetch exchange rates:', error);
    return errorJson('Failed to fetch exchange rates', 502);
  }
}
