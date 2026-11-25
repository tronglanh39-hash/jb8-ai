import { PageHead, Section, StatusPill, Table } from "../ui";

/**
 * 语言 SEO（需求书第 11、12、15 节）：9 种语言翻译、标题、描述、
 * hreflang、sitemap。第 9 种 vi（越南语）为 2026-11-25 补充，
 * 可在后台 locales 配置中替换为德语/葡萄牙语/高棉语等（见 docs/I18N.md）。
 */
const LOCALES = [
  { language: "简体中文", code: "zh-CN", status: "待翻译" },
  { language: "英语", code: "en", status: "待翻译" },
  { language: "日语", code: "ja", status: "待翻译" },
  { language: "韩语", code: "ko", status: "待翻译" },
  { language: "中文繁体", code: "zh-TW", status: "待翻译" },
  { language: "泰语", code: "th", status: "待翻译" },
  { language: "西班牙语", code: "es", status: "待翻译" },
  { language: "法语", code: "fr", status: "已翻译" },
  { language: "越南语", code: "vi", status: "已翻译" },
];

export default function AdminSeoPage() {
  return (
    <div>
      <PageHead
        title="语言 SEO"
        intro="管理 9 种语言的翻译、页面标题、描述、hreflang 与 sitemap。多语言覆盖导航、按钮、平台详情、广告文案、趣站、资讯、SEO 元数据；支持语言兜底和人工校对。"
      />
      <Section title="语言覆盖（9 种）">
        <Table
          headers={["语言", "代码", "翻译状态"]}
          rows={LOCALES.map((l) => [
            l.language,
            <code key="code" className="text-xs text-sky-300">{l.code}</code>,
            <StatusPill key="st" text={l.status} />,
          ])}
        />
      </Section>
      <Section title="SEO 配置">
        <Table
          headers={["配置项", "状态", "说明"]}
          rows={[
            ["Title / Description", <StatusPill key="a" text="待配置" />, "平台 / 趣站 / 资讯独立 URL 与独立元数据"],
            ["Canonical / Sitemap / Robots", <StatusPill key="b" text="待配置" />, "由前端负责人随 [locale] 路由提供"],
            ["Open Graph / hreflang / Schema", <StatusPill key="c" text="待配置" />, "8 语言 hreflang 对照 locales 表"],
          ]}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        接 Supabase 后：翻译来自 translations 表；SEO 元数据随各页面路由配置。
      </p>
    </div>
  );
}
