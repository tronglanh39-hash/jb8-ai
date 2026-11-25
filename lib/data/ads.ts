/**
 * JB8.ai — 广告位与示例广告
 *
 * 唯一依据：~/workspace/user/files/JB8.ai_____________0_quo3.docx（第 8 节）
 * 广告位 A–E 的位置与需求书一致；广告必须标记 Sponsored / 广告，
 * 不得遮挡余额、地址或交易内容；无广告时隐藏容器，不留空白。
 * 以下 ADS_SAMPLE 为已审核示例广告，sponsored 字段恒为 true；
 * 正式广告由后台广告管理模块配置，统计数据以真实投放为准，不得编造。
 */

export type AdSlotCode = 'A' | 'B' | 'C' | 'D' | 'E';

export interface AdSlot {
  id: string;
  code: AdSlotCode;
  name: string;
  placement: string;
  sizes: string[];
  active: boolean;
}

export const AD_SLOTS: AdSlot[] = [
  {
    id: 'slot-a',
    code: 'A',
    name: '浏览器地址详情右侧',
    placement: '浏览器地址详情页右侧；交易、Token、区块详情页可独立配置',
    sizes: ['300x250', '300x600'],
    active: true,
  },
  {
    id: 'slot-b',
    code: 'B',
    name: '首页 Banner',
    placement: '首页 Banner、精选合作广告',
    sizes: ['970x250', '728x90'],
    active: true,
  },
  {
    id: 'slot-c',
    code: 'C',
    name: '分类页',
    placement: 'CEX、DEX、Crypto Casino 分类页',
    sizes: ['728x90', '970x90'],
    active: true,
  },
  {
    id: 'slot-d',
    code: 'D',
    name: '详情页',
    placement: '平台详情、趣站详情、资讯详情页',
    sizes: ['300x250', '336x280'],
    active: true,
  },
  {
    id: 'slot-e',
    code: 'E',
    name: '移动端卡片',
    placement: '手机端独立广告卡片 / 内容间广告，独立尺寸和位置',
    sizes: ['320x100', '300x250'],
    active: true,
  },
];

export type AdStatus = 'approved' | 'pending' | 'rejected' | 'paused';

export interface SampleAd {
  id: string;
  title: string;
  description: string;
  advertiser: string;
  targetUrl: string;
  slotCode: AdSlotCode;
  /** 必须标记为赞助广告。 */
  sponsored: true;
  status: AdStatus;
}

export const ADS_SAMPLE: SampleAd[] = [
  {
    id: 'sample-ad-1',
    title: 'JB8.ai 精选合作伙伴',
    description: 'JB8.ai 首页精选合作推广，详情请访问合作方官方页面。',
    advertiser: '示例广告主',
    targetUrl: 'https://www.jb8.ai',
    slotCode: 'B',
    sponsored: true,
    status: 'approved',
  },
  {
    id: 'sample-ad-2',
    title: '浏览器右侧赞助推广',
    description: '浏览器地址详情页右侧赞助广告位示例，不遮挡地址与交易内容。',
    advertiser: '示例广告主',
    targetUrl: 'https://www.jb8.ai',
    slotCode: 'A',
    sponsored: true,
    status: 'approved',
  },
];

export function getAdSlot(code: AdSlotCode): AdSlot | undefined {
  return AD_SLOTS.find((slot) => slot.code === code);
}
