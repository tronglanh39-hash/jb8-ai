/**
 * JB8.ai — 六维评测数据层（只读已发布数据；迁移未应用时回退空态，不 500）。
 *
 * 取整规则（D19，已 Node 实测 17/17 与 PDF 一致）：
 *   composite = Number(Σ(score × weight/100).toFixed(1))
 * 禁止 Math.round(x*10)/10——它会给出 BetFury 80.4，与 PDF 的 80.3 不符。
 * 求和顺序取模块维度顺序（与生成器 tools/generate-import.py 一致）。
 */
import { getDb, isMissingColumnError, type D1Like } from "./d1";
import type { Continent } from "./evaluation-continents";

export type ModuleId = "betting" | "cex" | "dex";
export type Grade = "A" | "A-" | "B+" | "B" | "C+" | "C" | "D";
export type FundRisk = "中低" | "中" | "中高" | "高" | "极高";
export type LicenseStatus = "可核验" | "部分可核验" | "存疑" | "待核验" | "未查到";
export type CountryStatus = "restricted" | "supported" | "unconfirmed";
export type EvalStatus = "draft" | "published";

export interface DimensionDef {
  key: string;
  name: string;
  weight: number;
}

export interface GradeScaleEntry {
  grade: Grade;
  min: number;
  label: string;
}

export interface FundRefWeights {
  por: number;
  isolation: number;
  insurance: number;
  scale: number;
  withdrawal: number;
}

export interface EvaluationModule {
  module: ModuleId;
  name: string;
  dimensions: DimensionDef[];
  gradeScale: GradeScaleEntry[];
  fundRefWeights: FundRefWeights | null;
  status: "draft" | "active";
}

export interface DimensionScore {
  key: string;
  name: string;
  weight: number;
  score: number;
  evidence: string;
  source: string;
  sourceType: string | null;
}

export interface FundRefBreakdown {
  por: number | null;
  isolation: number | null;
  insurance: number | null;
  scale: number | null;
  withdrawal: number | null;
}

export interface CountryEntry {
  iso: string;
  name: string;
  status: CountryStatus;
  source: string | null;
  note: string | null;
}

export interface EvaluationRankingRow {
  slug: string;
  name: string;
  logoPath: string | null;
  composite: number;
  grade: Grade;
  fundRisk: FundRisk | null;
  fundRefScore: number | null;
  marketShare: string | null;
  publishedVersion: number;
}

export interface EvaluationBrandDetail {
  slug: string;
  module: ModuleId;
  name: string;
  logoPath: string | null;
  officialUrl: string | null;
  composite: number;
  grade: Grade;
  intro: string | null;
  operator: string | null;
  year: number | null;
  licenseText: string | null;
  licenseStatus: LicenseStatus | null;
  licenseNote: string | null;
  fundRisk: FundRisk | null;
  fundRiskNote: string | null;
  marketShare: string | null;
  marketShareNote: string | null;
  deposits: string | null;
  fundRefScore: number | null;
  fundRefBreakdown: FundRefBreakdown | null;
  fundRefNote: string | null;
  rewardsNote: string | null;
  videoUrl: string | null;
  regions: Record<string, string> | null;
  reviewDate: string;
  publishedVersion: number;
  publishedAt: string | null;
  dimensions: DimensionScore[];
  restricted: CountryEntry[];
  supported: CountryEntry[];
  restrictedCountLabel: string | null;
  restrictedNote: string | null;
  supportedNote: string | null;
  moduleDef: EvaluationModule;
}

/** 综合分：Number(Σ(score × weight/100).toFixed(1))。禁止 Math.round(x*10)/10。 */
export function computeComposite(
  dimScores: Array<{ score: number; weight: number }>,
): number {
  let total = 0;
  for (const d of dimScores) total += d.score * (d.weight / 100);
  return Number(total.toFixed(1));
}

/** 评级：取 scale 中 composite 达到的最高档（scale 按 min 降序）。 */
export function gradeFor(composite: number, scale: GradeScaleEntry[]): Grade {
  const sorted = [...scale].sort((a, b) => b.min - a.min);
  for (const entry of sorted) {
    if (composite >= entry.min) return entry.grade;
  }
  return "D";
}

/** 维度权重合计必须为 100。 */
export function weightsSumTo100(dimensions: DimensionDef[]): boolean {
  return dimensions.reduce((s, d) => s + d.weight, 0) === 100;
}

function parseJson<T>(text: string | null, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

/** 迁移未应用（缺表）或缺列时回退，不抛错。 */
function isEvaluationUnavailableError(e: unknown): boolean {
  if (isMissingColumnError(e)) return true;
  const m = e instanceof Error ? e.message : String(e);
  return /no such table/i.test(m);
}

function parseModuleRow(row: Record<string, unknown>): EvaluationModule {
  return {
    module: row.module as ModuleId,
    name: row.name as string,
    dimensions: parseJson<DimensionDef[]>(row.dimensions_json as string, []),
    gradeScale: parseJson<GradeScaleEntry[]>(row.grade_scale_json as string, []),
    fundRefWeights: parseJson<FundRefWeights | null>(
      row.fund_ref_weights_json as string | null,
      null,
    ),
    status: (row.status as string) === "active" ? "active" : "draft",
  };
}

export async function getEvaluationModule(
  db: D1Like,
  module: ModuleId,
): Promise<EvaluationModule | null> {
  try {
    const row = await db
      .prepare("SELECT * FROM evaluation_modules WHERE module = ?")
      .bind(module)
      .first<Record<string, unknown>>();
    return row ? parseModuleRow(row) : null;
  } catch (e) {
    if (isEvaluationUnavailableError(e)) return null;
    throw e;
  }
}

export async function listEvaluationModules(db: D1Like): Promise<EvaluationModule[]> {
  try {
    const { results } = await db
      .prepare("SELECT * FROM evaluation_modules ORDER BY module")
      .all<Record<string, unknown>>();
    return results.map(parseModuleRow);
  } catch (e) {
    if (isEvaluationUnavailableError(e)) return [];
    throw e;
  }
}

const RANKING_SELECT = `
  SELECT m.platform_slug AS slug, m.composite AS composite, m.grade AS grade,
    m.fund_risk AS fund_risk, m.fund_ref_score AS fund_ref_score,
    m.market_share AS market_share, m.published_version AS published_version,
    p.name AS platform_name, p.logo_path AS logo_path
  FROM evaluation_meta m
  LEFT JOIN platforms p ON p.slug = m.platform_slug
  WHERE m.module = ? AND m.status = 'published'
  ORDER BY m.composite DESC
`;

/** 已发布排行榜（综合分降序）。迁移未应用时返回空列表，不 500。 */
export async function listPublishedRanking(
  db: D1Like,
  module: ModuleId,
): Promise<EvaluationRankingRow[]> {
  try {
    const { results } = await db.prepare(RANKING_SELECT).bind(module).all<Record<string, unknown>>();
    return results.map((r) => ({
      slug: r.slug as string,
      name: (r.platform_name as string | null) ?? (r.slug as string),
      logoPath: (r.logo_path as string | null) ?? null,
      composite: Number(r.composite),
      grade: r.grade as Grade,
      fundRisk: (r.fund_risk as FundRisk | null) ?? null,
      fundRefScore: r.fund_ref_score === null ? null : Number(r.fund_ref_score),
      marketShare: (r.market_share as string | null) ?? null,
      publishedVersion: Number(r.published_version ?? 0),
    }));
  } catch (e) {
    if (isEvaluationUnavailableError(e)) return [];
    throw e;
  }
}

export async function getPublishedDetail(
  db: D1Like,
  module: ModuleId,
  slug: string,
): Promise<EvaluationBrandDetail | null> {
  const moduleDef = await getEvaluationModule(db, module);
  if (!moduleDef) return null;
  try {
    const meta = await db
      .prepare(
        `SELECT m.*, p.name AS platform_name, p.logo_path AS logo_path, p.official_url AS official_url
         FROM evaluation_meta m
         LEFT JOIN platforms p ON p.slug = m.platform_slug
         WHERE m.platform_slug = ? AND m.module = ? AND m.status = 'published'`,
      )
      .bind(slug, module)
      .first<Record<string, unknown>>();
    if (!meta) return null;
    const { results: scoreRows } = await db
      .prepare(
        "SELECT dimension_key, score, evidence, source, source_type FROM evaluation_scores WHERE platform_slug = ? AND module = ?",
      )
      .bind(slug, module)
      .all<Record<string, unknown>>();
    const byKey = new Map(scoreRows.map((r) => [r.dimension_key as string, r]));
    const dimensions: DimensionScore[] = moduleDef.dimensions.map((d) => {
      const row = byKey.get(d.key);
      return {
        key: d.key,
        name: d.name,
        weight: d.weight,
        score: row ? Number(row.score) : 0,
        evidence: (row?.evidence as string) ?? "",
        source: (row?.source as string) ?? "",
        sourceType: (row?.source_type as string | null) ?? null,
      };
    });
    const { results: countryRows } = await db
      .prepare(
        "SELECT country_iso, country_name, status, source, note FROM evaluation_countries WHERE platform_slug = ? AND module = ? ORDER BY country_name",
      )
      .bind(slug, module)
      .all<Record<string, unknown>>();
    const restricted: CountryEntry[] = [];
    const supported: CountryEntry[] = [];
    for (const r of countryRows) {
      const entry: CountryEntry = {
        iso: r.country_iso as string,
        name: r.country_name as string,
        status: r.status as CountryStatus,
        source: (r.source as string | null) ?? null,
        note: (r.note as string | null) ?? null,
      };
      if (entry.status === "restricted") restricted.push(entry);
      else if (entry.status === "supported") supported.push(entry);
    }
    return {
      slug,
      module,
      name: (meta.platform_name as string | null) ?? slug,
      logoPath: (meta.logo_path as string | null) ?? null,
      officialUrl: (meta.official_url as string | null) ?? null,
      composite: Number(meta.composite),
      grade: meta.grade as Grade,
      intro: (meta.intro as string | null) ?? null,
      operator: (meta.operator as string | null) ?? null,
      year: meta.year === null ? null : Number(meta.year),
      licenseText: (meta.license_text as string | null) ?? null,
      licenseStatus: (meta.license_status as LicenseStatus | null) ?? null,
      licenseNote: (meta.license_note as string | null) ?? null,
      fundRisk: (meta.fund_risk as FundRisk | null) ?? null,
      fundRiskNote: (meta.fund_risk_note as string | null) ?? null,
      marketShare: (meta.market_share as string | null) ?? null,
      marketShareNote: (meta.market_share_note as string | null) ?? null,
      deposits: (meta.deposits as string | null) ?? null,
      fundRefScore: meta.fund_ref_score === null ? null : Number(meta.fund_ref_score),
      fundRefBreakdown: parseJson<FundRefBreakdown | null>(
        meta.fund_ref_breakdown_json as string | null,
        null,
      ),
      fundRefNote: (meta.fund_ref_note as string | null) ?? null,
      rewardsNote: (meta.rewards_note as string | null) ?? null,
      videoUrl: (meta.video_url as string | null) ?? null,
      regions: parseJson<Record<string, string> | null>(meta.regions_json as string | null, null),
      reviewDate: (meta.review_date as string) ?? "2026-11-30",
      publishedVersion: Number(meta.published_version ?? 0),
      publishedAt: (meta.published_at as string | null) ?? null,
      dimensions,
      restricted,
      supported,
      // 受限数量标签（D14：一字不改保留，即使与列表实际条数不一致）与逐家说明。
      restrictedCountLabel: (meta.restricted_count_label as string | null) ?? null,
      restrictedNote: (meta.restricted_note as string | null) ?? null,
      supportedNote: (meta.supported_note as string | null) ?? null,
      moduleDef,
    };
  } catch (e) {
    if (isEvaluationUnavailableError(e)) return null;
    throw e;
  }
}

/** 按当前分数 + 模块权重重算某品牌综合分与评级（后台改分/改权重后用）。 */
export async function recomputeBrandComposite(
  db: D1Like,
  module: ModuleId,
  slug: string,
): Promise<{ composite: number; grade: Grade } | null> {
  const moduleDef = await getEvaluationModule(db, module);
  if (!moduleDef) return null;
  const { results } = await db
    .prepare("SELECT dimension_key, score FROM evaluation_scores WHERE platform_slug = ? AND module = ?")
    .bind(slug, module)
    .all<Record<string, unknown>>();
  if (results.length === 0) return null;
  const byKey = new Map(results.map((r) => [r.dimension_key as string, Number(r.score)]));
  const dimScores = moduleDef.dimensions.map((d) => ({
    score: byKey.get(d.key) ?? 0,
    weight: d.weight,
  }));
  const composite = computeComposite(dimScores);
  return { composite, grade: gradeFor(composite, moduleDef.gradeScale) };
}

/** 供服务端页面/路由使用的便捷入口：无 DB 时返回空态（构建期不破）。 */
export function getDbOrNull(): D1Like | null {
  try {
    return getDb();
  } catch {
    return null;
  }
}

export type { Continent };
