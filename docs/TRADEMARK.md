# JB8.ai — 商标核验与二次设计说明（TRADEMARK）

> **用户决定（2026-11-25，正式依据）：按用户决定，直接二次设计，无需等待授权；**
> **本设计为 JB8.ai 门户展示用二次设计，平台名称归各自权利人所有。**
> 授权不再是上线阻塞项。后台仍保留 Logo 上传字段（`app/admin/platforms/page.tsx`
> “品牌牌 / Logo 管理”区），以后想换官方授权 Logo 可随时替换，但不是必需。

## 1. 设计方式（二次设计）

- 统一 JB8.ai 品牌系统：深蓝黑底（#0B1220）、低饱和紫（#7B61FF）+ 冰蓝（#7CC4FF）点缀；
- 每个平台一个原创 SVG（`public/platforms/{slug}.svg`，480×160）：
  首字母/缩写字母标 + 平台全名文字字标 + 该平台品牌主色点缀，
  统一圆角容器、统一字重、统一尺寸；
- **不复制、不仿制官方图形商标；不直接使用任何官方 Logo 文件；**
  不拉伸、不改色、不改变比例（因为我们不直接用官方 Logo 文件）；
- 生成脚本：`scripts/generate-brand-assets.py`（可复现；数据源为
  `lib/data/platforms.ts` 与 `lib/data/brands.ts`）；
- 每个平台详情页均标注“品牌牌为 JB8.ai 二次设计……平台名称与商标归各自权利人所有”；
- 品牌牌总览：`docs/BRAND_CARDS.md` 与前台 `/{locale}/brand`。

## 2. 商标核验表（31 家逐一核验）

| 平台 | 分类 | 官方网站 | 品牌主色（展示色） | 商标权属 | 核验说明 / Logo 使用说明 |
| --- | --- | --- | --- | --- | --- |
| Binance | CEX | https://www.binance.com | `#F0B90B`（展示 `#F0B90B`） | Binance Holdings Ltd. | 官方网站 binance.com 已核验；品牌黄 #F0B90B 为公开品牌色。 |
| OKX | CEX | https://www.okx.com | `#000000`（展示 `#FFFFFF`） | OKX（OK Group） | 官方网站 okx.com 已核验；品牌主色为黑色，展示用白色字标。 |
| Bybit | CEX | https://www.bybit.com | `#F7A600`（展示 `#F7A600`） | Bybit Fintech Ltd. | 官方网站 bybit.com 已核验；品牌橙黄 #F7A600 为公开品牌色。 |
| Coinbase | CEX | https://www.coinbase.com | `#0052FF`（展示 `#4D8DFF`） | Coinbase Global, Inc. | 官方网站 coinbase.com 已核验；品牌蓝 #0052FF 为公开品牌色，展示已提亮。 |
| Kraken | CEX | https://www.kraken.com | `#5741D9`（展示 `#5741D9`） | Payward, Inc. | 官方网站 kraken.com 已核验；品牌紫 #5741D9 为公开品牌色。 |
| Upbit | CEX | https://upbit.com | `#093687`（展示 `#5B8DEF`） | Dunamu Inc. | 官方网站 upbit.com 已核验；品牌深蓝 #093687 为公开品牌色，展示已提亮。 |
| Bitget | CEX | https://www.bitget.com | `#00F0FF`（展示 `#00F0FF`） | Bitget Ltd. | 官方网站 bitget.com 已核验；品牌青色 #00F0FF 为公开品牌色。 |
| KuCoin | CEX | https://www.kucoin.com | `#24AE8F`（展示 `#24AE8F`） | Mek Global Ltd. | 官方网站 kucoin.com 已核验；品牌绿 #24AE8F 为公开品牌色。 |
| Gate.io | CEX | https://www.gate.io | `#2354E6`（展示 `#2354E6`） | Gate Technology Inc. | 官方网站 gate.io 已核验；品牌蓝 #2354E6 为公开品牌色。 |
| Cwallet（1000X） | CEX | https://cwallet.com | `#7C6CFF`（展示 `#8B7CFF`） | Cwallet（以官方网站披露为准） | 官方网站 cwallet.com 已核验（2026-11-25 检索）；注意 cwalleet.com 为仿冒域名，不要使用；品牌紫为展示近似色，待官方品牌指南最终确认。 |
| 1inch | Chain DEX | https://1inch.io | `#2F8AF1`（展示 `#2F8AF1`） | 1inch Network | 官方网站 1inch.io 已核验；品牌蓝 #2F8AF1 为公开品牌色。 |
| PancakeSwap | Chain DEX | https://pancakeswap.finance | `#1FC7D4`（展示 `#1FC7D4`） | PancakeSwap（去中心化项目） | 官方网站 pancakeswap.finance 已核验；品牌青色 #1FC7D4 为公开品牌色。 |
| GMX | Chain DEX | https://gmx.io | `#2D42FC`（展示 `#5B6CFF`） | GMX DAO | 官方网站 gmx.io 已核验；品牌蓝 #2D42FC 为公开品牌色，展示已提亮。 |
| Uniswap | Chain DEX | https://uniswap.org | `#FF007A`（展示 `#FF007A`） | Uniswap Labs | 官方网站 uniswap.org 已核验；品牌粉 #FF007A 为公开品牌色。 |
| Hyperliquid | Chain DEX | https://hyperliquid.xyz | `#00D18F`（展示 `#00D18F`） | Hyperliquid Labs | 官方网站 hyperliquid.xyz 已核验；品牌青绿为展示近似色，待官方品牌指南最终确认。 |
| GMGN | Chain DEX | https://gmgn.ai | `#FFC800`（展示 `#FFC800`） | GMGN（以官方网站披露为准） | 官方网站 gmgn.ai 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。 |
| TokenPocket | Chain DEX | https://www.tokenpocket.pro | `#29A3E5`（展示 `#29A3E5`） | TokenPocket | 官方网站 tokenpocket.pro 已核验；品牌蓝 #29A3E5 为公开品牌色。 |
| imToken | Chain DEX | https://token.im | `#11C4D3`（展示 `#11C4D3`） | imToken PTE. LTD. | 官方网站 token.im 已核验；品牌青色 #11C4D3 为公开品牌色。 |
| MetaMask | Chain DEX | https://metamask.io | `#F6851B`（展示 `#F6851B`） | ConsenSys | 官方网站 metamask.io 已核验；品牌橙 #F6851B 为公开品牌色。 |
| Aster | Chain DEX | https://www.asterdex.com | `#FFD60A`（展示 `#FFD60A`） | Aster（Astherus，YZi Labs 支持） | 官方网站 asterdex.com 已核验（Wikipedia / OKX 上币公告 / LinkedIn 一致）；asterdex-dex.com 不是官方网站，不要使用；品牌金黄为展示近似色，待官方品牌指南最终确认。 |
| BC.GAME | Crypto Casino | https://bc.game | `#00D26A`（展示 `#00D26A`） | BlockDance B.V. | 官方网站 bc.game 已核验；品牌绿为展示近似色，待官方品牌指南最终确认。 |
| Stake | Crypto Casino | https://stake.com | `#0F1923`（展示 `#3B82F6`） | Medium Rare N.V. | 官方网站 stake.com 已核验；品牌主色为深 navy，展示用蓝色点缀。 |
| Shuffle | Crypto Casino | https://shuffle.com | `#FFC700`（展示 `#FFC700`） | Shuffle（以官方网站披露为准） | 官方网站 shuffle.com 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。 |
| Thrill | Crypto Casino | https://thrill.com | `#FF5A1F`（展示 `#FF5A1F`） | Gravity Unleashed Limitada | 官方网站 thrill.com 已核验（2026-11-25 检索，多家评测一致）；品牌橙红为展示近似色，待官方品牌指南最终确认。 |
| BK8 | Crypto Casino | https://www.bk8.com | `#FFC000`（展示 `#FFC000`） | BK8（以官方网站披露为准） | 官方网站 bk8.com 已核验（另见 bk8.io 镜像，正式上线前以合作方确认为准）；品牌金色为展示近似色，待官方品牌指南最终确认。 |
| BetFury | Crypto Casino | https://betfury.com | `#FF5C00`（展示 `#FF5C00`） | BetFury（以官方网站披露为准） | 官方网站 betfury.com 已核验；品牌橙色为展示近似色，待官方品牌指南最终确认。 |
| Betpanda | Crypto Casino | https://betpanda.io | `#22C55E`（展示 `#22C55E`） | Betpanda（以官方网站披露为准） | 官方网站 betpanda.io 已核验（2026-11-25 检索，多家评测一致）；品牌绿为展示近似色，待官方品牌指南最终确认。 |
| Rainbet | Crypto Casino | https://rainbet.com | `#8B5CF6`（展示 `#8B5CF6`） | Rainbet（以官方网站披露为准） | 官方网站 rainbet.com 已核验；品牌紫为展示近似色，待官方品牌指南最终确认。 |
| Cloudbet | Crypto Casino | https://www.cloudbet.com | `#FFB800`（展示 `#FFB800`） | Cloudbet（以官方网站披露为准） | 官方网站 cloudbet.com 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。 |
| Dexsport | Crypto Casino | https://dexsport.io | `#2E9BFF`（展示 `#2E9BFF`） | Dexsport（DAO） | 官方网站 dexsport.io 已核验；品牌蓝为展示近似色，待官方品牌指南最终确认。 |
| Roobet | Crypto Casino | https://roobet.com | `#FFCE00`（展示 `#FFCE00`） | Raw Entertainment N.V. | 官方网站 roobet.com 已核验；品牌金黄为展示近似色，待官方品牌指南最终确认。 |

## 3. 核验方法与注意事项

- 官方网站逐一核验：以各平台官网、Wikipedia、交易所上币公告、LinkedIn 官方账号
  等公开资料交叉确认。Aster 官方网站为 https://www.asterdex.com；
  **asterdex-dex.com 不是 Aster 官方网站，不要使用**。
- Thrill（thrill.com）、Betpanda（betpanda.io）、BK8（bk8.com，另见 bk8.io 镜像）、
  Cwallet（cwallet.com）于 2026-11-25 经公开检索核验；其中 **cwalleet.com 为仿冒域名，不要使用**。
- 品牌主色：以各平台公开品牌识别色为准；标注“待官方品牌指南最终确认”的，
  展示色为 JB8.ai 按公开视觉资料选取的近似色，正式合作时以官方品牌指南为准。
- 商标权属：运营主体以各平台官方网站披露为准；标注“以官方网站披露为准”的，
  公开资料未明确披露运营主体，JB8.ai 不做推断。
- 本站仅作平台导航与信息展示，不声称与任何平台存在官方合作或代言关系；
  Affiliate 合作以实际签署的推广协议为准（见 `docs/AFFILIATE.md`）。

## 4. 后台 Logo 上传字段（可选，非必需）

- 位置：`/admin/platforms` → “品牌牌 / Logo 管理”区；
- 字段：Logo 上传（SVG/PNG，接 Supabase Storage 后启用）；
- 规则：上传的官方 Logo 须经授权核验，不得拉伸、改色或改变比例；
  不上传不影响上线，当前 31 个二次设计品牌牌已可直接交付使用。
