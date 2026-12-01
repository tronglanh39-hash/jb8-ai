/**
 * POST /api/admin/evaluation/updates/import — 批量导入动态批次（§3.2 格式）。
 * 模式与六维导入 API 一致：先逐项校验、整批拒绝不写半批 → dryRun 只返回
 * 统计 → 提交时按账号设置逐条定状态（§1.3：已登记官方账号 + verified +
 * auto_publish → published；其余 → draft）→ 去重
 * （ON CONFLICT(platform_slug, url) DO NOTHING，重导入不重复）→ 写一条
 * update_import 审计 + 通用 audit()。审计 platform_slug 取首条品牌 slug，
 * new_value 写批次摘要（方案 §2.4 二选一之其一）。
 */
import { guard, ok, fail, parseBody, audit, revalidateEvaluationHub, revalidatePlatformDetail } from "../../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";
import { validateUpdatesBatch } from "@/lib/evaluation-updates-import";

export const dynamic = "force-dynamic";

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
  const g = await guard();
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
  if (!v.ok) return fail("VALIDATION", v.errors.join("；"), 400);
  const batch = (doc as Record<string, unknown>).batch as string;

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

    // 逐条定状态（§1.3 自动发布规则）。
    const plan = v.items.map((item) => {
      const duplicate = existing.has(`${item.platformSlug}\n${item.url}`);
      let account: AccountRow | undefined;
      if (item.accountHandle) {
        account = accounts.get(accountKey(item.platformSlug, item.channel, item.accountHandle));
      }
      const publishable =
        !duplicate &&
        item.kind === "official" &&
        item.verified &&
        account !== undefined &&
        account.isOfficial === 1 &&
        account.autoPublish === 1;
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
    return ok({ ...stats, published: publishable });
  } catch (e) {
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
