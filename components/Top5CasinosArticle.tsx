/**
 * 专题《2026年亚洲五大在线赌场顶级品牌测评》— 前台精致文章页。
 * 内容一律来自 resolveTop5Content（CMS 优先，无 D1 时 mock 兜底），本组件不硬编码正文。
 * 每家章节结构统一：H2 + 正文段落 + 赞助大图与图注 + “访问官网”按钮 +
 * 收尾赞美段 + 18+ 尾注，无资料卡/视觉模块。H1 唯一；H2 为章节，H3 为卡片标题。
 */
import Link from "next/link";
import { renderMarkdownToHtml } from "@/lib/cms-articles";
import {
  TOP5_BRAND_NAMES,
  TOP5_COVER_ALT_ZH,
  TOP5_COVER_IMAGE,
  top5Ui,
  type Top5BrandKey,
  type Top5ResolvedContent,
} from "@/lib/top5-casinos";
import AdSlot from "./AdSlot";
import Top5BackToTop from "./Top5BackToTop";

/** 封面品牌锚点标签（双语展示名，与用户给定口径一致）。 */
const TOP5_COVER_CHIPS: { key: Top5BrandKey; label: string }[] = [
  { key: "m88", label: "M88" },
  { key: "fun88", label: "FUN88" },
  { key: "pinnacle", label: "平博888 (Pinnacle888)" },
  { key: "mk", label: "MK体育 (MK Sports)" },
];

/**
 * 品牌正文分段：介绍段落 / 收尾赞美段 / 18+ 尾注。
 * 末段为 18+ 说明时先剥离，收尾段为其前一段；其余为介绍段落。
 * 段落不足 3 段或收尾段不是纯段落（标题/表格/列表）时不分段，
 * 此时赞助图不插入正文中间（回退整段渲染 + 节末按钮）。
 */
function splitBrandBody(md: string): { head: string; closing: string; tailNote: string } | null {
  const paras = md
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  let tailNote = "";
  let rest = paras;
  const last = paras[paras.length - 1] ?? "";
  if (
    /^(18\+|18岁|未成年人|请理性参与|Play responsibly|Gambling content)/i.test(last) ||
    last.includes("请理性参与") ||
    last.includes("Play responsibly")
  ) {
    tailNote = last;
    rest = paras.slice(0, -1);
  }
  if (rest.length < 3) return null;
  const closing = rest[rest.length - 1];
  if (/^(#{1,6}\s|\||\s*[-*]\s|>\s|<)/.test(closing) || closing.includes("\n## ")) return null;
  return { head: rest.slice(0, -1).join("\n\n"), closing, tailNote };
}

export interface Top5RelatedLink {
  slug: string;
  title: string;
  summary: string;
}

export default function Top5CasinosArticle({
  content,
  locale,
  h1,
  coverImage,
  coverAlt,
  related,
  fallbackNotice,
  disclaimer,
}: {
  content: Top5ResolvedContent;
  locale: string;
  h1: string;
  coverImage: string;
  coverAlt: string;
  related: Top5RelatedLink[];
  fallbackNotice: string | null;
  disclaimer: string;
}) {
  const ui = top5Ui(locale);
  return (
    <main className="mx-auto w-full max-w-3xl min-w-0 px-4 py-8 sm:px-6">
      <Top5BackToTop label={ui.backToTop} />
      <nav aria-label="Breadcrumb" className="text-xs text-[#7cc4ff]">
        <Link href={`/${locale}/articles`} className="hover:underline">{ui.breadcrumbArticles}</Link>
        {" / "}
        <span className="text-slate-400">{ui.breadcrumbCasinoReview}</span>
      </nav>

      {/* 封面 */}
      <header className="mt-4">
        <h1 className="text-3xl font-bold leading-tight text-slate-100 sm:text-4xl">{h1}</h1>
        <p className="mt-3 text-base leading-relaxed text-slate-300">{content.subtitle}</p>
        <p className="mt-3 text-sm text-slate-400">
          {content.author}
          {` · ${content.publishDate}`}
          {content.modifiedDate !== content.publishDate ? ` · ${ui.updatedOn} ${content.modifiedDate}` : ""}
        </p>
        {fallbackNotice ? (
          <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 text-xs leading-6 text-amber-200/90">
            {fallbackNotice}
          </p>
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverImage || TOP5_COVER_IMAGE}
          alt={coverAlt || TOP5_COVER_ALT_ZH}
          className="mt-6 aspect-[1200/630] w-full rounded-2xl object-cover"
          fetchPriority="high"
        />
        {/* 封面品牌锚点：真实可点按钮，跳到对应品牌章节（静态 SVG 作 <img> 时其内部文字点不了，故用 HTML 按钮） */}
        <nav className="mt-4 flex flex-wrap gap-2">
          {TOP5_COVER_CHIPS.map((chip) => (
            <a
              key={chip.key}
              href={`#brand-${chip.key}`}
              className="inline-flex items-center justify-center rounded-full border border-white/25 bg-white/[0.08] px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-white/50 hover:bg-white/[0.14] active:scale-[0.98]"
            >
              {chip.label}
            </a>
          ))}
        </nav>
      </header>

      {/* 目录 */}
      <nav aria-label={ui.toc} className="card mt-8">
        <h2 className="text-base font-bold text-slate-100">{ui.toc}</h2>
        <ol className="mt-3 space-y-2 text-sm">
          <li>
            <a href="#intro" className="text-[#7cc4ff] hover:underline">{ui.intro}</a>
          </li>
          {content.brands.map((b, i) => (
            <li key={b.key}>
              <a href={`#brand-${b.key}`} className="text-[#7cc4ff] hover:underline">
                {i + 1}. {b.name}
                {b.chineseName && b.chineseName !== b.name ? `（${b.chineseName}）` : ""}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {/* 导语 */}
      <section id="intro" aria-label={ui.intro} className="mt-10 scroll-mt-24">
        <h2 className="text-xl font-bold text-slate-100">{ui.intro}</h2>
        <article
          className="mt-4 space-y-4 text-[15px] leading-7 text-slate-200 [&_strong]:text-slate-100"
          dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(content.intro) }}
        />
      </section>

      {/* 五家章节 */}
      {content.brands.map((brand, i) => {
        const split = splitBrandBody(brand.bodyMarkdown);
        const sponsor = content.sponsorImages.find((s) => s.brand === brand.key);
        return (
        <section key={brand.key} aria-label={brand.name} className="mt-12">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFF]/25 text-lg font-bold text-violet-200">
              {i + 1}
            </span>
            <div className="min-w-0">
              <h2 id={`brand-${brand.key}`} className="scroll-mt-24 text-2xl font-bold text-slate-100">
                {brand.name}
                {brand.chineseName && brand.chineseName !== brand.name ? (
                  <span className="ms-2 text-lg font-semibold text-slate-400">{brand.chineseName}</span>
                ) : null}
              </h2>
            </div>
          </div>

          <article
            className="mt-5 space-y-4 text-[15px] leading-7 text-slate-200 [&_strong]:text-slate-100 [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-slate-100 [&_hr]:border-white/10 [&_table]:text-sm [&_td]:border-b [&_td]:border-white/5 [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:border-b [&_th]:border-white/10 [&_th]:px-3 [&_th]:py-2 [&_th]:text-start [&_th]:text-slate-100"
            dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(split ? split.head : brand.bodyMarkdown) }}
          />

          {/* 赞助图（原资料卡位置）：介绍段落后、收尾赞美段之前 */}
          {sponsor ? (
            <figure className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
              {sponsor.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={sponsor.image_url} alt={sponsor.caption} className="aspect-[16/9] w-full object-cover" loading="lazy" decoding="async" />
              ) : (
                // 图片缺失时只留无字空位，不出现任何内部备注文字。
                <div aria-hidden="true" className="aspect-[16/9] w-full bg-gradient-to-br from-[#2d1b69]/60 to-[#0f2a4a]/60" />
              )}
              <figcaption className="px-4 pt-3 text-xs leading-5 text-slate-400">
                {sponsor.caption}{" "}
                <a href={sponsor.source_url} target="_blank" rel="noopener noreferrer" className="text-[#7cc4ff] hover:underline">
                  {ui.readMore}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
                </a>
              </figcaption>
              {/* 无官网链接时整个按钮不渲染：不留灰掉的死按钮，不留任何备注。 */}
              {content.brandLinks[brand.key] ? (
                <div className="px-4 pb-4 pt-3">
                  <a
                    href={content.brandLinks[brand.key]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary"
                  >
                    {ui.officialSite}：{TOP5_BRAND_NAMES[brand.key]}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
                  </a>
                </div>
              ) : null}
            </figure>
          ) : (
            content.brandLinks[brand.key] ? (
              <p className="mt-4">
                <a
                  href={content.brandLinks[brand.key]}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                >
                  {ui.officialSite}：{TOP5_BRAND_NAMES[brand.key]}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
                </a>
              </p>
            ) : null
          )}

          {/* 收尾赞美段 + 18+ 尾注 */}
          {split ? (
            <article
              className="mt-5 space-y-4 text-[15px] leading-7 text-slate-200 [&_strong]:text-slate-100"
              dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(split.closing) }}
            />
          ) : null}
          {split?.tailNote ? (
            <p className="mt-4 text-xs leading-6 text-slate-400">{split.tailNote}</p>
          ) : null}
        </section>
        );
      })}

      {/* 广告位 D：资讯详情页（无投放时 AdSlot 自身隐藏，不留空白） */}
      <div className="mt-10">
        <AdSlot slot="D" locale={locale} />
      </div>

      {/* 免责声明 + 更新记录 */}
      <section aria-label={ui.disclaimerTitle} className="mt-12 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs leading-6 text-amber-200/90">
        <h2 className="text-sm font-bold text-amber-200">{ui.disclaimerTitle}</h2>
        {content.disclaimerMarkdown ? (
          <article
            className="mt-1 space-y-2 [&_a]:text-[#7cc4ff] [&_a]:underline [&_ul]:list-disc [&_ul]:ps-5"
            dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(content.disclaimerMarkdown) }}
          />
        ) : (
          <p className="mt-1">{disclaimer}</p>
        )}
        <p className="mt-1">18+ · 请遵守当地法律。具体优惠信息以官方网站为准。</p>
      </section>
      {content.updateLog.length > 0 ? (
        <section aria-label={ui.updateLog} className="mt-6">
          <h2 className="text-sm font-bold text-slate-200">{ui.updateLog}</h2>
          <ul className="mt-2 space-y-1 text-xs leading-5 text-slate-400">
            {content.updateLog.map((u) => (
              <li key={`${u.date}-${u.note.slice(0, 12)}`}>{u.date} — {u.note}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* 相关文章 */}
      {related.length > 0 ? (
        <section aria-label={ui.related} className="mt-12">
          <h2 className="text-xl font-bold text-slate-100">{ui.related}</h2>
          <ul className="mt-4 space-y-3">
            {related.map((r) => (
              <li key={r.slug} className="card">
                <h3 className="text-base font-semibold text-slate-100">
                  <Link href={`/${locale}/articles/${r.slug}`} className="hover:text-[#7cc4ff]">{r.title}</Link>
                </h3>
                {r.summary ? <p className="mt-1 line-clamp-2 text-sm text-slate-400">{r.summary}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
