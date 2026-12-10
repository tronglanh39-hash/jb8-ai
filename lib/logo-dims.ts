/**
 * JB8.ai — 平台 Logo 内在尺寸（P2-3 Lighthouse unsized-images 修复；Logo 替换轮
 * B 组 2026-11-30 扩展新 PNG）。
 *
 * 站内 SVG Logo 绝大多数是 480×160（3:1），7 个例外见下表（取自各 SVG
 * 的 viewBox / width-height）。<img> 的 width/height 属性只定内在比例，
 * 实际显示尺寸仍由 CSS（max-h-12/max-h-16/max-h-20 + w-auto + max-w-full）
 * 控制，所以加属性不改外观，只让浏览器在图片加载前就能预留正确比例（CLS 已
 * 是 0，此举主要满足 Lighthouse unsized-images 审计与加载稳定性）。
 * 渲染约束（2026-11-30 Logo 修复轮实测）：平台 Logo 一律用 `max-h-*`（不定高），
 * 绝不用固定 `h-*`。固定高 + 宽被 max-w 截断时，浏览器不按比例缩高、而是把图
 * 横向压扁（cloudbet 900×74 在 230px 容器内被压成 230×64，字标完全变形）；
 * `max-h-*` 则按比例缩放、宽高比始终等于文件内在比例。后台预览已用
 * `object-contain`，同样保比例，不动。
 * 非 /platforms/ 路径（后台上传的 Logo）未知尺寸，默认回落 480×160。
 *
 * 新 PNG（`lib/logo-manifest.ts` 清单内 ready 品牌）：2026-11-30 修复轮已按
 * 可见包围盒（alpha bbox）裁剪，文件尺寸即包围盒尺寸（裁剪前为 1024×640 画布，
 * 交付包原始文件未动）；下表是 A 组实测可见包围盒，与 manifest 的
 * width/height 同源；非 ready 品牌不走 PNG 路径，此表仅作档案。
 */
const ODD_RATIOS: Record<string, readonly [number, number]> = {
  onlyfans: [1877, 329],
  surfshark: [138, 32],
  xhamster: [220, 45],
  xvideos: [1538, 408],
  nordvpn: [512, 111],
  pornhub: [198, 70],
  brazzers: [100, 10],
  // PNG 品牌牌（官方 Logo 非 SVG 时）：xnxx.png 524×100、eslive.png 514×152。
  xnxx: [524, 100],
  eslive: [514, 152],
};

/** 新标准化 PNG 文件尺寸（= 可见包围盒；2026-11-30 修复轮已裁剪，见上）。
 * 重制轮 7 家新 PNG 与浏览器下载整合 3 家（duelbits / sportsbet / dexsport）
 * 同样按可见包围盒裁剪（bybit / bc-game / 整合三家另加 8px 透明留白，
 * 四角 alpha 全 0，与 1inch 修复轮 3 同例）；text_chip 品牌不走 PNG 路径，
 * 其值为旧文件档案尺寸。 */
const PNG_BBOX: Record<string, readonly [number, number]> = {
  "1inch": [903, 321], // 2026-11-30 修复轮 3：字标包围盒 791×257 外加透明留白（左右各 56px、上下各 32px）——轮 2 贴边裁切导致字形顶底贴瓷砖边、视觉上被削平；留白后卡片尺寸下字形与瓷砖边缘有约 5–9px 空隙
  "aster": [900, 238],
  "bc-game": [304, 80], // 2026-11-30 重制轮：官方站内 PNG，8px 透明留白（原 288×64，左上角绿标触边致角 alpha 207）
  "betfury": [900, 168],
  "betpanda": [449, 500],
  "binance": [358, 72], // 2026-11-30 重制轮：官方金色 lockup PNG，按 alpha bbox 裁剪
  "bingx": [586, 187], // 2026-11-30 重制轮：官方站内 SVG 白字版渲染，viewBox padding 已按 alpha bbox 裁掉
  "bitget": [900, 271],
  "bybit": [915, 327], // 2026-11-30 重制轮：官方 Press 页 SVG 白字版渲染，8px 透明留白（原 899×311，左下角抗锯齿像素致角 alpha 33）
  "cloudbet": [900, 74],
  "coinbase": [475, 500],
  "coinex": [900, 222],
  "cwallet": [423, 100],
  "dexsport": [976, 129], // 2026-11-30 浏览器下载整合：官网站内 SVG 渲染 960×120，bbox 裁剪 + 8px 留白
  "duelbits": [334, 87], // 2026-11-30 浏览器下载整合：AskGamblers PNG 去底，锁形 318×71 + 8px 留白
  "dydx": [465, 500],
  "fortunejack": [363, 500],
  "gamdom": [900, 172],
  "gate-io": [207, 48], // 2026-11-30 重制轮：官方头图 lockup PNG，按 alpha bbox 裁剪（原 208×48）
  "gmx": [900, 234],
  "htx": [900, 348],
  "hyperliquid": [900, 139],
  "imtoken": [900, 143],
  "jupiter": [900, 280],
  "kraken": [900, 214],
  "kucoin": [900, 210],
  "lighter": [276, 500],
  "metamask": [900, 123],
  "mexc": [518, 96],
  "okx": [916, 269], // 2026-12-03 视觉修复打包 lane：官方黑字标 Wikimedia 渲染，alpha bbox 900×253 + 8px 留白
  "pancakeswap": [900, 170],
  "paradex": [900, 123],
  "phemex": [900, 208],
  "rainbet": [900, 305],
  "rollbit": [415, 102],
  "roobet": [471, 473], // 2026-11-30 重制轮：官方 JS bundle 金袋鼠标志 SVG 渲染（mark-only，无字标文件）
  "shuffle": [900, 147],
  "sportsbet": [360, 76], // 2026-11-30 浏览器下载整合：AskGamblers PNG 去底，锁形 344×60 + 8px 留白
  "stake": [900, 447], // 2026-11-30 重制轮：白字手写体字标 SVG 渲染（Wikimedia Commons 副本，见 manifest）
  "thrill": [900, 300],
  "tokenpocket": [900, 118],
  "uniswap": [900, 219],
  "upbit": [900, 192],
  "xvideos": [1441, 322], // 2026-12-10 XVideos 翻 ready：官方白字版 SVG 渲染，原生 1538×408，alpha bbox 1425×306 + 8px 留白
};

export function getLogoDims(logoPath?: string | null): { width: number; height: number } {
  const m = logoPath?.match(/\/platforms\/([^/.]+)\.(svg|png|jpe?g|webp)$/);
  if (!m) return { width: 480, height: 160 };
  if (m[2] === "png") {
    const dims = PNG_BBOX[m[1]] ?? ODD_RATIOS[m[1]];
    if (dims) return { width: dims[0], height: dims[1] };
    // 未知 PNG：画布 1024×640 是唯一可信的比例，不谎报 480×160。
    return { width: 1024, height: 640 };
  }
  const dims = ODD_RATIOS[m[1]];
  if (dims) return { width: dims[0], height: dims[1] };
  return { width: 480, height: 160 };
}
