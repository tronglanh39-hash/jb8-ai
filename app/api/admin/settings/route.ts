import { parseMarketCoinDef, MAX_MARKET_COINS } from "@/lib/market";
import {
  HOME_CAROUSEL_CATEGORIES_KEY,
  HOME_FEATURED_REWARD_CATEGORIES_KEY,
  parseHomeCategoryListStrict,
} from "@/lib/site-config";
import { validateSearchWeightSetting } from "@/lib/search";
import { guard, ok, fail, parseBody, asStr, nowIso, audit, revalidateHome } from '../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/settings — 全部 system_settings（键值表）。 */
export async function GET() {
  const g = await guard("settings");
  if ("res" in g) return g.res;
  const { results } = await g.db.prepare("SELECT key, value, updated_at FROM system_settings ORDER BY key").all<Record<string, unknown>>();
  return ok({ items: results });
}

/** PUT /api/admin/settings — 批量写 system_settings：{settings: {key: value}}。 */
export async function PUT(req: Request) {
  const g = await guard("settings", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const settings = (body.settings ?? {}) as Record<string, unknown>;
  const singleKey = asStr(body.key);
  const entries: Array<[string, string]> = [];
  if (singleKey) entries.push([singleKey, asStr(body.value)]);
  for (const [k, v] of Object.entries(settings)) {
    if (typeof k === "string" && k.trim() && typeof v === "string") entries.push([k.trim(), v]);
  }
  if (entries.length === 0) return fail("VALIDATION", "没有可保存的配置项", 400);
  if (entries.some(([k]) => !/^[a-z0-9_]+$/.test(k))) return fail("VALIDATION", "配置键须为小写字母、数字或下划线", 400);
  // 市场行情配置（G3）服务端再校验一次：非法清单/间隔不入库，前台读到的一律是合法值或默认值。
  for (const [k, v] of entries) {
    if (k === "market_coins_default" || k === "market_coins_expanded") {
      if (v.trim() === "") continue; // 空值 = 恢复内置默认清单。
      let arr: unknown;
      try {
        arr = JSON.parse(v);
      } catch {
        return fail("VALIDATION", `${k} 不是合法 JSON`, 400);
      }
      if (!Array.isArray(arr) || arr.length === 0) return fail("VALIDATION", `${k} 须为非空币种数组`, 400);
      if (arr.length > MAX_MARKET_COINS) return fail("VALIDATION", `${k} 最多 ${MAX_MARKET_COINS} 个币种`, 400);
      if (!arr.some((c) => parseMarketCoinDef(c) !== null)) {
        return fail("VALIDATION", `${k} 没有合法币种（每项须含 id、symbol、name）`, 400);
      }
    }
    if (k === "market_refresh_seconds") {
      const n = Number(v.trim());
      if (!Number.isFinite(n) || n < 10 || n > 300) {
        return fail("VALIDATION", "market_refresh_seconds 须为 10–300 秒", 400);
      }
    }
    // 站内搜索配置（G8）服务端再校验一次：范围开关须为 0/1，上限须为 1–50 整数。
    if (k === "search_scope_platforms" || k === "search_scope_community") {
      if (v.trim() !== "0" && v.trim() !== "1") {
        return fail("VALIDATION", `${k} 须为 0 或 1`, 400);
      }
    }
    if (k === "search_limit_platforms" || k === "search_limit_community") {
      const n = Number(v.trim());
      if (!Number.isInteger(n) || n < 1 || n > 50) {
        return fail("VALIDATION", `${k} 须为 1–50 的整数`, 400);
      }
    }
    // 区块链浏览器配置（F1，N15）服务端再校验一次：分页上限与筛选
    // 扫描页数均为 1–50 的整数。
    if (k === "explorer_tx_max_pages" || k === "explorer_tx_filter_scan_pages") {
      const n = Number(v.trim());
      if (!Number.isInteger(n) || n < 1 || n > 50) {
        return fail("VALIDATION", `${k} 须为 1–50 的整数`, 400);
      }
    }
    // 搜索匹配权重（F3 N12）服务端再校验一次：非法值不入库，读到的一律是合法值或默认值。
    const weightError = validateSearchWeightSetting(k, v.trim());
    if (weightError) return fail("VALIDATION", weightError, 400);
    // 首页轮播 / 奖励精选的分类范围（A 组 2026-11-27）：须为已知分类
    // （cex / dex / casino / fun-web）的 JSON 数组；空数组合法
    // （= 该区不展示任何分类）；非法值不入库，前台读到的一律是合法值或默认值。
    if (k === HOME_CAROUSEL_CATEGORIES_KEY || k === HOME_FEATURED_REWARD_CATEGORIES_KEY) {
      if (parseHomeCategoryListStrict(v) === null) {
        return fail("VALIDATION", `${k} 须为分类数组的 JSON（如 ["cex","dex","casino"]），仅允许 cex / dex / casino / fun-web`, 400);
      }
    }
  }
  const { db, user } = g;
  const before: Record<string, string> = {};
  for (const [k] of entries) {
    const row = await db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(k).first<{ value: string }>();
    before[k] = row?.value ?? "";
  }
  for (const [k, v] of entries) {
    await db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
      .bind(k, v, nowIso()).run();
  }
  await audit(db, user, "settings.update", "system_settings", entries.map(([k]) => k).join(","), before, Object.fromEntries(entries), req);
  // 品牌主题 / 市场配置 / 首页轮播与奖励精选范围改完首页下一请求即生效
  // （G1/G3/A 组；revalidateHome 失效各语言首页 page + layout）。
  revalidateHome();
  const { results } = await db.prepare("SELECT key, value, updated_at FROM system_settings ORDER BY key").all<Record<string, unknown>>();
  return ok({ items: results });
}
