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
import { AD_SLOTS } from "./data/ads";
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

/**
 * 是否“缺列”错误（F3，2026-11-28）：查询引用了迁移尚未应用的列时
 * SQLite/D1 报 `no such column: <列>`。读路径遇此错误时回退到无该列
 * 的查询（旧库兼容；新列视为 NULL），而不是 500——部署顺序（先应用
 * 迁移再部署代码，见 docs/DEPLOY_CLOUDFLARE.md）之外，旧夹具/旧库
 * 也能继续工作。写路径遇此错误且要写的值为空时同样可回退；要写
 * 非空值时须报 503 提示先应用迁移，不得静默丢弃用户输入。
 */
export function isMissingColumnError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  // 读路径：`no such column: <列>`；写路径（INSERT/UPDATE 引用不存在的列）：
  // `table <表> has no column named <列>`。
  return /no such column|has no column named/i.test(m);
}

/**
 * 已确认非空的 D1 实例（D1 读量压量，2026-12-05）：seedIfEmpty 每次都
 * SELECT COUNT(*) FROM platforms（56 行），每天约 4,441 次，约 245,000 行/日。
 * Workers 每 isolate 的 env.DB 是同一对象，COUNT > 0 确认非空后记 flag，
 * 之后同 db 对象直接 return；表为空时永远走原检查 + seeding 流程、不记 flag。
 * WeakMap 以 db 对象为 key：测试里每个 fake D1 是新对象，每次都重新检查，
 * 测试行为不变；且不用模块级 boolean 全局缓存（会污染跨测试的空库用例）。
 */
const seededDbs = new WeakMap<object, boolean>();

/** One-time seed from the reviewed static seed files. Idempotent. */
export async function seedIfEmpty(db: D1Like): Promise<void> {
  if (seededDbs.has(db)) return;
  const row = await db.prepare("SELECT COUNT(*) AS n FROM platforms").first<{ n: number }>();
  if (row && row.n > 0) {
    seededDbs.set(db, true);
    return;
  }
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
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        `seed_${p.slug}`, p.slug, p.name, p.name, p.category, p.tagline, p.description,
        p.officialUrl, p.affiliateUrl ?? "", p.brandColor, p.logoPath ?? `/platforms/${p.slug}.svg`,
        p.logoKind ?? "jb8",
        p.logoSource ?? "JB8.ai 二次设计展示素材（首字母标 + 文字字标，不复制官方图形商标）",
        p.featured ? 1 : 0, sortOrder, p.active ? 1 : 0,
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
  // 注意（2026-11-25 质量审计）：不再往 ad_creatives/ad_campaigns 里种任何
  // 示例广告。广告只由后台人工创建；无广告时前台广告位直接隐藏。
  // 旧代码曾把 ADS_SAMPLE（含虚构“示例广告主”）INSERT OR IGNORE 进空库，
  // 等于用假广告主冒充真实投放，已删除。广告位定义（AD_SLOTS）仍正常种。
  for (const c of COMMUNITIES) {
    await db
      .prepare("INSERT OR IGNORE INTO communities (slug, name, url, enabled, sort_order, icon) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(c.slug, c.name, c.url, c.enabled ? 1 : 0, c.sortOrder, c.icon)
      .run();
  }
  const chains: Array<[string, string, string[]]> = [
    ["btc", "Bitcoin", ["https://blockstream.info/api", "https://mempool.space/api", "https://btcscan.org/api"]],
    ["eth", "Ethereum", ["https://ethereum.publicnode.com", "https://eth.drpc.org", "https://1rpc.io/eth"]],
    ["tron", "TRON", ["https://api.trongrid.io", "https://apilist.tronscanapi.com"]],
    ["bsc", "BNB Smart Chain", ["https://bsc-dataseed.binance.org", "https://bsc.publicnode.com"]],
    ["solana", "Solana", ["https://solana.publicnode.com", "https://api.mainnet-beta.solana.com"]],
  ];
  for (const [chain, name, urls] of chains) {
    await db
      .prepare("INSERT OR IGNORE INTO browser_chains (chain, name, rpc_urls, status, timeout_ms, cache_ttl_s) VALUES (?, ?, ?, 'active', 8000, 30)")
      .bind(chain, name, JSON.stringify(urls))
      .run();
  }
  const glossary = ["JB8.ai", "Binance", "OKX", "Bybit", "Coinbase", "Kraken", "Upbit", "Bitget", "KuCoin", "Gate.io", "Cwallet", "1inch", "Pancake", "GMX", "Uniswap", "Hyperliquid", "TokenPocket", "imToken", "MetaMask", "Aster", "BC.GAME", "Stake", "Shuffle", "Thrill", "BetFury", "Betpanda", "Rainbet", "Cloudbet", "Dexsport", "Roobet", "BTC", "ETH", "USDT", "TRX", "BNB", "SOL", "Etherscan", "CoinGecko", "CoinMarketCap", "DefiLlama", "DEX Screener", "DappRadar", "CryptoPanic", "Telegram", "TikTok", "YouTube", "X", "Facebook", "Instagram", "Threads", "WhatsApp"];
  for (const term of glossary) {
    await db.prepare("INSERT OR IGNORE INTO glossary (term, protected, note) VALUES (?, 1, '专有名词，翻译时不得改动')").bind(term).run();
  }
  // 旧独立键 default_locale / fallback_locale 自 F 组 2026-11-26（G2 统一）起
  // 不再播种：它们从未被任何代码读取，与 language_settings JSON 并存只会
  // 造成“两处默认值不一致”的混乱；唯一事实来源是 language_settings
  //（lib/site-config.ts getLanguageSettings）。历史库里的旧行视为遗留，不再读取。
  await db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES ('translation_provider', 'mymemory')").run();
  await db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES ('site_name', 'JB8.ai')").run();
  // 市场行情后台配置（G3，2026-11-26）：币种清单与刷新间隔；空字符串 = 用内置默认。
  // 种子只在空库时跑（本函数开头即 return），已有库缺键时 getMarketConfig 回默认，
  // 管理员在系统设置页首次保存后即建键——无须迁移。
  await db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES ('market_coins_default', '')").run();
  await db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES ('market_coins_expanded', '')").run();
  await db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES ('market_refresh_seconds', '30')").run();
}
