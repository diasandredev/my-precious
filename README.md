<div align="center">
  <img src="apps/web/public/logo.png" alt="My Precious Logo" width="110" />
  <h1>My Precious</h1>
  <p>A personal finance and wealth management app with multi-currency asset tracking, financial calendar, statement imports, insights, wealth projections, and offline-first sync — powered by Cloudflare Workers &amp; D1.</p>
</div>

---

## Features

### 💰 Wealth & Multi-Currency Accounts
- **Accounts & Balance Snapshots**: Track bank accounts, investment brokers, and crypto wallets in **BRL**, **USD**, **EUR**, **BTC**, **ETH**, **BNB**, and **XRP**.
- **Server-Side Exchange Rates**: Automatic current and historical exchange rate conversion via `/api/exchange-rates` (keeping API keys out of the browser bundle).
- **Interactive Dashboard**: Net worth overview, asset allocation charts, currency breakdown, crypto portfolio, cash flow Sankey diagram, and recent transactions.

### 📅 Financial Calendar & Statement Imports
- **One-Time & Recurring Transactions**: Manage monthly, last-business-day, and yearly recurring income/expenses with variable amount confirmation and per-occurrence skipping.
- **Bank Statement Imports**: Import credit card and bank statements from **C6 Bank (CSV)**, **XP Investimentos (CSV)**, **PicPay (PDF)**, and **Itaú (PDF)** with automatic categorization and duplicate detection.
- **Custom Categories**: Customize income and expense categories with colors and Lucide icons.

### 📈 Insights, Projections & Portability
- **Financial Insights**: Automated spending trend analysis, category alerts, configurable thresholds, and financial score.
- **Wealth Projections**: Project future net worth growth based on current balances, recurring cash flow, and expected yields.
- **JSON Backup & Restore**: One-click full JSON export and merge import directly from Settings.

### ☁️ Cloudflare Edge & Offline-First Sync
- **Cloudflare Workers + D1 (SQLite)**: Single-domain deployment serving the React SPA and `/api/*` from the edge.
- **Better Auth**: Email/password (native Web Crypto PBKDF2-SHA256) and Google OAuth with `HttpOnly` secure cookies.
- **Offline-First Cache**: Optimistic UI backed by IndexedDB (`idb`) with queued & compacted batch sync (`/api/sync/batch`).

---

## Architecture

```text
my-precious/
├── apps/
│   ├── web/        # React 19 + Vite + TypeScript/JS + Tailwind CSS + Radix UI + Recharts
│   └── server/     # Pure Cloudflare Worker + D1 SQL + Better Auth + Exchange Rates proxy
└── package.json    # Bun workspaces
```

---

## Getting Started

### Prerequisites
- [Bun](https://bun.sh/) (v1.1+)
- A Cloudflare account (free tier supported) for production deploys

### Local Development

1. **Clone & install dependencies:**
   ```bash
   git clone https://github.com/diasandredev/my-precious.git
   cd my-precious
   bun install
   ```

2. **Configure environment files:**
   - Copy `.env.example` to `.env` (leave `VITE_API_URL` empty to use the Vite `/api` proxy).
   - Copy `apps/server/.dev.vars.example` to `apps/server/.dev.vars` and fill in `BETTER_AUTH_SECRET` (and optional Google OAuth / `CURRENCY_API_TOKEN`).

3. **Apply local D1 migrations:**
   ```bash
   bun run migrations:local
   ```

4. **Run backend & frontend (two terminals):**
   ```bash
   bun run dev:server   # Worker + local D1 on http://127.0.0.1:8787
   bun run dev:web      # Vite on http://localhost:5173 (proxies /api -> 8787)
   ```

5. Open `http://localhost:5173`.

---

## Deployment (Cloudflare Workers + D1)

1. Authenticate Wrangler and create your D1 database:
   ```bash
   bunx wrangler login
   bunx wrangler d1 create my-precious --config apps/server/wrangler.jsonc
   ```
2. Update `account_id` and `database_id` in `apps/server/wrangler.jsonc`.
3. Apply remote migrations and configure secrets:
   ```bash
   bun run migrations:remote

   bunx wrangler secret put BETTER_AUTH_SECRET --config apps/server/wrangler.jsonc
   bunx wrangler secret put BETTER_AUTH_URL --config apps/server/wrangler.jsonc

   # Optional: Google OAuth login
   bunx wrangler secret put GOOGLE_CLIENT_ID --config apps/server/wrangler.jsonc
   bunx wrangler secret put GOOGLE_CLIENT_SECRET --config apps/server/wrangler.jsonc

   # Optional: Exchange rates API (AwesomeAPI)
   bunx wrangler secret put CURRENCY_API_URL --config apps/server/wrangler.jsonc
   bunx wrangler secret put CURRENCY_API_TOKEN --config apps/server/wrangler.jsonc
   ```
4. Build and deploy frontend + Worker together:
   ```bash
   bun run deploy
   ```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev:server` | Start local Cloudflare Worker + local D1 (`http://127.0.0.1:8787`) |
| `bun run dev:web` | Start Vite dev server (`http://localhost:5173`) |
| `bun run build` | Build the frontend for production (`apps/web/dist`) |
| `bun run typecheck` | Typecheck `apps/server` with strict TypeScript |
| `bun run lint` | Run ESLint on `apps/web` |
| `bun run migrations:local` | Apply D1 SQL migrations locally |
| `bun run migrations:remote` | Apply D1 SQL migrations to production D1 |
| `bun run deploy` | Build frontend and deploy Worker + Static Assets to Cloudflare |

---

## Tech Stack

- **Frontend**: React 19, Vite, TypeScript/JavaScript, Tailwind CSS, Radix UI, Recharts, Chart.js, `pdfjs-dist`, `date-fns`, `idb`, `better-auth/react`
- **Backend**: Cloudflare Workers, Cloudflare D1 (SQLite), Better Auth (`kysely-d1`)
- **Runtime**: Bun workspaces

## License

This project is private and proprietary.
