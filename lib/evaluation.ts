/**
 * JB8.ai — 六维评测数据层（只读已发布数据；迁移未应用时回退空态，不 500）。
 *
 * 取整规则（D19；2026-12-01 舍入纠正后为精确四舍五入）：
 *   composite = Math.round(Σ(score × weight) / 10) / 10
 * Σ(score × weight) 为整数（分数与权重均为整数），先整数求和再除 10
 * 四舍五入到一位小数，无浮点误差。旧规则 Number(Σ(score × weight/100)
 * .toFixed(1)) 是二进制浮点 artifact：.x5 边界值方向不一致（Stake
 * 85.55→85.6 向上，BetFury 80.35→80.3 向下），已按精确四舍五入纠正
 * （BetFury 80.3→80.4、Cwallet 60.0→60.1、imToken 74.3→74.4、
 * MetaMask 80.3→80.4；见 data-files/six-dim-impl-20261201/
 * score-rescoring-9-brands-20261201.md §舍入说明）。禁止对浮点和
 * Σ(score × weight/100) 用 toFixed(1) 或 Math.round(x*10)/10。
 * 求和顺序取模块维度顺序（与生成器 tools/generate-import.py 一致）。
 */
import { getDb, isMissingColumnError, type D1Like } from "./d1";
import { getBrandTranslation, getEvalTranslations } from "./evaluation-translations";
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
  /** 维度评测日期（evaluation_scores.reviewed_at）。 */
  reviewedAt: string | null;
  /** 维度最后更新时间（evaluation_scores.updated_at）。 */
  updatedAt: string | null;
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

/** 综合分：整数精确算术——Σ(score × weight) 为整数（分数与权重均为整数），
 * 先整数求和再 Math.round(Σ/10)/10 得 1 位小数。禁止对浮点和 Σ(score ×
 * weight/100) 用 toFixed(1)：二进制浮点会把 84.55 存成 84.54999…，
 * toFixed(1) 得 84.5（Stake、BetFury 实测漂移，见 tests/evaluation-import.test.ts）。
 * 此处 Math.round 作用于整数和，不是被禁的 Math.round(x*10)/10（后者对浮点和取整同样漂移）。 */
export function computeComposite(
  dimScores: Array<{ score: number; weight: number }>,
): number {
  let total100 = 0;
  for (const d of dimScores) total100 += d.score * d.weight;
  return Math.round(total100 / 10) / 10;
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

/**
 * 按语种本地化国家名（Intl.DisplayNames，region 类型）。
 * zh-CN / 无 locale 时返回 null（调用方保留中文原名）。
 * 译文表 entity_type CHECK 只含 brand / fund_risk / history_snapshot，
 * 国家名走译文表需改表结构 + 迁移，故不用译文表；DisplayNames 在
 * Node 与 workerd（wrangler dev 本地实测）均覆盖全部 162 个 ISO。
 * 无效 ISO（返回 Unknown Region 之类）时回退中文原名。
 */
function buildCountryNameLocalizer(
  locale: string | undefined,
): ((iso: string, fallbackName: string) => string) | null {
  if (!locale || locale === "zh-CN") return null;
  try {
    const displayNames = new Intl.DisplayNames([locale], { type: "region" });
    const unknownLabel = displayNames.of("ZZ");
    return (iso: string, fallbackName: string) => {
      try {
        const localized = displayNames.of(iso.toUpperCase());
        if (!localized || localized === iso.toUpperCase() || localized === unknownLabel) {
          return fallbackName;
        }
        return localized;
      } catch {
        return fallbackName;
      }
    };
  } catch {
    return null;
  }
}

export async function getPublishedDetail(
  db: D1Like,
  module: ModuleId,
  slug: string,
  locale?: string,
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
    // 三路 D1 查询相互独立，并行发（2026-12-02 后端审计 P1）：原 5 次串行
    // await（module→meta→scores→countries→translations）冷渲染 TTFB 叠加
    // 5 个往返；meta 仍须先行（不存在即返回 null），其余三路并行。
    // getEvalTranslations 对 zh-CN/无 locale 直接返回空 Map，不发查询。
    const [{ results: scoreRows }, { results: countryRows }, tr] = await Promise.all([
      db
        .prepare(
          "SELECT dimension_key, score, evidence, source, source_type, reviewed_at, updated_at FROM evaluation_scores WHERE platform_slug = ? AND module = ?",
        )
        .bind(slug, module)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          "SELECT country_iso, country_name, status, source, note FROM evaluation_countries WHERE platform_slug = ? AND module = ? ORDER BY country_name",
        )
        .bind(slug, module)
        .all<Record<string, unknown>>(),
      locale
        ? getEvalTranslations(db, locale, { kind: "brand", entityKey: slug, module })
        : Promise.resolve(new Map<string, string>()),
    ]);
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
        reviewedAt: (row?.reviewed_at as string | null) ?? null,
        updatedAt: (row?.updated_at as string | null) ?? null,
      };
    });
    const localizeCountryName = buildCountryNameLocalizer(locale);
    const restricted: CountryEntry[] = [];
    const supported: CountryEntry[] = [];
    for (const r of countryRows) {
      const entry: CountryEntry = {
        iso: r.country_iso as string,
        name: localizeCountryName
          ? localizeCountryName(r.country_iso as string, r.country_name as string)
          : (r.country_name as string),
        status: r.status as CountryStatus,
        source: (r.source as string | null) ?? null,
        note: (r.note as string | null) ?? null,
      };
      if (entry.status === "restricted") restricted.push(entry);
      else if (entry.status === "supported") supported.push(entry);
    }
    const detail: EvaluationBrandDetail = {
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
    // 非中文语种：译文已在上方与分数/国家并行查出（迁移 074），覆盖 intro /
    // 受限标签 / 受限备注 / 支持备注 / 各维度 evidence / 牌照·奖励·市占·资金备注 /
    // 运营方·牌照文本·资金风险备注（operator / license_text / fund_risk_note）；
    // 国家名不在译文表内，按语种经 Intl.DisplayNames 本地化（见上方循环）；
    // 缺译文回退中文原文。无 locale 参数时 tr 为空 Map，行为不变。
    if (tr.size > 0) {
      const intro = getBrandTranslation(tr, slug, module, "intro");
      if (intro) detail.intro = intro;
      const operator = getBrandTranslation(tr, slug, module, "operator");
      if (operator) detail.operator = operator;
      const licenseText = getBrandTranslation(tr, slug, module, "license_text");
      if (licenseText) detail.licenseText = licenseText;
      const fundRiskNote = getBrandTranslation(tr, slug, module, "fund_risk_note");
      if (fundRiskNote) detail.fundRiskNote = fundRiskNote;
      const restrictedCountLabel = getBrandTranslation(tr, slug, module, "restricted_count_label");
      if (restrictedCountLabel) detail.restrictedCountLabel = restrictedCountLabel;
      const restrictedNote = getBrandTranslation(tr, slug, module, "restricted_note");
      if (restrictedNote) detail.restrictedNote = restrictedNote;
      const supportedNote = getBrandTranslation(tr, slug, module, "supported_note");
      if (supportedNote) detail.supportedNote = supportedNote;
      const licenseNote = getBrandTranslation(tr, slug, module, "license_note");
      if (licenseNote) detail.licenseNote = licenseNote;
      const rewardsNote = getBrandTranslation(tr, slug, module, "rewards_note");
      if (rewardsNote) detail.rewardsNote = rewardsNote;
      const marketShareNote = getBrandTranslation(tr, slug, module, "market_share_note");
      if (marketShareNote) detail.marketShareNote = marketShareNote;
      const fundRefNote = getBrandTranslation(tr, slug, module, "fund_ref_note");
      if (fundRefNote) detail.fundRefNote = fundRefNote;
      for (const d of detail.dimensions) {
        const evidence = getBrandTranslation(tr, slug, module, `evidence:${d.key}`);
        if (evidence) d.evidence = evidence;
      }
    }
    return detail;
  } catch (e) {
    if (isEvaluationUnavailableError(e)) return null;
    throw e;
  }
}

/** 地球仪轻量取数：只取已发布评测的综合分/等级/核验日期/名称/官网。五字段
 * 均来自 evaluation_meta 单行 + platforms JOIN，与 getPublishedDetail 同口径
 *（composite/grade/review_date 取 meta 行；name/officialUrl 取 platforms 行，
 * name 不走译文表——getPublishedDetail 同样不翻译 name）。
 * 地球仪每家成员只用这五字段；走 getPublishedDetail 会额外发分数、国家
 *（evaluation_countries 每家约 31 行）、译文三路查询，纯浪费。
 * module 不存在或 meta 未发布时返回 null，与 getPublishedDetail 一致；
 * 迁移未应用时返回 null，不抛错。 */
export interface PublishedScoreSummary {
  composite: number;
  grade: Grade;
  reviewDate: string;
  name: string;
  officialUrl: string | null;
}

export async function getPublishedScoreSummary(
  db: D1Like,
  module: ModuleId,
  slug: string,
): Promise<PublishedScoreSummary | null> {
  const moduleDef = await getEvaluationModule(db, module);
  if (!moduleDef) return null;
  try {
    const meta = await db
      .prepare(
        `SELECT m.composite AS composite, m.grade AS grade, m.review_date AS review_date,
           p.name AS platform_name, p.official_url AS official_url
         FROM evaluation_meta m
         LEFT JOIN platforms p ON p.slug = m.platform_slug
         WHERE m.platform_slug = ? AND m.module = ? AND m.status = 'published'`,
      )
      .bind(slug, module)
      .first<Record<string, unknown>>();
    if (!meta) return null;
    return {
      composite: Number(meta.composite),
      grade: meta.grade as Grade,
      reviewDate: (meta.review_date as string) ?? "2026-11-30",
      name: (meta.platform_name as string | null) ?? slug,
      officialUrl: (meta.official_url as string | null) ?? null,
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
