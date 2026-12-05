# JB8.ai — Global Web3 Portal

**JB8.ai** is a global Web3 portal that helps users compare crypto platforms, explore blockchains, and stay on top of official platform news — in 10 languages, from a single codebase deployed on Cloudflare Workers.

- **Live site:** https://jb8-ai.tronglanh39.workers.dev
- **Stack:** Next.js 16 · React 19 · TypeScript (strict) · Tailwind CSS 4 · Cloudflare Workers (OpenNext) · D1 · R2

## Scale

JB8.ai is a large, production codebase — not a demo or a starter template:

- **2,472 files** tracked in this repo; **~234,000 lines** of TypeScript, TSX, SQL, and tests (app 57,537 · components 20,208 · lib 64,625 · tests 61,788 · database 13,342 · locales 12,740 · scripts 2,317 · public 1,717).
- **49 platforms** catalogued (crypto casinos, centralized exchanges, DEX/wallets), **21 blockchains** in the explorer, **10 languages** (including full Arabic RTL), **541 pages** built, **90 database migrations**.
- **Live in production** on Cloudflare Workers: https://jb8-ai.tronglanh39.workers.dev
- A real six-dimension evaluation methodology with a full audit trail, a blockchain explorer with live prices and reserve data, an official-news collection pipeline on a 30-minute cycle, an articles CMS, a games hub, and a full bilingual admin backend (PBKDF2, TOTP MFA, roles, audit logs).

Engineering discipline: one codebase, strict TypeScript, ~3,000 Vitest tests, and production deploys through Wrangler to Cloudflare Workers (OpenNext + D1 + R2).

## What it is

JB8.ai brings together four things that are usually scattered across separate sites:

1. **A rated platform catalog** — crypto casinos, centralized exchanges, and DEX/wallets, each scored by a transparent six-dimension methodology.
2. **A blockchain explorer** — 21 chains with live block heights, prices, and exchange reserve data.
3. **An official-news feed** — latest updates and announcements collected from platforms' own channels, plus an articles CMS.
4. **A full admin backend** — every piece of content on the site is editable, auditable, and publishable from the dashboard.

## Features

### Six-dimension platform evaluation

Every platform gets a composite score (0–100) from six weighted dimensions, with a full audit trail of every score change. The dimensions differ by category, because a casino and an exchange should not be judged the same way:

| Module | Dimensions (weight) |
| --- | --- |
| Centralized exchanges | License 20 · Fund safety 20 · Trading depth 20 · Fees 10 · Product 15 · Support 15 |
| Crypto casinos | License 20 · KYC 15 · UI 10 · Service 10 · Games 20 · Rewards 25 |
| DEX / wallets | Audit 25 · Liquidity 20 · Experience 15 · Fees 10 · Coverage 15 · Community 15 |

Grades: 85+ A · 80+ A- · 75+ B+ · 70+ B · 65+ C+ · 60+ C · below 60 D. Scores, radar charts, and per-dimension evidence are all rendered from the database — no hardcoded ratings.

### Blockchain explorer

- 21 supported chains with independent adapters; a chain that cannot be reached is hidden rather than faked.
- Live prices for BTC, ETH, SOL, TRX, BNB, and TON with stale-data markers and multi-source fallback (CoinGecko, CoinPaprika, Kraken, Binance).
- Block heights, CEX reserve snapshots, and 30-day net-flow data.
- An interactive 3D globe (Three.js) showing platforms as satellites on category orbits, plus a solar-system chain panel.

### Latest updates & announcements

- A collection pipeline polls official announcement pages, blogs, and Telegram channels every 30 minutes, deduplicates, and publishes verified items automatically.
- A separate announcements stream surfaces one recent official announcement per top platform, in Chinese and English.
- Articles CMS with scheduled publishing, review workflow, and 10-language translations.

### Games hub

A new, admin-managed games catalog (`/games`) with lobby, detail pages, and category/supplier management. The catalog only lists real games — when empty it shows an empty state, never placeholder entries.

### Admin backend

- Bilingual (Chinese/English) dashboard: platforms, evaluations, articles, announcements, games, ads, users & roles, and system settings.
- Authentication with PBKDF2 password hashing, 7-day sessions, TOTP MFA (AES-GCM encrypted secrets), and role-based permissions.
- Every admin action is written to an audit log; content changes support review, scheduled publishing, and rollback via database migrations.

### Internationalization

10 languages — Chinese (Simplified & Traditional), English, Korean, Japanese, Arabic (full RTL), Thai, Spanish, French, Russian — selected from the browser locale with a manual override. All UI strings and evaluation content are translated; missing translations fall back gracefully.

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16.4.6 (App Router), React 19.3, TypeScript 5 (strict) |
| Styling | Tailwind CSS 4.3 |
| 3D / maps | Three.js, d3-geo, TopoJSON |
| Runtime | Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`) |
| Database | Cloudflare D1 (SQLite) — schema + migrations in `database/` |
| Storage | Cloudflare R2 (uploads, incremental cache) |
| AI | Cloudflare Workers AI (evaluation translation) |
| Testing | Vitest (~3,000 tests), Playwright (E2E), ESLint 9, Lighthouse |

## Project structure

```text
app/
  [locale]/            # Localized frontend: home, apps, platform/[slug],
                       # explorer, globe, games, articles, announcements,
                       # evaluation, search, account, legal
  admin/               # Admin backend (bilingual)
  api/                 # API routes: market, explorer, evaluation, cms,
                       # admin, cron, uploads, auth
components/            # Shared UI components
lib/                   # Server logic: d1, evaluation, market, chains/*,
                       # ads, affiliate, auth, mfa, cms, i18n
locales/               # 10-language dictionaries (ar, en, es, fr, ja,
                       # ko, ru, th, zh-CN, zh-TW)
database/              # D1 schema + numbered migrations (with rollbacks)
docs/                  # Architecture, deployment, and operations docs
public/                # Static assets: brand, platform art, article covers
scripts/               # Ops scripts: deploy, D1 exec, pre-deploy checks
tests/                 # Vitest suites (245 files)
e2e/                   # Playwright end-to-end tests
```

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in real values (see comments in the file)
npm run dev                  # dev server at http://localhost:3000
```

Notes:

- `npm run dev` runs the UI without D1 bindings. For a full local preview with the database, build and preview through OpenNext:
  ```bash
  npm run cf:build
  npm run cf:preview
  ```
- All secrets live in environment variables or Cloudflare secrets — never in the repo. `.env.example` lists every variable with placeholder values only.
- Database migrations live in `database/` (`migration-NNN-*.sql`, each with a `-ROLLBACK.sql`). Apply them with Wrangler's D1 tooling before deploying.

## Testing

```bash
npm test               # Vitest (unit + integration)
npm run typecheck      # tsc --noEmit
npm run lint           # ESLint
npm run build          # Next.js production build
npm run pre-deploy-check  # route slugs, design tokens, and gates
```

## Deployment

The site deploys to Cloudflare Workers with OpenNext:

```bash
npm run cf:deploy      # opennextjs-cloudflare build + deploy
```

- Worker name `jb8-ai`, D1 database `jb8-ai`, R2 buckets for uploads and incremental cache.
- Cron triggers: every 30 minutes (updates collection) and daily at 02:00 UTC (exchange reserves).
- A staging worker (`jb8-ai-staging`) with its own D1 is used for pre-production verification.
- Environment variables and secrets are set in the Cloudflare Dashboard (Workers → Settings → Variables) or via `wrangler secret put`. See `wrangler.toml` and `.env.example`.

## Data & methodology notes

- Ratings come from the six-dimension framework above, cross-checked against public data, third-party reviews, and user feedback. Advertising partnerships never change a score.
- Reward figures follow each platform's official site; pages carry a "verify on the official site" disclaimer.
- Market data is fetched live from public sources at request time, with stale markers when upstream data is delayed. Nothing is fabricated to fill a gap — unsupported data is hidden or shown as unavailable.
- The catalog is actively curated: platforms that shut down are delisted, and delisted entries stay out unless explicitly re-approved.

## Status

JB8.ai is under active development. The community section is being retired and replaced by the games hub; the article system, announcements, and evaluation data are live in production.
