/**
 * 地球仪页 /[locale]/globe（接线 lane，R1/R2/G1）。
 *
 * 服务端组件：metadata + 读 D1（globe_orbit_layers / globe_orbit_members /
 * globe_countries；分数走 lib/evaluation.ts 的 getPublishedDetail；描述走
 * D1 platform_translations 真实文案，R4）后序列化传给 GlobeSection。
 * D1 未接通时走 public/globe/seed.json 内嵌种子回退，分数区标注 DEMO
 *（规格第 3 节；GlobeSection 面板无分数即显示 DEMO，不编分数）。
 * 页面走 app/[locale]/layout 的站点头尾与语言切换（R1），不自造页眉。
 */
import type { Metadata } from "next";
import Link from "next/link";
import GlobeSection from "@/components/globe/GlobeSection";
import { getDb } from "@/lib/d1";
import { getGlobeData } from "@/lib/globe/server";
import { getDictionary } from "@/lib/i18n";
import { pageSeo } from "@/lib/seo";
import { asLocale } from "../layout";

/** 法线贴图 CC BY 4.0 署名行（lane 3a 移交；其余 4 张 NASA 公有领域无需署名）。 */
export const GLOBE_TEXTURE_ATTRIBUTION =
  "Textures: Solar System Scope (solarsystemscope.com), CC BY 4.0.";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = asLocale(raw);
  const dict = (await getDictionary(locale)) as unknown as Record<string, unknown>;
  const globe = (dict.globe ?? {}) as Record<string, unknown>;
  const title =
    typeof globe.title === "string" && globe.title ? `${globe.title} | JB8.ai` : "Globe | JB8.ai";
  const description =
    typeof globe.subtitle === "string" && globe.subtitle
      ? globe.subtitle
      : "Interactive globe: 33 platforms on orbit, venues and regulation by country.";
  return pageSeo({ locale, path: "/globe", title, description });
}

export default async function GlobePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  const locale = asLocale(raw);
  const dict = (await getDictionary(locale)) as unknown as Record<string, unknown>;
  const globeDict = (dict.globe ?? {}) as Record<string, string>;
  const data = await getGlobeData(getDb(), locale);
  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <GlobeSection
        locale={locale}
        layers={data.layers}
        countries={data.countries}
        countryWeb3={data.countryWeb3}
        platformDetails={data.platformDetails}
        dict={globeDict}
        meteor={data.meteor}
      />
      <p className="mt-4 text-center text-[11px] text-white/35">{GLOBE_TEXTURE_ATTRIBUTION}</p>
      {data.demo && (
        <p className="mt-1 text-center text-[11px] text-amber-300/70">
          DEMO — {locale.startsWith("zh") ? "演示数据（D1 未接通），分数为占位标注" : "Demo data (D1 unavailable); scores are placeholders"}
        </p>
      )}
      <p className="mt-2 text-center text-xs text-white/40">
        <Link href={`/${locale}`} className="text-[#7cc4ff] hover:underline">
          {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}JB8.ai
        </Link>
      </p>
    </div>
  );
}
