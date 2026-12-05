/**
 * 六维评测后台管理页共享类型与评级徽章。
 * 评级色阶只用站点原紫色 token（--jb8-primary 往下逐级变暗），不写死色值。
 */

export interface DimScore {
  key: string;
  name: string;
  weight: number;
  score: number | null;
  evidence: string | null;
  source: string | null;
  sourceType: string | null;
}

export interface CountryItem {
  iso: string;
  nameZh: string;
  note: string | null;
  source: string | null;
}

export interface FundRefBreakdown {
  por: number | null;
  isolation: number | null;
  insurance: number | null;
  scale: number | null;
  withdrawal: number | null;
}

export interface BrandDetail {
  slug: string;
  module: string;
  composite: number | null;
  grade: string | null;
  intro: string | null;
  operator: string | null;
  year: number | null;
  licenseText: string | null;
  licenseStatus: string | null;
  licenseNote: string | null;
  fundRisk: string | null;
  fundRiskNote: string | null;
  marketShare: string | null;
  marketShareNote: string | null;
  deposits: string | null;
  fundRefScore: number | null;
  fundRefBreakdown: FundRefBreakdown | null;
  fundRefNote: string | null;
  rewardsNote: string | null;
  videoUrl: string | null;
  regions: { CN: string; HK: string; TW: string; SG: string; MO: string } | null;
  restrictedCountLabel: string | null;
  restrictedNote: string | null;
  supportedNote: string | null;
  status: string;
  reviewDate: string;
  publishedVersion: number;
  publishedAt: string | null;
  updatedAt: string;
  onSite: boolean;
  dimensions: DimScore[];
  restricted: CountryItem[];
  supported: CountryItem[];
}

export interface BrandListItem {
  slug: string;
  name: string;
  onSite: boolean;
  composite: number | null;
  grade: string | null;
  fundRisk: string | null;
  fundRefScore: number | null;
  marketShare: string | null;
  status: string;
  reviewDate: string;
  publishedVersion: number;
  publishedAt: string | null;
}

export interface ModuleDef {
  module: string;
  name: string;
  dimensions: Array<{ key: string; name: string; weight: number }>;
  gradeScale: Array<{ grade: string; min: number; label: string }>;
  fundRefWeights: Record<string, number>;
  status: string;
}

export const FUND_RISKS = ["中低", "中", "中高", "高", "极高"] as const;
export const LICENSE_STATUSES = ["可核验", "部分可核验", "存疑", "待核验", "未查到"] as const;

/** 评级 → 紫色阶（A 最亮，往下逐级变暗；color-mix 只混站点原 token，不写死色值）。 */
export function gradeVar(grade: string | null): string {
  switch (grade) {
    case "A":
      return "var(--jb8-primary)";
    case "A-":
      return "color-mix(in srgb, var(--jb8-primary) 82%, var(--color-panel))";
    case "B+":
      return "color-mix(in srgb, var(--jb8-primary) 66%, var(--color-panel))";
    case "B":
      return "color-mix(in srgb, var(--jb8-primary) 52%, var(--color-panel))";
    case "C+":
      return "color-mix(in srgb, var(--jb8-primary) 40%, var(--color-panel))";
    case "C":
      return "color-mix(in srgb, var(--jb8-primary) 30%, var(--color-panel))";
    case "D":
      return "color-mix(in srgb, var(--jb8-primary) 20%, var(--color-panel))";
    default:
      return "color-mix(in srgb, var(--jb8-primary) 20%, var(--color-panel))";
  }
}

/** 评级徽章样式：紫底一律用浅色字（--color-mist）。 */
export function gradeBadgeStyle(grade: string | null): React.CSSProperties {
  return {
    backgroundColor: gradeVar(grade),
    color: "var(--color-mist)",
  };
}

/* ---- 最新动态（迁移 066）共享类型与选项 ---- */

export type UpdateStatus = "draft" | "published" | "archived";

export interface UpdateRow {
  id: number;
  platformSlug: string;
  module: string;
  accountId: number | null;
  channel: string;
  kind: string;
  title: string;
  summary: string | null;
  url: string;
  mediaUrl: string | null;
  publishedAt: string;
  status: UpdateStatus;
  sortOrder: number;
  isPinned: number;
  sourceBatch: string | null;
  verified: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  accountHandle: string | null;
}

export interface AccountRow {
  id: number;
  platformSlug: string;
  module: string;
  channel: string;
  handle: string;
  url: string;
  displayName: string | null;
  isOfficial: number;
  autoPublish: number;
  status: "active" | "paused";
  createdAt: string;
  updatedAt: string;
}

/** 渠道枚举（8 个，v1 定稿；文字徽章，不引品牌 Logo）。 */
export const UPDATE_CHANNELS = [
  { value: "x", label: "X" },
  { value: "telegram", label: "Telegram" },
  { value: "youtube", label: "YouTube" },
  { value: "blog", label: "Blog" },
  { value: "discord", label: "Discord" },
  { value: "medium", label: "Medium" },
  { value: "reddit", label: "Reddit" },
  { value: "other", label: "Other" },
] as const;

export const UPDATE_KINDS = [
  { value: "official", label: "Official" },
  { value: "hot", label: "Hot post" },
] as const;

export const UPDATE_MODULES = [
  { value: "betting", label: "Betting" },
  { value: "cex", label: "CEX" },
  { value: "dex", label: "DEX" },
] as const;
