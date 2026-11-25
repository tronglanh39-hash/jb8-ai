import { PLATFORMS, type PlatformCategory } from "@/lib/data/platforms";
import { PageHead, Section, StatusPill, Table } from "../ui";

/**
 * 平台管理（需求书第 4、12 节）。
 * 数据来自 lib/data/platforms.ts：31 家真实平台
 *（CEX 10、Chain DEX 10（含已确认的 Aster）、Crypto Casino 11）。
 * 接 Supabase 后改为读 platforms / platform_categories / platform_links 表。
 * 品牌牌：public/platforms/*.svg 为 JB8.ai 二次设计（见 docs/TRADEMARK.md）；
 * Logo 上传字段见下方“品牌牌 / Logo 管理”区（可选替换，非上线必需）。
 */
const CATEGORY_LABEL: Record<PlatformCategory, string> = {
  cex: "CEX",
  dex: "Chain DEX",
  casino: "Crypto Casino",
};

const ROWS = PLATFORMS.map((p) => ({
  name: p.name,
  slug: p.slug,
  category: CATEGORY_LABEL[p.category],
  sort: p.sortOrder,
  enabled: p.active ? "启用" : "停用",
  status: p.active ? "上线" : "下线",
}));

export default function AdminPlatformsPage() {
  return (
    <div>
      <PageHead
        title="平台管理"
        intro="管理 31 家平台的分类、Logo、官方链接、推广链接、排序与上下线。Logo 只使用经核实的官方品牌素材，不使用 AI 仿制商标（见 docs/ACCEPTANCE.md，需用户提供）。"
      />
      <Section title={`全部平台（共 ${ROWS.length} 家）`}>
        <Table
          headers={["平台", "Slug", "分类", "排序", "启用", "上下线状态"]}
          rows={ROWS.map((p) => [
            p.name,
            <code key="slug" className="text-xs text-sky-300">{p.slug}</code>,
            p.category,
            String(p.sort),
            <StatusPill key="en" text={p.enabled} />,
            <StatusPill key="st" text={p.status} />,
          ])}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        接 Supabase 后：平台数据来自 platforms / platform_categories /
        platform_links 表，支持后台编辑 Logo、链接、排序与上下线，并写入
        admin_audit_logs。
      </p>
      <Section title="品牌牌 / Logo 管理">
        <p className="text-sm text-zinc-400">
          当前 31 家平台品牌牌为 JB8.ai 二次设计（public/platforms/*.svg，
          见 docs/TRADEMARK.md 与 docs/BRAND.md），已可直接上线，无需等待授权。
          如需替换为官方授权 Logo，可在此上传（可选，非必需）。
        </p>
        <label className="mt-3 block text-sm text-zinc-300">
          Logo 上传（可选，SVG/PNG；接 Supabase Storage 后启用）
          <input
            type="file"
            accept="image/svg+xml,image/png"
            disabled
            className="mt-1 block w-full max-w-md rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-zinc-400 disabled:opacity-50"
          />
        </label>
        <p className="mt-2 text-xs text-zinc-500">
          上传字段当前为演示占位（disabled），接 Supabase Storage 后启用；
          上传的官方 Logo 须经授权核验，不得拉伸、改色或改变比例。
        </p>
      </Section>
    </div>
  );
}
