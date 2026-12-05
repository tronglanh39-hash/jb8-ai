/**
 * GET /api/admin/evaluation/brands/[slug] — 品牌完整管理视图（草稿也可见）。
 * PUT — 分项编辑：维度（分数+证据+来源必填）、牌照、资金风险、市场份额、
 * 资金保障 5 项、国家列表、视频链接、受限数量标签/备注等。
 * 写操作与审计行同批提交；已发布品牌锁定综合分/评级（草稿分值可改，发布后才生效）。
 */
import { guard, ok, fail, parseBody, audit, asStr, asInt } from "../../../_lib";
import {
  getEvaluationModule,
  computeComposite,
  gradeFor,
  type ModuleId,
} from "@/lib/evaluation";
import { FUND_RISKS, LICENSE_STATUSES } from "@/lib/evaluation-import";
import { ISO_TO_CONTINENT } from "@/lib/evaluation-continents";
import { evalAuditStatement, isBrandOnSite } from "@/lib/evaluation-admin";
import { nowIso, type D1Like } from "@/lib/d1";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

type Row = Record<string, unknown>;

async function loadBrand(db: D1Like, moduleId: ModuleId, slug: string) {
  const { results: metaRows } = await db
    .prepare("SELECT * FROM evaluation_meta WHERE platform_slug = ? AND module = ?")
    .bind(slug, moduleId)
    .all<Row>();
  const meta = metaRows[0] ?? null;
  if (!meta) return null;
  const { results: scores } = await db
    .prepare(
      `SELECT dimension_key AS dimensionKey, score, evidence, source, source_type AS sourceType
       FROM evaluation_scores WHERE platform_slug = ? AND module = ? ORDER BY dimension_key`,
    )
    .bind(slug, moduleId)
    .all<Row>();
  const { results: countries } = await db
    .prepare(
      `SELECT country_iso AS iso, country_name AS nameZh, status AS listType, note, source
       FROM evaluation_countries WHERE platform_slug = ? AND module = ?
       ORDER BY status, country_iso`,
    )
    .bind(slug, moduleId)
    .all<Row>();
  return { meta, scores, countries };
}

export async function GET(req: Request, ctx: Ctx) {
  const g = await guard();
  if ("res" in g) return g.res;
  const { slug } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const moduleId = (asStr(sp.get("module")) || "betting") as ModuleId;
  if (moduleId !== "betting" && moduleId !== "cex" && moduleId !== "dex") {
    return fail("VALIDATION", "module 须为 betting / cex / dex", 400);
  }
  const moduleDef = await getEvaluationModule(g.db, moduleId);
  if (!moduleDef) return fail("NOT_FOUND", "模块不存在（迁移 063 未应用）", 404);
  const brand = await loadBrand(g.db, moduleId, slug);
  if (!brand) return fail("NOT_FOUND", "品牌无评测记录", 404);
  const onSite = await isBrandOnSite(g.db, slug);
  return ok({ ...serializeBrand(moduleDef, brand), onSite });
}

function serializeBrand(
  moduleDef: { dimensions: Array<{ key: string; name: string; weight: number }> },
  brand: { meta: Row; scores: Row[]; countries: Row[] },
) {
  const { meta, scores, countries } = brand;
  const scoreMap = new Map(scores.map((s) => [s.dimensionKey as string, s]));
  const dimensions = moduleDef.dimensions.map((d) => {
    const s = scoreMap.get(d.key);
    return {
      key: d.key,
      name: d.name,
      weight: d.weight,
      score: s ? Number(s.score) : null,
      evidence: (s?.evidence as string | null) ?? null,
      source: (s?.source as string | null) ?? null,
      sourceType: (s?.sourceType as string | null) ?? null,
    };
  });
  const restricted = countries
    .filter((c) => c.listType === "restricted")
    .map((c) => ({ iso: c.iso as string, nameZh: c.nameZh as string, note: (c.note as string | null) ?? null, source: (c.source as string | null) ?? null }));
  const supported = countries
    .filter((c) => c.listType === "supported")
    .map((c) => ({ iso: c.iso as string, nameZh: c.nameZh as string, note: (c.note as string | null) ?? null, source: (c.source as string | null) ?? null }));
  let fundRefBreakdown: { por: number | null; isolation: number | null; insurance: number | null; scale: number | null; withdrawal: number | null } | null = null;
  if (typeof meta.fund_ref_breakdown_json === "string" && meta.fund_ref_breakdown_json) {
    try {
      const parsed = JSON.parse(meta.fund_ref_breakdown_json) as Record<string, unknown>;
      fundRefBreakdown = {
        por: typeof parsed.por === "number" ? parsed.por : null,
        isolation: typeof parsed.isolation === "number" ? parsed.isolation : null,
        insurance: typeof parsed.insurance === "number" ? parsed.insurance : null,
        scale: typeof parsed.scale === "number" ? parsed.scale : null,
        withdrawal: typeof parsed.withdrawal === "number" ? parsed.withdrawal : null,
      };
    } catch {
      fundRefBreakdown = null;
    }
  }
  let regions: { CN: string; HK: string; TW: string; SG: string; MO: string } | null = null;
  if (typeof meta.regions_json === "string" && meta.regions_json) {
    try {
      regions = JSON.parse(meta.regions_json) as { CN: string; HK: string; TW: string; SG: string; MO: string };
    } catch {
      regions = null;
    }
  }
  return {
    slug: meta.platform_slug as string,
    module: meta.module as string,
    composite: meta.composite === null ? null : Number(meta.composite),
    grade: (meta.grade as string | null) ?? null,
    intro: (meta.intro as string | null) ?? null,
    operator: (meta.operator as string | null) ?? null,
    year: meta.year === null ? null : Number(meta.year),
    licenseText: (meta.license_text as string | null) ?? null,
    licenseStatus: (meta.license_status as string | null) ?? null,
    licenseNote: (meta.license_note as string | null) ?? null,
    fundRisk: (meta.fund_risk as string | null) ?? null,
    fundRiskNote: (meta.fund_risk_note as string | null) ?? null,
    marketShare: (meta.market_share as string | null) ?? null,
    marketShareNote: (meta.market_share_note as string | null) ?? null,
    deposits: (meta.deposits as string | null) ?? null,
    fundRefScore: meta.fund_ref_score === null ? null : Number(meta.fund_ref_score),
    fundRefBreakdown,
    fundRefNote: (meta.fund_ref_note as string | null) ?? null,
    rewardsNote: (meta.rewards_note as string | null) ?? null,
    videoUrl: (meta.video_url as string | null) ?? null,
    regions,
    restrictedCountLabel: (meta.restricted_count_label as string | null) ?? null,
    restrictedNote: (meta.restricted_note as string | null) ?? null,
    supportedNote: (meta.supported_note as string | null) ?? null,
    status: meta.status as string,
    reviewDate: meta.review_date as string,
    publishedVersion: Number(meta.published_version ?? 0),
    publishedAt: (meta.published_at as string | null) ?? null,
    updatedAt: meta.updated_at as string,
    dimensions,
    restricted,
    supported,
  };
}

// ---- PUT 验证 ----

const FUND_REF_KEYS = ["por", "isolation", "insurance", "scale", "withdrawal"] as const;
const REGION_KEYS = ["CN", "HK", "TW", "SG", "MO"] as const;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function validString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function validatePutBody(
  body: Record<string, unknown>,
  moduleDef: { dimensions: Array<{ key: string; name: string; weight: number }> },
): string[] {
  const errors: string[] = [];
  if (body.dims !== undefined) {
    if (!isPlainObject(body.dims)) {
      errors.push("dims 须为对象");
    } else {
      const keys = Object.keys(body.dims);
      const missing = moduleDef.dimensions.filter((d) => !keys.includes(d.key)).map((d) => d.key);
      if (missing.length > 0) errors.push(`维度不完整，缺失：${missing.join("、")}`);
      for (const [key, dim] of Object.entries(body.dims)) {
        if (!moduleDef.dimensions.some((d) => d.key === key)) {
          errors.push(`维度 key 不存在：${key}`);
          continue;
        }
        if (!isPlainObject(dim)) {
          errors.push(`维度 ${key} 须为对象`);
          continue;
        }
        if (typeof dim.score !== "number" || !Number.isInteger(dim.score) || dim.score < 0 || dim.score > 100) {
          errors.push(`维度 ${key} 的分数须为 0–100 的整数`);
        }
        if (!validString(dim.evidence)) errors.push(`维度 ${key} 的证据为必填`);
        if (!validString(dim.source)) errors.push(`维度 ${key} 的来源为必填`);
      }
    }
  }
  if (body.licenseStatus !== undefined && body.licenseStatus !== null && typeof body.licenseStatus === "string") {
    if (!(LICENSE_STATUSES as readonly string[]).includes(body.licenseStatus)) {
      errors.push(`licenseStatus 不合法：${body.licenseStatus}`);
    }
  }
  if (body.fundRisk !== undefined && body.fundRisk !== null && typeof body.fundRisk === "string") {
    if (!(FUND_RISKS as readonly string[]).includes(body.fundRisk)) {
      errors.push(`fundRisk 不合法：${body.fundRisk}`);
    }
  }
  if (body.fundRefScore !== undefined && body.fundRefScore !== null) {
    if (typeof body.fundRefScore !== "number" || body.fundRefScore < 0 || body.fundRefScore > 100) {
      errors.push("fundRefScore 须为 0–100 的数字");
    }
  }
  if (body.fundRefBreakdown !== undefined && body.fundRefBreakdown !== null) {
    if (!isPlainObject(body.fundRefBreakdown)) {
      errors.push("fundRefBreakdown 须为对象");
    } else {
      for (const [key, v] of Object.entries(body.fundRefBreakdown)) {
        if (!FUND_REF_KEYS.includes(key as (typeof FUND_REF_KEYS)[number])) {
          errors.push(`fundRefBreakdown 键不合法：${key}`);
          continue;
        }
        if (v !== null && (typeof v !== "number" || v < 0 || v > 100)) {
          errors.push(`fundRefBreakdown.${key} 须为 0–100 的数字或 null`);
        }
      }
    }
  }
  if (body.videoUrl !== undefined && body.videoUrl !== null && body.videoUrl !== "") {
    if (typeof body.videoUrl !== "string" || !/^https?:\/\//.test(body.videoUrl)) {
      errors.push("videoUrl 须为 http(s) 链接");
    }
  }
  if (body.regions !== undefined && body.regions !== null) {
    if (!isPlainObject(body.regions)) {
      errors.push("regions 须为对象");
    } else {
      for (const key of Object.keys(body.regions)) {
        if (!REGION_KEYS.includes(key as (typeof REGION_KEYS)[number])) {
          errors.push(`regions 键不合法：${key}`);
        }
      }
    }
  }
  if (body.countries !== undefined && body.countries !== null) {
    if (!isPlainObject(body.countries)) {
      errors.push("countries 须为对象");
    } else {
      for (const list of ["restricted", "supported"] as const) {
        const arr = body.countries[list];
        if (arr === undefined) continue;
        if (!Array.isArray(arr)) {
          errors.push(`countries.${list} 须为数组`);
          continue;
        }
        const seen = new Set<string>();
        for (const item of arr as unknown[]) {
          if (!isPlainObject(item)) {
            errors.push(`countries.${list} 成员须为对象`);
            continue;
          }
          const iso = typeof item.iso === "string" ? item.iso.toUpperCase() : "";
          if (!/^[A-Z]{2}$/.test(iso) || !(iso in ISO_TO_CONTINENT)) {
            errors.push(`countries.${list} 含非法 ISO：${String(item.iso ?? "")}`);
            continue;
          }
          if (seen.has(iso)) {
            errors.push(`countries.${list} 含重复 ISO：${iso}`);
            continue;
          }
          seen.add(iso);
          if (!validString(item.nameZh)) errors.push(`countries.${list}.${iso} 的中文名为必填`);
        }
      }
    }
  }
  return errors;
}

export async function PUT(req: Request, ctx: Ctx) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { slug } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const moduleId = (asStr(sp.get("module")) || "betting") as ModuleId;
  if (moduleId !== "betting" && moduleId !== "cex" && moduleId !== "dex") {
    return fail("VALIDATION", "module 须为 betting / cex / dex", 400);
  }
  const moduleDef = await getEvaluationModule(g.db, moduleId);
  if (!moduleDef) return fail("NOT_FOUND", "模块不存在（迁移 063 未应用）", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const errors = validatePutBody(body, moduleDef);
  if (errors.length > 0) return fail("VALIDATION", errors.join("\n"), 400);
  const brand = await loadBrand(g.db, moduleId, slug);
  if (!brand) return fail("NOT_FOUND", "品牌无评测记录", 404);
  const meta = brand.meta;
  const isPublished = meta.status === "published";
  const now = nowIso();

  // 合并维度分数（未提供的维度用现值），草稿才重算综合分/评级。
  const scoreMap = new Map(brand.scores.map((s) => [s.dimensionKey as string, Number(s.score)]));
  if (isPlainObject(body.dims)) {
    for (const [key, dim] of Object.entries(body.dims)) {
      if (isPlainObject(dim) && typeof dim.score === "number") scoreMap.set(key, dim.score);
    }
  }
  const merged = moduleDef.dimensions.map((d) => ({
    key: d.key,
    weight: d.weight,
    score: scoreMap.get(d.key) ?? 0,
  }));
  const hasAllDims = moduleDef.dimensions.every((d) => scoreMap.has(d.key));
  const composite = hasAllDims ? computeComposite(merged) : null;
  const grade = composite === null ? null : gradeFor(composite, moduleDef.gradeScale);

  const statements: unknown[] = [];
  const changed: string[] = [];

  // 1. meta 更新（仅提供的字段）
  const metaSet: string[] = [];
  const metaArgs: unknown[] = [];
  const strField = (bodyKey: string, col: string) => {
    if (body[bodyKey] !== undefined) {
      metaSet.push(`${col} = ?`);
      metaArgs.push(body[bodyKey] === null ? null : String(body[bodyKey]));
      changed.push(bodyKey);
    }
  };
  strField("intro", "intro");
  strField("operator", "operator");
  strField("licenseText", "license_text");
  strField("licenseStatus", "license_status");
  strField("licenseNote", "license_note");
  strField("fundRisk", "fund_risk");
  strField("fundRiskNote", "fund_risk_note");
  strField("marketShare", "market_share");
  strField("marketShareNote", "market_share_note");
  strField("deposits", "deposits");
  strField("fundRefNote", "fund_ref_note");
  strField("rewardsNote", "rewards_note");
  strField("videoUrl", "video_url");
  strField("restrictedCountLabel", "restricted_count_label");
  strField("restrictedNote", "restricted_note");
  strField("supportedNote", "supported_note");
  if (body.year !== undefined) {
    metaSet.push("year = ?");
    metaArgs.push(body.year === null ? null : asInt(body.year));
    changed.push("year");
  }
  if (body.fundRefScore !== undefined) {
    metaSet.push("fund_ref_score = ?");
    metaArgs.push(body.fundRefScore === null ? null : Number(body.fundRefScore));
    changed.push("fundRefScore");
  }
  if (body.fundRefBreakdown !== undefined) {
    metaSet.push("fund_ref_breakdown_json = ?");
    metaArgs.push(body.fundRefBreakdown === null ? null : JSON.stringify(body.fundRefBreakdown));
    changed.push("fundRefBreakdown");
  }
  if (body.regions !== undefined) {
    metaSet.push("regions_json = ?");
    metaArgs.push(body.regions === null ? null : JSON.stringify(body.regions));
    changed.push("regions");
  }
  if (body.reviewDate !== undefined && typeof body.reviewDate === "string") {
    metaSet.push("review_date = ?");
    metaArgs.push(body.reviewDate);
    changed.push("reviewDate");
  }
  // 草稿重算（已发布锁定综合分/评级，不写回）
  if (!isPublished && composite !== null) {
    metaSet.push("composite = ?", "grade = ?");
    metaArgs.push(composite, grade);
    changed.push("composite", "grade");
  }
  if (metaSet.length > 0) {
    metaSet.push("updated_at = ?");
    metaArgs.push(now, slug, moduleId);
    statements.push(
      g.db
        .prepare(`UPDATE evaluation_meta SET ${metaSet.join(", ")} WHERE platform_slug = ? AND module = ?`)
        .bind(...metaArgs),
    );
  }

  // 2. 维度分数 upsert + 审计行
  if (isPlainObject(body.dims)) {
    for (const [key, dim] of Object.entries(body.dims)) {
      if (!isPlainObject(dim)) continue;
      statements.push(
        g.db
          .prepare(
            `INSERT INTO evaluation_scores (platform_slug, module, dimension_key, score, evidence, source, source_type, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(platform_slug, module, dimension_key) DO UPDATE SET
               score = excluded.score, evidence = excluded.evidence, source = excluded.source,
               source_type = excluded.source_type, updated_at = excluded.updated_at`,
          )
          .bind(
            slug,
            moduleId,
            key,
            dim.score as number,
            dim.evidence as string,
            dim.source as string,
            typeof dim.sourceType === "string" ? dim.sourceType : null,
            now,
          ),
      );
      statements.push(
        evalAuditStatement(g.db, {
          platformSlug: slug,
          module: moduleId,
          action: "score_update",
          fieldName: key,
          oldValue: JSON.stringify({ score: brand.scores.find((s) => s.dimensionKey === key)?.score ?? null }),
          newValue: JSON.stringify({ score: dim.score }),
          operator: g.user.email,
        }),
      );
      changed.push(`dim:${key}`);
    }
  }

  // 3. 国家列表全量替换（提供才替换）
  if (isPlainObject(body.countries)) {
    statements.push(
      g.db.prepare("DELETE FROM evaluation_countries WHERE platform_slug = ? AND module = ?").bind(slug, moduleId),
    );
    for (const list of ["restricted", "supported"] as const) {
      const arr = body.countries[list];
      if (!Array.isArray(arr)) continue;
      for (const item of arr as Array<Record<string, unknown>>) {
        const iso = String(item.iso).toUpperCase();
        statements.push(
          g.db
            .prepare(
              `INSERT INTO evaluation_countries (platform_slug, module, country_iso, country_name, status, note, source, version_date)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              slug,
              moduleId,
              iso,
              item.nameZh as string,
              list,
              typeof item.note === "string" ? item.note : null,
              typeof item.source === "string" ? item.source : null,
              now.slice(0, 10),
            ),
        );
      }
    }
    changed.push("countries");
  }

  // 4. meta 变更审计行
  if (changed.some((c) => !c.startsWith("dim:"))) {
    statements.push(
      evalAuditStatement(g.db, {
        platformSlug: slug,
        module: moduleId,
        action: "meta_update",
        fieldName: "brand",
        oldValue: null,
        newValue: JSON.stringify({ changed }),
        operator: g.user.email,
      }),
    );
  }

  if (statements.length > 0) {
    await g.db.batch(statements);
  }
  await audit(g.db, g.user, "evaluation_brand_update", "evaluation_meta", `${moduleId}:${slug}`, null, { changed }, req);
  // 已发布品牌返回锁定值（草稿重算值不生效）；草稿返回重算值。
  const effectiveComposite = isPublished ? (meta.composite === null ? null : Number(meta.composite)) : composite;
  const effectiveGrade = isPublished ? ((meta.grade as string | null) ?? null) : grade;
  return ok({ slug, module: moduleId, composite: effectiveComposite, grade: effectiveGrade, locked: isPublished });
}
