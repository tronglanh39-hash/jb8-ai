/**
 * GET /api/admin/evaluation/translations — 评测内容译文列表（迁移 074）。
 * ?entityType=brand|fund_risk|history_snapshot&entityKey=&module=&field=&locale=&status=&page=&limit=。
 * PUT /api/admin/evaluation/translations — 新增 / 修改一条译文（upsert，按唯一键
 * (entity_type, entity_key, module, field, locale)；写 evaluation_audit，action=translation_upsert）。
 * 资金风险 5 值不走本表（只走词典 evaluation.fundRisk*），PUT 拒绝 fund_risk 行。
 * 迁移 074 未应用时：GET 返回空页（与六维后台的缺表回退同约定），PUT 返回 503。
 */
import { guard, ok, fail, pageParams, pageResult, parseBody, asStr, audit } from "../../_lib";
import { evalAuditStatement } from "@/lib/evaluation-admin";
import type { ModuleId } from "@/lib/evaluation";

export const dynamic = "force-dynamic";

const VALID_ENTITY_TYPES = ["brand", "fund_risk", "history_snapshot"] as const;
const VALID_MODULES: ModuleId[] = ["betting", "cex", "dex"];
const VALID_LOCALES = ["en", "ja", "ko", "zh-TW", "th", "es", "fr", "ar", "ru"];
const VALID_STATUSES = ["draft", "reviewed", "published"] as const;
const BRAND_FIELDS = ["intro", "restricted_count_label", "restricted_note", "license_note", "rewards_note", "market_share_note", "fund_ref_note"] as const;

/** 迁移未应用（缺表）时回退，不抛错。 */
function isUnavailableError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /no such table/i.test(m);
}

const ROW_SELECT = `SELECT id, entity_type AS entityType, entity_key AS entityKey, module,
  field, locale, text, status, source, created_at AS createdAt, updated_at AS updatedAt
  FROM evaluation_translations`;

export async function GET(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const entityType = asStr(sp.get("entityType"));
  const entityKey = asStr(sp.get("entityKey"));
  const moduleId = asStr(sp.get("module"));
  const field = asStr(sp.get("field"));
  const locale = asStr(sp.get("locale"));
  const status = asStr(sp.get("status"));
  if (entityType && !(VALID_ENTITY_TYPES as readonly string[]).includes(entityType)) {
    return fail("VALIDATION", "entityType 须为 brand / fund_risk / history_snapshot", 400);
  }
  if (moduleId && !(VALID_MODULES as readonly string[]).includes(moduleId)) {
    return fail("VALIDATION", "module 须为 betting / cex / dex", 400);
  }
  if (locale && !VALID_LOCALES.includes(locale)) {
    return fail("VALIDATION", "locale 须为 9 个非中文语种之一", 400);
  }
  if (status && !(VALID_STATUSES as readonly string[]).includes(status)) {
    return fail("VALIDATION", "status 须为 draft / reviewed / published", 400);
  }
  const { page, limit, offset } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  if (entityType) { conds.push("entity_type = ?"); args.push(entityType); }
  if (entityKey) { conds.push("entity_key = ?"); args.push(entityKey); }
  if (moduleId) { conds.push("module = ?"); args.push(moduleId); }
  if (field) { conds.push("field = ?"); args.push(field); }
  if (locale) { conds.push("locale = ?"); args.push(locale); }
  if (status) { conds.push("status = ?"); args.push(status); }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  try {
    const total = await g.db
      .prepare(`SELECT COUNT(*) AS c FROM evaluation_translations ${where}`)
      .bind(...args)
      .first<{ c: number }>();
    const { results } = await g.db
      .prepare(
        `${ROW_SELECT} ${where} ORDER BY entity_type, entity_key, module, field, locale LIMIT ? OFFSET ?`,
      )
      .bind(...args, limit, offset)
      .all<Record<string, unknown>>();
    return ok(pageResult(results, total?.c ?? 0, page, limit));
  } catch (e) {
    if (isUnavailableError(e)) return ok(pageResult([], 0, page, limit));
    throw e;
  }
}

export async function PUT(req: Request) {
  const g = await guard("translations", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const entityType = asStr(body.entityType);
  const entityKey = asStr(body.entityKey);
  const moduleId = asStr(body.module) || "";
  const field = asStr(body.field);
  const locale = asStr(body.locale);
  const text = asStr(body.text);
  const status = asStr(body.status) || "published";
  if (!(VALID_ENTITY_TYPES as readonly string[]).includes(entityType)) {
    return fail("VALIDATION", "entityType 须为 brand / fund_risk / history_snapshot", 400);
  }
  if (!entityKey) return fail("VALIDATION", "entityKey 不能为空", 400);
  if (!field) return fail("VALIDATION", "field 不能为空", 400);
  if (!VALID_LOCALES.includes(locale)) {
    return fail("VALIDATION", "locale 须为 9 个非中文语种之一（zh-CN 为原文，不存行）", 400);
  }
  if (!text) return fail("VALIDATION", "text 不能为空", 400);
  if (!(VALID_STATUSES as readonly string[]).includes(status)) {
    return fail("VALIDATION", "status 须为 draft / reviewed / published", 400);
  }
  // 资金风险只走词典，不进翻译表（CTO 2026-12-02）。
  if (entityType === "fund_risk") {
    return fail("VALIDATION", "资金风险只走词典 evaluation.fundRisk*，不写翻译表", 400);
  }
  if (entityType === "brand") {
    if (!(VALID_MODULES as readonly string[]).includes(moduleId)) {
      return fail("VALIDATION", "brand 行的 module 须为 betting / cex / dex", 400);
    }
    const fieldOk =
      (BRAND_FIELDS as readonly string[]).includes(field) || field.startsWith("evidence:");
    if (!fieldOk) {
      return fail("VALIDATION", "brand 行的 field 须为 intro / restricted_count_label / restricted_note / license_note / rewards_note / market_share_note / fund_ref_note / evidence:<dimKey>", 400);
    }
  } else {
    // history_snapshot：module 为空，field 固定为 note。
    if (moduleId !== "") return fail("VALIDATION", "history_snapshot 行的 module 须为空", 400);
    if (field !== "note") return fail("VALIDATION", "history_snapshot 行的 field 须为 note", 400);
  }
  try {
    const existing = await g.db
      .prepare(
        `SELECT text, status FROM evaluation_translations
         WHERE entity_type = ? AND entity_key = ? AND module = ? AND field = ? AND locale = ?`,
      )
      .bind(entityType, entityKey, moduleId, field, locale)
      .first<Record<string, unknown>>();
    await g.db.batch([
      g.db
        .prepare(
          `INSERT INTO evaluation_translations (entity_type, entity_key, module, field, locale, text, status, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'admin')
           ON CONFLICT(entity_type, entity_key, module, field, locale) DO UPDATE SET
             text = excluded.text, status = excluded.status, updated_at = datetime('now')`,
        )
        .bind(entityType, entityKey, moduleId, field, locale, text, status),
      evalAuditStatement(g.db, {
        platformSlug: entityType === "brand" ? entityKey : null,
        module: (entityType === "brand" ? moduleId : "") as ModuleId,
        action: "translation_upsert",
        fieldName: `${entityType}:${entityKey}:${field}:${locale}`,
        oldValue: (existing?.text as string | null) ?? null,
        newValue: text,
        operator: g.user.email,
      }),
    ]);
    await audit(
      g.db,
      g.user,
      "evaluation_translation_upsert",
      "evaluation_translation",
      `${entityType}:${entityKey}:${moduleId}:${field}:${locale}`,
      existing ? { text: existing.text, status: existing.status } : null,
      { text, status },
      req,
    );
    return ok({ created: !existing });
  } catch (e) {
    if (isUnavailableError(e)) {
      return fail("MIGRATION", "迁移 074 未应用，请先执行迁移", 503);
    }
    throw e;
  }
}
