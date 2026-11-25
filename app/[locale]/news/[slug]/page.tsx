import Link from "next/link";
import { notFound } from "next/navigation";
import AdSlot from "@/components/AdSlot";
import { NEWS } from "@/lib/data/sites";
import { LOCALES, asLocale } from "../../layout";
import { formatDate } from "../page";

// 资讯详情页：展示来源 / 作者 / 时间；广告位 D。

export async function generateStaticParams() {
  return LOCALES.flatMap((locale) =>
    NEWS.map((n) => ({ locale, slug: n.slug })),
  );
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = asLocale(rawLocale);
  const item = NEWS.find((n) => n.slug === slug);
  if (!item) notFound();

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-8 sm:px-6">
      <nav aria-label="面包屑" className="text-sm text-slate-500">
        <Link href={`/${locale}`} className="hover:text-slate-200">
          首页
        </Link>
        {" / "}
        <Link href={`/${locale}/news`} className="hover:text-slate-200">
          资讯
        </Link>
      </nav>

      <article className="mt-6">
        <h1 className="text-2xl font-bold leading-snug text-slate-100 sm:text-3xl">
          {item.title}
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          {`来源：${item.source} · 作者：${item.author} · ${formatDate(item.publishedAt)}`}
        </p>
        <p className="mt-6 leading-relaxed text-slate-300">{item.summary}</p>
      </article>

      <div className="mt-8">
        <AdSlot slot="D" locale={locale} />
      </div>

      <p className="mt-6">
        <Link href={`/${locale}/news`} className="text-sm text-[#7cc4ff] hover:underline">
          ← 返回资讯列表
        </Link>
      </p>
    </div>
  );
}
