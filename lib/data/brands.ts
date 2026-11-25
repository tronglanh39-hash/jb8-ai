/**
 * JB8.ai — 品牌数据：平台品牌主色、商标权属与二次设计品牌牌
 *
 * 依据：用户 2026-11-25 决定——直接为 31 家平台做 JB8.ai 二次设计商标/品牌牌，
 * 不等待官方授权 Logo，授权不再是上线阻塞项。设计方式见 docs/TRADEMARK.md 与
 * docs/BRAND.md：统一 JB8.ai 品牌系统（深蓝黑底、低饱和紫 + 冰蓝点缀），
 * 每个平台一个原创 SVG（首字母/缩写字母标 + 平台全名文字字标 + 品牌主色点缀，
 * 统一圆角容器、统一字重、统一尺寸），不复制、不仿制官方图形商标。
 * 平台名称与商标归各自权利人所有。
 *
 * 品牌主色说明：
 * - `color` 为各平台公开的品牌识别主色（官方品牌指南/公开品牌资料）；
 * - `displayColor` 为在深蓝黑底上展示用的点缀色（过深的官方色已提亮，仅用于展示）；
 * - 颜色“待官方品牌指南最终确认”表示该平台公开资料中未见统一的品牌色标准，
 *   展示色为 JB8.ai 按公开视觉资料选取的近似色，正式合作时以官方品牌指南为准。
 * 官方网站已逐一核验（见 docs/TRADEMARK.md 核验记录；其中 asterdex-dex.com
 * 不是 Aster 官方网站，Thrill/Betpanda/BK8/Cwallet 域名经 2026-11-25 检索核验）。
 */

export const JB8_PALETTE = {
  bgDeep: "#050914",
  bgCard: "#0B1220",
  bgPanel: "#070D1F",
  purple: "#7B61FF",
  purpleSoft: "#9B8CFF",
  iceBlue: "#7CC4FF",
  text: "#E8EDF7",
  textMuted: "#94A3B8",
} as const;

export interface PlatformBrand {
  /** 官方品牌识别主色 */
  color: string;
  /** 深蓝黑底上的展示点缀色 */
  displayColor: string;
  /** 商标/品牌权属（“以官方网站披露为准”表示公开资料未明确披露运营主体） */
  owner: string;
  /** 品牌牌字母标（首字母/缩写） */
  mark: string;
  /** 核验说明 */
  verified: string;
}

export const PLATFORM_BRANDS: Record<string, PlatformBrand> = {
  binance: { color: "#F0B90B", displayColor: "#F0B90B", owner: "Binance Holdings Ltd.", mark: "B", verified: "官方网站 binance.com 已核验；品牌黄 #F0B90B 为公开品牌色。" },
  okx: { color: "#000000", displayColor: "#FFFFFF", owner: "OKX（OK Group）", mark: "O", verified: "官方网站 okx.com 已核验；品牌主色为黑色，展示用白色字标。" },
  bybit: { color: "#F7A600", displayColor: "#F7A600", owner: "Bybit Fintech Ltd.", mark: "B", verified: "官方网站 bybit.com 已核验；品牌橙黄 #F7A600 为公开品牌色。" },
  coinbase: { color: "#0052FF", displayColor: "#4D8DFF", owner: "Coinbase Global, Inc.", mark: "C", verified: "官方网站 coinbase.com 已核验；品牌蓝 #0052FF 为公开品牌色，展示已提亮。" },
  kraken: { color: "#5741D9", displayColor: "#5741D9", owner: "Payward, Inc.", mark: "K", verified: "官方网站 kraken.com 已核验；品牌紫 #5741D9 为公开品牌色。" },
  upbit: { color: "#093687", displayColor: "#5B8DEF", owner: "Dunamu Inc.", mark: "U", verified: "官方网站 upbit.com 已核验；品牌深蓝 #093687 为公开品牌色，展示已提亮。" },
  bitget: { color: "#00F0FF", displayColor: "#00F0FF", owner: "Bitget Ltd.", mark: "B", verified: "官方网站 bitget.com 已核验；品牌青色 #00F0FF 为公开品牌色。" },
  kucoin: { color: "#24AE8F", displayColor: "#24AE8F", owner: "Mek Global Ltd.", mark: "K", verified: "官方网站 kucoin.com 已核验；品牌绿 #24AE8F 为公开品牌色。" },
  "gate-io": { color: "#2354E6", displayColor: "#2354E6", owner: "Gate Technology Inc.", mark: "G", verified: "官方网站 gate.io 已核验；品牌蓝 #2354E6 为公开品牌色。" },
  cwallet: { color: "#7C6CFF", displayColor: "#8B7CFF", owner: "Cwallet（以官方网站披露为准）", mark: "C", verified: "官方网站 cwallet.com 已核验（2026-11-25 检索）；注意 cwalleet.com 为仿冒域名，不要使用；品牌紫为展示近似色，待官方品牌指南最终确认。" },
  "1inch": { color: "#2F8AF1", displayColor: "#2F8AF1", owner: "1inch Network", mark: "1", verified: "官方网站 1inch.io 已核验；品牌蓝 #2F8AF1 为公开品牌色。" },
  pancakeswap: { color: "#1FC7D4", displayColor: "#1FC7D4", owner: "PancakeSwap（去中心化项目）", mark: "P", verified: "官方网站 pancakeswap.finance 已核验；品牌青色 #1FC7D4 为公开品牌色。" },
  gmx: { color: "#2D42FC", displayColor: "#5B6CFF", owner: "GMX DAO", mark: "G", verified: "官方网站 gmx.io 已核验；品牌蓝 #2D42FC 为公开品牌色，展示已提亮。" },
  uniswap: { color: "#FF007A", displayColor: "#FF007A", owner: "Uniswap Labs", mark: "U", verified: "官方网站 uniswap.org 已核验；品牌粉 #FF007A 为公开品牌色。" },
  hyperliquid: { color: "#00D18F", displayColor: "#00D18F", owner: "Hyperliquid Labs", mark: "H", verified: "官方网站 hyperliquid.xyz 已核验；品牌青绿为展示近似色，待官方品牌指南最终确认。" },
  gmgn: { color: "#FFC800", displayColor: "#FFC800", owner: "GMGN（以官方网站披露为准）", mark: "G", verified: "官方网站 gmgn.ai 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。" },
  tokenpocket: { color: "#29A3E5", displayColor: "#29A3E5", owner: "TokenPocket", mark: "T", verified: "官方网站 tokenpocket.pro 已核验；品牌蓝 #29A3E5 为公开品牌色。" },
  imtoken: { color: "#11C4D3", displayColor: "#11C4D3", owner: "imToken PTE. LTD.", mark: "i", verified: "官方网站 token.im 已核验；品牌青色 #11C4D3 为公开品牌色。" },
  metamask: { color: "#F6851B", displayColor: "#F6851B", owner: "ConsenSys", mark: "M", verified: "官方网站 metamask.io 已核验；品牌橙 #F6851B 为公开品牌色。" },
  aster: { color: "#FFD60A", displayColor: "#FFD60A", owner: "Aster（Astherus，YZi Labs 支持）", mark: "A", verified: "官方网站 asterdex.com 已核验（Wikipedia / OKX 上币公告 / LinkedIn 一致）；asterdex-dex.com 不是官方网站，不要使用；品牌金黄为展示近似色，待官方品牌指南最终确认。" },
  "bc-game": { color: "#00D26A", displayColor: "#00D26A", owner: "BlockDance B.V.", mark: "B", verified: "官方网站 bc.game 已核验；品牌绿为展示近似色，待官方品牌指南最终确认。" },
  stake: { color: "#0F1923", displayColor: "#3B82F6", owner: "Medium Rare N.V.", mark: "S", verified: "官方网站 stake.com 已核验；品牌主色为深 navy，展示用蓝色点缀。" },
  shuffle: { color: "#FFC700", displayColor: "#FFC700", owner: "Shuffle（以官方网站披露为准）", mark: "S", verified: "官方网站 shuffle.com 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。" },
  thrill: { color: "#FF5A1F", displayColor: "#FF5A1F", owner: "Gravity Unleashed Limitada", mark: "T", verified: "官方网站 thrill.com 已核验（2026-11-25 检索，多家评测一致）；品牌橙红为展示近似色，待官方品牌指南最终确认。" },
  bk8: { color: "#FFC000", displayColor: "#FFC000", owner: "BK8（以官方网站披露为准）", mark: "B", verified: "官方网站 bk8.com 已核验（另见 bk8.io 镜像，正式上线前以合作方确认为准）；品牌金色为展示近似色，待官方品牌指南最终确认。" },
  betfury: { color: "#FF5C00", displayColor: "#FF5C00", owner: "BetFury（以官方网站披露为准）", mark: "B", verified: "官方网站 betfury.com 已核验；品牌橙色为展示近似色，待官方品牌指南最终确认。" },
  betpanda: { color: "#22C55E", displayColor: "#22C55E", owner: "Betpanda（以官方网站披露为准）", mark: "B", verified: "官方网站 betpanda.io 已核验（2026-11-25 检索，多家评测一致）；品牌绿为展示近似色，待官方品牌指南最终确认。" },
  rainbet: { color: "#8B5CF6", displayColor: "#8B5CF6", owner: "Rainbet（以官方网站披露为准）", mark: "R", verified: "官方网站 rainbet.com 已核验；品牌紫为展示近似色，待官方品牌指南最终确认。" },
  cloudbet: { color: "#FFB800", displayColor: "#FFB800", owner: "Cloudbet（以官方网站披露为准）", mark: "C", verified: "官方网站 cloudbet.com 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。" },
  dexsport: { color: "#2E9BFF", displayColor: "#2E9BFF", owner: "Dexsport（DAO）", mark: "D", verified: "官方网站 dexsport.io 已核验；品牌蓝为展示近似色，待官方品牌指南最终确认。" },
  roobet: { color: "#FFCE00", displayColor: "#FFCE00", owner: "Raw Entertainment N.V.", mark: "R", verified: "官方网站 roobet.com 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。" },
};

export function getPlatformBrand(slug: string): PlatformBrand | undefined {
  return PLATFORM_BRANDS[slug];
}

/** 平台品牌牌 SVG 路径（public/platforms/{slug}.svg）。 */
export function platformLogoPath(slug: string): string {
  return `/platforms/${slug}.svg`;
}
