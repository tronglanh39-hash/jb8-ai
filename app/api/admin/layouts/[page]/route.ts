import { guard, ok, fail, parseBody, asStr, audit, nowIso, revalidateHome} from "../../_lib";

export const dynamic = "force-dynamic";

/** 各页面允许的模块（V3.8 第 5.3 节）。 */
export const LAYOUT_MODULES: Record<string, Array<{ id: string; label: string }>> = {
  home: [
    { id: "hero", label: "首页主视觉" },
    { id: "search", label: "链上搜索区" },
    { id: "partners", label: "Partners 轮播" },
    { id: "rewards", label: "奖励精选" },
    { id: "prices", label: "实时价格" },
    { id: "chains", label: "太阳系星轨（支持的链）" },
    { id: "official", label: "资讯精选（官方置顶帖）" },
    { id: "articles", label: "最新文章" },
    { id: "community", label: "社区生态" },
  ],
  apps: [
    { id: "search", label: "搜索框" },
    { id: "categories", label: "类目卡片" },
    { id: "leaderboard", label: "点击榜单" },
    { id: "recommended", label: "推荐平台" },
  ],
  community: [
    { id: "banner", label: "置顶横幅广告" },
    { id: "official", label: "官方置顶帖" },
    { id: "categories", label: "分类导航" },
    { id: "posts", label: "帖子列表" },
  ],
  explorer: [
    { id: "search", label: "地址搜索" },
    { id: "chains", label: "链芯片" },
    { id: "assets", label: "资产总览" },
    { id: "tokens", label: "代币列表" },
    { id: "transactions", label: "交易列表" },
  ],
};

function parseModules(raw: unknown): string[] {
  try {
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(v) ? (v as unknown[]).map(String) : [];
  } catch {
    return [];
  }
}

/**
 * F2 G2（2026-11-28）：把模块列表拆成已知/未知两部分。已移除的模块
 *（如首页的 categories，migration-025 只清了两种默认顺序，自定义排布与
 * 草稿里的残留仍在）不再让保存/发布直接 400，而是自动剔除并返回提示；
 * GET 同时把未知模块暴露给排布页标出、一键隐藏。
 */
function splitModules(modules: string[], page: string): { known: string[]; unknown: string[] } {
  const allowed = new Set(LAYOUT_MODULES[page].map((m) => m.id));
  const known: string[] = [];
  const unknown: string[] = [];
  for (const m of modules) {
    if (allowed.has(m)) known.push(m);
    else if (!unknown.includes(m)) unknown.push(m);
  }
  return { known, unknown };
}

/** GET /api/admin/layouts/[page] — 已发布排布 + 草稿（如有）+ 可用模块。 */
export async function GET(_req: Request, ctx: { params: Promise<{ page: string }> }) {
  const g = await guard("settings");
  if ("res" in g) return g.res;
  const { page } = await ctx.params;
  if (!LAYOUT_MODULES[page]) return fail("VALIDATION", `未知页面：${page}，可选 ${Object.keys(LAYOUT_MODULES).join(" / ")}`, 400);
  const row = await g.db.prepare("SELECT page, modules, status, updated_at FROM page_layouts WHERE page = ?").bind(page).first<Record<string, unknown>>();
  const draftRow = await g.db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(`layout_draft_${page}`).first<{ value: string }>();
  let draft: string[] | null = null;
  if (draftRow) {
    try {
      const parsed = JSON.parse(draftRow.value) as { modules?: unknown };
      draft = Array.isArray(parsed.modules) ? (parsed.modules as string[]) : null;
    } catch {
      draft = null;
    }
  }
  return ok({
    page,
    modules: row ? parseModules(row.modules) : [],
    status: row?.status ?? "draft",
    updated_at: row?.updated_at ?? null,
    draft,
    available: LAYOUT_MODULES[page],
    // F2 G2：已发布排布 / 草稿里的未知模块（已下线，如首页 categories），
    // 排布页据此标出对应行并提供一键隐藏；保存/发布时自动剔除。
    unknown_modules: splitModules(row ? parseModules(row.modules) : [], page).unknown,
    draft_unknown_modules: draft ? splitModules(draft, page).unknown : [],
  });
}

/**
 * PUT /api/admin/layouts/[page] — 保存草稿（不发布）：{modules:[...]}。
 * 草稿存在 system_settings.layout_draft_<page>；发布前前台不受影响。
 */
export async function PUT(req: Request, ctx: { params: Promise<{ page: string }> }) {
  const g = await guard("settings", "write");
  if ("res" in g) return g.res;
  const { page } = await ctx.params;
  if (!LAYOUT_MODULES[page]) return fail("VALIDATION", `未知页面：${page}`, 400);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const rawModules = Array.isArray(body.modules) ? (body.modules as unknown[]).map(String) : null;
  if (!rawModules) return fail("VALIDATION", "modules 须为模块 ID 数组", 400);
  // F2 G2：未知模块自动剔除并返回提示，不再 400（已发布旧排布含 categories
  // 时管理员点保存即报错是缺陷；剔除后草稿即为可发布的干净排布）。
  const { known: modules, unknown: removed } = splitModules(rawModules, page);
  if (new Set(modules).size !== modules.length) return fail("VALIDATION", "模块不能重复", 400);
  const { db, user } = g;
  await db
    .prepare("INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(`layout_draft_${page}`, JSON.stringify({ modules, updated_by: user.email, updated_at: nowIso() }), nowIso())
    .run();
  await audit(db, user, "layout.draft", "page_layouts", page, null, { modules, removed }, req);
  return ok({ page, draft: modules, removed, warning: removed.length > 0 ? `已自动移除失效模块：${removed.join("、")}（该模块已下线，不再渲染）` : null });
}

/**
 * POST /api/admin/layouts/[page] — {action:"publish"} 发布草稿（或直接发布给定 modules）；
 * {action:"discard"} 丢弃草稿；{action:"rollback"} 回滚到上一已发布版本（取最近一次审计的改前值）。
 */
export async function POST(req: Request, ctx: { params: Promise<{ page: string }> }) {
  const g = await guard("settings", "write");
  if ("res" in g) return g.res;
  const { page } = await ctx.params;
  if (!LAYOUT_MODULES[page]) return fail("VALIDATION", `未知页面：${page}`, 400);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const action = asStr(body.action);
  const { db, user } = g;
  const beforeRow = await db.prepare("SELECT page, modules, status FROM page_layouts WHERE page = ?").bind(page).first<Record<string, unknown>>();
  const beforeModules = beforeRow ? parseModules(beforeRow.modules) : [];

  if (action === "discard") {
    await db.prepare("DELETE FROM system_settings WHERE key = ?").bind(`layout_draft_${page}`).run();
    await audit(db, user, "layout.discard_draft", "page_layouts", page, null, { discarded: true }, req);
    return ok({ page, draft: null, modules: beforeModules, status: beforeRow?.status ?? "published" });
  }

  if (action === "rollback") {
    const { results } = await db
      .prepare("SELECT before_json FROM audit_logs WHERE entity = 'page_layouts' AND entity_id = ? AND action = 'layout.publish' ORDER BY created_at DESC LIMIT 1")
      .bind(page)
      .all<{ before_json: string }>();
    if (results.length === 0) return fail("NOT_FOUND", "没有可回滚的上一个已发布版本（无发布审计记录）", 404);
    let prev: string[] = [];
    try {
      const parsed = JSON.parse(results[0].before_json) as { modules?: unknown };
      prev = Array.isArray(parsed.modules) ? (parsed.modules as string[]) : [];
    } catch {
      return fail("VALIDATION", "上一版本记录损坏，无法回滚", 400);
    }
    // F2 G2：回滚目标含已下线模块时同样自动剔除（否则刚回滚完又会 400）。
    const { known: prevKnown, unknown: rollbackRemoved } = splitModules(prev, page);
    prev = prevKnown;
    await db
      .prepare("INSERT INTO page_layouts (page, modules, status, updated_at) VALUES (?, ?, 'published', ?) ON CONFLICT(page) DO UPDATE SET modules = excluded.modules, status = 'published', updated_at = excluded.updated_at")
      .bind(page, JSON.stringify(prev), nowIso())
      .run();
    await db.prepare("DELETE FROM system_settings WHERE key = ?").bind(`layout_draft_${page}`).run();
    await audit(db, user, "layout.rollback", "page_layouts", page, { modules: beforeModules }, { modules: prev, removed: rollbackRemoved }, req);
    revalidateHome();
    return ok({ page, modules: prev, status: "published", draft: null, removed: rollbackRemoved, warning: rollbackRemoved.length > 0 ? `回滚版本含已下线模块，已自动移除：${rollbackRemoved.join("、")}` : null });
  }

  if (action === "publish") {
    let rawModules: string[] | null = null;
    if (Array.isArray(body.modules)) {
      rawModules = (body.modules as unknown[]).map(String);
    } else {
      const draftRow = await db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(`layout_draft_${page}`).first<{ value: string }>();
      if (draftRow) {
        try {
          const parsed = JSON.parse(draftRow.value) as { modules?: unknown };
          rawModules = Array.isArray(parsed.modules) ? (parsed.modules as string[]) : null;
        } catch {
          rawModules = null;
        }
      }
    }
    if (!rawModules) return fail("VALIDATION", "没有草稿可发布：请先保存草稿，或在请求中直接传 modules", 400);
    // F2 G2：与 PUT 同口径，未知模块自动剔除并返回提示，不再 400。
    const { known: modules, unknown: removed } = splitModules(rawModules, page);
    if (new Set(modules).size !== modules.length) return fail("VALIDATION", "模块不能重复", 400);
    await db
      .prepare("INSERT INTO page_layouts (page, modules, status, updated_at) VALUES (?, ?, 'published', ?) ON CONFLICT(page) DO UPDATE SET modules = excluded.modules, status = 'published', updated_at = excluded.updated_at")
      .bind(page, JSON.stringify(modules), nowIso())
      .run();
    await db.prepare("DELETE FROM system_settings WHERE key = ?").bind(`layout_draft_${page}`).run();
    await audit(db, user, "layout.publish", "page_layouts", page, { modules: beforeModules }, { modules, removed }, req);
    revalidateHome();
    return ok({ page, modules, status: "published", draft: null, removed, warning: removed.length > 0 ? `已自动移除失效模块：${removed.join("、")}（该模块已下线，不再渲染）` : null });
  }
  return fail("VALIDATION", "action 须为 publish / discard / rollback", 400);
}
