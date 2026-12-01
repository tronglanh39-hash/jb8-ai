/**
 * JB8.ai — 广告位与示例广告
 *
 * 唯一依据：~/workspace/user/files/JB8.ai_____________0_quo3.docx（第 8 节）
 * 广告位 A–G 的位置与需求书一致（F 为 2026-11-30 第二阶段新增的浮条专用位；
 * G 为 2026-12-01 六维评测文章内细长条专用位，约 50px）；广告必须标记 Sponsored / 广告，
 * 不得遮挡余额、地址或交易内容；无广告时隐藏容器，不留空白。
 * 以下 ADS_SAMPLE 为已审核示例广告，sponsored 字段恒为 true；
 * 正式广告由后台广告管理模块配置，统计数据以真实投放为准，不得编造。
 */

export type AdSlotCode = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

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
    placement: 'CEX、DEX、We3 Betting 分类页',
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
  {
    id: 'slot-f',
    code: 'F',
    name: '底部悬浮广告条',
    placement: '全站底部悬浮横条（仅浮条使用，不与任何卡片位共用）',
    sizes: ['720x66', '100%x109'],
    active: true,
  },
  {
    id: 'slot-g',
    code: 'G',
    name: '六维文章细长条',
    placement: '品牌详情页六维评测文章内细长条（约 50px，仅文章区使用）',
    sizes: ['728x90', '970x90'],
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

/**
 * 静态示例广告：已全部移除（2026-11-25 质量审计，自由裁量权改正）。
 * 原因：此前 ADS_SAMPLE 含一条虚构广告 sample-ad-2（advertiser“示例广告主”，
 * targetUrl 指向 jb8.ai 自身），且 lib/d1.ts seedIfEmpty 会把它 INSERT OR IGNORE
 * 进任何空库的 ad_creatives/ad_campaigns，lib/content.ts 在 D1 无广告时还会
 * 回退展示它——等于用假广告主冒充真实投放，违反“不编造广告主/转化数据”
 * 与“无真实广告时广告位直接隐藏”。现改为：广告只来自 D1（后台人工创建），
 * 无广告时 AdSlot 返回 null 隐藏。保留空数组仅为兼容既有 import，禁止再往
 * 里加任何示例广告。
 */
export const ADS_SAMPLE: SampleAd[] = [];

export function getAdSlot(code: AdSlotCode): AdSlot | undefined {
  return AD_SLOTS.find((slot) => slot.code === code);
}
