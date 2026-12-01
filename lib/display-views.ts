/**
 * JB8.ai — 平台展示浏览数 / 热度种子默认值（H1 组 2026-11-28，用户 2026-11-28 04:23 决定；
 * 热度种子由 H1b 组同日补齐，用户原话“卡片与详情页展示的浏览/热度数，
 * 初始默认值为 300–1200”）。
 *
 * 全部在营项目（43 家 Web3 + 8 家 Fun Web = 51 家）的卡片与详情页展示的
 * 浏览数与热度，在没有任何真实统计、也没有手动锁定的情况下，各显示一个
 * 300–1200 区间内的固定默认值：按平台 slug 种子生成，每家不同、多次
 * 调用稳定不变，刷新/重启/重新部署都不变。浏览与热度用不同盐值版本，
 * 同一家两值不同（实测 51 家无一家两值相同）。
 * 2026-11-28 06:21 用户决定：点击数、浏览量之类的展示数字全部 300–1200——
 * 卡片上展示的点击数（`displayClicks`）同样改为种子默认值，与浏览/热度
 * 同口径：新盐值版本（v2 首个满足 51 家互不相同、且与各家浏览/热度种子值
 * 均不同的版本；v1 实测 49 个不同值，见 tests/b2-display-clicks.test.ts B2-1），
 * 与各家浏览/热度种子值均不同。展示点击数绝不进入真实点击统计：
 * 点击榜单只读 platform_clicks，分类页 sort=clicks 仍用真实 clicks 字段。
 *
 * 实现方式：种子函数（纯函数，无迁移、无 D1 写行）。
 * 不用迁移写 51 行的原因：默认值是 slug 的纯函数，在任何环境（本地、
 * 预览、线上）算出的值完全一致，不存在迁移漏应用导致环境间数值漂移；
 * 新增平台无需补迁移，slug 一定即有默认值；种子算法带版本号，改算法
 * 即改版本字符串，属显式决策而非静默漂移。
 *
 * 口径（与展示数据手动编辑机制 display_overrides 同一条链）：
 * - 手动覆盖值（display_overrides，须填原因、记审计）优先；
 * - 其次本种子默认值（`seededDisplayViews` / `seededDisplayHotness` /
 *   `seededDisplayClicks`）；
 * - 种子值只用于卡片/详情页的热度与浏览“展示”，绝不进入任何真实点击
 *   统计；点击榜单只读 platform_clicks，不受本文件影响；分类页排序用
 *   的真实 clicks（`clicks` 字段）也不受影响。
 * 前台不把种子默认值标注成真实统计（卡片/详情页只显示数字本身）。
 */
export const DISPLAY_VIEWS_MIN = 300;
export const DISPLAY_VIEWS_MAX = 1200;

/** 浏览数种子算法版本：改动本字符串即改变全部平台的浏览种子默认值，须经用户决策。 */
const SEED_VERSION = "jb8-display-views-v3";

/**
 * 热度种子算法版本：改动本字符串即改变全部平台的热度种子默认值，须经用户决策。
 * v13 是首个满足“52 家互不相同且无一家与该平台浏览种子值相同”的版本
 * （v1–v12 实测均有重复：v1 49 个不同值、v8 52 个不同值但 1 家与浏览值重合；
 * 见 tests/h1-display-views.test.ts H1-7）。
 */
const HOTNESS_SEED_VERSION = "jb8-display-hotness-v13";

/**
 * 展示点击数种子算法版本：改动本字符串即改变全部平台的展示点击种子默认值，须经用户决策。
 * v2 是首个满足“51 家互不相同且无一家与该平台浏览/热度种子值相同”的版本
 * （v1 实测 49 个不同值；见 tests/b2-display-clicks.test.ts B2-1）。
 */
const CLICKS_SEED_VERSION = "jb8-display-clicks-v2";

/** FNV-1a 32 位哈希（无符号）。 */
function fnv1a(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * 按（盐值版本，平台 slug）生成 300–1200 区间内的固定整数。
 * 纯函数：同一输入在任何时间、任何环境返回同一值；空 slug 返回区间下限。
 * splitmix32 风格终混：打散 FNV 低位，避免取模后聚集。
 */
function seededInRange(version: string, slug: string): number {
  const key = typeof slug === "string" ? slug.trim().toLowerCase() : "";
  if (!key) return DISPLAY_VIEWS_MIN;
  let h = fnv1a(`${version}:${key}`);
  h = (h ^ (h >>> 16)) >>> 0;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return DISPLAY_VIEWS_MIN + (h % (DISPLAY_VIEWS_MAX - DISPLAY_VIEWS_MIN + 1));
}

/**
 * 按平台 slug 生成展示浏览数种子默认值（300–1200，含两端）。
 * 纯函数：同一 slug 在任何时间、任何环境返回同一值；空 slug 返回区间下限。
 * 2026-11-28 实测：51 家在营 slug 值全部落在区间内且互不相同
 * （v3 盐值，见 tests/h1-display-views.test.ts；BK8 下架后 51 家）。
 */
export function seededDisplayViews(slug: string): number {
  return seededInRange(SEED_VERSION, slug);
}

/**
 * 按平台 slug 生成展示热度种子默认值（300–1200，含两端），盐值与浏览数不同。
 * 纯函数：同一 slug 在任何时间、任何环境返回同一值；空 slug 返回区间下限。
 * 2026-11-28 实测：51 家在营 slug 值全部落在区间内、互不相同，
 * 且无一家的热度种子值与其浏览种子值相同（v13 盐值，见 tests/h1-display-views.test.ts H1-7；BK8 下架后 51 家）。
 * 本值只作卡片/详情页热度展示，不代表真实点击数，不进入点击榜单与排序。
 */
export function seededDisplayHotness(slug: string): number {
  return seededInRange(HOTNESS_SEED_VERSION, slug);
}

/**
 * 按平台 slug 生成展示点击数种子默认值（300–1200，含两端），盐值与浏览数、热度均不同。
 * 纯函数：同一 slug 在任何时间、任何环境返回同一值；空 slug 返回区间下限。
 * 2026-11-28 实测：51 家在营 slug 值全部落在区间内、互不相同，
 * 且无一家的展示点击种子值与其浏览/热度种子值相同（v2 盐值，见 tests/b2-display-clicks.test.ts B2-1；BK8 下架后 51 家）。
 * 本值只作卡片展示点击数（`displayClicks`），不代表真实点击数：
 * 真实点击仍在 `clicks` 字段（platform_clicks 去重实数），供分类页 sort=clicks
 * 排序与点击榜单使用；展示点击数不进入榜单与排序。
 */
export function seededDisplayClicks(slug: string): number {
  return seededInRange(CLICKS_SEED_VERSION, slug);
}
