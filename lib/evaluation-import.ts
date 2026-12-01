/**
 * 六维评测 — 导入文件校验（后台导入 API 与测试共用）。
 * 校验失败时整批拒绝并返回逐项错误，不写半批数据。
 * 注意：同一品牌同一 ISO 可同时出现在受限与支持清单（如 Stake 的 6 个
 * 持牌分站市场正因有本地站而出现在本站受限名单上），故不做两者互斥校验。
 */
import {
  computeComposite,
  gradeFor,
  weightsSumTo100,
  type DimensionDef,
  type GradeScaleEntry,
} from "./evaluation";
import { ISO_TO_CONTINENT } from "./evaluation-continents";

export const LICENSE_STATUSES = ["可核验", "部分可核验", "存疑", "待核验", "未查到"] as const;
export const FUND_RISKS = ["中低", "中", "中高", "高", "极高"] as const;
export const REGION_KEYS = ["CN", "HK", "TW", "SG", "MO"] as const;

export interface ImportDimensionScore {
  score: number;
  evidence: string;
  source: string;
  sourceType?: string | null;
}

export interface ImportBrand {
  slug: string;
  name: string;
  onSite: boolean;
  publishEligible: boolean;
  rank?: number;
  year?: number | null;
  operator?: string | null;
  intro?: string;
  composite: number;
  grade: string;
  dims: Record<string, ImportDimensionScore>;
  licenseText?: string | null;
  licenseStatus?: string | null;
  licenseNote?: string | null;
  fundRisk?: string | null;
  fundRiskNote?: string | null;
  marketShare?: string | null;
  marketShareNote?: string | null;
  deposits?: string | null;
  fundRef?: number | null;
  fundRefNote?: string | null;
  fundRefBreakdown?: {
    por: number | null;
    isolation: number | null;
    insurance: number | null;
    scale: number | null;
    withdrawal: number | null;
  };
  rewardsNote?: string | null;
  restricted: Array<[string, string]>;
  restrictedCountLabel: string;
  restrictedNote?: string | null;
  supported?: Array<[string, string]>;
  supportedNote?: string | null;
  regions?: Record<string, string>;
  regionsNote?: string | null;
}

export interface ImportDoc {
  module: string;
  moduleName?: string;
  reviewDate?: string;
  dimensions: DimensionDef[];
  gradeScale: GradeScaleEntry[];
  fundRefWeights?: Record<string, number> | null;
  brands: ImportBrand[];
}

export type ImportValidation =
  | { ok: true; doc: ImportDoc }
  | { ok: false; errors: string[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isIntInRange(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

export function validateImportDoc(input: unknown): ImportValidation {
  const errors: string[] = [];
  if (!isRecord(input)) return { ok: false, errors: ["导入文件须为 JSON 对象"] };
  const doc = input as unknown as ImportDoc;

  if (doc.module !== "betting" && doc.module !== "cex" && doc.module !== "dex") {
    errors.push("module 须为 betting / cex / dex 之一");
  }
  if (!Array.isArray(doc.dimensions) || doc.dimensions.length !== 6) {
    errors.push("dimensions 须为 6 个维度的数组");
  }
  const dimKeys: string[] = [];
  if (Array.isArray(doc.dimensions)) {
    const seen = new Set<string>();
    doc.dimensions.forEach((d, i) => {
      if (!isRecord(d)) {
        errors.push(`dimensions[${i}] 须为对象`);
        return;
      }
      if (!isNonEmptyString(d.key)) errors.push(`dimensions[${i}].key 为必填`);
      else if (seen.has(d.key as string)) errors.push(`dimensions[${i}].key 重复：${d.key}`);
      else {
        seen.add(d.key as string);
        dimKeys.push(d.key as string);
      }
      if (!isNonEmptyString(d.name)) errors.push(`dimensions[${i}].name 为必填`);
      if (!isIntInRange(d.weight, 0, 100)) errors.push(`dimensions[${i}].weight 须为 0–100 的整数`);
    });
    if (dimKeys.length === 6 && !weightsSumTo100(doc.dimensions as DimensionDef[])) {
      errors.push("dimensions 权重合计须为 100");
    }
  }
  if (!Array.isArray(doc.gradeScale) || doc.gradeScale.length === 0) {
    errors.push("gradeScale 为必填数组");
  } else if (!doc.gradeScale.some((g) => isRecord(g) && g.min === 0)) {
    errors.push("gradeScale 须包含 min 为 0 的最低档");
  }
  if (!Array.isArray(doc.brands) || doc.brands.length === 0) {
    errors.push("brands 为必填非空数组");
    return { ok: false, errors };
  }

  const validDims = dimKeys.length === 6;
  const validScale = Array.isArray(doc.gradeScale) && doc.gradeScale.length > 0;
  doc.brands.forEach((b, i) => {
    const at = `brands[${i}]`;
    if (!isRecord(b)) {
      errors.push(`${at} 须为对象`);
      return;
    }
    if (typeof b.slug !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(b.slug)) {
      errors.push(`${at}.slug 须为小写字母、数字或连字符`);
    }
    if (!isNonEmptyString(b.name)) errors.push(`${at}.name 为必填`);
    if (typeof b.onSite !== "boolean") errors.push(`${at}.onSite 须为布尔值`);
    if (typeof b.publishEligible !== "boolean") errors.push(`${at}.publishEligible 须为布尔值`);
    if (b.licenseStatus !== undefined && b.licenseStatus !== null && !LICENSE_STATUSES.includes(b.licenseStatus as (typeof LICENSE_STATUSES)[number])) {
      errors.push(`${at}.licenseStatus 取值非法：${b.licenseStatus}`);
    }
    if (b.fundRisk !== undefined && b.fundRisk !== null && !FUND_RISKS.includes(b.fundRisk as (typeof FUND_RISKS)[number])) {
      errors.push(`${at}.fundRisk 取值非法：${b.fundRisk}`);
    }
    if (b.fundRef !== undefined && b.fundRef !== null && (typeof b.fundRef !== "number" || b.fundRef < 0 || b.fundRef > 100)) {
      errors.push(`${at}.fundRef 须为 0–100 的数字或空`);
    }
    if (b.fundRefBreakdown !== undefined && b.fundRefBreakdown !== null) {
      for (const k of ["por", "isolation", "insurance", "scale", "withdrawal"] as const) {
        const v = (b.fundRefBreakdown as Record<string, unknown>)[k];
        if (v !== null && v !== undefined && typeof v !== "number") {
          errors.push(`${at}.fundRefBreakdown.${k} 须为数字或 null`);
        }
      }
    }
    if (!isNonEmptyString(b.restrictedCountLabel)) {
      errors.push(`${at}.restrictedCountLabel 为必填（按 PDF 原样保留，不许修正）`);
    }
    if (!isRecord(b.dims)) {
      errors.push(`${at}.dims 为必填对象`);
    } else if (validDims) {
      for (const key of dimKeys) {
        const d = (b.dims as Record<string, unknown>)[key];
        if (!isRecord(d)) {
          errors.push(`${at}.dims.${key} 缺失`);
          continue;
        }
        if (!isIntInRange(d.score, 0, 100)) errors.push(`${at}.dims.${key}.score 须为 0–100 的整数`);
        if (!isNonEmptyString(d.evidence)) errors.push(`${at}.dims.${key}.evidence 为必填`);
        if (!isNonEmptyString(d.source)) errors.push(`${at}.dims.${key}.source 为必填`);
      }
      // 综合分与评级必须与维度分按取整规则重算一致。
      if (typeof b.composite === "number" && Array.isArray(doc.dimensions)) {
        const dimScores = (doc.dimensions as DimensionDef[]).map((dim) => {
          const d = (b.dims as unknown as Record<string, Record<string, unknown>>)[dim.key];
          return { score: typeof d?.score === "number" ? d.score : 0, weight: dim.weight };
        });
        const recomputed = computeComposite(dimScores);
        if (recomputed !== b.composite) {
          errors.push(`${at}.composite 与维度分重算不一致：文件 ${b.composite}，重算 ${recomputed}`);
        } else if (validScale && typeof b.grade === "string") {
          const g = gradeFor(recomputed, doc.gradeScale as GradeScaleEntry[]);
          if (g !== b.grade) errors.push(`${at}.grade 与综合分不符：文件 ${b.grade}，应为 ${g}`);
        }
      }
    }
    validateCountryList(b.restricted, `${at}.restricted`, errors);
    if (b.supported !== undefined) validateCountryList(b.supported, `${at}.supported`, errors);
    if (b.regions !== undefined && b.regions !== null) {
      if (!isRecord(b.regions)) errors.push(`${at}.regions 须为对象`);
      else {
        for (const k of Object.keys(b.regions)) {
          if (!REGION_KEYS.includes(k as (typeof REGION_KEYS)[number])) {
            errors.push(`${at}.regions 含非法键：${k}`);
          } else if (!isNonEmptyString((b.regions as Record<string, unknown>)[k])) {
            errors.push(`${at}.regions.${k} 为必填`);
          }
        }
      }
    }
  });

  return errors.length > 0 ? { ok: false, errors } : { ok: true, doc };
}

function validateCountryList(
  list: unknown,
  at: string,
  errors: string[],
): void {
  if (!Array.isArray(list)) {
    errors.push(`${at} 须为 [ISO, 中文名] 数组`);
    return;
  }
  const seen = new Set<string>();
  list.forEach((entry, j) => {
    if (!Array.isArray(entry) || entry.length !== 2) {
      errors.push(`${at}[${j}] 须为 [ISO, 中文名]`);
      return;
    }
    const [iso, name] = entry as unknown[];
    if (typeof iso !== "string" || !/^[A-Z]{2}$/.test(iso)) {
      errors.push(`${at}[${j}] ISO 须为两位大写字母：${String(iso)}`);
      return;
    }
    if (!ISO_TO_CONTINENT[iso]) errors.push(`${at}[${j}] ISO 未知（不在大洲映射中）：${iso}`);
    if (seen.has(iso)) errors.push(`${at}[${j}] ISO 重复：${iso}`);
    seen.add(iso);
    if (!isNonEmptyString(name)) errors.push(`${at}[${j}] 中文名为必填`);
  });
}
