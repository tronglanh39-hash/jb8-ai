/**
 * JB8.ai — 对外链接兜底判定（2026-11-28 链接兜底组）
 *
 * 用户决定（2026-11-28 01:55）：真实 Affiliate 链接到位之前，全站所有
 * 平台/站点的对外链接一律用官方网址。链接由用户后续自行添加；本模块只
 * 做“先用官方”的兜底判定，不编造任何 URL。
 *
 * 背景：线上 D1 核查（见 docs/LINK_FALLBACK_20261128.md）确认全部 43 家
 * Web3 平台的 affiliate_url 均为占位链接——官方域名 +
 * `?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-<slug>`，
 * 不带任何合作方归因参数，点击不产生佣金；8 家 Fun Web 的 affiliate_url
 * 为空。占位链接一律按“无真实 Affiliate 链接”处理。
 *
 * 判定规则（isPlaceholderAffiliateUrl）：
 * - 空值 / `#` / 非 http(s) URL / example.* 等示例域名 → 占位；
 * - 与 official_url 同源同路径，且去掉 jb8 占位 UTM 参数
 *   （utm_source=jb8、utm_medium=affiliate、utm_campaign=platform-*）
 *   与 click_id 后无剩余参数 → 占位（等于官方网址本身，无归因）；
 * - 与 official_url 不同源或不同路径（如合作方域名、/affiliates、
 *   /referrals 等），或同源同路径但带有 ref / invite / code 等非 UTM
 *   归因参数 → 真实 Affiliate 链接。
 * 真实链接的判定只看“是否带有合作方归因”，不校验链接是否仍有效；
 * 有效性由用户与合作方确认，本模块不代判。
 */

/** jb8 占位 UTM 参数：种子里的 affiliateUrl 统一用这三个参数生成。 */
const PLACEHOLDER_UTM = new Set(["utm_source", "utm_medium", "utm_campaign"]);

function isPlaceholderUtmValue(name: string, value: string): boolean {
  if (name === "utm_source") return value === "jb8";
  if (name === "utm_medium") return value === "affiliate";
  if (name === "utm_campaign") return value.startsWith("platform-");
  return false;
}

function parseHttpUrl(value: string): URL | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "#") return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return url;
}

/**
 * 官方网址是否可用（http(s) 即可）。注意：路由不二次核验官方域名的
 * 真实性——D1 里已配置的 official_url 以库为准（后台入库时已校验为
 * http(s) URL；2026-11-28 线上核查 51 家均为真实官网，无 example
 * 域名）。example 域名的判定只用于 affiliate_url 占位识别
 *（见 isPlaceholderAffiliateUrl），不用于否决已配置的官方网址。
 */
export function isUsableOfficialUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  return parseHttpUrl(value) !== null;
}

/**
 * affiliate_url 是否为占位/缺失（即：不是一条真实 Affiliate 链接）。
 * officialUrl 为空时无法比对：只要 affiliate_url 本身为空、为 `#`、
 * 非 http(s) 或示例域名即判占位；其余情况按“无法证明是占位”判真实
 * （宁可保留，不误删用户已配的真实链接）。
 */
export function isPlaceholderAffiliateUrl(
  affiliateUrl: string | null | undefined,
  officialUrl: string | null | undefined,
): boolean {
  if (!affiliateUrl || !affiliateUrl.trim()) return true;
  const aff = parseHttpUrl(affiliateUrl);
  if (!aff) return true;
  if (/^(example\.com|example\.org|example\.net|localhost)$/i.test(aff.hostname)) return true;

  const off = officialUrl ? parseHttpUrl(officialUrl) : null;
  if (!off) return false;
  // 不同源或不同路径：指向合作方域名 / 推广路径，是真实推广链接。
  if (aff.origin !== off.origin || aff.pathname !== off.pathname) return false;
  // 同源同路径：去掉 jb8 占位 UTM 与 click_id 后还有剩余参数
  //（如 ref / invite / code 等归因参数）才是真实链接；否则只是官方网址。
  for (const [name, value] of aff.searchParams.entries()) {
    if (name === "click_id") continue;
    if (PLACEHOLDER_UTM.has(name) && isPlaceholderUtmValue(name, value)) continue;
    return false;
  }
  return true;
}

/** affiliate_url 是否为真实 Affiliate 链接（占位判定的反面）。 */
export function isRealAffiliateUrl(
  affiliateUrl: string | null | undefined,
  officialUrl: string | null | undefined,
): boolean {
  return !isPlaceholderAffiliateUrl(affiliateUrl, officialUrl);
}

/**
 * 前台/种子层归一化：占位 Affiliate 链接一律按空处理，
 * 使前台渲染与后续种子不再出现占位链接；真实链接原样保留。
 */
export function normalizeAffiliateUrl(
  affiliateUrl: string | null | undefined,
  officialUrl: string | null | undefined,
): string {
  const trimmed = (affiliateUrl ?? "").trim();
  if (!trimmed) return "";
  return isPlaceholderAffiliateUrl(trimmed, officialUrl) ? "" : trimmed;
}

export type OutboundLinkKind = "affiliate" | "official" | "none";

export interface OutboundLink {
  kind: OutboundLinkKind;
  /** kind 为 none 时为 null；其余为可跳转的绝对 URL。 */
  url: string | null;
}

/**
 * 解析一次对外跳转：有真实 Affiliate 链接走推广链接；否则走官方网址；
 * 两者皆无返回 none（调用方须诚实显示，不伪造跳转、不渲染死链）。
 */
export function resolveOutboundLink(input: {
  affiliateUrl?: string | null;
  officialUrl?: string | null;
}): OutboundLink {
  const affiliateUrl = (input.affiliateUrl ?? "").trim();
  const officialUrl = (input.officialUrl ?? "").trim();
  if (affiliateUrl && isRealAffiliateUrl(affiliateUrl, officialUrl)) {
    return { kind: "affiliate", url: affiliateUrl };
  }
  if (isUsableOfficialUrl(officialUrl)) {
    return { kind: "official", url: officialUrl };
  }
  return { kind: "none", url: null };
}
