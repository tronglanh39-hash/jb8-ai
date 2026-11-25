/**
 * JB8.ai — Affiliate 推广链接与点击追踪
 *
 * 唯一依据：~/workspace/user/files/JB8.ai_____________0_quo3.docx（第 9 节）
 * 规则：
 * - 用 UTM 参数与 click_id 区分来源渠道；只统计真实点击。
 * - 真实注册 / 充值 / 佣金仅在合作方回传或提供报表时记录。
 * - 绝不把点击量伪装成转化，绝不生成虚假转化或虚假佣金。
 */

/** 需求书规定的来源渠道（另加 organic 自然搜索）。 */
export const SOURCES = ['telegram', 'tiktok', 'x', 'youtube', 'organic'] as const;

export type AffiliateSource = (typeof SOURCES)[number];

export function isAffiliateSource(value: string): value is AffiliateSource {
  return (SOURCES as readonly string[]).includes(value);
}

export interface AffiliateParams {
  source?: AffiliateSource | string;
  medium?: string;
  campaign?: string;
  clickId?: string;
}

export interface AffiliateUrlParts {
  source: string;
  medium: string;
  campaign: string;
  clickId?: string;
}

/**
 * 在基础链接上追加 UTM 参数与 click_id。
 * 已有同名参数会被覆盖；无效 URL 原样返回，不抛错。
 */
export function buildAffiliateUrl(
  baseUrl: string,
  params: AffiliateParams = {},
): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return baseUrl;
  }
  const source = params.source ?? 'organic';
  const medium = params.medium ?? 'affiliate';
  const campaign = params.campaign ?? 'jb8';
  url.searchParams.set('utm_source', source);
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', campaign);
  if (params.clickId) {
    url.searchParams.set('click_id', params.clickId);
  }
  return url.toString();
}

/** 从推广链接中解析 click_id；无 click_id 时返回 null。 */
export function parseClickId(url: string): string | null {
  try {
    return new URL(url).searchParams.get('click_id');
  } catch {
    return null;
  }
}

/** 从推广链接中解析 UTM 与 click_id 参数。 */
export function parseAffiliateParams(url: string): AffiliateUrlParts | null {
  try {
    const searchParams = new URL(url).searchParams;
    return {
      source: searchParams.get('utm_source') ?? 'organic',
      medium: searchParams.get('utm_medium') ?? 'affiliate',
      campaign: searchParams.get('utm_campaign') ?? 'jb8',
      clickId: searchParams.get('click_id') ?? undefined,
    };
  } catch {
    return null;
  }
}

/** 生成一次点击的唯一 click_id（仅用于标识点击，不代表转化）。 */
export function generateClickId(): string {
  return `jb8_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}
