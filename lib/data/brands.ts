/**
 * JB8.ai — 品牌数据：平台品牌主色、商标权属与二次设计品牌牌
 *
 * 依据：用户 2026-11-25 决定——直接为平台做 JB8.ai 二次设计商标/品牌牌（GMGN 已于 2026-11-27 下线、BK8 已于 2026-11-28 下线，其品牌牌文件保留备查）；
 * 2026-11-27 扩容 14 家，BK8 下架后共 43 家，其中 6 家用官方 Logo（用户 2026-11-27 决定：官方为准、二次设计并行），
 * Paradex 因 Media Kit 条款禁用于自有产品服务而改用二次设计（G 组）。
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
 * 不是 Aster 官方网站，Thrill/Betpanda/Cwallet 域名经 2026-11-25 检索核验；
 * BK8 已于 2026-11-28 下线，不再列入）。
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
  pancakeswap: { color: "#FFA158", displayColor: "#FFA158", owner: "Pancake（去中心化项目）", mark: "P", verified: "官方网站 pancake.xyz 已核验；品牌橙 #FFA158 为公开品牌色。" },
  gmx: { color: "#2D42FC", displayColor: "#5B6CFF", owner: "GMX DAO", mark: "G", verified: "官方网站 gmx.io 已核验；品牌蓝 #2D42FC 为公开品牌色，展示已提亮。" },
  uniswap: { color: "#FF007A", displayColor: "#FF007A", owner: "Uniswap Labs", mark: "U", verified: "官方网站 uniswap.org 已核验；品牌粉 #FF007A 为公开品牌色。" },
  hyperliquid: { color: "#00D18F", displayColor: "#00D18F", owner: "Hyperliquid Labs", mark: "H", verified: "官方网站 hyperliquid.xyz 已核验；品牌青绿为展示近似色，待官方品牌指南最终确认。" },
  tokenpocket: { color: "#29A3E5", displayColor: "#29A3E5", owner: "TokenPocket", mark: "T", verified: "官方网站 tokenpocket.pro 已核验；品牌蓝 #29A3E5 为公开品牌色。" },
  imtoken: { color: "#11C4D3", displayColor: "#11C4D3", owner: "imToken PTE. LTD.", mark: "i", verified: "官方网站 token.im 已核验；品牌青色 #11C4D3 为公开品牌色。" },
  metamask: { color: "#F6851B", displayColor: "#F6851B", owner: "ConsenSys", mark: "M", verified: "官方网站 metamask.io 已核验；品牌橙 #F6851B 为公开品牌色。" },
  aster: { color: "#FFD60A", displayColor: "#FFD60A", owner: "Aster（Astherus，YZi Labs 支持）", mark: "A", verified: "官方网站 asterdex.com 已核验（Wikipedia / OKX 上币公告 / LinkedIn 一致）；asterdex-dex.com 不是官方网站，不要使用；品牌金黄为展示近似色，待官方品牌指南最终确认。" },
  "bc-game": { color: "#00D26A", displayColor: "#00D26A", owner: "BlockDance B.V.", mark: "B", verified: "官方网站 bc.game 已核验；品牌绿为展示近似色，待官方品牌指南最终确认。" },
  stake: { color: "#0F1923", displayColor: "#3B82F6", owner: "Medium Rare N.V.", mark: "S", verified: "官方网站 stake.com 已核验；品牌主色为深 navy，展示用蓝色点缀。" },
  shuffle: { color: "#FFC700", displayColor: "#FFC700", owner: "Shuffle（以官方网站披露为准）", mark: "S", verified: "官方网站 shuffle.com 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。" },
  thrill: { color: "#FF5A1F", displayColor: "#FF5A1F", owner: "Gravity Unleashed Limitada", mark: "T", verified: "官方网站 thrill.com 已核验（2026-11-25 检索，多家评测一致）；品牌橙红为展示近似色，待官方品牌指南最终确认。" },
  betfury: { color: "#FF5C00", displayColor: "#FF5C00", owner: "BetFury（以官方网站披露为准）", mark: "B", verified: "官方网站 betfury.com 已核验；品牌橙色为展示近似色，待官方品牌指南最终确认。" },
  betpanda: { color: "#22C55E", displayColor: "#22C55E", owner: "Betpanda（以官方网站披露为准）", mark: "B", verified: "官方网站 betpanda.io 已核验（2026-11-25 检索，多家评测一致）；品牌绿为展示近似色，待官方品牌指南最终确认。" },
  rainbet: { color: "#8B5CF6", displayColor: "#8B5CF6", owner: "Rainbet（以官方网站披露为准）", mark: "R", verified: "官方网站 rainbet.com 已核验；品牌紫为展示近似色，待官方品牌指南最终确认。" },
  cloudbet: { color: "#FFB800", displayColor: "#FFB800", owner: "Cloudbet（以官方网站披露为准）", mark: "C", verified: "官方网站 cloudbet.com 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。" },
  dexsport: { color: "#2E9BFF", displayColor: "#2E9BFF", owner: "Dexsport（DAO）", mark: "D", verified: "官方网站 dexsport.io 已核验；品牌蓝为展示近似色，待官方品牌指南最终确认。" },
  roobet: { color: "#FFCE00", displayColor: "#FFCE00", owner: "Raw Entertainment N.V.", mark: "R", verified: "官方网站 roobet.com 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。" },
  mexc: { color: "#1972E2", displayColor: "#1972E2", owner: "MEXC（以官方网站披露为准）", mark: "M", verified: "官方网站 https://www.mexc.com 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #1972E2。" },
  htx: { color: "#007FFF", displayColor: "#007FFF", owner: "HTX（以官方网站披露为准）", mark: "H", verified: "官方网站 https://www.htx.com 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #007FFF。" },
  bingx: { color: "#0F5FFF", displayColor: "#0F5FFF", owner: "BingX（以官方网站披露为准）", mark: "B", verified: "官方网站 https://www.bingx.com 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #0F5FFF。" },
  coinex: { color: "#0EAD98", displayColor: "#0EAD98", owner: "CoinEx（以官方网站披露为准）", mark: "C", verified: "官方网站 https://www.coinex.com 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #0EAD98。" },
  phemex: { color: "#59D9D9", displayColor: "#59D9D9", owner: "Phemex（以官方网站披露为准）", mark: "P", verified: "官方网站 https://www.phemex.com 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #59D9D9。" },
  dydx: { color: "#6966FF", displayColor: "#6966FF", owner: "dYdX（以官方网站披露为准）", mark: "d", verified: "官方网站 https://dydx.trade 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #6966FF。" },
  jupiter: { color: "#C7F284", displayColor: "#C7F284", owner: "Jupiter（以官方网站披露为准）", mark: "J", verified: "官方网站 https://jup.ag 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #C7F284。" },
  lighter: { color: "#0099FF", displayColor: "#0099FF", owner: "Lighter（以官方网站披露为准）", mark: "L", verified: "官方网站 https://lighter.xyz 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #0099FF。" },
  paradex: { color: "#CC38FF", displayColor: "#CC38FF", owner: "Paradex（以官方网站披露为准）", mark: "P", verified: "官方网站 https://paradex.trade 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #CC38FF。官方 Media Kit 条款禁用于自有产品服务，品牌牌改用 JB8.ai 二次设计。" },
  duelbits: { color: "#33C16C", displayColor: "#33C16C", owner: "Duelbits（以官方网站披露为准）", mark: "D", verified: "官方网站 https://duelbits.io 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #33C16C。" },
  rollbit: { color: "#FFD100", displayColor: "#FFD100", owner: "Rollbit（以官方网站披露为准）", mark: "R", verified: "官方网站 https://rollbit.com 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #FFD100（暂用值，未核实——上线前须从官方 Logo 资产提取真实值并更新 brand_color 与品牌牌；后台 brand_color_verified=0，见 migration-029 F3）。" },
  gamdom: { color: "#00FF77", displayColor: "#00FF77", owner: "Gamdom（以官方网站披露为准）", mark: "G", verified: "官方网站 https://gamdom.com 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #00FF77。" },
  sportsbet: { color: "#49B356", displayColor: "#49B356", owner: "Sportsbet.io（以官方网站披露为准）", mark: "S", verified: "官方网站 https://sportsbet.io 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #49B356。" },
  fortunejack: { color: "#D9A441", displayColor: "#D9A441", owner: "FortuneJack（以官方网站披露为准）", mark: "F", verified: "官方网站 https://fortunejack.com 已核验（A 组 2026-11-27 扩容核查）；品牌主色 #D9A441（暂用值，未核实——上线前须从官方 Logo 资产提取真实值并更新 brand_color 与品牌牌；后台 brand_color_verified=0，见 migration-029 F3）。" },
};

export function getPlatformBrand(slug: string): PlatformBrand | undefined {
  return PLATFORM_BRANDS[slug];
}

/** 平台品牌牌 SVG 路径（public/platforms/{slug}.svg）。 */
export function platformLogoPath(slug: string): string {
  return `/platforms/${slug}.svg`;
}
