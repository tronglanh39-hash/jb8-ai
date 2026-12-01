import { NextResponse } from "next/server";
import { getDb, seedIfEmpty } from "@/lib/d1";
import { PLATFORMS, PLATFORM_CATEGORIES } from "@/lib/data/platforms";
import { normalizeAffiliateUrl } from "@/lib/link-fallback";
import { SITES } from "@/lib/data/sites";
import { AD_SLOTS, ADS_SAMPLE } from "@/lib/data/ads";
import { COMMUNITIES } from "@/lib/data/communities";

export const dynamic = "force-dynamic";

// 公开内容短缓存（V3.8 P0-5）：s-maxage=60，与前台 revalidate=60 对齐；
// 后台写后主动失效由 F 组在写接口加 revalidatePath（见协调说明）。
const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30",
};

const TYPES = ["platforms", "fun_sites", "communities", "articles", "ad_slots"] as const;

/**
 * GET /api/content — 公开只读内容接口（前台读取 D1 的统一入口）。
 * ?type=platforms|fun_sites|communities|articles|ad_slots&locale=&category=
 * 有 D1 时读 D1（先 seedIfEmpty）；无 D1 绑定时回退 lib/data/* 静态数据。
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const type = sp.get("type") ?? "platforms";
  const locale = sp.get("locale") ?? "zh-CN";
  const category = sp.get("category") ?? "";
  if (!(TYPES as readonly string[]).includes(type)) {
    return NextResponse.json({ ok: false, error: { code: "VALIDATION", message: `type 须为 ${TYPES.join(" / ")} 之一` } }, { status: 400 });
  }
  const db = getDb();
  if (!db) return NextResponse.json({ ok: true, data: fallback(type, category), source: "static" }, { headers: CACHE_HEADERS });

  try {
    await seedIfEmpty(db);
  } catch {
    return NextResponse.json({ ok: true, data: fallback(type, category), source: "static" }, { headers: CACHE_HEADERS });
  }

  if (type === "platforms") {
    const conds = ["p.deleted_at IS NULL", "p.active = 1"];
    const args: unknown[] = [];
    if (category) { conds.push("p.category = ?"); args.push(category); }
    const { results: platforms } = await db
      .prepare(`SELECT p.*, t.name AS t_name, t.tagline AS t_tagline, t.description AS t_description
        FROM platforms p LEFT JOIN platform_translations t ON t.platform_id = p.id AND t.locale = ? AND t.status = 'published'
        WHERE ${conds.join(" AND ")} ORDER BY p.category, p.sort_order`)
      .bind(locale, ...args).all<Record<string, unknown>>();
    const { results: categories } = await db
      .prepare("SELECT slug, name, description, sort_order FROM platform_categories WHERE active = 1 ORDER BY sort_order")
      .all<Record<string, unknown>>();
    return NextResponse.json({
      ok: true,
      data: {
        categories,
        items: platforms.map((p) => ({
          ...p,
          name: (p.t_name as string) || p.name,
          tagline: (p.t_tagline as string) || p.tagline,
          description: (p.t_description as string) || p.description,
        })),
      },
      source: "d1",
    }, { headers: CACHE_HEADERS });
  }
  if (type === "fun_sites") {
    const conds = ["deleted_at IS NULL", "status = 'approved'"];
    const args: unknown[] = [];
    if (category) { conds.push("category = ?"); args.push(category); }
    const { results } = await db
      .prepare(`SELECT id, slug, title, summary, url, category, cover_color, logo_path, views, likes, featured, sort_order FROM fun_sites WHERE ${conds.join(" AND ")} ORDER BY sort_order, created_at DESC`)
      .bind(...args).all<Record<string, unknown>>();
    return NextResponse.json({ ok: true, data: { items: results }, source: "d1" }, { headers: CACHE_HEADERS });
  }
  if (type === "communities") {
    const { results } = await db.prepare("SELECT slug, name, url, enabled, sort_order, icon FROM communities ORDER BY sort_order").all<Record<string, unknown>>();
    return NextResponse.json({ ok: true, data: { items: results }, source: "d1" }, { headers: CACHE_HEADERS });
  }
  if (type === "articles") {
    // 合并后唯一表 cms_articles / cms_article_translations；响应字段形态不变
    //（title 取已发布翻译 h1，否则 seo_title，否则 slug；body 取 body_markdown）。
    const conds = ["a.deleted_at IS NULL", "a.status = 'published'", "a.category != 'legal'"];
    const args: unknown[] = [];
    if (category) { conds.push("category = ?"); args.push(category); }
    const { results } = await db
      .prepare(`SELECT a.id, a.slug, a.category, a.status, a.author, a.publish_at, a.created_at, a.updated_at, t.h1 AS t_h1, t.seo_title AS t_seo_title, t.body_markdown AS t_body_markdown FROM cms_articles a LEFT JOIN cms_article_translations t ON t.article_id = a.id AND t.locale = ? AND t.status = 'published' WHERE ${conds.join(" AND ")} ORDER BY publish_at DESC`)
      .bind(locale, ...args).all<Record<string, unknown>>();
    return NextResponse.json({
      ok: true,
      data: { items: results.map((a) => ({ ...a, title: (a.t_h1 as string) || (a.t_seo_title as string) || a.slug, body: (a.t_body_markdown as string) || "" })) },
      source: "d1",
    }, { headers: CACHE_HEADERS });
  }
  // ad_slots：广告位 + 该位 active 活动（素材须 approved）。
  const { results: slots } = await db
    .prepare("SELECT id, code, name, placement, sizes, device, active FROM ad_slots WHERE active = 1 ORDER BY code")
    .all<Record<string, unknown>>();
  const { results: campaigns } = await db
    .prepare(`SELECT c.*, cr.title AS creative_title, cr.body AS creative_body, cr.image_url, cr.target_url, cr.advertiser
      FROM ad_campaigns c JOIN ad_creatives cr ON cr.id = c.creative_id AND cr.status = 'approved'
      WHERE c.status = 'active' AND (c.starts_at IS NULL OR datetime(c.starts_at) <= datetime('now')) AND (c.ends_at IS NULL OR datetime(c.ends_at) >= datetime('now'))
      ORDER BY c.priority DESC, c.weight DESC`)
    .all<Record<string, unknown>>();
  return NextResponse.json({ ok: true, data: { items: slots, campaigns }, source: "d1" }, { headers: CACHE_HEADERS });
}

function fallback(type: string, category: string): unknown {
  if (type === "platforms") {
    return {
      categories: PLATFORM_CATEGORIES,
      items: PLATFORMS.filter((p) => p.active && (!category || p.category === category)).map((p) => ({
        id: `seed_${p.slug}`, slug: p.slug, name: p.name, brand_name: p.name, category: p.category,
        tagline: p.tagline, description: p.description, official_url: p.officialUrl,
        affiliate_url: normalizeAffiliateUrl(p.affiliateUrl ?? "", p.officialUrl), brand_color: p.brandColor,
        logo_path: `/platforms/${p.slug}.svg`, logo_kind: "jb8", featured: p.featured ? 1 : 0,
        sort_order: p.sortOrder, active: 1,
      })),
    };
  }
  if (type === "fun_sites") {
    return { items: SITES.filter((s) => s.status === "approved" && (!category || s.category === category)) };
  }
  if (type === "communities") return { items: COMMUNITIES };
  if (type === "articles") return { items: [] };
  return {
    items: AD_SLOTS,
    campaigns: ADS_SAMPLE.map((a) => ({ id: `camp_${a.id}`, name: a.title, creative_title: a.title, creative_body: a.description, target_url: a.targetUrl, advertiser: a.advertiser, status: "active" })),
  };
}
