/**
 * POST /api/admin/evaluation/import — 导入评测数据（JSON 文档）。
 * body = 导入文档本身，或 { doc, dryRun }。
 * 先逐项校验（validateImportDoc），错误整批拒绝不写半批；
 * dryRun 只返回统计不写库；提交时再核对模块维度与库中定义一致，
 * 且整批任一品牌若已发布则整批拒绝（点名）；写入以草稿状态落库，
 * 语句按 ≤50 分批执行，最后写一条 import 审计。
 */
import { guard, ok, fail, parseBody, audit } from "../../_lib";
import { getEvaluationModule } from "@/lib/evaluation";
import { validateImportDoc, type ImportDoc } from "@/lib/evaluation-import";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import { nowIso } from "@/lib/d1";

export const dynamic = "force-dynamic";

const BATCH_SIZE = 50;

export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const docRaw = (body as Record<string, unknown>).doc ?? body;
  const dryRun = (body as Record<string, unknown>).dryRun === true;
  const validation = validateImportDoc(docRaw);
  if (!validation.ok) {
    return fail("VALIDATION", validation.errors.join("\n"), 400);
  }
  const doc = validation.doc as ImportDoc;
  const moduleDef = await getEvaluationModule(g.db, doc.module as "betting" | "cex" | "dex");
  if (!moduleDef) return fail("NOT_FOUND", "模块不存在（迁移 063 未应用）", 404);
  const docKeys = doc.dimensions.map((d) => `${d.key}:${d.weight}`).sort().join(",");
  const dbKeys = moduleDef.dimensions.map((d) => `${d.key}:${d.weight}`).sort().join(",");
  if (docKeys !== dbKeys) {
    return fail("VALIDATION", "导入文档维度/权重与库中模块定义不一致，请先在模块管理中改权重或修正文档", 400);
  }

  const restrictedRows = doc.brands.reduce((n, b) => n + b.restricted.length, 0);
  const supportedRows = doc.brands.reduce((n, b) => n + (b.supported?.length ?? 0), 0);
  const summary = {
    brands: doc.brands.length,
    publishEligible: doc.brands.filter((b) => b.publishEligible).length,
    drafts: doc.brands.filter((b) => !b.publishEligible).length,
    restrictedRows,
    supportedRows,
    reviewDate: doc.reviewDate ?? null,
  };
  if (dryRun) return ok({ dryRun: true, ...summary });

  // 整批任一品牌已发布 → 整批拒绝（点名）。
  const { results: published } = await g.db
    .prepare(
      `SELECT platform_slug FROM evaluation_meta WHERE module = ? AND status = 'published' AND platform_slug IN (${doc.brands.map(() => "?").join(",")})`,
    )
    .bind(doc.module, ...doc.brands.map((b) => b.slug))
    .all<{ platform_slug: string }>();
  if (published.length > 0) {
    return fail(
      "VALIDATION",
      `整批拒绝：以下品牌已发布，重新导入会覆盖已锁定的发布版本：${published.map((p) => p.platform_slug).join("、")}。请先下架再导入。`,
      400,
    );
  }

  const now = nowIso();
  const reviewDate = doc.reviewDate ?? now.slice(0, 10);
  const statements: unknown[] = [];
  for (const b of doc.brands) {
    statements.push(
      g.db
        .prepare(
          `INSERT INTO evaluation_meta
             (platform_slug, module, composite, grade, intro, operator, year,
              license_text, license_status, license_note,
              fund_risk, fund_risk_note, market_share, market_share_note, deposits,
              fund_ref_score, fund_ref_breakdown_json, fund_ref_note, rewards_note, video_url,
              regions_json, restricted_count_label, restricted_note, supported_note,
              review_date, status, published_version, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?)
           ON CONFLICT(platform_slug, module) DO UPDATE SET
             composite = excluded.composite, grade = excluded.grade,
             intro = excluded.intro, operator = excluded.operator, year = excluded.year,
             license_text = excluded.license_text, license_status = excluded.license_status,
             license_note = excluded.license_note,
             fund_risk = excluded.fund_risk, fund_risk_note = excluded.fund_risk_note,
             market_share = excluded.market_share, market_share_note = excluded.market_share_note,
             deposits = excluded.deposits,
             fund_ref_score = excluded.fund_ref_score,
             fund_ref_breakdown_json = excluded.fund_ref_breakdown_json,
             fund_ref_note = excluded.fund_ref_note, rewards_note = excluded.rewards_note,
             video_url = excluded.video_url, regions_json = excluded.regions_json,
             restricted_count_label = excluded.restricted_count_label,
             restricted_note = excluded.restricted_note, supported_note = excluded.supported_note,
             review_date = excluded.review_date, status = 'draft', updated_at = excluded.updated_at`,
        )
        .bind(
          b.slug,
          doc.module,
          b.composite,
          b.grade,
          b.intro ?? null,
          b.operator ?? null,
          b.year ?? null,
          b.licenseText ?? null,
          b.licenseStatus ?? null,
          b.licenseNote ?? null,
          b.fundRisk ?? null,
          b.fundRiskNote ?? null,
          b.marketShare ?? null,
          b.marketShareNote ?? null,
          b.deposits ?? null,
          b.fundRef ?? null,
          b.fundRefBreakdown ? JSON.stringify(b.fundRefBreakdown) : null,
          b.fundRefNote ?? null,
          b.rewardsNote ?? null,
          null,
          b.regions ? JSON.stringify(b.regions) : null,
          b.restrictedCountLabel,
          b.restrictedNote ?? null,
          b.supportedNote ?? null,
          reviewDate,
          now,
        ),
    );
    statements.push(
      g.db.prepare("DELETE FROM evaluation_scores WHERE platform_slug = ? AND module = ?").bind(b.slug, doc.module),
    );
    for (const dim of doc.dimensions) {
      const d = b.dims[dim.key];
      statements.push(
        g.db
          .prepare(
            `INSERT INTO evaluation_scores (platform_slug, module, dimension_key, score, evidence, source, source_type, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(b.slug, doc.module, dim.key, d.score, d.evidence, d.source, d.sourceType ?? null, now),
      );
    }
    statements.push(
      g.db.prepare("DELETE FROM evaluation_countries WHERE platform_slug = ? AND module = ?").bind(b.slug, doc.module),
    );
    for (const [iso, nameZh] of b.restricted) {
      statements.push(
        g.db
          .prepare(
            `INSERT INTO evaluation_countries (platform_slug, module, country_iso, country_name, status, source, note, version_date)
             VALUES (?, ?, ?, ?, 'restricted', NULL, NULL, ?)`,
          )
          .bind(b.slug, doc.module, iso, nameZh, reviewDate),
      );
    }
    for (const [iso, nameZh] of b.supported ?? []) {
      statements.push(
        g.db
          .prepare(
            `INSERT INTO evaluation_countries (platform_slug, module, country_iso, country_name, status, source, note, version_date)
             VALUES (?, ?, ?, ?, 'supported', NULL, NULL, ?)`,
          )
          .bind(b.slug, doc.module, iso, nameZh, reviewDate),
      );
    }
  }
  statements.push(
    evalAuditStatement(g.db, {
      platformSlug: doc.brands[0]?.slug ?? "",
      module: doc.module as "betting" | "cex" | "dex",
      action: "import",
      fieldName: "module",
      oldValue: null,
      newValue: JSON.stringify(summary),
      operator: g.user.email,
    }),
  );
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    await g.db.batch(statements.slice(i, i + BATCH_SIZE));
  }
  await audit(g.db, g.user, "evaluation_import", "evaluation_module", doc.module, null, summary, req);
  return ok({ imported: true, ...summary });
}
