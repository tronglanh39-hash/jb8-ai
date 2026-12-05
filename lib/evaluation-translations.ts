/**
 * 六维评测内容译文读取（evaluation_translations 表，迁移 074）。
 *
 * 前台按语种取译文、缺译文回退中文原文：表不存在、库为空、行缺失时一律
 * 返回空 Map，不抛错（迁移未应用时前台永不崩）。zh-CN 为原文，不查表。
 * 资金风险 5 值不走本表（CTO 2026-12-02：只走词典 evaluation.fundRisk*）。
 */
import type { D1Like } from "./d1";

export type EvalTranslationScope =
  | { kind: "brand"; entityKey: string; module: string }
  | { kind: "history_snapshot"; entityKey: string };

/** 译文行 key：`${entityType}|${entityKey}|${module}|${field}`。 */
export function evalTranslationKey(
  entityType: string,
  entityKey: string,
  module: string,
  field: string,
): string {
  return `${entityType}|${entityKey}|${module}|${field}`;
}

/**
 * 批量查某实体在某语种的已发布译文（一次查全该品牌行 / 该快照 note）。
 * db 为 null、表不存在、查询失败时返回空 Map；zh-CN 直接返回空 Map。
 */
export async function getEvalTranslations(
  db: D1Like | null,
  locale: string,
  scope: EvalTranslationScope,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!db || !locale || locale === "zh-CN") return out;
  const entityType = scope.kind;
  const entityKey = scope.entityKey;
  const moduleId = scope.kind === "brand" ? scope.module : "";
  try {
    const { results } = await db
      .prepare(
        `SELECT entity_type, entity_key, module, field, text FROM evaluation_translations
         WHERE status = 'published' AND locale = ? AND entity_type = ? AND entity_key = ? AND module = ?`,
      )
      .bind(locale, entityType, entityKey, moduleId)
      .all<Record<string, unknown>>();
    for (const r of results) {
      out.set(
        evalTranslationKey(
          r.entity_type as string,
          r.entity_key as string,
          r.module as string,
          r.field as string,
        ),
        r.text as string,
      );
    }
  } catch {
    return out;
  }
  return out;
}

/** 某品牌在某语种的译文（intro / 受限标签 / 受限备注 / evidence:<dimKey>）。 */
export function getBrandTranslation(
  translations: Map<string, string>,
  slug: string,
  module: string,
  field: string,
): string | undefined {
  return translations.get(evalTranslationKey("brand", slug, module, field));
}

/** 某历史快照在某语种的说明译文。 */
export function getHistorySnapshotNote(
  translations: Map<string, string>,
  snapshotId: string,
): string | undefined {
  return translations.get(evalTranslationKey("history_snapshot", snapshotId, "", "note"));
}
