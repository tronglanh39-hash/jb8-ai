/**
 * POST /api/admin/evaluation/updates/import — 批量导入动态批次（§3.2 格式）。
 * 模式与六维导入 API 一致：先逐项校验、整批拒绝不写半批 → dryRun 只返回
 * 统计 → 提交时逐条定状态（2026-12-02 用户定：实时采集实时发布——
 * verified → published 直接发布；未核实 → draft，永不自动发布）→ 去重
 * （ON CONFLICT(platform_slug, url) DO NOTHING，重导入不重复）→ 写一条
 * update_import 审计 + 通用 audit()。审计 platform_slug 取首条品牌 slug，
 * new_value 写批次摘要（方案 §2.4 二选一之其一）。
 */
import { guard, ok, fail, parseBody, audit, revalidateEvaluationHub, revalidatePlatformDetail } from "../../../_lib";
import type { D1Like } from "@/lib/d1";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";
import { validateUpdatesBatch } from "@/lib/evaluation-updates-import";
import { getAi } from "@/lib/workers-ai";
import {
  enqueueUpdateTranslations,
  translateUpdateToAllLocales,
  UPDATE_TRANSLATION_MAX_SYNC_ITEMS_PER_REQUEST,
} from "@/lib/update-translations";

export const dynamic = "force-dynamic";

/**
 * 采集运行记录（设计文档 §2.3，迁移 071 evaluation_collection_runs）。
 * 每次导入（成功或失败）写一行，公开读只暴露最近一条成功/失败的时间戳
 * （GET /api/evaluation/updates 的 lastCollectedAt / lastRunStatus）。
 * 失败写行本身失败也不阻塞主流程：表未建（迁移 071 未应用）时直接静默，
 * 调用方一律不处理返回值、不 try/catch。
 */
async function recordCollectionRun(
  db: D1Like,
  run: {
    platformSlug: string;
    batch: string;
    status: "success" | "failed";
    published: number;
    draft: number;
    skipped: number;
    error?: string | null;
    runBy: string;
  },
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO evaluation_collection_runs
         (platform_slug, batch, status, items_published, items_draft, items_skipped, error, run_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        run.platformSlug,
        run.batch,
        run.status,
        run.published,
        run.draft,
        run.skipped,
        run.error ?? null,
        run.runBy,
      )
      .run();
  } catch {
    // 写行失败不阻塞导入主流程（表未建时即走这里）。
  }
}

interface AccountRow {
  id: number;
  platformSlug: string;
  channel: string;
  handle: string;
  isOfficial: number;
  autoPublish: number;
}

function accountKey(slug: string, channel: string, handle: string) {
  return `${slug}\n${channel}\n${handle}`;
}

export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  const doc =
    body && typeof body === "object" && !Array.isArray(body) && "doc" in body
      ? (body as Record<string, unknown>).doc
      : body;
  const dryRun =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>).dryRun === true
      : false;
  const v = validateUpdatesBatch(doc);
  const batch =
    doc && typeof doc === "object" && !Array.isArray(doc) && typeof (doc as Record<string, unknown>).batch === "string"
      ? ((doc as Record<string, unknown>).batch as string)
      : "manual";
  if (!v.ok) {
    // 校验失败也记一行 failed（品牌未知时记全站汇总行 slug = ''），失败本身
    // 有记录，前端才能区分“采集失败”和“无新内容”（设计文档 §2.3 / §5.4）。
    await recordCollectionRun(g.db, {
      platformSlug: "",
      batch,
      status: "failed",
      published: 0,
      draft: 0,
      skipped: 0,
      error: v.errors[0]?.slice(0, 200) ?? "校验失败",
      runBy: g.user.email,
    });
    return fail("VALIDATION", v.errors.join("；"), 400);
  }

  try {
    // 账号匹配（本批次涉及的品牌）与已存在 URL（去重）。
    const slugs = [...new Set(v.items.map((i) => i.platformSlug))];
    const placeholders = slugs.map(() => "?").join(",");
    const { results: accountRows } = await g.db
      .prepare(
        `SELECT id, platform_slug AS platformSlug, channel, handle,
          is_official AS isOfficial, auto_publish AS autoPublish
         FROM evaluation_accounts WHERE platform_slug IN (${placeholders})`,
      )
      .bind(...slugs)
      .all<AccountRow>();
    const accounts = new Map<string, AccountRow>();
    for (const a of accountRows) accounts.set(accountKey(a.platformSlug, a.channel, a.handle), a);
    const { results: existingRows } = await g.db
      .prepare(
        `SELECT platform_slug AS platformSlug, url FROM evaluation_updates WHERE platform_slug IN (${placeholders})`,
      )
      .bind(...slugs)
      .all<{ platformSlug: string; url: string }>();
    const existing = new Set(existingRows.map((r) => `${r.platformSlug}\n${r.url}`));

    // 逐条定状态（2026-12-02 用户定：实时采集实时发布——已核实 verified
    // → 导入即 published 直接发布；未核实 → draft，永不自动发布。
    // kind（official/hot）与账号 auto_publish 不再做门控，核实即唯一标准；
    // account 仍匹配，仅用于落库 account_id（前台展示账号名）。
    const plan = v.items.map((item) => {
      const duplicate = existing.has(`${item.platformSlug}\n${item.url}`);
      let account: AccountRow | undefined;
      if (item.accountHandle) {
        account = accounts.get(accountKey(item.platformSlug, item.channel, item.accountHandle));
      }
      const publishable = !duplicate && item.verified;
      return { item, accountId: account?.id ?? null, duplicate, status: publishable ? "published" : "draft" as const };
    });
    const skippedDuplicate = plan.filter((p) => p.duplicate).length + v.duplicateInDoc;
    const publishable = plan.filter((p) => !p.duplicate && p.status === "published").length;
    const drafts = plan.filter((p) => !p.duplicate && p.status === "draft").length;
    const stats = {
      batch,
      items: v.items.length,
      publishable,
      drafts,
      skippedDuplicate,
    };
    if (dryRun) return ok(stats);

    const toInsert = plan.filter((p) => !p.duplicate);
    // 分批写入（每批 ≤50 条），ON CONFLICT 兜底去重（防并发重复）。
    const CHUNK = 50;
    for (let i = 0; i < toInsert.length; i += CHUNK) {
      const chunk = toInsert.slice(i, i + CHUNK);
      await g.db.batch(
        chunk.map((p) =>
          g.db
            .prepare(
              `INSERT INTO evaluation_updates
               (platform_slug, module, account_id, channel, kind, title, summary, url,
                media_url, published_at, status, sort_order, is_pinned, source_batch, verified)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
               ON CONFLICT(platform_slug, url) DO NOTHING`,
            )
            .bind(
              p.item.platformSlug, p.item.module, p.accountId, p.item.channel, p.item.kind,
              p.item.title, p.item.summary, p.item.url, p.item.mediaUrl, p.item.publishedAt,
              p.status, batch, p.item.verified ? 1 : 0,
            ),
        ),
      );
    }
    const first = v.items[0];
    // 发布即译（迁移 080，Workers AI）：新发布的动态同步译完（每请求最多
    // UPDATE_TRANSLATION_MAX_SYNC_ITEMS_PER_REQUEST 条），超出部分插 pending 行
    // 由定时扫补译；AI 不可用时全部插 pending 行。翻译失败不影响导入结果
    // （函数内部兜底不抛错），导入统计口径不变。
    try {
      const publishedPlan = plan.filter((p) => !p.duplicate && p.status === "published");
      if (publishedPlan.length > 0) {
        const orConds = publishedPlan.map(() => "(platform_slug = ? AND url = ?)").join(" OR ");
        const orArgs = publishedPlan.flatMap((p) => [p.item.platformSlug, p.item.url]);
        const { results: insertedRows } = await g.db
          .prepare(
            `SELECT id, title, summary FROM evaluation_updates WHERE ${orConds}`,
          )
          .bind(...orArgs)
          .all<{ id: number; title: string; summary: string | null }>();
        const ai = getAi();
        if (ai) {
          for (const row of insertedRows.slice(0, UPDATE_TRANSLATION_MAX_SYNC_ITEMS_PER_REQUEST)) {
            await translateUpdateToAllLocales(ai, g.db, row);
          }
          for (const row of insertedRows.slice(UPDATE_TRANSLATION_MAX_SYNC_ITEMS_PER_REQUEST)) {
            await enqueueUpdateTranslations(g.db, row);
          }
        } else {
          for (const row of insertedRows) {
            await enqueueUpdateTranslations(g.db, row);
          }
        }
      }
    } catch {
      // 翻译失败不阻塞导入。
    }
    const summary = JSON.stringify({ ...stats, published: publishable, drafts });
    await g.db.batch([
      evalAuditStatement(g.db, {
        platformSlug: first.platformSlug,
        module: first.module,
        action: "update_import",
        fieldName: "batch",
        oldValue: null,
        newValue: summary,
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_updates_import", "evaluation_updates", batch, null, JSON.parse(summary), req);
    if (publishable > 0) {
      revalidateEvaluationHub();
      const publishedSlugs = [...new Set(plan.filter((p) => p.status === "published").map((p) => p.item.platformSlug))];
      for (const slug of publishedSlugs) revalidatePlatformDetail(slug);
    }
    // 成功后写 success 行：每品牌一行（公开读按品牌查）+ 全站汇总行（slug = ''）。
    // v1 无需通知推送层：SSE 服务端每 5 秒轮询 D1 即能发现新已发布行
    // （设计文档 §3.4），不要在这里加 notify 调用，防后人重复做。
    for (const slug of slugs) {
      const rows = plan.filter((p) => p.item.platformSlug === slug);
      await recordCollectionRun(g.db, {
        platformSlug: slug,
        batch,
        status: "success",
        published: rows.filter((p) => !p.duplicate && p.status === "published").length,
        draft: rows.filter((p) => !p.duplicate && p.status === "draft").length,
        skipped: rows.filter((p) => p.duplicate).length,
        runBy: g.user.email,
      });
    }
    await recordCollectionRun(g.db, {
      platformSlug: "",
      batch,
      status: "success",
      published: publishable,
      draft: drafts,
      skipped: skippedDuplicate,
      runBy: g.user.email,
    });
    return ok({ ...stats, published: publishable });
  } catch (e) {
    // 写入异常也记一行 failed（不阻塞错误本身的返回；表未建时写行静默失败）。
    await recordCollectionRun(g.db, {
      platformSlug: "",
      batch,
      status: "failed",
      published: 0,
      draft: 0,
      skipped: 0,
      error: (e instanceof Error ? e.message : String(e)).slice(0, 200),
      runBy: g.user.email,
    });
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
