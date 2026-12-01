# JB8.ai — 平台品牌牌总览

按用户 2026-11-25 决定：29 家平台品牌牌为 JB8.ai 直接二次设计，无需等待官方授权 Logo，授权不再是上线阻塞项。GMGN 已于 2026-11-27 按用户决定下线，其品牌牌文件 `gmgn.svg` 保留备查，不计入在营平台。设计系统见 `docs/BRAND.md`，商标核验见 `docs/TRADEMARK.md`。平台名称与商标归各自权利人所有。

统一规格：480×160 SVG；深蓝黑底 + 低饱和紫/冰蓝点缀；首字母/缩写字母标 + 平台全名文字字标 + 品牌主色点缀；统一圆角容器、统一字重、统一尺寸；不复制官方图形商标。

| 平台 | 分类 | 品牌主色 | 品牌牌文件 | 字母标 |
| --- | --- | --- | --- | --- |
| Binance | CEX | `#F0B90B` | `binance.svg` | B |
| OKX | CEX | `#FFFFFF` | `okx.svg` | O |
| Bybit | CEX | `#F7A600` | `bybit.svg` | B |
| Coinbase | CEX | `#4D8DFF` | `coinbase.svg` | C |
| Kraken | CEX | `#5741D9` | `kraken.svg` | K |
| Upbit | CEX | `#5B8DEF` | `upbit.svg` | U |
| Bitget | CEX | `#00F0FF` | `bitget.svg` | B |
| KuCoin | CEX | `#24AE8F` | `kucoin.svg` | K |
| Gate.io | CEX | `#2354E6` | `gate-io.svg` | G |
| Cwallet（1000X） | CEX | `#8B7CFF` | `cwallet.svg` | C |
| 1inch | Chain DEX | `#2F8AF1` | `1inch.svg` | 1 |
| Pancake | Chain DEX | `#FFA158` | `pancakeswap.png` | P |
| GMX | Chain DEX | `#5B6CFF` | `gmx.svg` | G |
| Uniswap | Chain DEX | `#FF007A` | `uniswap.svg` | U |
| Hyperliquid | Chain DEX | `#00D18F` | `hyperliquid.svg` | H |
| TokenPocket | Chain DEX | `#29A3E5` | `tokenpocket.svg` | T |
| imToken | Chain DEX | `#11C4D3` | `imtoken.svg` | i |
| MetaMask | Chain DEX | `#F6851B` | `metamask.svg` | M |
| Aster | Chain DEX | `#FFD60A` | `aster.svg` | A |
| BC.GAME | Crypto Casino | `#00D26A` | `bc-game.svg` | B |
| Stake | Crypto Casino | `#3B82F6` | `stake.svg` | S |
| Shuffle | Crypto Casino | `#FFC700` | `shuffle.svg` | S |
| Thrill | Crypto Casino | `#FF5A1F` | `thrill.svg` | T |
| BK8 | Crypto Casino | `#FFC000` | `bk8.svg` | B |
| BetFury | Crypto Casino | `#FF5C00` | `betfury.svg` | B |
| Betpanda | Crypto Casino | `#22C55E` | `betpanda.svg` | B |
| Rainbet | Crypto Casino | `#8B5CF6` | `rainbet.svg` | R |
| Cloudbet | Crypto Casino | `#FFB800` | `cloudbet.svg` | C |
| Dexsport | Crypto Casino | `#2E9BFF` | `dexsport.svg` | D |
| Roobet | Crypto Casino | `#FFCE00` | `roobet.svg` | R |

> 注：Pancake 一行不再是 JB8.ai 二次设计，改走官方新锁形 PNG（`public/platforms/pancakeswap.png`）；旧 SVG 见 `docs/archive/pancakeswap-jb8-secondary-20261129.svg`。

## JB8.ai 自有品牌资产

| 文件 | 用途 |
| --- | --- |
| `public/brand/logo.svg` | 横版 Logo（深色底） |
| `public/brand/logo-light.svg` | 横版 Logo（深色底，与 logo.svg 同版） |
| `public/brand/logo-dark.svg` | 横版 Logo（浅色底，深色字） |
| `public/brand/logo-icon.svg` | 独立图标（星芒） |
| `public/brand/favicon.svg` | Favicon |

## 使用位置

- 首页三条轨道：`components/LogoTrack.tsx` 引用 `public/platforms/*.svg`；
- 分类页：`app/[locale]/category/[type]/page.tsx`；
- 平台详情页：`app/[locale]/platform/[slug]/page.tsx`（含“商标归各自权利人所有”标注）；
- 品牌总览页：`/{locale}/brand`；
- 后台：`app/admin/platforms/page.tsx`“品牌牌 / Logo 管理”区（Logo 上传字段为可选替换，非必需）。
