/**
 * 地球仪首页挂载（服务端取数 + 客户端视口懒挂载，R2）。
 *
 * 与 /[locale]/globe 路由共用 lib/globe/server.ts 的 getGlobeData；
 * 取数失败时返回 null（首页不渲染地球仪区，不阻塞其余模块）。
 * 法线贴图 CC BY 4.0 署名行由 GlobeLazySection 在区内渲染（与路由页同款文案）。
 */
import { getDb } from "@/lib/d1";
import { getGlobeData } from "@/lib/globe/server";
import { getDictionary, type Locale } from "@/lib/i18n";
import GlobeLazySection from "./GlobeLazySection";

export default async function GlobeHomeMount({ locale }: { locale: Locale }) {
  let data: Awaited<ReturnType<typeof getGlobeData>> | null = null;
  try {
    data = await getGlobeData(getDb(), locale);
  } catch {
    data = null;
  }
  if (!data || data.layers.length === 0) return null;
  const dict = (await getDictionary(locale)) as unknown as Record<string, unknown>;
  const globeDict = (dict.globe ?? {}) as Record<string, string>;
  return (
    <GlobeLazySection
      locale={locale}
      layers={data.layers}
      countries={data.countries}
      countryWeb3={data.countryWeb3}
      platformDetails={data.platformDetails}
      dict={globeDict}
      meteor={data.meteor}
    />
  );
}
