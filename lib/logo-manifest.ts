/**
 * JB8.ai — 新 Logo 清单（Logo 替换轮 B 组，2026-11-30）。
 *
 * 数据来源：A 组 inventory `~/workspace/jb8-ai-logo-delivery/inventory-20261130.json`
 * （2026-11-30 已核实）+ 报告 `docs/LOGO_REPLACEMENT_INVENTORY_20261130.md`。
 * 43 slug 与线上 D1 在营 43 家一一对应（缺失 0、冗余 0，无 GMGN）。
 * 状态（2026-11-30 Logo 重制轮 + 浏览器下载整合后）：ready 40 / text_chip 3 / quality_insufficient 0 / restricted 0。
 * 2026-12-03 视觉修复打包 lane：OKX 接到官方黑字标（Wikimedia Commons
 * File:OKX logo.svg，PD textlogo），翻为 ready——现为 ready 41 / text_chip 2
 *（rollbit：官方博客图仅 113×32 低于验收线；paradex：Media Kit 禁用于自有产品）。
 * 2026-12-10 XVideos 翻为 ready（生产 #18 两轮浏览器实测卡片 logo 空白，旧 SVG
 * 用 <style> class 填色且无 width/height 内在尺寸，属 SVG-as-img 脆弱路径；按 OKX
 * 同例把官方白字版渲染为透明 PNG）——现为 ready 42 / text_chip 2。
 *
 * 接线方式：D1 `platforms.logo_path` 不动（仍指向旧 `/platforms/{slug}.svg`），
 * 渲染处用 `resolveLogoPath(slug, logoPath)` 查本清单——清单内 `ready` 的品牌
 * 改走新 `/platforms/{slug}.png`（透明底标准化 PNG；2026-11-30 修复轮已按
 * 可见包围盒裁剪，文件尺寸即包围盒尺寸，交付包原始 1024×640 文件未动）；其余一律
 * 回退原 logo_path / `.svg`，绝不拿错图顶替、不强行放大。纯文字 chip（text_chip）
 * 品牌不走图片：渲染处先用 `logoNeedsTextChip(slug)` 判定，改渲染品牌色底 +
 * 系统字体品牌名的 chip（`components/LogoTextChip.tsx`，颜色见条目 `chipBg` /
 * `chipFg`）；`resolveLogoPath` 对 chip 品牌仍回退旧 SVG（仅作未接 chip 的
 * 调用点兜底）。
 *
 * 字段说明：
 *  - width/height：可见包围盒（alpha bbox）= 裁剪后文件尺寸（A 组实测；
 *    修复轮裁剪前为 1024×640 画布内包围盒）。text_chip 品牌的 width/height /
 *    luminance / luminanceClass / background / surface 均为旧文件档案值
 *   （不参与渲染），以 `chipBg`/`chipFg` 为准。
 *  - luminance：不透明像素 Rec.709 平均亮度（0 黑～255 白）；luminanceClass
 *    为 A 组定性分类（white 白字 / dark 黑字 / color 彩色）。
 *  - background：当前渲染文件（ready 品牌的新 PNG；text_chip 品牌为旧文件
 *    档案值）的背景是否已 baked。重制轮前 8 张旧文件非全透明（白底 baked：
 *    bingx、bybit；深色底 baked：duelbits、gate-io、rollbit、roobet、sportsbet、
 *    stake），重制轮后 8 家全部被替换——5 家换新透明 PNG（bingx、bybit、gate-io、
 *    roobet、stake），3 家走纯文字 chip（duelbits、rollbit、sportsbet）；2026-11-30
 *    浏览器下载整合后，duelbits 与 sportsbet 去底成功翻为 ready，dexsport 官网站内
 *    SVG 渲染翻为 ready——7 家换新透明 PNG（bingx、bybit、gate-io、roobet、stake、
 *    duelbits、sportsbet），仅 rollbit 仍走纯文字 chip；ready 集全部真透明，渲染时
 *    无需 baked 特殊处理。
 *  - surface：本站深色表面（首页 LogoTrack、分类卡、详情页、品牌页、后台
 *    列表均为深底）上的呈现方式，仅 ready 项参与渲染：
 *      "dark"  白字/亮色/深浅两用 Logo，深底直接可用；
 *      "light" 黑字/深色 Logo，深底须垫白底小瓷砖（`logoNeedsLightChip`），
 *              否则黑字在深底上隐形——垫底不是换图，Logo 文件本身不变。
 *  - status：ready = 可换；quality_insufficient = 暂不换（尺寸过小 / 无字标 /
 *    底色 baked 等，按清单标记；重制轮后为 0）；restricted = 使用受限（重制轮后
 *    为 0；Paradex 原为 restricted，Media Kit 禁止用于自有产品，现走 text_chip）；
 *    text_chip = 拿不到可用官方 Logo，走纯文字 chip（品牌色底 + 系统字体品牌名，
 *    不装成官方标），颜色见 `chipBg`/`chipFg`；Pancake 已于 2026-11-30 改用官方
 *    新锁形 PNG 上线，不再受限。
 */
export type LogoSurface = "dark" | "light";
export type LogoStatus = "ready" | "quality_insufficient" | "restricted" | "text_chip";
export type LogoBackground = "transparent" | "baked-white" | "baked-dark";
export type LogoLuminanceClass = "white" | "dark" | "color";

export interface LogoManifestEntry {
  slug: string;
  /** 可见包围盒宽（px；= 裁剪后文件宽，A 组实测）。 */
  width: number;
  /** 可见包围盒高（px；= 裁剪后文件高，A 组实测）。 */
  height: number;
  /** 不透明像素平均亮度（0–255，A 组实测）。 */
  luminance: number;
  /** A 组亮度定性分类。 */
  luminanceClass: LogoLuminanceClass;
  /** PNG 背景是否 baked 进文件。 */
  background: LogoBackground;
  /** 本站深底表面上的呈现方式。 */
  surface: LogoSurface;
  status: LogoStatus;
  /** 备注：A 组核实结论摘要。 */
  note?: string;
  /** 纯文字 chip 底色（仅 text_chip 品牌；品牌色，未核实品牌色时用白色）。 */
  chipBg?: string;
  /** 纯文字 chip 字色（仅 text_chip 品牌）。 */
  chipFg?: string;
}

export const LOGO_MANIFEST: Readonly<Record<string, LogoManifestEntry>> = {
  // ---- ready 40 ----
  "1inch": { slug: "1inch", width: 903, height: 321, luminance: 0, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "官方 SVG 黑色字标；2026-11-30 修复轮 2：去掉官方文件右上角两条孤立竖条（在 viewBox 顶缘被切断的碎片，渲染成引号状残影，非字标组成部分），PNG 按字标包围盒重裁为 791×257；修复轮 3：包围盒外加透明留白（左右 56px、上下 32px），文件 903×321，字形不再贴瓷砖边" },
  aster: { slug: "aster", width: 900, height: 238, luminance: 232, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "浅色四瓣星 + 白字，需深色底" },
  "bc-game": { slug: "bc-game", width: 304, height: 80, luminance: 211.7, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "官方站内 PNG（bc.game JS bundle logo 资源），2025-05-14 新品牌已核对（b+c 合一标 + 主绿 #31EE93，与 PR 通稿图同标同色）；旧包 288×64 与当日官网头栏文件像素完全相同，本来就是新版（非旧版），已更正前提；原生分辨率上限 288×64，官网无更大栅格图/无 SVG；8px 透明留白后 304×80，四角 alpha 全 0" },
  betfury: { slug: "betfury", width: 900, height: 168, luminance: 156, luminanceClass: "color", background: "transparent", surface: "dark", status: "ready", note: "BET 白字 + FURY 红字，白字部分浅色底隐身，需深色底；首页原图 SVG" },
  betpanda: { slug: "betpanda", width: 449, height: 500, luminance: 67, luminanceClass: "color", background: "transparent", surface: "dark", status: "ready", note: "绿熊猫标 + 深蓝六边形，深浅底均可用" },
  binance: { slug: "binance", width: 358, height: 72, luminance: 167.9, luminanceClass: "color", background: "transparent", surface: "dark", status: "ready", note: "官方金色 lockup PNG（Binance 自家 CDN public.bnbstatic.com，header@1.6.63.min.js 内嵌官方头图备用 asset，alt=Binance，120×64 @3x）；浅色版官方不提供该文件（本站浅色头图为菱形 SVG + HTML 文字）；按 alpha bbox 裁为 358×72，四角 alpha 全 0；菱形标 SVG（与快照 sprite 符号逐字节一致）存档于交付目录" },
  bingx: { slug: "bingx", width: 586, height: 187, luminance: 245.6, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "官方站内 SVG 白字版（bingx.com 站点头栏样式表 mask，逐字原样）；头栏 logo 本来就是纯字标，无标志+字标合体文件；黑字版存档于交付目录；viewBox 含 padding，渲染后按 alpha bbox 裁为 586×187，四角 alpha 全 0" },
  bitget: { slug: "bitget", width: 900, height: 271, luminance: 0, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "官方 SVG 黑色 lockup" },
  bybit: { slug: "bybit", width: 915, height: 327, luminance: 240.2, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "官方 Press 页站内内联 SVG 白字 workmark（黑字版同源）；本站深底用白字版，黑字版存档于交付目录；I 竖条为橙色 #FF9C2E；8px 透明留白后 915×327，四角 alpha 全 0；旧 PNG 含标语 The New Financial Platform. 已废弃" },
  cloudbet: { slug: "cloudbet", width: 900, height: 74, luminance: 255, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "白色 CLOUDBET 字标，需深色底；2026-11-30 修复轮 2：官方 SVG 为多图层 sprite（path 2–4 的副本叠在 viewBox 内造成左半糊块、C 被盖住），仅用 path 1（云朵弧线 + 完整 CLOUDBET）重渲染 PNG 900×74" },
  coinbase: { slug: "coinbase", width: 475, height: 500, luminance: 77, luminanceClass: "color", background: "transparent", surface: "dark", status: "ready", note: "仅蓝色 C 标，无字标（官方字标未取得）；深浅底均可用" },
  coinex: { slug: "coinex", width: 900, height: 222, luminance: 221, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "青色标 + 白字，需深色底" },
  cwallet: { slug: "cwallet", width: 423, height: 100, luminance: 255, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "官方白字 lockup，需深色底；站上显示名 D1 核实为 Cwallet（1000X）" },
  dexsport: { slug: "dexsport", width: 976, height: 129, luminance: 255, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "官网站内体育分区字标 SVG（dexsport.io 体育分区内联 logo.svg，viewBox 120×15，白字 DEXSPORT + D 闪电标，8 条路径）；云端浏览器 2026-11-30 下载，cairosvg 渲染 960×120（8×），按 alpha bbox 裁剪 + 8px 透明留白为 976×129，四角 alpha 全 0；/assets/logo.svg 是 DEXCASINO 分区锁形，已排除，不得冒充" },
  duelbits: { slug: "duelbits", width: 334, height: 87, luminance: 233.8, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "AskGamblers 现行版 PNG（绿交叉骰子 + 白字 Duelbits），云端浏览器 2026-11-30 下载（400×400，深色底 #1D2C31 baked）；双色 color-to-alpha 去底（白字 + 品牌绿 #33C16C / 高光 #35D072 双色 unmix，残差均值 0.13），锁形包围盒 318×71 + 8px 留白为 334×87，四角 alpha 全 0；原生分辨率，未放大" },
  dydx: { slug: "dydx", width: 465, height: 500, luminance: 38, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "仅图标无字标（logo-mark-dark），浅色底用" },
  fortunejack: { slug: "fortunejack", width: 363, height: 500, luminance: 248, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "仅白礼帽 + 金领结标，无字标，需深色底" },
  gamdom: { slug: "gamdom", width: 900, height: 172, luminance: 234, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "绿城堡标 + 白字，需深色底" },
  "gate-io": { slug: "gate-io", width: 207, height: 48, luminance: 24.4, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "官方头图 lockup（Gate 自有 CDN gimg2.gateimg.com，gate.com 首页 JSON-LD 官方 Gate logo），2022 年现行品牌（蓝 3/4 圆 G 标 + 绿方块 + 黑字 Gate.io）；白字版未找到（同名 _dark.webp 404，Media Kit 需申请），深底走白瓷砖；原生 208×48，按 bbox 裁为 207×48，四角 alpha 全 0" },
  gmx: { slug: "gmx", width: 900, height: 234, luminance: 48, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "渐变 GM 标 + 黑字，浅色底用" },
  htx: { slug: "htx", width: 900, height: 348, luminance: 229, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "白火焰 + 白字，需深色底" },
  hyperliquid: { slug: "hyperliquid", width: 900, height: 139, luminance: 103, luminanceClass: "color", background: "transparent", surface: "light", status: "ready", note: "薄荷绿 blob + 深色字标，浅色底用" },
  imtoken: { slug: "imtoken", width: 900, height: 143, luminance: 70, luminanceClass: "color", background: "transparent", surface: "light", status: "ready", note: "蓝标 + 深蓝字标，浅色底用；首页原图 SVG" },
  jupiter: { slug: "jupiter", width: 900, height: 280, luminance: 224, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "实测为白色 Jupiter 字标（官方 CSV 称 dark 版深色字标有误），按白字处理，仅深色底" },
  kraken: { slug: "kraken", width: 900, height: 214, luminance: 72, luminanceClass: "color", background: "transparent", surface: "light", status: "ready", note: "紫标 + 黑字，浅色底用" },
  kucoin: { slug: "kucoin", width: 900, height: 210, luminance: 138, luminanceClass: "color", background: "transparent", surface: "light", status: "ready", note: "绿色 lockup，浅色底用" },
  lighter: { slug: "lighter", width: 276, height: 500, luminance: 255, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "仅白色 L 形图标，无字标，需深色底" },
  metamask: { slug: "metamask", width: 900, height: 123, luminance: 0, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "官方 Logo Pack 黑色 lockup，浅色底用" },
  mexc: { slug: "mexc", width: 518, height: 96, luminance: 30, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "官方 Brand Hub WebP 518×96 光栅原生放置，浅色底用" },
  okx: { slug: "okx", width: 916, height: 269, luminance: 0, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "官方黑字标（方 O + OKX）：Wikimedia Commons File:OKX logo.svg（PD textlogo，Credit okx.com/web3，Artist OKX，558×157）；2026-12-03 视觉修复打包 lane 渲染验证（黑字透明底，全不透明像素亮度 0），黑字需白瓷砖；按 alpha bbox + 8px 留白裁为 916×269，四角 alpha 全 0" },
  pancakeswap: { slug: "pancakeswap", width: 900, height: 170, luminance: 216, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "官方新锁形：Pancake 官网 CDN assets.pancakeswap.finance/web/homepage-v4/ nav-logo-mark.svg（新兔子头）+ footer-logo-wordmark.svg（白字）拼合；public/platforms/pancakeswap.png 900×170，亮度 215.8，白字需深色底；旧 JB8 二次设计 SVG 已归档 docs/archive/pancakeswap-jb8-secondary-20261129.svg" },
  phemex: { slug: "phemex", width: 900, height: 208, luminance: 28, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "官方 SVG 黑色 lockup，浅色底用" },
  rainbet: { slug: "rainbet", width: 900, height: 305, luminance: 255, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "白色手写体字标，需深色底" },
  roobet: { slug: "roobet", width: 471, height: 473, luminance: 170.3, luminanceClass: "color", background: "transparent", surface: "dark", status: "ready", note: "金色袋鼠头 + 虚线筹码圈标志（roobet.com 官方 JS bundle，alt=Roobet Logo）；官网头栏 lockup 为标志 + HTML 文字，无字标文件，故仅标志上卡（mark-only，先例：Coinbase/dYdX/Lighter/FortuneJack）；金色深浅底均可用" },
  shuffle: { slug: "shuffle", width: 900, height: 147, luminance: 225, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "紫 S 星标 + 白字，需深色底" },
  sportsbet: { slug: "sportsbet", width: 360, height: 76, luminance: 249.2, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "AskGamblers 2022 更新版 PNG（白环 + 绿点 + 白字 Sportsbet.io），云端浏览器 2026-11-30 下载（400×400，深色底 #1A212A baked）；双色 color-to-alpha 去底（白字 + 品牌绿 #0AD664 / 高光 #09EF6C 双色 unmix，残差均值 0.06），锁形包围盒 344×60 + 8px 留白为 360×76，四角 alpha 全 0；已核对不是澳大利亚 sportsbet.com.au；原生分辨率，未放大" },
  stake: { slug: "stake", width: 900, height: 447, luminance: 248.1, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "白字手写体字标；stake.com 本站 Cloudflare 403 无法直接提取，取自 Wikimedia Commons（2022-04-29 上传，Credit: stake.com，作者 Stake），渲染核对为官方字标；Wayback 2026-01 快照 HTML 未含该路径；绿色手写体版不存在（字标只以白/黑出现），不造绿版" },
  thrill: { slug: "thrill", width: 900, height: 300, luminance: 255, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "白色 thrill 字标，需深色底" },
  tokenpocket: { slug: "tokenpocket", width: 900, height: 118, luminance: 65, luminanceClass: "color", background: "transparent", surface: "light", status: "ready", note: "官方 PNG 光栅等比缩小渲染，浅色底用" },
  uniswap: { slug: "uniswap", width: 900, height: 219, luminance: 0, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "官方品牌包黑色 lockup，浅色底用" },
  upbit: { slug: "upbit", width: 900, height: 192, luminance: 50, luminanceClass: "dark", background: "transparent", surface: "light", status: "ready", note: "深蓝字标，浅色底用" },
  xvideos: { slug: "xvideos", width: 1441, height: 322, luminance: 220.2, luminanceClass: "white", background: "transparent", surface: "dark", status: "ready", note: "官方白字版（Wikimedia Commons File:Xvideos white logo (2023).svg，source xvideos.com）渲染：2026-12-10 两轮浏览器实测生产 #18 卡片 logo 均空白（img 在位、加载完成后仍为空，邻卡正常；生产下发 SVG 与树内文件逐字节一致、XML 合法，本地 Chromium 同款版式能渲染——根因为旧 SVG 用 <style> class 填色且无 width/height 内在尺寸的 SVG-as-img 脆弱路径）；按 OKX 同例渲染为透明 PNG（原生 1538×408 渲染，alpha bbox 1425×306 + 8px 留白为 1441×322，四角 alpha 全 0），红 X #E1351F + 白字 VIDEOS，白字需深色底；D1 logo_path 未动，仍为旧 SVG 地址；旧 SVG 留作档案，不删除" },
  // ---- text_chip 2：拿不到可用官方 Logo，走纯文字 chip（品牌色底 + 系统字体品牌名，不装成官方标） ----
  rollbit: { slug: "rollbit", width: 415, height: 102, luminance: 95, luminanceClass: "dark", background: "baked-dark", surface: "dark", status: "text_chip", chipBg: "#FFFC39", chipFg: "#000000", note: "官方博客 PNG 仅 113×32（低于验收线）；rollbit.com 451 地区屏蔽，站内 SVG 待浏览器下载；2026-11-30 云端浏览器下载失败：rollbit.com 卡 Cloudflare Turnstile，5 次验证点击全部重置，未取到文件，不再从云端出口重试；2026-12-03 视觉修复打包 lane 复核：rollbit.com 仍 451，官方博客 Logo-1.png 仍 113×32，维持 text_chip；过渡走纯文字 chip（黄色底黑字，黄 #FFFC39 采自官方博客 logo 的 O 标实测色）；下载到站内 SVG 后翻为 ready；width/height 等为旧文件档案值" },
  paradex: { slug: "paradex", width: 900, height: 123, luminance: 0, luminanceClass: "dark", background: "transparent", surface: "light", status: "text_chip", chipBg: "#FFFFFF", chipFg: "#000000", note: "官方 Media Kit 条款禁止将素材用于自有产品；依决定 P1 只留纯文字品牌名（白底黑字；存档 SVG 为单色黑标），绝不用存档 SVG；不擅自联系 marketing@paradex.trade；width/height 等为旧文件档案值" },
};

export function getLogoEntry(slug: string): LogoManifestEntry | undefined {
  return LOGO_MANIFEST[slug];
}

/**
 * 渲染用 Logo 地址：清单内 ready 的品牌走新 PNG；其余（受限 / 质量不足 /
 * 不在清单内，如 Fun Web）一律回退原 logo_path 或 `/platforms/{slug}.svg`。
 * D1 logo_path 本轮不动，本函数是唯一的切换点。
 */
export function resolveLogoPath(slug: string, logoPath?: string | null): string {
  const entry = LOGO_MANIFEST[slug];
  if (entry && entry.status === "ready") return `/platforms/${slug}.png`;
  return logoPath || `/platforms/${slug}.svg`;
}

/**
 * 深底表面上该 Logo 是否须垫白底小瓷砖：仅清单内 ready 且 surface="light"
 * 的新 PNG 需要（黑字/深色字标）；旧 SVG / 白字 Logo 一律 false（保持原样）。
 * 调用方把返回 true 时给 <img>（或其底衬容器）加白底 class 即可。
 * 注意：8 张 baked 背景 PNG 全部不在 ready 集内，本函数不处理 baked 图。
 */
export function logoNeedsLightChip(slug: string, logoPath?: string | null): boolean {
  const entry = LOGO_MANIFEST[slug];
  if (!entry || entry.status !== "ready") return false;
  if (resolveLogoPath(slug, logoPath) !== `/platforms/${slug}.png`) return false;
  return entry.surface === "light";
}

/**
 * 该品牌是否走纯文字 chip：仅清单内 text_chip 的品牌（拿不到可用官方 Logo）。
 * 渲染处先判本函数，改渲染品牌色底 + 系统字体品牌名的 chip，不渲染 <img>。
 */
export function logoNeedsTextChip(slug: string): boolean {
  return LOGO_MANIFEST[slug]?.status === "text_chip";
}

/** 纯文字 chip 的底色/字色（仅 text_chip 品牌；其余返回 undefined）。 */
export function getLogoTextChip(slug: string): { background: string; color: string } | undefined {
  const entry = LOGO_MANIFEST[slug];
  if (!entry || entry.status !== "text_chip") return undefined;
  return { background: entry.chipBg ?? "#FFFFFF", color: entry.chipFg ?? "#000000" };
}

/** 清单统计（验收回报用）：ready / quality_insufficient / restricted 各家数。 */
export function logoManifestCounts(): Record<LogoStatus, number> {
  const counts: Record<LogoStatus, number> = { ready: 0, quality_insufficient: 0, restricted: 0, text_chip: 0 };
  for (const entry of Object.values(LOGO_MANIFEST)) counts[entry.status] += 1;
  return counts;
}
