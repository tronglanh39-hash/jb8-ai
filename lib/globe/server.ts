/**
 * 地球仪服务端取数（接线 lane，/[locale]/globe 与首页共用）。
 *
 * D1 接通时读 globe_orbit_layers / globe_orbit_members / globe_countries，
 * 分数走 lib/evaluation.ts 的 getPublishedDetail，描述走 D1
 * platform_translations 真实文案（R4）；国家 Web3 分组由 evaluation_countries
 * 实时算出（G9）。D1 未接通（本地构建/无绑定）或 globe 表缺失时，走
 * public/globe/seed.json 内嵌种子回退（与迁移 085 同源），分数区标注 DEMO
 *（demo=true；GlobeSection 面板无分数时即显示 DEMO，不编分数）。
 */
import { getPublishedScoreSummary, type ModuleId } from "@/lib/evaluation";
import type { D1Like } from "@/lib/d1";
import type {
  CountryWeb3Groups,
  GlobeCountryInfo,
  GlobePlatformDetail,
  GlobePlatformRef,
} from "@/components/globe/GlobeSection";
import type { GlobeOrbitLayer, GlobeOrbitMember } from "@/components/globe/GlobeStage";
import { GLOBE_COUNTRIES_177 } from "./countries-177";
import {
  DEFAULT_GLOBE_METEOR_CONFIG,
  GLOBE_CAPPED_LAYERS,
  GLOBE_METEOR_SETTINGS_KEY,
  parseMeteorConfig,
  type GlobeMeteorConfig,
} from "./admin";
import seedJson from "../../public/globe/seed.json";

export interface GlobePageData {
  layers: GlobeOrbitLayer[];
  countries: GlobeCountryInfo[];
  countryWeb3: Record<string, CountryWeb3Groups>;
  platformDetails: Record<string, GlobePlatformDetail>;
  meteor: GlobeMeteorConfig;
  /** true = 种子回退（D1 未接通或 globe 表缺失），分数区标注 DEMO。 */
  demo: boolean;
}

interface SeedMember {
  slug: string;
  name: string;
  group: string;
  color: string;
  logoUrl: string;
  score: number | null;
  grade: string | null;
}

interface SeedLayer {
  id: string;
  slug: string;
  label: string;
  radius: number;
  tiltX: number;
  tiltZ: number;
  speed: number;
  color: string;
  opacity: number;
  tube: number;
  phase: number;
  sort: number;
  active: number;
  members: SeedMember[];
}

interface SeedCountry {
  iso2: string;
  nameEn: string;
  nameZh: string;
  lat: number;
  lng: number;
  offline: string[];
  onlineText: string;
  hasProfile: boolean;
}

const SEED = seedJson as unknown as {
  layers: SeedLayer[];
  countries: SeedCountry[];
  meteor: GlobeMeteorConfig;
};

function seedLayers(): GlobeOrbitLayer[] {
  return SEED.layers.map((l) => ({
    id: l.id,
    slug: l.slug,
    label: l.label,
    radius: l.radius,
    tiltX: l.tiltX,
    tiltZ: l.tiltZ,
    speed: l.speed,
    color: l.color,
    opacity: l.opacity,
    tube: l.tube,
    phase: l.phase,
    members: l.members.map(
      (m): GlobeOrbitMember => ({
        slug: m.slug,
        name: m.name,
        group: m.group,
        color: m.color,
        logoUrl: m.logoUrl,
        score: null,
        grade: null,
      }),
    ),
  }));
}

function seedCountries(): GlobeCountryInfo[] {
  const profiles = new Map(SEED.countries.map((c) => [c.iso2, c]));
  return GLOBE_COUNTRIES_177.map((c) => {
    const p = profiles.get(c.iso2);
    return {
      iso2: c.iso2,
      nameEn: c.nameEn,
      nameZh: p?.nameZh ?? c.nameEn,
      offline: p?.offline ?? [],
      onlineText: p?.onlineText ?? null,
      hasProfile: Boolean(p),
    };
  });
}

function seedPlatformDetails(): Record<string, GlobePlatformDetail> {
  const out: Record<string, GlobePlatformDetail> = {};
  for (const layer of SEED.layers) {
    for (const m of layer.members) {
      out[m.slug] = {
        slug: m.slug,
        name: m.name,
        logoUrl: m.logoUrl,
        group: m.group,
        color: m.color,
        score: null,
        grade: null,
        reviewedAt: null,
        description: null,
        officialUrl: null,
      };
    }
  }
  return out;
}

function seedData(): GlobePageData {
  return {
    layers: seedLayers(),
    countries: seedCountries(),
    countryWeb3: {},
    platformDetails: seedPlatformDetails(),
    meteor: { ...SEED.meteor },
    demo: true,
  };
}

/** 轨道 slug → 六维评测 module（casino 走 betting，与详情页同口径）。 */
export function moduleForLayerSlug(layerSlug: string): ModuleId | null {
  if (layerSlug === "cex") return "cex";
  if (layerSlug === "casino") return "betting";
  if (layerSlug === "dex") return "dex";
  return null;
}

interface PlatformRow {
  slug: string;
  name: string;
  category: string;
  brandColor: string;
  logoPath: string;
  officialUrl: string;
}

async function loadGlobeDataFromDb(db: D1Like, locale: string): Promise<GlobePageData> {
  const [{ results: layerRows }, { results: memberRows }, { results: platformRows }] =
    await Promise.all([
      db
        .prepare(
          "SELECT id, slug, label, radius, tilt_x, tilt_z, speed, color, opacity, tube, sort, active FROM globe_orbit_layers ORDER BY sort",
        )
        .all<Record<string, unknown>>(),
      db
        .prepare(
          "SELECT layer_id, platform_slug, sort FROM globe_orbit_members ORDER BY layer_id, sort",
        )
        .all<Record<string, unknown>>(),
      db
        .prepare(
          "SELECT slug, name, category, brand_color, logo_path, official_url FROM platforms WHERE deleted_at IS NULL",
        )
        .all<Record<string, unknown>>(),
    ]);
  if (layerRows.length === 0) return seedData();

  const platforms = new Map<string, PlatformRow>();
  for (const r of platformRows) {
    platforms.set(String(r.slug), {
      slug: String(r.slug),
      name: (r.name as string | null) ?? String(r.slug),
      category: String(r.category ?? ""),
      brandColor: (r.brand_color as string | null) ?? "#8B6FFF",
      logoPath: (r.logo_path as string | null) ?? `/platforms/${r.slug}.svg`,
      officialUrl: (r.official_url as string | null) ?? "",
    });
  }

  // 描述：D1 platform_translations 真实文案（R4）；当前语种缺译文回退 zh-CN。
  // 一次查询取请求语种 + zh-CN 两行（D1 压量：原两次调用各全扫一次
  // platform_translations，每非中文渲染省一次全表扫描；语种优先逻辑不变）。
  const descBySlug = new Map<string, string>();
  {
    const { results } = await db
      .prepare(
        `SELECT p.slug AS slug, pt.locale AS locale, pt.description AS description
         FROM platform_translations pt JOIN platforms p ON p.id = pt.platform_id
         WHERE pt.locale IN (?, 'zh-CN') AND pt.status = 'published'`,
      )
      .bind(locale)
      .all<Record<string, unknown>>();
    // 请求语种优先：同 slug 有两行时请求语种覆盖 zh-CN；空文案不入库。
    const fallback = new Map<string, string>();
    for (const r of results) {
      const slug = String(r.slug);
      const text = String(r.description ?? "").trim();
      if (!text) continue;
      if (String(r.locale) === locale) descBySlug.set(slug, text);
      else if (!fallback.has(slug)) fallback.set(slug, text);
    }
    for (const [slug, text] of fallback) {
      if (!descBySlug.has(slug)) descBySlug.set(slug, text);
    }
  }

  // 分数：逐家轻量取数（综合分/等级/核验日期/名称/官网，五字段均来自
  // evaluation_meta 单行，与 getPublishedDetail 同口径；地球仪不用分数明细、
  // 国家与译文，走全量 getPublishedDetail 每家多付分数 + 国家约 31 行 + 译文）。
  const membersByLayer = new Map<string, Array<Record<string, unknown>>>();
  for (const m of memberRows) {
    const list = membersByLayer.get(String(m.layer_id)) ?? [];
    list.push(m);
    membersByLayer.set(String(m.layer_id), list);
  }
  const platformDetails: Record<string, GlobePlatformDetail> = {};
  const layers: GlobeOrbitLayer[] = await Promise.all(
    layerRows.map(async (l) => {
      const layerSlug = String(l.slug);
      const evalModule = moduleForLayerSlug(layerSlug);
      const members: GlobeOrbitMember[] = await Promise.all(
        (membersByLayer.get(String(l.id)) ?? []).map(async (m) => {
          const slug = String(m.platform_slug);
          const platform = platforms.get(slug);
          const detail =
            evalModule && db
              ? await getPublishedScoreSummary(db, evalModule, slug).catch(() => null)
              : null;
          const score =
            detail && Number.isFinite(detail.composite)
              ? Math.round(detail.composite * 10) / 10
              : null;
          platformDetails[slug] = {
            slug,
            name: detail?.name ?? platform?.name ?? slug,
            logoUrl: platform?.logoPath ?? `/platforms/${slug}.svg`,
            group: layerSlug === "cex" ? "cex" : layerSlug === "casino" ? "casino" : "dex",
            color: platform?.brandColor ?? "#8B6FFF",
            score,
            grade: detail?.grade ?? null,
            reviewedAt: detail?.reviewDate ?? null,
            description: descBySlug.get(slug) ?? null,
            officialUrl: detail?.officialUrl ?? platform?.officialUrl ?? null,
          };
          return {
            slug,
            name: platformDetails[slug].name,
            group: platformDetails[slug].group,
            color: platformDetails[slug].color,
            logoUrl: platformDetails[slug].logoUrl,
            score,
            grade: platformDetails[slug].grade,
          } satisfies GlobeOrbitMember;
        }),
      );
      return {
        id: String(l.id),
        slug: layerSlug,
        label: String(l.label),
        radius: Number(l.radius),
        tiltX: Number(l.tilt_x),
        tiltZ: Number(l.tilt_z),
        speed: Number(l.speed),
        color: String(l.color),
        opacity: Number(l.opacity),
        tube: Number(l.tube),
        phase: 0,
        members,
      } satisfies GlobeOrbitLayer;
    }),
  );

  // 国家：177 名单（TopoJSON）+ globe_countries 档案（13 国，R6 已核验）。
  const { results: countryRows } = await db
    .prepare(
      "SELECT iso2, name_en, name_zh, offline_json, online_text FROM globe_countries",
    )
    .all<Record<string, unknown>>();
  const profiles = new Map(
    countryRows.map((r) => [
      String(r.iso2),
      {
        nameZh: (r.name_zh as string | null) ?? String(r.name_en),
        offline: parseOfflineJson(r.offline_json as string | null),
        onlineText: (r.online_text as string | null) ?? null,
      },
    ]),
  );
  const countries: GlobeCountryInfo[] = GLOBE_COUNTRIES_177.map((c) => {
    const p = profiles.get(c.iso2);
    return {
      iso2: c.iso2,
      nameEn: c.nameEn,
      nameZh: p?.nameZh ?? c.nameEn,
      offline: p?.offline ?? [],
      onlineText: p?.onlineText ?? null,
      hasProfile: Boolean(p),
    };
  });

  // 国家 Web3 分组：evaluation_countries 实时算出（G9）。
  const countryWeb3 = await loadCountryWeb3(db, platforms);

  // 流星配置：system_settings（无行/非法回默认）。
  let meteor: GlobeMeteorConfig = { ...DEFAULT_GLOBE_METEOR_CONFIG };
  try {
    const row = await db
      .prepare("SELECT value FROM system_settings WHERE key = ?")
      .bind(GLOBE_METEOR_SETTINGS_KEY)
      .first<{ value: string }>();
    if (row) meteor = parseMeteorConfig(row.value);
  } catch {
    // 读不到配置不阻塞页面。
  }

  return { layers, countries, countryWeb3, platformDetails, meteor, demo: false };
}

function parseOfflineJson(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

async function loadCountryWeb3(
  db: D1Like,
  platforms: Map<string, PlatformRow>,
): Promise<Record<string, CountryWeb3Groups>> {
  const out: Record<string, CountryWeb3Groups> = {};
  try {
    const { results } = await db
      .prepare(
        "SELECT platform_slug, country_iso, status FROM evaluation_countries",
      )
      .all<Record<string, unknown>>();
    const empty = (): CountryWeb3Groups => ({
      supported: { casino: [], cex: [], dex: [] },
      restricted: [],
      unconfirmed: [],
    });
    for (const r of results) {
      const slug = String(r.platform_slug);
      const iso = String(r.country_iso ?? "").toUpperCase();
      const status = String(r.status);
      const platform = platforms.get(slug);
      if (!iso || !platform) continue;
      const ref: GlobePlatformRef = {
        slug,
        name: platform.name,
        logoUrl: platform.logoPath,
        group: platform.category,
        color: platform.brandColor,
      };
      const groups = out[iso] ?? (out[iso] = empty());
      if (status === "supported") {
        if (platform.category === "casino") groups.supported.casino.push(ref);
        else if (platform.category === "cex") groups.supported.cex.push(ref);
        else if (platform.category === "dex") groups.supported.dex.push(ref);
      } else if (status === "restricted") {
        groups.restricted.push(ref);
      } else if (status === "unconfirmed") {
        groups.unconfirmed.push(ref);
      }
    }
  } catch {
    // evaluation_countries 不可用时各国走空分组，面板显示“暂无”，不 500。
  }
  return out;
}

/**
 * 取地球仪页数据：D1 未接通或 globe 表缺失/查询失败时走种子回退（demo=true），
 * 绝不 500。首页与 /globe 路由共用同一份数据。
 */
export async function getGlobeData(
  db: D1Like | null,
  locale: string,
): Promise<GlobePageData> {
  if (!db) return seedData();
  try {
    return await loadGlobeDataFromDb(db, locale);
  } catch {
    return seedData();
  }
}

/** 后台管理 API 用：轨道层 + 成员 + 国家档案 + 流星配置原始行。 */
export async function getGlobeAdminData(db: D1Like): Promise<{
  layers: Array<Record<string, unknown>>;
  members: Array<Record<string, unknown>>;
  countries: Array<Record<string, unknown>>;
  meteor: GlobeMeteorConfig;
  cappedTotal: number;
}> {
  const [{ results: layers }, { results: members }, { results: countries }] =
    await Promise.all([
      db
        .prepare(
          "SELECT id, slug, label, radius, tilt_x, tilt_z, speed, color, opacity, tube, sort, active FROM globe_orbit_layers ORDER BY sort",
        )
        .all<Record<string, unknown>>(),
      db
        .prepare(
          "SELECT id, layer_id, platform_slug, sort FROM globe_orbit_members ORDER BY layer_id, sort",
        )
        .all<Record<string, unknown>>(),
      db
        .prepare(
          "SELECT iso2, name_en, name_zh, offline_json, online_text, updated_at FROM globe_countries ORDER BY iso2",
        )
        .all<Record<string, unknown>>(),
    ]);
  const cappedLayerIds = new Set(
    layers
      .filter((l) => (GLOBE_CAPPED_LAYERS as readonly string[]).includes(String(l.slug)))
      .map((l) => String(l.id)),
  );
  const cappedTotal = members.filter((m) => cappedLayerIds.has(String(m.layer_id))).length;
  let meteor: GlobeMeteorConfig = { ...DEFAULT_GLOBE_METEOR_CONFIG };
  try {
    const row = await db
      .prepare("SELECT value FROM system_settings WHERE key = ?")
      .bind(GLOBE_METEOR_SETTINGS_KEY)
      .first<{ value: string }>();
    if (row) meteor = parseMeteorConfig(row.value);
  } catch {
    // 读不到配置不阻塞后台。
  }
  return { layers, members, countries, meteor, cappedTotal };
}
