/**
 * 六维评测 — 后台写操作共享辅助（仅供 app/api/admin/evaluation/** 使用）。
 * 写操作与 evaluation_audit 行同批提交（D1 batch）；同时调用方另行写
 * 通用 audit_logs（app/api/admin/_lib.ts 的 audit()）。
 * 发布资格 = 站内品牌（platforms 表有该 slug）；BitStarz / Kings.game
 * 不在站内，发布 API 拒绝发布未上架品牌（D2）。
 */
import {
  computeComposite,
  getEvaluationModule,
  gradeFor,
  recomputeBrandComposite,
  type Grade,
  type ModuleId,
} from "./evaluation";
import type { D1Like } from "./d1";

export interface EvalAuditInput {
  platformSlug: string | null;
  module: ModuleId;
  action: string;
  fieldName?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  operator: string;
  reason?: string | null;
}

export function evalAuditStatement(db: D1Like, input: EvalAuditInput) {
  return db
    .prepare(
      "INSERT INTO evaluation_audit (platform_slug, module, action, field_name, old_value, new_value, operator, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      input.platformSlug,
      input.module,
      input.action,
      input.fieldName ?? null,
      input.oldValue ?? null,
      input.newValue ?? null,
      input.operator,
      input.reason ?? null,
    );
}

/** 该品牌是否已上架（platforms 表有该 slug）——发布资格判定。 */
export async function isBrandOnSite(db: D1Like, slug: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS x FROM platforms WHERE slug = ? AND deleted_at IS NULL")
    .bind(slug)
    .first<{ x: number }>();
  return !!row;
}

/** 品牌在某模块的发布前完整性校验：6 维齐全（分/证据/来源）+ 牌照真实性 + 资金风险。 */
export async function checkPublishReady(
  db: D1Like,
  module: ModuleId,
  slug: string,
): Promise<string[]> {
  const problems: string[] = [];
  const moduleDef = await getEvaluationModule(db, module);
  if (!moduleDef) {
    problems.push("模块不存在");
    return problems;
  }
  const { results } = await db
    .prepare(
      "SELECT dimension_key, score, evidence, source FROM evaluation_scores WHERE platform_slug = ? AND module = ?",
    )
    .bind(slug, module)
    .all<Record<string, unknown>>();
  const byKey = new Map(results.map((r) => [r.dimension_key as string, r]));
  for (const d of moduleDef.dimensions) {
    const row = byKey.get(d.key);
    if (!row) {
      problems.push(`维度缺失：${d.name}`);
      continue;
    }
    if (typeof row.score !== "number" || row.score < 0 || row.score > 100) {
      problems.push(`维度分数非法：${d.name}`);
    }
    if (!row.evidence || String(row.evidence).trim() === "") problems.push(`维度证据缺失：${d.name}`);
    if (!row.source || String(row.source).trim() === "") problems.push(`维度来源缺失：${d.name}`);
  }
  const meta = await db
    .prepare(
      "SELECT license_status, fund_risk FROM evaluation_meta WHERE platform_slug = ? AND module = ?",
    )
    .bind(slug, module)
    .first<Record<string, unknown>>();
  if (!meta) {
    problems.push("品牌元数据缺失");
    return problems;
  }
  if (!meta.license_status) problems.push("牌照真实性未填");
  if (!meta.fund_risk) problems.push("资金风险未填");
  return problems;
}

/**
 * 重算某品牌综合分与评级。锁定规则（PLAN §4）：已发布品牌的锁定值在重新
 * 发布前不得被改分/改权重覆盖——此时只返回重算值、不写回；草稿行才写回。
 */
export async function refreshDraftComposite(
  db: D1Like,
  module: ModuleId,
  slug: string,
): Promise<{ composite: number; grade: Grade; locked: boolean } | null> {
  const recomputed = await recomputeBrandComposite(db, module, slug);
  if (!recomputed) return null;
  const meta = await db
    .prepare("SELECT status FROM evaluation_meta WHERE platform_slug = ? AND module = ?")
    .bind(slug, module)
    .first<{ status: string }>();
  if (!meta) return null;
  if (meta.status === "published") return { ...recomputed, locked: true };
  await db
    .prepare("UPDATE evaluation_meta SET composite = ?, grade = ?, updated_at = datetime('now') WHERE platform_slug = ? AND module = ?")
    .bind(recomputed.composite, recomputed.grade, slug, module)
    .run();
  return { ...recomputed, locked: false };
}

/** 发布：校验齐全 → 锁定综合分/评级/版本号/发布时间。调用方须先做发布资格检查。 */
export async function publishBrand(
  db: D1Like,
  module: ModuleId,
  slug: string,
  operator: string,
): Promise<{ composite: number; grade: Grade; version: number }> {
  const problems = await checkPublishReady(db, module, slug);
  if (problems.length > 0) {
    throw new Error(`发布校验未通过：${problems.join("；")}`);
  }
  const recomputed = await recomputeBrandComposite(db, module, slug);
  if (!recomputed) throw new Error("无评分数据，无法发布");
  const meta = await db
    .prepare("SELECT published_version FROM evaluation_meta WHERE platform_slug = ? AND module = ?")
    .bind(slug, module)
    .first<{ published_version: number }>();
  const version = (meta?.published_version ?? 0) + 1;
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        "UPDATE evaluation_meta SET composite = ?, grade = ?, status = 'published', published_version = ?, published_at = ?, updated_at = datetime('now') WHERE platform_slug = ? AND module = ?",
      )
      .bind(recomputed.composite, recomputed.grade, version, now, slug, module),
    evalAuditStatement(db, {
      platformSlug: slug,
      module,
      action: "publish",
      oldValue: null,
      newValue: JSON.stringify({ composite: recomputed.composite, grade: recomputed.grade, version }),
      operator,
    }),
  ]);
  return { ...recomputed, version };
}

/** 下架回草稿（前台立即不可见）。 */
export async function unpublishBrand(
  db: D1Like,
  module: ModuleId,
  slug: string,
  operator: string,
): Promise<void> {
  const meta = await db
    .prepare("SELECT status FROM evaluation_meta WHERE platform_slug = ? AND module = ?")
    .bind(slug, module)
    .first<{ status: string }>();
  if (!meta) throw new Error("品牌不存在");
  await db.batch([
    db
      .prepare("UPDATE evaluation_meta SET status = 'draft', updated_at = datetime('now') WHERE platform_slug = ? AND module = ?")
      .bind(slug, module),
    evalAuditStatement(db, {
      platformSlug: slug,
      module,
      action: "unpublish",
      oldValue: meta.status,
      newValue: "draft",
      operator,
    }),
  ]);
}

/** 保存某模块维度与权重（合计必须 100）→ 重算该模块全部综合分与评级 → 审计。 */
export async function saveModuleDimensions(
  db: D1Like,
  module: ModuleId,
  dimensions: Array<{ key: string; name: string; weight: number }>,
  operator: string,
): Promise<{ recomputed: number }> {
  const moduleDef = await getEvaluationModule(db, module);
  if (!moduleDef) throw new Error("模块不存在");
  const oldJson = JSON.stringify(moduleDef.dimensions);
  const newJson = JSON.stringify(dimensions);
  const stmts: unknown[] = [
    db
      .prepare("UPDATE evaluation_modules SET dimensions_json = ?, updated_at = datetime('now') WHERE module = ?")
      .bind(newJson, module),
  ];
  // 重算该模块全部品牌（草稿与已发布均重算锁定值；已发布品牌改权重后须重新发布才生效——
  // 此处只更新 composite/grade 列，不改 published_version；前台读锁定值，发布后才刷新。
  // 为避免已发布品牌在未重新发布时显示新旧混杂的值，重算仅写回草稿行；已发布行保持锁定值。
  const { results } = await db
    .prepare("SELECT platform_slug FROM evaluation_meta WHERE module = ? AND status = 'draft'")
    .bind(module)
    .all<{ platform_slug: string }>();
  for (const row of results) {
    const { results: scores } = await db
      .prepare("SELECT dimension_key, score FROM evaluation_scores WHERE platform_slug = ? AND module = ?")
      .bind(row.platform_slug, module)
      .all<Record<string, unknown>>();
    if (scores.length === 0) continue;
    const byKey = new Map(scores.map((r) => [r.dimension_key as string, Number(r.score)]));
    const composite = computeComposite(
      dimensions.map((d) => ({ score: byKey.get(d.key) ?? 0, weight: d.weight })),
    );
    const grade = gradeFor(composite, moduleDef.gradeScale);
    stmts.push(
      db
        .prepare("UPDATE evaluation_meta SET composite = ?, grade = ?, updated_at = datetime('now') WHERE platform_slug = ? AND module = ?")
        .bind(composite, grade, row.platform_slug, module),
    );
  }
  stmts.push(
    evalAuditStatement(db, {
      platformSlug: null,
      module,
      action: "weights_update",
      oldValue: oldJson,
      newValue: newJson,
      operator,
    }),
  );
  await db.batch(stmts);
  return { recomputed: results.length };
}
