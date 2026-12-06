/**
 * JB8.ai — 后台可视化配置统一 Zod Schema + 发布门禁（2026-12-06，visual-admin-seo 集成）。
 *
 * 来源：用户提供的 jb8-visual-admin-seo-starter 示意包 src/lib/admin-config-schema.ts，
 * 按 Phase A 结论改写（检查点 data-files/visual-admin-seo-20261206/PROGRESS.md）：
 * - 语种以树里 lib/i18n LOCALES 为唯一来源，不另定义（10 语种一致，已核对）；
 * - PageLayoutConfigSchema 的 page 枚举去掉不存在的 "news"（趣社区已下架，无 news 页）；
 * - 区块（blocks）模型供未来可视化编辑器使用；现行排布仍是 page_layouts.modules
 *   模块 ID 列表（见 app/api/admin/layouts），两者不混用。
 */
import { z } from "zod";
import { LOCALES, type Locale } from "./i18n";

export const SUPPORTED_LOCALES = LOCALES;
export type { Locale };

export const DeviceScopeSchema = z.enum(["all", "desktop", "mobile"]);
export const EnvScopeSchema = z.enum(["prod", "test"]);

export const PageBlockSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    "hero_galactic",
    "announcement_bar",
    "pillar_cards",
    "live_prices",
    "leaderboard",
    "evaluation_grid",
    "latest_updates",
    "ad_slot",
    "faq_accordion",
    "custom_banner",
  ]),
  enabled: z.boolean().default(true),
  sortOrder: z.number().int().min(0),
  devices: DeviceScopeSchema.default("all"),
  locales: z.array(z.enum(SUPPORTED_LOCALES)).optional(),
  schedule: z.object({
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
  }).optional(),
  props: z.record(z.string(), z.unknown()).default({}),
});

export const PageLayoutConfigSchema = z.object({
  page: z.enum(["home", "apps", "games", "explorer", "platform_detail"]),
  version: z.number().int().min(1),
  blocks: z.array(PageBlockSchema).min(1),
});

export const NavItemConfigSchema = z.object({
  id: z.string().min(1),
  href: z.string().startsWith("/"),
  sortOrder: z.number().int().min(0),
  visible: z.boolean(),
  devices: DeviceScopeSchema.default("all"),
  authState: z.enum(["all", "guest", "authenticated"]).default("all"),
  // partialRecord：真实 nav_items 行只有 9 语种标签（缺 ru，2026-11-30 俄语接入后未补），
  // 全量必填会把真实数据判为非法。缺语种是内容缺口（另记），不是发布拦截项。
  labels: z.partialRecord(z.enum(SUPPORTED_LOCALES), z.string().min(1)),
});

export const EvaluationDimensionSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  weight: z.number().int().min(1).max(100),
});

export const EvaluationModuleConfigSchema = z.object({
  module: z.enum(["betting", "cex", "dex"]),
  name: z.string().min(1),
  dimensions: z.array(EvaluationDimensionSchema).length(6).refine(
    (dims) => dims.reduce((sum, d) => sum + d.weight, 0) === 100,
    { message: "六维权重之和必须严格等于 100" }
  ),
  reason: z.string().min(4, "修改评测权重必须填写操作原因"),
});

export const AdCampaignConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  env: EnvScopeSchema.default("prod"),
  slotId: z.string().min(1),
  creativeId: z.string().min(1),
  status: z.enum(["draft", "active", "paused", "ended"]),
  billingModel: z.enum(["cpm", "cpc", "cpt"]),
  unitPriceUsd: z.number().min(0),
  budgetUsd: z.number().min(0).nullable().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  priority: z.number().int().min(1).max(100).default(10),
  weight: z.number().int().min(1).max(100).default(1),
  device: DeviceScopeSchema.default("all"),
  locale: z.union([z.literal(""), z.enum(SUPPORTED_LOCALES)]).default(""),
  country: z.string().default(""),
  freqCapPerDay: z.number().int().min(1).nullable().optional(),
}).refine((c) => new Date(c.endsAt) > new Date(c.startsAt), {
  message: "结束时间必须晚于开始时间",
});

export const EdgeLocaleSnapshotSchema = z.object({
  locale: z.enum(SUPPORTED_LOCALES),
  bundleVersion: z.number().int().min(1),
  generatedAt: z.string().datetime(),
  navItems: z.array(NavItemConfigSchema),
  layouts: z.record(z.string(), PageLayoutConfigSchema),
  siteTexts: z.record(z.string(), z.string()),
  killSwitches: z.record(z.string(), z.boolean()),
});

export type PageLayoutConfig = z.infer<typeof PageLayoutConfigSchema>;
export type NavItemConfig = z.infer<typeof NavItemConfigSchema>;
export type EdgeLocaleSnapshot = z.infer<typeof EdgeLocaleSnapshotSchema>;

const CJK_REGEX = /[一-鿿]/;

export function validatePublishGate(params: {
  locale: Locale;
  texts: Record<string, string>;
  urls?: string[];
}): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!["zh-CN", "zh-TW", "ja"].includes(params.locale)) {
    for (const [key, val] of Object.entries(params.texts)) {
      if (val && CJK_REGEX.test(val)) {
        errors.push(`[中文残留拦截] locale=${params.locale} key=${key} 包含中文字符`);
      }
    }
  }
  for (const url of params.urls ?? []) {
    if (url.includes("workers.dev")) {
      errors.push(`[测试域名拦截] 禁止发布含 workers.dev 的链接: ${url}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export function computeFieldDiff(
  before: Record<string, unknown>,
  after: Record<string, unknown>
): Record<string, { before: unknown; after: unknown }> {
  const diff: Record<string, { before: unknown; after: unknown }> = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const k of keys) {
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) {
      diff[k] = { before: before[k], after: after[k] };
    }
  }
  return diff;
}
