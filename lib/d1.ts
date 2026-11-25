/**
 * JB8.ai — D1 access layer.
 *
 * The D1 binding is declared in wrangler.toml as [[d1_databases]] (DB).
 * OpenNext exposes it through getCloudflareContext().env.DB at runtime on
 * Workers. During `next build` / local dev without a binding, getDb() returns
 * null and callers fall back to the static seed data in lib/data/*, so the
 * build never breaks. Admin write APIs refuse to run without a DB.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PLATFORMS, PLATFORM_CATEGORIES } from "./data/platforms";
import { SITES, SITE_CATEGORIES } from "./data/sites";
import { AD_SLOTS, ADS_SAMPLE } from "./data/ads";
import { COMMUNITIES } from "./data/communities";

export interface D1Like {
  prepare(query: string): {
    bind(...args: unknown[]): {
      first<T>(): Promise<T | null>;
      all<T>(): Promise<{ results: T[] }>;
      run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
    };
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
    run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
  };
  batch(statements: unknown[]): Promise<unknown[]>;
}

export function getDb(): D1Like | null {
  try {
    const ctx = getCloudflareContext();
    const db = (ctx.env as unknown as { DB?: D1Like }).DB;
    return db ?? null;
  } catch {
    return null;
  }
}

export function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** One-time seed from the reviewed static seed files. Idempotent. */
export async function seedIfEmpty(db: D1Like): Promise<void> {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM platforms").first<{ n: number }>();
  if (row && row.n > 0) return;
  // Categories (fixed sort order: cex 1, dex 2, casino 3 — categories are
  // admin-editable afterwards via platform_categories).
  for (const c of PLATFORM_CATEGORIES) {
    await db
      .prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES (?, ?, ?, ?, 1)")
      .bind(c.slug, c.name, c.description, c.slug === "cex" ? 1 : c.slug === "dex" ? 2 : 3)
      .run();
  }
  // Platforms: re-number sort_order per category 10/20/30… so it is unique
  // inside each category (fixes Aster vs BC.GAME both = 20 in the old seed).
  const perCat: Record<string, number> = {};
  for (const p of PLATFORMS) {
    perCat[p.category] = (perCat[p.category] ?? 0) + 1;
    const sortOrder = perCat[p.category] * 10;
    await db
      .prepare(
        `INSERT OR IGNORE INTO platforms (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'jb8', 'JB8.ai 二次设计展示素材（首字母标 + 文字字标，不复制官方图形商标）', ?, ?, 1)`,
      )
      .bind(
        `seed_${p.slug}`, p.slug, p.name, p.name, p.category, p.tagline, p.description,
        p.officialUrl, p.affiliateUrl ?? "", p.brandColor, `/platforms/${p.slug}.svg`,
        p.featured ? 1 : 0, sortOrder,
      )
      .run();
    await db
      .prepare("INSERT OR IGNORE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES (?, 'zh-CN', ?, ?, ?, 'published', 1)")
      .bind(`seed_${p.slug}`, p.name, p.tagline, p.description)
      .run();
  }
  for (const c of SITE_CATEGORIES) {
    void c;
  }
  for (const s of SITES) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO fun_sites (id, slug, title, summary, url, category, cover_color, views, likes, featured, status, sort_order, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'approved', ?, 'admin')`,
      )
      .bind(`seed_${s.slug}`, s.slug, s.title, s.summary, s.url, s.category, s.coverColor, s.featured ? 1 : 0, 0)
      .run();
  }
  for (const slot of AD_SLOTS) {
    await db
      .prepare("INSERT OR IGNORE INTO ad_slots (id, code, name, placement, sizes, device, active) VALUES (?, ?, ?, ?, ?, 'all', 1)")
      .bind(slot.id, slot.code, slot.name, slot.placement, JSON.stringify(slot.sizes))
      .run();
  }
  for (const ad of ADS_SAMPLE) {
    const slot = AD_SLOTS.find((s) => s.code === ad.slotCode);
    if (!slot) continue;
    await db
      .prepare(
        `INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status, version)
         VALUES (?, ?, ?, ?, ?, '', ?, 'zh-CN', 'approved', 1)`,
      )
      .bind(ad.id, slot.id, ad.advertiser, ad.title, ad.description, ad.targetUrl)
      .run();
    await db
      .prepare(
        `INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale)
         VALUES (?, ?, ?, ?, 'active', NULL, NULL, 0, 1, 'all', '')`,
      )
      .bind(`camp_${ad.id}`, ad.title, slot.id, ad.id)
      .run();
  }
  for (const c of COMMUNITIES) {
    await db
      .prepare("INSERT OR IGNORE INTO communities (slug, name, url, enabled, sort_order) VALUES (?, ?, ?, ?, ?)")
      .bind(c.slug, c.name, c.url, c.enabled ? 1 : 0, c.sortOrder)
      .run();
  }
  const chains: Array<[string, string, string[]]> = [
    ["btc", "Bitcoin", ["https://blockstream.info/api"]],
    ["eth", "Ethereum", ["https://ethereum.publicnode.com", "https://rpc.ankr.com/eth"]],
    ["tron", "TRON", ["https://api.trongrid.io", "https://api.tronscan.org"]],
    ["bsc", "BNB Smart Chain", ["https://bsc-dataseed.binance.org", "https://bsc.publicnode.com"]],
    ["solana", "Solana", ["https://solana.publicnode.com", "https://rpc.ankr.com/solana", "https://api.mainnet-beta.solana.com"]],
  ];
  for (const [chain, name, urls] of chains) {
    await db
      .prepare("INSERT OR IGNORE INTO browser_chains (chain, name, rpc_urls, status, timeout_ms, cache_ttl_s) VALUES (?, ?, ?, 'active', 8000, 30)")
      .bind(chain, name, JSON.stringify(urls))
      .run();
  }
  const glossary = ["JB8.ai", "Binance", "OKX", "Bybit", "Coinbase", "Kraken", "Upbit", "Bitget", "KuCoin", "Gate.io", "Cwallet", "1inch", "PancakeSwap", "GMX", "Uniswap", "Hyperliquid", "GMGN", "TokenPocket", "imToken", "MetaMask", "Aster", "BC.GAME", "Stake", "Shuffle", "Thrill", "BK8", "BetFury", "Betpanda", "Rainbet", "Cloudbet", "Dexsport", "Roobet", "BTC", "ETH", "USDT", "TRX", "BNB", "SOL", "Etherscan", "CoinGecko", "CoinMarketCap", "DefiLlama", "DEX Screener", "DappRadar", "CryptoPanic", "Telegram", "TikTok", "YouTube", "X", "Facebook", "Instagram", "Threads", "WhatsApp"];
  for (const term of glossary) {
    await db.prepare("INSERT OR IGNORE INTO glossary (term, protected, note) VALUES (?, 1, '专有名词，翻译时不得改动')").bind(term).run();
  }
  await db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES ('default_locale', 'zh-CN')").run();
  await db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES ('fallback_locale', 'zh-CN')").run();
  await db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES ('translation_provider', 'mymemory')").run();
  await db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES ('site_name', 'JB8.ai')").run();
}
