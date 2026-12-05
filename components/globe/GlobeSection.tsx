
/**
 * 地球仪 React 包装（R2/R3/R7）：取数、持有选中态、渲染面板与控制条。
 * 舞台本身（GlobeStage）只负责 raycast 回调；星链与流星实体由本组件
 * 经 GlobeStage 预留的 extrasGroupRef 挂载。星链采用双轨道 7×2 编队。
 *
 * 数据经 props 进（接线 lane 后续传真实服务端数据；preview 用开发 fixture）。
 * 面板形态照 SolarSystemSection：舞台为 relative 受限区块
 * （h-[340px] sm:h-[420px] lg:h-[600px]，rounded-2xl border bg-[#04030B]），
 * 面板为 section 内浮层（桌面舞台内右侧、H5 bottom sheet，同一组件两种布局）。
 * 提示文字全走 DOM 浮层（R5：3D 内零文字）；无 toast、无 localStorage、无 CDN。
 */
"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { loadLogoTexture } from "@/components/home/solar-system/textures";
import { TOP5_COVER_MANIFEST_BLACKGOLD } from "@/lib/featured-covers";
import type { GlobeMeteorConfig } from "@/lib/globe/admin";
import { sunDirection } from "@/lib/globe/sun";
import type {
  GlobeHoverHit,
  GlobeOrbitLayer,
} from "./GlobeStage";
import { globeFitDistance, globePopulatedRadius, positionHoverTip } from "./GlobeStage";
import {
  ASIAN_ARTICLE_SLUG,
  METEOR_FLIGHT_MS,
  METEOR_MANUAL_BUSY_MS,
  METEOR_MANUAL_COOLDOWN_MS,
  easeMeteorProgress,
  meteorManualCooldownLeftMs,
  meteorManualCooling,
  meteorPathForDistance,
  meteorPositionAt,
  meteorSpeedFactor,
  nextCasinoIndex,
  shouldLaunchMeteor,
  type MeteorKind,
} from "./meteor";
import {
  CASINO_SLUGS,
  STARLINK_RADIUS,
  STARLINK_SPIN_SPEED,
  STARLINK_GROUP_COUNT,
  STARLINK_GROUP_SIZE,
  STARLINK_NODE_COUNT,
  STARLINK_TILT_X,
  STARLINK_TILT_Z,
  searchGlobe,
} from "./starlink";
import CountryPanel, { type CountryPostInput } from "./panels/CountryPanel";
import CountryFlag from "./panels/CountryFlag";
import PlatformPanel from "./panels/PlatformPanel";

const GlobeStage = dynamic(() => import("./GlobeStage"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-xs text-white/40">
      Loading globe…
    </div>
  ),
});

/* ------------------------------------------------------------------ */
/* 对外数据契约（接线 lane 按此传真实服务端数据）                      */
/* ------------------------------------------------------------------ */

export interface GlobePlatformRef {
  slug: string;
  name: string;
  logoUrl: string;
  group: string;
  color: string;
}

/** 卫星详情：分数/等级/最后核验日期/描述均由服务端经 getPublishedDetail 算好后下发。 */
export interface GlobePlatformDetail extends GlobePlatformRef {
  /** D1 真实综合分（一位小数）；无分数为 null，面板标注 DEMO，不编分数。 */
  score: number | null;
  grade: string | null;
  /** 最后核验日期（reviewed_at）。 */
  reviewedAt: string | null;
  /** D1 platform_translations 真实文案。 */
  description: string | null;
  officialUrl: string | null;
}

export interface GlobeCountryInfo {
  iso2: string;
  /** TopoJSON properties.name（英文）。 */
  nameEn: string;
  /** globe_countries.name_zh。 */
  nameZh: string;
  /** 线下场馆（globe_countries.offline_json，已 R6 核验）。 */
  offline: string[];
  /** 线上监管（globe_countries.online_text）。 */
  onlineText: string | null;
  /** 是否有精编档案；无则走通用 fallback。 */
  hasProfile: boolean;
}

export interface CountryWeb3Groups {
  supported: {
    casino: GlobePlatformRef[];
    cex: GlobePlatformRef[];
    dex: GlobePlatformRef[];
  };
  restricted: GlobePlatformRef[];
  unconfirmed: GlobePlatformRef[];
}

export interface GlobeCommunityPost {
  id: string;
  title: string;
  likesCount: number;
  authorLabel: string;
}

export interface GlobeSectionProps {
  locale: string;
  layers: GlobeOrbitLayer[];
  /** 全部 177 国（英文名 + 中文名 + ISO2）；接线 lane 由 TopoJSON + globe_countries 组装。 */
  countries: GlobeCountryInfo[];
  /** 各国 Web3 分组（服务端由 evaluation_countries 实时算出）。 */
  countryWeb3: Record<string, CountryWeb3Groups>;
  /** 33 家卫星详情（分数/描述由服务端算好）。 */
  platformDetails: Record<string, GlobePlatformDetail>;
  /** 亚洲流星徽章封面（默认按 locale 取 Top-5 黑金封面清单）。 */
  asianCoverUrl?: string;
  /** globe 分区词条（接线 lane 下发；缺省用内置中英文）。 */
  dict?: Record<string, string>;
  /**
   * 官网直达偏好（默认 false）：为 true 且平台配有官方直达链接时，
   * 流星二点计点击 type=outbound，否则 type=card；跳转目标始终为站内。
   */
  preferOutbound?: boolean;
  /**
   * 流星配置（后台 /admin/globe 可配；缺省 30 秒赌场组 / 90 秒亚洲组，
   * 见 lib/globe/admin.ts DEFAULT_GLOBE_METEOR_CONFIG）。
   */
  meteor?: GlobeMeteorConfig;
}

type OrbitFilter = "all" | "cex" | "casino" | "dex";

/* ---------------- 文案（词条未到前的内置中英文；接线 lane 的 dict 优先） ---------------- */

const ZH: Record<string, string> = {
  title: "地球仪",
  subtitle: "点击任意国家或轨道卫星，查看场馆、监管与真实评测。",
  searchPlaceholder: "搜索国家 / 平台…",
  searchHint: "可直接点击地球上任意国家",
  filterAll: "全部",
  filterCex: "CEX",
  filterCasino: "赌场",
  filterDex: "DEX",
  sunLabel: "太阳",
  sunManual: "手动",
  sunRealtime: "实时太阳",
  pause: "暂停",
  resume: "继续",
  reset: "重置",
  launchMeteor: "发射流星",
  meteorBusy: "飞行中，稍后再试",
  meteorLocked: "已锁定，再点跳转",
  pausedBadge: "已暂停",
  postSuccess: "发布成功。",
  postFailed: "发布失败，请稍后再试。",
  postsLoadFailed: "社区帖子加载失败。",
  top5Asian: "TOP 5 亚洲赌场",
};

const EN: Record<string, string> = {
  title: "Globe",
  subtitle: "Click any country or orbital satellite for venues, regulation and real reviews.",
  searchPlaceholder: "Search countries / platforms…",
  searchHint: "Or just click any country on the globe",
  filterAll: "All",
  filterCex: "CEX",
  filterCasino: "Casino",
  filterDex: "DEX",
  sunLabel: "Sun",
  sunManual: "Manual",
  sunRealtime: "Live sun",
  pause: "Pause",
  resume: "Resume",
  reset: "Reset",
  launchMeteor: "Launch meteor",
  meteorBusy: "In flight — try again shortly",
  meteorLocked: "Locked — click again to open",
  pausedBadge: "Paused",
  postSuccess: "Posted.",
  postFailed: "Post failed, please try again.",
  postsLoadFailed: "Failed to load community posts.",
  top5Asian: "TOP 5 Asian Casinos",
  close: "Close",
  offlineVenues: "Offline venues",
  onlineRegulation: "Online regulation",
  web3Availability: "Web3 availability",
  groupCasino: "Crypto casinos",
  groupCex: "Exchanges",
  groupDex: "DEX / Wallets",
  groupRestricted: "Restricted",
  groupUnconfirmed: "Unconfirmed",
  restrictedBadge: "Restricted",
  unconfirmedBadge: "Unconfirmed",
  noneInGroup: "None",
  web3Loading: "Loading availability…",
  communityPosts: "Community discussion",
  loading: "Loading…",
  noPosts: "No posts with this country tag yet — be the first.",
  likes: "Likes",
  postReview: "Post a review",
  checkingLogin: "Checking login status…",
  loginToPost: "Log in to post a review",
  yourRating: "Your rating",
  postTitlePh: "Title (2–120 characters)",
  postBodyPh: "Share your take on this country's venues, regulation or platforms…",
  postSubmit: "Publish review",
  posting: "Publishing…",
  postInvalid: "Title needs at least 2 characters and body cannot be empty.",
  score: "Score",
  noScore: "No published score yet",
  lastVerified: "Last verified",
  about: "About",
  noDescription: "No description yet.",
  viewReview: "View review",
  viewCommunity: "Community discussion",
  officialSite: "Official site",
  fallbackOffline: "No public information on large offline venues here yet.",
  fallbackOnline:
    "Follow local laws and use licensed channels; platform availability follows the Web3 groups below.",
};

/* ---------------- 流星运行时 ---------------- */

interface MeteorRuntime {
  id: string;
  kind: MeteorKind;
  slug: string;
  name: string;
  group: THREE.Group;
  trail: THREE.Line;
  trailPoints: THREE.Vector3[];
  ring: THREE.Mesh | null;
  /** 本颗流星的飞行起止点（polish-2a：按当前 fitDistance 缩放后取景内路径，见 meteor.ts）。 */
  start: { x: number; y: number; z: number };
  end: { x: number; y: number; z: number };
  bornAt: number;
  progress: number;
  /** 本颗独立速度因子（0.8–1.25）：飞行时长 = METEOR_FLIGHT_MS / speedFactor。 */
  speedFactor: number;
  /** 粒子拖尾：沿轨迹渐隐的火花点（与渐变线尾迹并存）。 */
  sparks: THREE.Points;
  /** 火花余寿（0–1，与 sparks 几何逐点对应；0 为熄灭）。 */
  sparkAges: Float32Array;
  /** 火花环形写入游标。 */
  sparkCursor: number;
  locked: boolean;
  disposed: boolean;
}

const TRAIL_POINTS = 24;
/** 粒子拖尾火花池大小（环形复用）。 */
const SPARK_COUNT = 48;
/** 每帧每颗流星新生成火花数。 */
const SPARKS_PER_FRAME = 2;
/** 火花余寿每秒衰减（约 0.6 秒熄灭）。 */
const SPARK_DECAY_PER_SECOND = 1.6;

/**
 * 粒子拖尾推进：每帧在头部附近撒 SPARKS_PER_FRAME 个火花（小随机偏移），
 * 全部火花余寿按 dt 衰减；熄灭的火花颜色归零（加色下不可见）。
 * 火花位置固定在出生点、随头部前移自然落后成拖尾。
 * 锁定时 emit=false，只衰减不新撒，火花随之熄灭。
 */
function updateMeteorSparks(
  m: MeteorRuntime,
  head: THREE.Vector3,
  dt: number,
  emit = true,
): void {
  const posAttr = m.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
  const colorAttr = m.sparks.geometry.getAttribute("color") as THREE.BufferAttribute;
  const sparkColor = new THREE.Color(m.kind === "casino" ? 0xffd27a : 0xa99aff);
  if (emit) {
    for (let n = 0; n < SPARKS_PER_FRAME; n++) {
      const i = m.sparkCursor;
      m.sparkCursor = (m.sparkCursor + 1) % SPARK_COUNT;
      m.sparkAges[i] = 1;
      posAttr.setXYZ(
        i,
        head.x + (Math.random() - 0.5) * 0.24,
        head.y + (Math.random() - 0.5) * 0.24,
        head.z + (Math.random() - 0.5) * 0.24,
      );
    }
  }
  for (let i = 0; i < SPARK_COUNT; i++) {
    m.sparkAges[i] = Math.max(0, m.sparkAges[i] - dt * SPARK_DECAY_PER_SECOND);
    const a = m.sparkAges[i];
    colorAttr.setXYZ(i, sparkColor.r * a, sparkColor.g * a, sparkColor.b * a);
  }
  posAttr.needsUpdate = true;
  colorAttr.needsUpdate = true;
}

function containSize(
  iw: number,
  ih: number,
  bw: number,
  bh: number,
): { w: number; h: number } {
  const aspect = Math.max(0.01, iw / Math.max(1, ih));
  const boxAspect = bw / bh;
  if (aspect >= boxAspect) return { w: bw, h: bw / aspect };
  return { w: bh * aspect, h: bh };
}

/** 亚洲徽章纹理：黑金封面圆形裁切 + 金色环 + 右上角金色角标点（3D 内不烤文字，R5）。 */
async function makeAsianBadgeTexture(coverUrl: string): Promise<THREE.CanvasTexture | null> {
  try {
    const tex = await new THREE.TextureLoader().loadAsync(coverUrl);
    const img = tex.image as HTMLImageElement;
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
    ctx.clip();
    const scale = Math.max(size / img.width, size / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
    ctx.strokeStyle = "#f5c451";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(size * 0.82, size * 0.18, 14, 0, Math.PI * 2);
    ctx.fillStyle = "#f5c451";
    ctx.fill();
    const out = new THREE.CanvasTexture(canvas);
    out.colorSpace = THREE.SRGBColorSpace;
    return out;
  } catch {
    return null;
  }
}

function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = (mesh as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
}

export default function GlobeSection({
  locale,
  layers,
  countries,
  countryWeb3,
  platformDetails,
  asianCoverUrl,
  dict,
  preferOutbound = false,
  meteor,
}: GlobeSectionProps) {
  const router = useRouter();
  const isZh = locale === "zh-CN" || locale === "zh-TW";
  /** 流星配置（后台可配；未传时用 G13 默认 30 秒 / 90 秒）。 */
  const casinoCadenceMs = (meteor?.casinoCadenceSec ?? 30) * 1000;
  const asianCadenceMs = (meteor?.asianCadenceSec ?? 90) * 1000;
  const asianSlug = meteor?.asianArticleSlug ?? ASIAN_ARTICLE_SLUG;
  const t = useCallback(
    (key: string, fallback: string): string => {
      if (dict && dict[key]) return dict[key];
      return isZh ? (ZH[key] ?? fallback) : (EN[key] ?? fallback);
    },
    [dict, isZh],
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const extrasRef = useRef<THREE.Group | null>(null);
  const spinRef = useRef<THREE.Group[]>([]);
  const starlinkBuiltRef = useRef(false);
  const starlinkTiltRef = useRef<THREE.Group[]>([]);
  const buildStarlinkRef = useRef<() => boolean>(() => false);
  const meteorsRef = useRef(new Map<string, MeteorRuntime>());
  const casinoIdxRef = useRef(-1);
  const lastCasinoLaunchRef = useRef<number | null>(null);
  const lastAsianLaunchRef = useRef<number | null>(null);
  const lastManualAtRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const inViewRef = useRef(true);

  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OrbitFilter>("all");
  const [stageKey, setStageKey] = useState(0);
  const [sunManualHour, setSunManualHour] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [lockedMeteor, setLockedMeteor] = useState<{
    id: string;
    kind: MeteorKind;
    name: string;
    slug: string;
  } | null>(null);
  const [manualCooldownLeft, setManualCooldownLeft] = useState(0);
  /** 手动发射被拒反馈（followup）：同组自动流星在飞时按钮显示“飞行中，稍后再试”的截止时间戳。 */
  const manualBusyUntilRef = useRef(0);
  const [manualBusy, setManualBusy] = useState(false);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  /** 星链/卫星/流星/国家悬停 tooltip（GlobeStage onHoverObject 回调进这里，DOM 浮层，R5）。 */
  const [hoverTip, setHoverTip] = useState<{ x: number; y: number; label: string } | null>(null);
  /** 悬停标签淡入（4c 追加③）：新标签先透明再 150ms 淡入，避免突然弹出；由 handleHover 驱动（事件回调内 setState，不用 effect）。 */
  const [tipShown, setTipShown] = useState(false);
  /** pill 元素（4f）：定位须按舞台相对钳位，pill 宽随标签长度变，故挂载后实测。 */
  const tipRef = useRef<HTMLDivElement | null>(null);
  /** 舞台首帧就绪（4c 追加④）：日间贴图上屏前骨架盖住舞台，不露黑框；changeFilter / resetAll 重挂舞台时置 false 重新遮盖。 */
  const [stageReady, setStageReady] = useState(false);
  const [posts, setPosts] = useState<GlobeCommunityPost[]>([]);
  /** posts 当前对应的国家；与 selectedCountry 不一致即为加载中（派生，不另设 loading state）。 */
  const [postsCountry, setPostsCountry] = useState<string | null>(null);
  const [postsError, setPostsError] = useState<string | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  /* ---------------- 派生数据 ---------------- */

  const allPlatforms = useMemo<GlobePlatformRef[]>(() => {
    const list: GlobePlatformRef[] = [];
    for (const layer of layers) {
      for (const m of layer.members) {
        list.push({ slug: m.slug, name: m.name, logoUrl: m.logoUrl, group: m.group, color: m.color });
      }
    }
    return list;
  }, [layers]);

  const searchResults = useMemo(
    () => searchGlobe(countries, allPlatforms, query),
    [countries, allPlatforms, query],
  );

  const filteredLayers = useMemo(
    () => (filter === "all" ? layers : layers.filter((l) => l.slug === filter)),
    [layers, filter],
  );

  const layerCounts = useMemo(() => {
    const count = (slug: string) =>
      layers.find((l) => l.slug === slug)?.members.length ?? 0;
    return { all: allPlatforms.length, cex: count("cex"), casino: count("casino"), dex: count("dex") };
  }, [layers, allPlatforms]);

  const selectedCountryInfo: GlobeCountryInfo | null = useMemo(() => {
    if (!selectedCountry) return null;
    const found = countries.find((c) => c.iso2 === selectedCountry);
    if (found) return found;
    // 177 国全覆盖时不应走到这里；fixture 只有 13 国时用通用 fallback 合成。
    return {
      iso2: selectedCountry,
      nameEn: selectedCountry,
      nameZh: selectedCountry,
      offline: [],
      onlineText: null,
      hasProfile: false,
    };
  }, [selectedCountry, countries]);

  const selectedPlatformDetail: GlobePlatformDetail | null = useMemo(() => {
    if (!selectedPlatform) return null;
    const detail = platformDetails[selectedPlatform];
    if (detail) return detail;
    const ref = allPlatforms.find((p) => p.slug === selectedPlatform);
    if (!ref) return null;
    return { ...ref, score: null, grade: null, reviewedAt: null, description: null, officialUrl: null };
  }, [selectedPlatform, platformDetails, allPlatforms]);

  const coverUrl = useMemo(() => {
    if (asianCoverUrl) return asianCoverUrl;
    const perLocale = TOP5_COVER_MANIFEST_BLACKGOLD[asianSlug];
    return perLocale?.[locale] ?? perLocale?.en ?? "/articles/top5-casinos-2026/cover.en.blackgold.png";
  }, [asianCoverUrl, asianSlug, locale]);

  const sunDir = useMemo(() => {
    if (sunManualHour === null) return null;
    const d = new Date();
    d.setUTCHours(Math.floor(sunManualHour), Math.round((sunManualHour % 1) * 60), 0, 0);
    return sunDirection(d);
  }, [sunManualHour]);

  const currentUtcHour = useMemo(() => {
    const now = new Date();
    return now.getUTCHours() + now.getUTCMinutes() / 60;
  }, []);

  /* ---------------- 登录态（发帖表单用；失败即视为未登录，不假装已登录） ---------------- */

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/auth/me")
      .then((r) => {
        if (!cancelled) setLoggedIn(r.ok);
      })
      .catch(() => {
        if (!cancelled) setLoggedIn(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /* ---------------- 视口内才跑流星计时器（冻结不叠加） ---------------- */

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      inViewRef.current = entries[0]?.isIntersecting ?? true;
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /* ---------------- 社区帖子：国家面板打开时拉取 ---------------- */

  /** 只取数、不 setState（effect 内只在异步回调里 setState，见下方）。 */
  const loadPosts = useCallback(
    async (iso2: string): Promise<GlobeCommunityPost[]> => {
      const url =
        `/api/community/posts?tag=${encodeURIComponent(`country:${iso2}`)}` +
        `&locale=${encodeURIComponent(locale)}&limit=5&sort=hot`;
      const res = await fetch(url);
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { items?: Array<Record<string, unknown>> };
      };
      if (!res.ok || !json.ok) throw new Error("fetch failed");
      return (json.data?.items ?? []).map((p) => ({
        id: String(p.id ?? ""),
        title: String(p.title ?? ""),
        likesCount: Number(p.likesCount ?? 0),
        authorLabel: String(p.authorLabel ?? ""),
      }));
    },
    [locale],
  );

  useEffect(() => {
    if (!selectedCountry) return;
    let cancelled = false;
    void loadPosts(selectedCountry).then(
      (items) => {
        if (cancelled) return;
        setPosts(items);
        setPostsError(null);
        setPostsCountry(selectedCountry);
      },
      () => {
        if (cancelled) return;
        setPosts([]);
        setPostsError(t("postsLoadFailed", "社区帖子加载失败。"));
        setPostsCountry(selectedCountry);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [selectedCountry, loadPosts, t]);

  const submitPost = useCallback(
    async (input: CountryPostInput): Promise<{ ok: boolean; message: string }> => {
      if (!selectedCountry) return { ok: false, message: t("postFailed", "发布失败，请稍后再试。") };
      try {
        const res = await fetch("/api/community/posts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            // 星级写进 body 首行（接口无专用评分字段，见 G15）。
            title: input.title,
            body: `评分 ${input.stars}/5\n${input.body}`,
            category: "daily",
            tags: [`country:${selectedCountry}`],
            locale,
          }),
        });
        const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
        if (!res.ok || !json.ok) {
          if (res.status === 401) setLoggedIn(false);
          return { ok: false, message: json.error?.message ?? t("postFailed", "发布失败，请稍后再试。") };
        }
        await loadPosts(selectedCountry).then(
          (items) => {
            setPosts(items);
            setPostsError(null);
            setPostsCountry(selectedCountry);
          },
          () => undefined,
        );
        return { ok: true, message: t("postSuccess", "发布成功。") };
      } catch {
        return { ok: false, message: t("postFailed", "发布失败，请稍后再试。") };
      }
    },
    [selectedCountry, locale, loadPosts, t],
  );

  /* ---------------- 流星：创建 / 清除 ---------------- */

  const removeMeteor = useCallback((id: string) => {
    const m = meteorsRef.current.get(id);
    if (!m || m.disposed) return;
    m.disposed = true;
    const extras = extrasRef.current;
    if (extras) {
      if (m.group.parent) m.group.parent.remove(m.group);
      if (m.trail.parent) m.trail.parent.remove(m.trail);
      if (m.sparks.parent) m.sparks.parent.remove(m.sparks);
    }
    disposeObject(m.group);
    disposeObject(m.trail);
    disposeObject(m.sparks);
    meteorsRef.current.delete(id);
    setLockedMeteor((prev) => (prev?.id === id ? null : prev));
  }, []);

  const spawnMeteor = useCallback(
    (kind: MeteorKind): boolean => {
      const extras = extrasRef.current;
      if (!extras || extras.children.length < 2) return false;
      const meteorGroup = extras.children[0] as THREE.Group;
      for (const m of meteorsRef.current.values()) {
        if (m.kind === kind && !m.disposed) return false; // 同组不叠加
      }
      let slug: string;
      let name: string;
      let logoUrl: string | null = null;
      let color = "#f5c451";
      if (kind === "casino") {
        const idx = nextCasinoIndex(casinoIdxRef.current, CASINO_SLUGS.length);
        casinoIdxRef.current = idx;
        slug = CASINO_SLUGS[idx];
        const detail = platformDetails[slug];
        const ref = allPlatforms.find((p) => p.slug === slug);
        name = detail?.name ?? ref?.name ?? slug;
        logoUrl = detail?.logoUrl ?? ref?.logoUrl ?? null;
        color = detail?.color ?? ref?.color ?? "#f5c451";
      } else {
        slug = asianSlug;
        name = t("top5Asian", "TOP 5 亚洲赌场");
      }
      const id = `${kind}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const group = new THREE.Group();
      // polish-2a：起止点按当前 fitDistance 缩放（与 GlobeStage 取景同公式、同轨道半径），
      // 否则新取景（相机约 27.69）下固定旧起止点整条路径投影到画布之外（F-6b-1）。
      // 舞台容器尺寸即 canvas 尺寸；量不到时回退桌面 1230x598。
      const wrap = stageWrapRef.current;
      const wrapW = wrap?.clientWidth ?? 1230;
      const wrapH = wrap?.clientHeight ?? 598;
      const fitDistance = globeFitDistance(
        globePopulatedRadius(filteredLayers),
        wrapW / Math.max(1, wrapH),
      );
      const path = meteorPathForDistance(fitDistance, wrapW / Math.max(1, wrapH));
      const start = path.start;
      group.position.set(start.x, start.y, start.z);
      // 流星核心：高亮内核 + 两层柔光球，避免“一个实心球拖一条线”的塑料感。
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 24, 18),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color) }),
      );
      head.userData.meteorId = id;
      group.add(head);
      const innerGlow = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 20, 16),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      group.add(innerGlow);
      const outerGlow = new THREE.Mesh(
        new THREE.SphereGeometry(0.58, 18, 14),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(kind === "casino" ? 0xffc65c : 0x9c8bff), transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      group.add(outerGlow);
      // 粒子拖尾：SPARK_COUNT 个火花点环形复用，沿轨迹逐帧生成、渐隐熄灭；
      // 初始全黑（加色下不可见），位置在首帧撒点时写入。
      const sparkGeometry = new THREE.BufferGeometry();
      sparkGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3),
      );
      sparkGeometry.setAttribute(
        "color",
        new THREE.BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3),
      );
      const sparks = new THREE.Points(
        sparkGeometry,
        new THREE.PointsMaterial({
          size: 0.14,
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          sizeAttenuation: true,
        }),
      );
      sparks.frustumCulled = false;
      const runtime: MeteorRuntime = {
        id,
        kind,
        slug,
        name,
        group,
        trail: new THREE.Line(
          new THREE.BufferGeometry(),
          new THREE.LineBasicMaterial({
            color: 0xffffff,
            vertexColors: true,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
        trailPoints: [],
        ring: null,
        start: path.start,
        end: path.end,
        bornAt: Date.now(),
        progress: 0,
        speedFactor: meteorSpeedFactor(),
        sparks,
        sparkAges: new Float32Array(SPARK_COUNT),
        sparkCursor: 0,
        locked: false,
        disposed: false,
      };
      const posAttr = new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 3), 3);
      const colorAttr = new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 3), 3);
      runtime.trail.geometry.setAttribute("position", posAttr);
      runtime.trail.geometry.setAttribute("color", colorAttr);
      runtime.trail.geometry.setDrawRange(0, 0);
      runtime.trail.frustumCulled = false;
      meteorGroup.add(group);
      extras.add(runtime.trail);
      extras.add(sparks);
      meteorsRef.current.set(id, runtime);

      // 徽章精灵：赌场组用平台真实 Logo；亚洲组用 Top-5 黑金封面圆形裁切。
      if (kind === "casino" && logoUrl) {
        void loadLogoTexture(logoUrl).then((tex) => {
          if (!tex || runtime.disposed) return;
          const img = tex.image as { width?: number; height?: number } | undefined;
          const size = containSize(img?.width ?? 480, img?.height ?? 160, 1.3, 0.65);
          const sprite = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
          );
          sprite.scale.set(size.w, size.h, 1);
          sprite.userData.meteorId = id;
          runtime.group.add(sprite);
        });
      } else if (kind === "asian") {
        void makeAsianBadgeTexture(coverUrl).then((tex) => {
          if (!tex || runtime.disposed) return;
          const sprite = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
          );
          sprite.scale.set(1.25, 1.25, 1);
          sprite.userData.meteorId = id;
          runtime.group.add(sprite);
        });
      }
      return true;
    },
    [allPlatforms, platformDetails, coverUrl, asianSlug, filteredLayers, t],
  );

  const spawnRef = useRef(spawnMeteor);
  useEffect(() => {
    spawnRef.current = spawnMeteor;
  }, [spawnMeteor]);

  const removeRef = useRef(removeMeteor);
  useEffect(() => {
    removeRef.current = removeMeteor;
  }, [removeMeteor]);

  /* ---------------- 流星计时器（两组独立；冻结/在飞/离视口均不发射） ---------------- */

  useEffect(() => {
    // 首颗：赌场组约 2 秒后、亚洲组约 8 秒后（原型首颗 1.8 秒口径）。
    const mountedAt = Date.now();
    lastCasinoLaunchRef.current = mountedAt - (casinoCadenceMs - 2000);
    lastAsianLaunchRef.current = mountedAt - (asianCadenceMs - 8000);
    const timer = window.setInterval(() => {
      const now = Date.now();
      setManualCooldownLeft(meteorManualCooldownLeftMs(now, lastManualAtRef.current));
      // 手动发射被拒反馈：截止时间一过即恢复按钮（500ms 轮询，约 2 秒后恢复）。
      setManualBusy(manualBusyUntilRef.current > now);
      // 星链构建重试：GlobeStage（ssr:false dynamic）晚挂载时在此补建。
      buildStarlinkRef.current();
      if (pausedRef.current || document.hidden || !inViewRef.current) return;
      if (
        shouldLaunchMeteor({
          elapsedMs: now - (lastCasinoLaunchRef.current ?? now),
          cadenceMs: casinoCadenceMs,
          active: [...meteorsRef.current.values()].some((m) => m.kind === "casino" && !m.disposed),
          paused: false,
          hidden: false,
          inView: true,
        })
      ) {
        if (spawnRef.current("casino")) lastCasinoLaunchRef.current = now;
      }
      if (
        shouldLaunchMeteor({
          elapsedMs: now - (lastAsianLaunchRef.current ?? now),
          cadenceMs: asianCadenceMs,
          active: [...meteorsRef.current.values()].some((m) => m.kind === "asian" && !m.disposed),
          paused: false,
          hidden: false,
          inView: true,
        })
      ) {
        if (spawnRef.current("asian")) lastAsianLaunchRef.current = now;
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [casinoCadenceMs, asianCadenceMs]);

  /* ---------------- 星链编队（G12）：挂载到 extras 星链组 ---------------- */
  // GlobeStage 是 ssr:false 的 dynamic import：首挂时舞台可能尚未就绪，
  // 一次性构建会在 extras 为空时提前返回且永不重跑（首版即因此从未建成）。
  // 故构建须可重试：挂载 effect 试一次 + 500ms 计时器每轮补试，直到建成。
  const buildStarlink = useCallback((): boolean => {
    if (starlinkBuiltRef.current) return true;
    const extras = extrasRef.current;
    if (!extras || extras.children.length < 2) return false;
    const starlinkGroup = extras.children[1] as THREE.Group;
    const casinoLayer = layers.find((l) => l.slug === "casino");
    const members = (casinoLayer?.members ?? CASINO_SLUGS.map((slug) => ({
      slug,
      name: platformDetails[slug]?.name ?? slug,
      logoUrl: platformDetails[slug]?.logoUrl ?? `/platforms/${slug}.svg`,
      color: platformDetails[slug]?.color ?? "#8b6fff",
    }))).slice(0, STARLINK_NODE_COUNT);
    const root = new THREE.Group();
    starlinkGroup.add(root);
    const spinGroups: THREE.Group[] = [];
    const planeConfigs = [
      { tiltX: STARLINK_TILT_X, tiltZ: STARLINK_TILT_Z, phase: 0, speed: STARLINK_SPIN_SPEED, color: 0x9b83ff },
      { tiltX: -0.58, tiltZ: 0.72, phase: Math.PI / STARLINK_GROUP_SIZE, speed: -STARLINK_SPIN_SPEED * 0.82, color: 0x55cfff },
    ].slice(0, STARLINK_GROUP_COUNT);

    // 两条相交的倾斜轨道，每条严格 7 个节点；节点随轨道公转，形成 7×2 编队。
    planeConfigs.forEach((config, planeIndex) => {
      const tilt = new THREE.Group();
      tilt.rotation.x = config.tiltX;
      tilt.rotation.z = config.tiltZ;
      root.add(tilt);
      const spin = new THREE.Group();
      tilt.add(spin);
      spinGroups.push(spin);
      const planeMembers = members.slice(planeIndex * STARLINK_GROUP_SIZE, planeIndex * STARLINK_GROUP_SIZE + STARLINK_GROUP_SIZE);
      // polish-4c（2026-12-05，主会话定夺）：星链轨道环线已删（两面同删；用户指“离地球最近的
      // 线下赌场信息的轴”即此环，r=7.35 贴着地球）。卫星、Logo 精灵与激光连线保留；Track 2
      // 加密赌场层环线（GlobeStage 按 layers 建）不动。

      const nodePositions: THREE.Vector3[] = [];
      planeMembers.forEach((member, index) => {
        const angle = config.phase + (index / STARLINK_GROUP_SIZE) * Math.PI * 2;
        const pos = new THREE.Vector3(STARLINK_RADIUS * Math.cos(angle), 0, STARLINK_RADIUS * Math.sin(angle));
        nodePositions.push(pos.clone());
        const nodeGroup = new THREE.Group();
        nodeGroup.position.copy(pos);
        nodeGroup.userData.slug = member.slug;
        spin.add(nodeGroup);
        // polish-4c：节点球心直径 0.29→0.6、晕半径 0.29→0.45 且 opacity 0.12→0.35（手机 1x 可见）。
        const halo = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 16, 12),
          new THREE.MeshBasicMaterial({ color: config.color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        nodeGroup.add(halo);
        const node = new THREE.Mesh(
          new THREE.SphereGeometry(0.3, 20, 16),
          new THREE.MeshStandardMaterial({ color: new THREE.Color(member.color), roughness: 0.22, metalness: 0.55, emissive: new THREE.Color(member.color), emissiveIntensity: 1.0 }),
        );
        node.userData.slug = member.slug;
        nodeGroup.add(node);
        void loadLogoTexture(member.logoUrl).then((tex) => {
          if (!tex || !nodeGroup.parent) return;
          const img = tex.image as { width?: number; height?: number } | undefined;
          // polish-4c：Logo 0.92×0.46→1.6×0.8，法线偏移 0.48→0.75（节点半径 0.3 + 半高 0.4 + 间隙 0.05）。
          const size = containSize(img?.width ?? 480, img?.height ?? 160, 1.6, 0.8);
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.98 }));
          sprite.scale.set(size.w, size.h, 1);
          sprite.position.copy(pos.clone().normalize().multiplyScalar(0.75));
          sprite.userData.slug = member.slug;
          nodeGroup.add(sprite);
        });
      });
      // 激光连线（缺口 1 补回，参考版缺失）：每条轨道面内一条独立激光线，
      // 连续穿过本面 7 个节点、首尾闭合；两组各一条，绝不恢复旧的单条 14 节点连线。
      // 加在 spin 内，与节点同速公转；弦线（七边形）区别于圆形轨道环线。
      // polish-4c：改管状（TubeGeometry，管半径 0.1 ≈ 390px 下约 2 CSS px）且不透明；
      // 管 mesh 禁 raycast，防抢节点点选（pick 取 starlink 首命中且须带 slug）。
      if (nodePositions.length > 1) {
        const segments = new THREE.CurvePath<THREE.Vector3>();
        for (let i = 0; i < nodePositions.length; i++) {
          const a = nodePositions[i];
          const b = nodePositions[(i + 1) % nodePositions.length];
          if (!a || !b) continue;
          segments.add(new THREE.LineCurve3(a.clone(), b.clone()));
        }
        const laser = new THREE.Mesh(
          new THREE.TubeGeometry(segments, nodePositions.length * 8, 0.1, 8, true),
          new THREE.MeshBasicMaterial({ color: config.color, transparent: false, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        laser.raycast = () => {};
        spin.add(laser);
      }
    });
    spinRef.current = spinGroups;
    starlinkTiltRef.current = [root];
    starlinkBuiltRef.current = true;
    return true;
  }, [layers, platformDetails]);

  useEffect(() => {
    buildStarlinkRef.current = buildStarlink;
  }, [buildStarlink]);

  useEffect(() => {
    buildStarlink();
    return () => {
      spinRef.current = [];
      for (const tilt of starlinkTiltRef.current) {
        if (tilt.parent) tilt.parent.remove(tilt);
        disposeObject(tilt);
      }
      starlinkTiltRef.current = [];
      starlinkBuiltRef.current = false;
    };
  }, [buildStarlink, stageKey]);

  /* ---------------- 动画循环：星链自转 + 流星飞行 / 锁定环脉冲 ---------------- */

  useEffect(() => {
    const meteors = meteorsRef.current;
    let raf = 0;
    const clock = new THREE.Clock();
    const tmp = new THREE.Vector3();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (pausedRef.current || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      spinRef.current.forEach((spin, index) => {
        const direction = index === 0 ? 1 : -0.82;
        spin.rotation.y += STARLINK_SPIN_SPEED * direction * dt;
      });
      for (const m of [...meteors.values()]) {
        if (m.disposed) continue;
        if (m.locked) {
          if (m.ring) {
            m.ring.rotation.z += dt * 1.2;
            const s = 1 + 0.08 * Math.sin(Date.now() / 300);
            m.ring.scale.setScalar(s);
          }
          updateMeteorSparks(m, m.group.position, dt, false);
          continue;
        }
        // 每颗独立速度 + 先加速后减速：progress 线性推进（满 1 结束），
        // 位置按缓动后进度取，飞行时长 = METEOR_FLIGHT_MS / speedFactor。
        m.progress += ((dt * 1000) / METEOR_FLIGHT_MS) * m.speedFactor;
        if (m.progress >= 1) {
          removeRef.current(m.id);
          continue;
        }
        const eased = easeMeteorProgress(m.progress);
        const p = meteorPositionAt(eased, m.start, m.end);
        // 轻微抛物弧线 + 深度漂移，避免机械直线滑行。
        p.y += Math.sin(eased * Math.PI) * 0.85;
        p.z += Math.sin(eased * Math.PI * 2) * 0.22;
        m.group.position.set(p.x, p.y, p.z);
        updateMeteorSparks(m, m.group.position, dt);
        m.trailPoints.unshift(new THREE.Vector3(p.x, p.y, p.z));
        if (m.trailPoints.length > TRAIL_POINTS) m.trailPoints.pop();
        const attr = m.trail.geometry.getAttribute("position") as THREE.BufferAttribute;
        const colors = m.trail.geometry.getAttribute("color") as THREE.BufferAttribute;
        const trailColor = new THREE.Color(m.kind === "casino" ? 0xffd27a : 0xa99aff);
        m.trailPoints.forEach((pt, i) => {
          attr.setXYZ(i, pt.x, pt.y, pt.z);
          const fade = Math.pow(1 - i / Math.max(1, TRAIL_POINTS - 1), 1.65);
          colors.setXYZ(i, trailColor.r * fade, trailColor.g * fade, trailColor.b * fade);
        });
        // 尾迹末端收进头部，避免拖出直线残影。
        for (let i = m.trailPoints.length; i < TRAIL_POINTS; i++) {
          const last = m.trailPoints[m.trailPoints.length - 1] ?? tmp.set(p.x, p.y, p.z);
          attr.setXYZ(i, last.x, last.y, last.z);
          colors.setXYZ(i, 0, 0, 0);
        }
        attr.needsUpdate = true;
        colors.needsUpdate = true;
        m.trail.geometry.setDrawRange(0, m.trailPoints.length);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      for (const m of [...meteors.values()]) removeRef.current(m.id);
    };
    // stageKey 变化 = 舞台重挂，动画循环随之重建。
  }, [stageKey]);

  /* ---------------- 选中回调（舞台 raycast 回调进这里） ---------------- */

  const handleSelectCountry = useCallback((iso2: string) => {
    setHoverTip(null);
    setSelectedCountry(iso2);
    setSelectedPlatform(null);
  }, []);

  const handleSelectPlatform = useCallback((slug: string) => {
    setHoverTip(null);
    setSelectedPlatform(slug);
    setSelectedCountry(null);
  }, []);

  /** 星链节点点击（G12）：直接站内跳转，不经过抽屉。 */
  const handleSelectStarlink = useCallback(
    (slug: string) => {
      router.push(`/${locale}/platform/${slug}`);
    },
    [locale, router],
  );

  /** 悬停品牌名（lane 4 未决项 a）：GlobeStage onHoverObject 回调进这里，DOM tooltip 显示品牌名/国家名。 */
  const handleHover = useCallback(
    (hit: GlobeHoverHit | null) => {
      if (!hit) {
        setHoverTip(null);
        setTipShown(false);
        return;
      }
      // 新标签先透明再 150ms 淡入（4c 追加③）。
      setTipShown(false);
      requestAnimationFrame(() => setTipShown(true));
      if (hit.kind === "platform" || hit.kind === "starlink") {
        const name =
          platformDetails[hit.slug ?? ""]?.name ??
          allPlatforms.find((p) => p.slug === hit.slug)?.name ??
          hit.slug ??
          "";
        setHoverTip({ x: hit.x, y: hit.y, label: name });
        return;
      }
      if (hit.kind === "meteor") {
        const m = hit.slug ? meteorsRef.current.get(hit.slug) : undefined;
        setHoverTip({ x: hit.x, y: hit.y, label: m?.name ?? "" });
        return;
      }
      if (hit.kind === "country" && hit.iso2) {
        const c = countries.find((cc) => cc.iso2 === hit.iso2);
        setHoverTip({
          x: hit.x,
          y: hit.y,
          label: c ? (isZh ? c.nameZh : c.nameEn) : hit.iso2,
        });
      }
    },
    [platformDetails, allPlatforms, countries, isZh],
  );

  /** 4f：pill 定位用实测尺寸——hoverTip 变化时量 pill 与舞台尺寸，按
      positionHoverTip 相对钳位后直接写 DOM 位置（layout effect 在绘制前跑，
      淡入开始前位置已修正；不用 state，避免多一次渲染）。 */
  useLayoutEffect(() => {
    if (!hoverTip) return;
    const el = tipRef.current;
    const wrap = stageWrapRef.current;
    if (!el || !wrap) return;
    const r = el.getBoundingClientRect();
    const p = positionHoverTip(
      hoverTip.x,
      hoverTip.y,
      r.width,
      r.height,
      wrap.clientWidth,
      wrap.clientHeight,
    );
    el.style.left = `${p.left}px`;
    el.style.top = `${p.top}px`;
  }, [hoverTip]);

  /** 流星两段点击（G13）：一点停驻 + 金色锁定环 + DOM 浮层；二点站内跳转 + 计点击。 */
  const handleSelectMeteor = useCallback(
    (id: string) => {
      const m = meteorsRef.current.get(id);
      if (!m || m.disposed) return;
      if (!m.locked) {
        m.locked = true;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.85, 0.05, 12, 48),
          new THREE.MeshBasicMaterial({ color: 0xf5c451 }),
        );
        ring.userData.meteorId = id;
        m.group.add(ring);
        m.ring = ring;
        setLockedMeteor({ id, kind: m.kind, name: m.name, slug: m.slug });
        return;
      }
      const target =
        m.kind === "casino" ? `/${locale}/platform/${m.slug}` : `/${locale}/articles/${asianSlug}`;
      if (m.kind === "casino") {
        const detail = platformDetails[m.slug];
        const type = preferOutbound && detail?.officialUrl ? "outbound" : "card";
        void fetch("/api/track/click", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ slug: m.slug, type }),
        }).catch(() => undefined);
      }
      removeMeteor(id);
      router.push(target);
    },
    [locale, platformDetails, preferOutbound, asianSlug, removeMeteor, router],
  );

  const changeFilter = useCallback((next: OrbitFilter) => {
    setFilter(next);
    setSelectedCountry(null);
    setSelectedPlatform(null);
    for (const m of [...meteorsRef.current.values()]) removeRef.current(m.id);
    setStageReady(false);
    setStageKey((k) => k + 1);
  }, []);

  const resetAll = useCallback(() => {
    setSelectedCountry(null);
    setSelectedPlatform(null);
    setFilter("all");
    setSunManualHour(null);
    setPaused(false);
    setQuery("");
    for (const m of [...meteorsRef.current.values()]) removeRef.current(m.id);
    // 流星已清，“在飞”前提消失，忙碌反馈一并清除。
    manualBusyUntilRef.current = 0;
    setManualBusy(false);
    setStageReady(false);
    setStageKey((k) => k + 1);
  }, []);

  const launchManualMeteor = useCallback(() => {
    const now = Date.now();
    if (meteorManualCooling(now, lastManualAtRef.current)) return;
    if (spawnRef.current("casino")) {
      lastManualAtRef.current = now;
      lastCasinoLaunchRef.current = now;
      setManualCooldownLeft(METEOR_MANUAL_COOLDOWN_MS);
    } else if (
      // followup：发射被拒且确因同组自动流星在飞——不静默失败，给 2 秒可见反馈。
      // extras 未就绪等其他失败原因不显示忙碌提示（维持旧行为）。
      [...meteorsRef.current.values()].some((m) => m.kind === "casino" && !m.disposed)
    ) {
      manualBusyUntilRef.current = now + METEOR_MANUAL_BUSY_MS;
      setManualBusy(true);
    }
  }, []);

  const closePanel = useCallback(() => {
    setSelectedCountry(null);
    setSelectedPlatform(null);
  }, []);

  const sliderHour = sunManualHour ?? currentUtcHour;
  const sliderLabel = `${String(Math.floor(sliderHour)).padStart(2, "0")}:${String(
    Math.round((sliderHour % 1) * 60),
  ).padStart(2, "0")} UTC`;

  return (
    <section ref={sectionRef} aria-label={t("title", "地球仪")} className="mt-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {t("title", "地球仪")}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-white/50">{t("subtitle", "")}</p>
        </div>
        <div className="relative">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder", "搜索国家 / 平台…")}
            aria-label={t("searchPlaceholder", "搜索国家 / 平台…")}
            className="w-56 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none sm:w-64"
          />
          {query.trim() !== "" && (
            <div className="absolute right-0 z-40 mt-2 max-h-72 w-72 overflow-y-auto rounded-2xl border border-white/10 bg-[#0a0918]/95 p-2 shadow-xl backdrop-blur">
              {searchResults.countries.length === 0 && searchResults.platforms.length === 0 ? (
                <div className="px-2 py-3 text-xs text-white/50">
                  {t("searchHint", "可直接点击地球上任意国家")}
                </div>
              ) : (
                <>
                  {searchResults.countries.map((c) => (
                    <button
                      key={c.iso2}
                      type="button"
                      onClick={() => {
                        setSelectedCountry(c.iso2);
                        setSelectedPlatform(null);
                        setQuery("");
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-white/[0.06]"
                    >
                      <CountryFlag iso2={c.iso2} size={18} />
                      <span className="truncate text-xs text-white/85">
                        {isZh ? c.nameZh : c.nameEn}
                      </span>
                      <span className="ml-auto shrink-0 font-mono text-[10px] text-white/35">
                        {c.iso2}
                      </span>
                    </button>
                  ))}
                  {searchResults.platforms.map((p) => (
                    <button
                      key={p.slug}
                      type="button"
                      onClick={() => {
                        setSelectedPlatform(p.slug);
                        setSelectedCountry(null);
                        setQuery("");
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-white/[0.06]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.logoUrl}
                        alt=""
                        width={18}
                        height={18}
                        loading="lazy"
                        className="h-[18px] w-[18px] shrink-0 rounded-full bg-white/10 object-contain"
                      />
                      <span className="truncate text-xs text-white/85">{p.name}</span>
                      <span className="ml-auto shrink-0 font-mono text-[10px] text-white/35">
                        {p.slug}
                      </span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 舞台：SolarSystemSection 同款受限区块 */}
      <div
        ref={stageWrapRef}
        className="relative h-[340px] overflow-hidden rounded-2xl border border-white/10 bg-[#04030B] sm:h-[420px] lg:h-[600px]"
      >
        {filteredLayers.length > 0 ? (
          <GlobeStage
            key={stageKey}
            layers={filteredLayers}
            selectedIso2={selectedCountry}
            selectedSlug={selectedPlatform}
            sunDirection={sunDir}
            paused={paused}
            onReady={() => setStageReady(true)}
            onHoverObject={handleHover}
            onSelectCountry={handleSelectCountry}
            onSelectPlatform={handleSelectPlatform}
            onSelectMeteor={handleSelectMeteor}
            onSelectStarlink={handleSelectStarlink}
            extrasGroupRef={extrasRef}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-white/40">
            {t("loading", "加载中…")}
          </div>
        )}

        {/* 首帧骨架（4c 追加④）：日间贴图上屏前盖住画布，不露黑框；不拦指针事件。 */}
        {!stageReady && filteredLayers.length > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
          />
        )}

        {paused && (
          <div className="absolute left-3 top-3 z-20 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[11px] text-white/70">
            {t("pausedBadge", "已暂停")}
          </div>
        )}

        {hoverTip && hoverTip.label && !selectedCountryInfo && !selectedPlatformDetail && (
          <div
            aria-hidden="true"
            ref={tipRef}
            className={`pointer-events-none absolute z-20 whitespace-nowrap rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-[11px] text-white/75 transition-opacity duration-150 ${tipShown ? "opacity-100" : "opacity-0"}`}
            style={{ left: hoverTip.x + 14, top: hoverTip.y + 14 }}
          >
            {hoverTip.label}
          </div>
        )}

        {lockedMeteor && (
          <div
            role="status"
            className="absolute left-1/2 top-3 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-400/50 bg-black/75 px-3 py-1.5 text-xs text-amber-200"
          >
            {t("meteorLocked", "已锁定，再点跳转")} ↗ {lockedMeteor.name}
          </div>
        )}

        {(selectedCountryInfo || selectedPlatformDetail) && (
          <div className="fixed inset-x-0 bottom-0 z-30 max-h-[65vh] overflow-y-auto rounded-t-2xl border border-white/10 bg-[#0a0918]/95 backdrop-blur lg:absolute lg:inset-x-auto lg:bottom-3 lg:right-3 lg:top-3 lg:max-h-none lg:w-[340px] lg:rounded-2xl">
            {/* H5 bottom sheet 须用 fixed：若用 absolute 挂在 340px 舞台内，
                max-h 65vh（549px）会向上溢出并被舞台 overflow-hidden 裁掉头部与关闭按钮。 */}
            {selectedCountryInfo ? (
              <CountryPanel
                locale={locale}
                country={selectedCountryInfo}
                web3={
                  countryWeb3[selectedCountryInfo.iso2] ?? {
                    supported: { casino: [], cex: [], dex: [] },
                    restricted: [],
                    unconfirmed: [],
                  }
                }
                fallbackOffline={t("fallbackOffline", "当地暂无公开的大型线下场馆信息。")}
                fallbackOnline={t(
                  "fallbackOnline",
                  "请遵守当地法律法规，通过持牌渠道参与；线上平台可用性以 Web3 分组为准。",
                )}
                posts={posts}
                postsLoading={selectedCountry !== null && postsCountry !== selectedCountry}
                postsError={postsError}
                loggedIn={loggedIn}
                onClose={closePanel}
                onSelectPlatform={handleSelectPlatform}
                onSubmitPost={submitPost}
                t={t}
              />
            ) : selectedPlatformDetail ? (
              <PlatformPanel
                locale={locale}
                platform={selectedPlatformDetail}
                onClose={closePanel}
                t={t}
              />
            ) : null}
          </div>
        )}
      </div>

      {/* 控制条 */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-full border border-white/10" role="group" aria-label="orbit filter">
          {(
            [
              ["all", `${t("filterAll", "全部")} ${layerCounts.all}`],
              ["cex", `${t("filterCex", "CEX")} ${layerCounts.cex}`],
              ["casino", `${t("filterCasino", "赌场")} ${layerCounts.casino}`],
              ["dex", `${t("filterDex", "DEX")} ${layerCounts.dex}`],
            ] as Array<[OrbitFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => changeFilter(key)}
              aria-pressed={filter === key}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === key ? "bg-violet-500/20 text-white" : "text-white/55 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.02] px-3 py-1.5">
          <span className="text-xs text-white/55">{t("sunLabel", "太阳")}</span>
          <input
            type="range"
            min={0}
            max={24}
            step={0.25}
            value={sliderHour}
            onChange={(e) => setSunManualHour(Number(e.target.value))}
            aria-label={t("sunLabel", "太阳")}
            className="h-1 w-28 cursor-pointer accent-amber-400 sm:w-36"
          />
          <span className="font-mono text-[11px] text-white/60">{sliderLabel}</span>
          {sunManualHour !== null && (
            <>
              <span className="rounded-full border border-amber-400/40 px-1.5 text-[10px] text-amber-300">
                {t("sunManual", "手动")}
              </span>
              <button
                type="button"
                onClick={() => setSunManualHour(null)}
                className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/70 hover:border-white/30 hover:text-white"
              >
                {t("sunRealtime", "实时太阳")}
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="rounded-full border border-white/10 bg-white/[0.02] px-3 py-1.5 text-xs text-white/70 hover:border-white/30 hover:text-white"
        >
          {paused ? t("resume", "继续") : t("pause", "暂停")}
        </button>
        <button
          type="button"
          onClick={resetAll}
          className="rounded-full border border-white/10 bg-white/[0.02] px-3 py-1.5 text-xs text-white/70 hover:border-white/30 hover:text-white"
        >
          {t("reset", "重置")}
        </button>
        <button
          type="button"
          onClick={launchManualMeteor}
          disabled={manualCooldownLeft > 0 || manualBusy}
          className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-400/20 disabled:opacity-50"
        >
          {manualCooldownLeft > 0
            ? `${t("launchMeteor", "发射流星")} (${Math.ceil(manualCooldownLeft / 1000)}s)`
            : manualBusy
              ? t("meteorBusy", "飞行中，稍后再试")
              : t("launchMeteor", "发射流星")}
        </button>
      </div>
    </section>
  );
}

