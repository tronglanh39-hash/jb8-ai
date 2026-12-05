/**
 * POST /api/admin/evaluation/accounts/import — 批量导入 accounts.json（§3.1 格式）。
 * 模式与动态导入一致：先逐项校验、整批拒绝不写半批 → dryRun 只返回统计 →
 * 提交时重复 (platform_slug, channel, handle) 更新（ON CONFLICT DO UPDATE），
 * 不报错、不重复建行。v1 导入数据填充的 349 条 accounts.json；
 * 赌场 15 家后续以补充批次 v1.1 再导（同一接口，upsert 幂等）。
 * 审计：一条 account_create（fieldName=import，new_value 写批次摘要）。
 */
import { guard, ok, fail, parseBody, audit } from "../../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { isUpdatesUnavailableError } from "@/lib/evaluation-updates";
import { validateAccountsDoc } from "@/lib/evaluation-updates-import";

export const dynamic = "force-dynamic";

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
  const v = validateAccountsDoc(doc);
  if (!v.ok) return fail("VALIDATION", v.errors.join("；"), 400);

  try {
    // 账号表规模小（v1 仅 349 行），直接读全量键集做 inserted/updated 判定。
    const { results: existingRows } = await g.db
      .prepare(`SELECT platform_slug AS platformSlug, channel, handle FROM evaluation_accounts`)
      .all<{ platformSlug: string; channel: string; handle: string }>();
    const existing = new Set(
      existingRows.map((r) => `${r.platformSlug}\n${r.channel}\n${r.handle}`),
    );
    const inserted = v.accounts.filter(
      (a) => !existing.has(`${a.platformSlug}\n${a.channel}\n${a.handle}`),
    ).length;
    const updated = v.accounts.length - inserted;
    const stats = {
      accounts: v.accounts.length,
      inserted,
      updated,
      duplicateInDoc: v.duplicateInDoc,
      warnings: v.warnings,
    };
    if (dryRun) return ok(stats);

    const CHUNK = 50;
    for (let i = 0; i < v.accounts.length; i += CHUNK) {
      const chunk = v.accounts.slice(i, i + CHUNK);
      await g.db.batch(
        chunk.map((a) =>
          g.db
            .prepare(
              `INSERT INTO evaluation_accounts
               (platform_slug, module, channel, handle, url, display_name, is_official, auto_publish, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(platform_slug, channel, handle) DO UPDATE SET
                 module = excluded.module, url = excluded.url,
                 display_name = excluded.display_name, is_official = excluded.is_official,
                 auto_publish = excluded.auto_publish, status = excluded.status,
                 updated_at = datetime('now')`,
            )
            .bind(
              a.platformSlug, a.module, a.channel, a.handle, a.url, a.displayName,
              a.isOfficial ? 1 : 0, a.autoPublish ? 1 : 0, a.status,
            ),
        ),
      );
    }
    const first = v.accounts[0];
    const summary = JSON.stringify(stats);
    await g.db.batch([
      evalAuditStatement(g.db, {
        platformSlug: first.platformSlug,
        module: first.module,
        action: "account_create",
        fieldName: "import",
        oldValue: null,
        newValue: summary,
        operator: g.user.email,
      }),
    ]);
    await audit(g.db, g.user, "evaluation_accounts_import", "evaluation_accounts", "accounts.json", null, JSON.parse(summary), req);
    return ok(stats);
  } catch (e) {
    if (isUpdatesUnavailableError(e)) {
      return fail("MIGRATION", "迁移 066 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
