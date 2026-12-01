# JB8.ai Logo 替换轮 · 素材清点与质量审计（A 组）

日期：2026-11-30　审计方式：只读（未改代码、未写 D1、未部署、未动线上）

## 1. Slug 对应核对（交付清单 × 线上 D1）

- 交付清单 43 个 slug，与线上 D1 在营 43 家（`active=1 AND deleted_at IS NULL`，分类 cex / dex / casino）**一一对应：缺失 0、冗余 0**。
- 分类构成一致：CEX 15 / DEX 13 / Crypto Casino 15。D1 `active=1` 总数为 51，另 8 家为 fun-web 分类（eslive、missav、nordvpn、pornhub、surfshark、xhamster、xnxx、xvideos），不在本轮 43 家范围内。
- **无 GMGN 行**：GMGN 在 D1 中为 `active=0、deleted_at=2026-11-27 13:46:56`（已下线），交付清单中无此 slug；BK8 同为已下线（`deleted_at=2026-11-27 21:46:07`），亦不在清单中。
- **Cwallet 显示名核实**：D1 `name` 与 `brand_name` 均为 `Cwallet（1000X）`，站上显示保留该后缀；交付清单品牌名称一致。
- 线上现状（供 B 组接线参考）：43 家 D1 `logo_path` 现均为 `/platforms/<slug>.svg`（`logo_kind` 为 jb8 或 official），本轮替换即改写这些路径指向新资产。

## 2. 像素分析方法

- 工具：Python PIL + numpy，对 43 张 `标准化Logo/*.png` 逐张实测，非目测。画布全部为 **1024×640**，四角 alpha 均为 0（透明底画布属实）。
- 包围盒：alpha > 10 的非透明像素外接矩形（宽×高 px），`bbox_pct` = 包围盒面积占画布面积百分比；`coverage_pct` = 非透明像素占画布百分比。
- 亮度分类：Rec.709 亮度；`white` = 字标/主体为白色（浅色底隐身，需深色底）；`dark` = 深色主体（浅色底用）；`color` = 彩色主体。`frac_white` = 亮度 > 200 且近无彩像素占比。
- 展示卡：43 家 × 深/浅/自适应三张卡 **全部存在（129/129）**，均为 900×560 JPG；另有 3 张 43 品牌总览图（1800×3080）。原始素材 `cex/ 15 + dex/ 13 + casino/ 15 = 43` 个文件齐全。
- 重要发现——**8 张 PNG 并非全透明**：非透明像素恰好填满整个包围盒（coverage = bbox 面积），即背景已 baked 进文件：白底 baked（bingx、bybit）、深色底 baked（duelbits、gate-io、rollbit、roobet、sportsbet、stake）。其余 35 张为真透明底。

## 3. 43 家状态总表

状态（2026-11-30 重制轮后）：✅ 可换 `ready` 37 家　🔤 纯文字 chip `text_chip` 6 家　⚠️ 质量不足 `quality_insufficient` 0 家　⛔ 受限未换 `restricted` 0 家

| # | 品牌 | slug | 分类 | 状态 | 包围盒 px（占画布%） | 亮度 | 说明 |
|---|---|---|---|---|---|---|---|
| 1 | BC.GAME | bc-game | Casino | ✅ 可换 | 304×80 | white | 重制轮：官方站内 PNG（bc.game JS bundle），2025-05-14 新品牌已核对（b+c 合一标 + 主绿 #31EE93）；旧包 288×64 与当日官网头栏文件像素完全相同，本来就是新版（非旧版）；原生分辨率上限 288×64，官网无更大栅格图/无 SVG；8px 透明留白后 304×80，四角 alpha 全 0，需深色底。 |
| 2 | BetFury | betfury | Casino | ✅ 可换 | 900×168（23.07%） | color | 官网首页原图 SVG 158x36 矢量（浣熊 + BETFURY），目视确认 BET 白字 + FURY 红字，白字部分浅色底隐身，需深色底。 |
| 3 | Betpanda | betpanda | Casino | ✅ 可换 | 449×500（34.26%） | color | 官方 CDN SVG 矢量（绿熊猫标 + 深蓝六边形），渲染 bbox 449x500；深浅底均可用。 |
| 4 | Cloudbet | cloudbet | Casino | ✅ 可换 | 900×74（10.16%） | white | 站内 bundle 提取内联 SVG，白色 CLOUDBET 字标（已按站内深色顶栏实际显示色解析），渲染 bbox 900x74，需深色底。 |
| 5 | Dexsport | dexsport | Casino | 🔤 纯文字 chip | — | color | 重制轮：官网站内 DEXSPORT 字标 SVG 未定位（已取到的 assets/logo.svg 是 DEXCASINO 赌场分区版，不得冒充主锁形）；待浏览器从体育分区提取；先走纯文字 chip（白底黑字）；48×48 favicon 放大已否决。 |
| 6 | Duelbits | duelbits | Casino | 🔤 纯文字 chip | — | dark | 重制轮：AskGamblers 原文件 URL 已定位（现行绿骰子+白字版），本机出口 Cloudflare 403 取不回，待浏览器下载；品牌绿未核实，先用中性白 chip；下载后翻为 ready。 |
| 7 | FortuneJack | fortunejack | Casino | ✅ 可换 | 363×500（27.69%） | white | 官方 SVG 32x32 矢量，仅白礼帽 + 金领结标，无字标，渲染 bbox 363x500，需深色底。 |
| 8 | Gamdom | gamdom | Casino | ✅ 可换 | 900×172（23.62%） | white | 官方 SVG 矢量（绿城堡标 + 白字），渲染 bbox 900x172，需深色底。 |
| 9 | Rainbet | rainbet | Casino | ✅ 可换 | 900×305（41.89%） | white | 官方 SVG 矢量（白色手写体字标），渲染 bbox 900x305，需深色底。 |
| 10 | Rollbit | rollbit | Casino | 🔤 纯文字 chip | — | dark | 重制轮：官方博客 PNG 仅 113×32（低于验收线）；rollbit.com 451 地区屏蔽，站内 SVG 待浏览器下载；过渡走纯文字 chip（黄底黑字，黄 #FFFC39 采自官方博客 logo 的 O 标实测色）；下载后翻为 ready。 |
| 11 | Roobet | roobet | Casino | ✅ 可换 | 471×473 | color | 重制轮：金色袋鼠头 + 虚线筹码圈标志（roobet.com 官方 JS bundle，alt=Roobet Logo）；官网头栏 lockup 为标志 + HTML 文字，无字标文件，故仅标志上卡（mark-only，先例：Coinbase/dYdX/Lighter/FortuneJack）；金色深浅底均可用。 |
| 12 | Shuffle | shuffle | Casino | ✅ 可换 | 900×147（20.19%） | white | 官方 SVG 矢量（紫 S 星标 + 白字），渲染 bbox 900x147，需深色底。 |
| 13 | Sportsbet.io | sportsbet | Casino | 🔤 纯文字 chip | — | dark | 重制轮：AskGamblers 原文件 URL 已定位（2022 更新版，黑环+绿点+Sportsbet.io 字标），本机出口 Cloudflare 403 取不回，待浏览器下载；品牌绿未核实，先用中性白 chip；注意不是澳大利亚 Sportsbet；下载后翻为 ready。 |
| 14 | Stake | stake | Casino | ✅ 可换 | 900×447 | white | 重制轮：白字手写体字标；stake.com 本站 Cloudflare 403 无法直接提取，取自 Wikimedia Commons（2022-04-29 上传，Credit: stake.com），渲染核对为官方字标；绿色手写体版不存在（字标只以白/黑出现），不造绿版；需深色底。 |
| 15 | Thrill | thrill | Casino | ✅ 可换 | 900×300（41.2%） | white | 站内 bundle 提取内联 SVG，白色 thrill 字标（已按站内深色顶栏实际显示色解析），渲染 bbox 900x300，需深色底。 |
| 16 | Binance | binance | CEX | ✅ 可换 | 358×72 | color | 重制轮：官方金色 lockup PNG（Binance 自家 CDN，header@1.6.63.min.js 内嵌官方头图备用 asset）；浅色版官方不提供该文件；按 alpha bbox 裁为 358×72，四角 alpha 全 0；需深色底。 |
| 17 | BingX | bingx | CEX | ✅ 可换 | 586×187 | white | 重制轮：官方站内 SVG 白字版（bingx.com 站点头栏样式表 mask，逐字原样）；头栏 logo 本来就是纯字标，无标志+字标合体文件；viewBox 含 padding，渲染后按 alpha bbox 裁为 586×187，四角 alpha 全 0；需深色底。 |
| 18 | Bitget | bitget | CEX | ✅ 可换 | 900×271（37.22%） | dark | 官方 SVG 矢量（黑色 lockup），渲染 bbox 900x271；浅色底用。 |
| 19 | Bybit | bybit | CEX | ✅ 可换 | 915×327 | white | 重制轮：官方 Press 页站内内联 SVG 白字 workmark（黑字版同源）；I 竖条橙色 #FF9C2E；8px 透明留白后 915×327，四角 alpha 全 0；旧 PNG 含标语 The New Financial Platform. 已废弃；需深色底。 |
| 20 | Coinbase | coinbase | CEX | ✅ 可换 | 475×500（36.24%） | color | 仅蓝色 C 标（bbox 475x500），无字标；官方字标未取得（press 站 403、品牌包 JS 门控）。 |
| 21 | CoinEx | coinex | CEX | ✅ 可换 | 900×222（30.49%） | white | 官方 SVG 矢量（青色标 + 白字），渲染 bbox 900x222，需深色底。 |
| 22 | Cwallet（1000X） | cwallet | CEX | ✅ 可换 | 423×100（6.45%） | white | 官方白字 lockup 423x100（bbox 423x100），需深色底；站上显示名 D1 核实为 Cwallet（1000X）。 |
| 23 | Gate.io | gate-io | CEX | ✅ 可换 | 207×48 | dark | 重制轮：官方头图 lockup（Gate 自有 CDN，gate.com 首页 JSON-LD 官方 Gate logo），2022 年现行品牌（蓝 G + 绿方块 + 黑字 Gate.io）；白字版未找到，深底走白瓷砖；原生 208×48，按 bbox 裁为 207×48，四角 alpha 全 0。 |
| 24 | HTX | htx | CEX | ✅ 可换 | 900×348（47.79%） | white | 官方 SVG 矢量（白火焰 + 白字），渲染 bbox 900x348，需深色底。 |
| 25 | Kraken | kraken | CEX | ✅ 可换 | 900×214（29.39%） | color | 官方 SVG 矢量（紫 + 黑字），渲染 bbox 900x214；浅色底用。 |
| 26 | KuCoin | kucoin | CEX | ✅ 可换 | 900×210（28.84%） | color | 官方 SVG 矢量（绿色 lockup），渲染 bbox 900x210；浅色底用。 |
| 27 | MEXC | mexc | CEX | ✅ 可换 | 518×96（7.59%） | dark | 官方 Brand Hub WebP 518x96 光栅（蓝色横版 lockup），bbox 518x96 原生放置；浅色底用。 |
| 28 | OKX | okx | CEX | 🔤 纯文字 chip | — | white | 重制轮：高清交易所版 lockup 官方与授权渠道均不存在（OKX CDN 目录、九家评测站、Wikimedia 均无；钱包版 SVG 依决定不用）；走纯文字 chip（白底黑字，OKX 品牌为黑白）；旧文件 160×48 仅作核对基准，非重制成果。 |
| 29 | Phemex | phemex | CEX | ✅ 可换 | 900×208（28.56%） | dark | 官方 SVG 矢量（黑色 lockup），渲染 bbox 900x208；浅色底用。 |
| 30 | Upbit | upbit | CEX | ✅ 可换 | 900×192（26.37%） | dark | 官方 SVG 矢量（#093687 深蓝字标），渲染 bbox 900x192；浅色底用。 |
| 31 | 1inch | 1inch | DEX | ✅ 可换 | 900×257（35.29%） | dark | 官方 SVG 矢量（黑色字标，currentColor），渲染 bbox 900x257；浅色底用。 |
| 32 | Aster | aster | DEX | ✅ 可换 | 900×238（32.68%） | white | 官方 SVG 矢量（浅色四瓣星 + 白字），渲染 bbox 900x238，均值亮度 232.2，需深色底。 |
| 33 | dYdX | dydx | DEX | ✅ 可换 | 465×500（35.48%） | dark | 官方 SVG 矢量，仅图标无字标（logo-mark-dark），渲染 bbox 465x500；浅色底用。 |
| 34 | GMX | gmx | DEX | ✅ 可换 | 900×234（32.14%） | dark | 官方 GitHub SVG 矢量（渐变 GM 标 + 黑字），渲染 bbox 900x234；浅色底用。 |
| 35 | Hyperliquid | hyperliquid | DEX | ✅ 可换 | 900×139（19.09%） | color | 官方 GitBook 品牌包 SVG 矢量（薄荷绿 blob + 深色字标），渲染 bbox 900x139；浅色底用。 |
| 36 | imToken | imtoken | DEX | ✅ 可换 | 900×143（19.64%） | color | 官网首页原图 SVG 111x20 矢量（蓝标 + 深蓝字标），渲染 bbox 900x143；浅色底用。 |
| 37 | Jupiter | jupiter | DEX | ✅ 可换 | 900×280（38.45%） | white | 注意：官方 CSV 称 dark 版为深色字标，但实测标准化 PNG 为白色 'Jupiter' 字标（白像素占比 53.4%，目视确认），须按白字处理、仅深色底；行星图标为绿青渐变。 |
| 38 | Lighter | lighter | DEX | ✅ 可换 | 276×500（21.06%） | white | 官方 SVG 矢量，仅白色 L 形图标无字标，bbox 276x500，需深色底。 |
| 39 | MetaMask | metamask | DEX | ✅ 可换 | 900×123（16.89%） | dark | 官方 Logo Pack SVG 矢量（黑色 lockup），渲染 bbox 900x123；浅色底用。 |
| 40 | Pancake | pancakeswap | DEX | ✅ 可换 | 900×170（23.35%） | white | 官方 CDN 新锁形（nav-logo-mark.svg + footer-logo-wordmark.svg 拼合），白字，需深色底；public/platforms/pancakeswap.png 900×170，实测亮度 215.8。 |
| 41 | Paradex | paradex | DEX | 🔤 纯文字 chip | — | dark | 重制轮：官方 Media Kit 条款禁止将素材用于自有产品；依决定 P1 只留纯文字品牌名（白底黑字；存档 SVG 为单色黑标），绝不用存档 SVG；不擅自联系 marketing@paradex.trade。 |
| 42 | TokenPocket | tokenpocket | DEX | ✅ 可换 | 900×118（16.2%） | color | 官方 PNG 1689x225 光栅，渲染 bbox 900x118（等比缩小，非放大）；浅色底用。 |
| 43 | Uniswap | uniswap | DEX | ✅ 可换 | 900×219（30.08%） | dark | 官方品牌包 SVG 矢量（黑色 lockup），渲染 bbox 900x219；浅色底用。 |

## 4. 已知质量问题逐项复核

- Dexsport：重制轮未取得 DEXSPORT 字标 SVG（已取到的 assets/logo.svg 是 DEXCASINO 赌场分区版，不得冒充主锁形），待浏览器从体育分区提取；现走纯文字 chip（白底黑字）。🔤 纯文字 chip。
- Sportsbet.io：重制轮已定位 AskGamblers 原文件 URL（2022 更新版，黑环+绿点+Sportsbet.io 字标），本机出口 Cloudflare 403 取不回，待浏览器下载；现走纯文字 chip（白底黑字）。🔤 纯文字 chip。
- OKX：重制轮确认高清交易所版 lockup 官方与授权渠道均不存在（OKX CDN 目录、九家评测站、Wikimedia 均无；钱包版 SVG 依决定不用）；现走纯文字 chip（白底黑字）。🔤 纯文字 chip。
- BC.GAME：重制轮更正前提——旧包 288×64 与当日官网头栏文件像素完全相同（sha256 一致），本来就是 2025-05-14 新品牌（b+c 合一标 + 主绿 #31EE93），不是旧版；唯一局限是原生分辨率 288×64（官网无更大栅格图/无 SVG）；8px 透明留白后 304×80，已上线。✅ 可换。
- Binance：重制轮取到官方金色 lockup PNG（Binance 自家 CDN 内嵌头图备用 asset），按 alpha bbox 裁为 358×72，已上线；浅色版官方不提供该文件。✅ 可换。
- Gate.io：重制轮取到官方头图 lockup（Gate 自有 CDN），2022 现行品牌，按 bbox 裁为 207×48，已上线（白字版未找到，深底走白瓷砖）。✅ 可换。Duelbits：AskGamblers 原文件 URL 已定位，本机出口 403 取不回，待浏览器下载；现走纯文字 chip。Rollbit：官方博客 PNG 仅 113×32，站内 SVG 待浏览器下载；现走纯文字 chip（黄底黑字）。🔤 纯文字 chip。
- 白字 Logo 浅色底隐身：ready 集中 `luminanceClass: "white"` 17 家（Aster、BC.GAME、BingX、Bybit、Cloudbet、CoinEx、Cwallet、FortuneJack、Gamdom、HTX、Jupiter、Lighter、Rainbet、Shuffle、Stake、Thrill、Pancake），深底面（`surface: "dark"`）共 22 家，均需深色底。另 BetFury 为 BET 白字 + FURY 红字，白字部分同样浅色底隐身，需深色底。text_chip 品牌不走图片（OKX 白底黑字 chip；Rollbit 黄底黑字 chip）。
- Bybit：重制轮取到官方 Press 页站内内联 SVG 白字 workmark，渲染为 915×327（8px 透明留白），已上线；旧 PNG 含标语 “The New Financial Platform.” 且白底 baked，已废弃。✅ 可换。
- Coinbase：**目视确认只有蓝色 C 标（bbox 475×500），无字标**；官方字标未取得（press 站 403、品牌包 JS 门控）。✅ 可换（附注：仅标）。
- Paradex：官方 Media Kit 条款禁止将素材用于自有产品；依决定 P1 只留纯文字品牌名（白底黑字），绝不用存档 SVG。🔤 纯文字 chip。
- Jupiter  discrepancy：官方 CSV 称 dark 版为深色字标浅色底用，但实测标准化 PNG 为**白色 “Jupiter” 字标（目视确认，白像素占比 53.4%）**，须按白字处理、仅深色底；已在上表与 JSON 中标注。
- 其余 baked 底旧文件：BingX（500×500 不透明白底方块）、Stake（256×256 不透明深色方块）、Roobet（500×500 不透明深蓝方块）三家的旧文件均已被重制轮新透明 PNG 替换（BingX 586×187、Stake 900×447、Roobet 471×473）；8 张旧 baked 文件至此全部退出渲染（5 家换新 PNG，3 家 Duelbits/Rollbit/Sportsbet.io 走 chip）。
- 未用错误图标顶替任何一家；未对任何光栅源强行放大冒充高清（低分辨率源均按原生尺寸放置，见 bbox 实测值）。

## 5. 给 B 组接线的提示

- 37 家 `ready` 可直接接线；其中白字 17 家、深底面 22 家必须只出现在深色底/深色卡上，浅色底禁用；黑字 ready 品牌（`surface: "light"`，含 Gate.io）深底走白瓷砖。
- 6 家 `text_chip`（OKX、Rollbit、Duelbits、Dexsport、Sportsbet.io、Paradex）不走图片，走纯文字 chip（`components/LogoTextChip.tsx`，颜色见 `lib/logo-manifest.ts`）；其中 Rollbit、Duelbits、Dexsport、Sportsbet.io 待浏览器下载到官方文件后翻为 ready；`quality_insufficient` 与 `restricted` 现为 0 家。机器可读清单见 `~/workspace/jb8-ai-logo-delivery/inventory-20261130.json`（A 组原始审计快照，未随重制轮更新；最新状态以 `lib/logo-manifest.ts` 为准）。
- 8 张旧 baked 底 PNG 已全部退出渲染（5 家换新透明 PNG，3 家走 chip）；新 PNG 全部真透明，无需 baked 特殊处理。

## 6. 未核实项

- 129 张展示卡仅核实存在性与尺寸（900×560），未逐张像素核查卡内 logo 在浅色卡上的可见度（白字 logo 在浅色卡上预计隐身，属展示卡本身问题，不影响 PNG 文件结论）。
- 本轮未核查线上站点的实际渲染效果与缓存状态（属 B 组/部署后验收范围）。

## 7. 修复轮 2（2026-11-30，staging c1a01295）——图标三项 + 字体基线 + 手机适配同批

本轮与字体/适配同一批改、一次重部署 staging、一次线上重验（用户 12:49 定：不分先后）。正式站未动（仍为 2cff7340，`/platforms/cloudbet.png` 与 `/platforms/1inch.png` 仍 404），生产 D1 0 写。本地验证：tsc 0、ESLint 0 错误、生产构建通过、测试 1074/1074。

### 7.1 Cloudbet 左切——根因在官方 SVG 文件本身，不在裁剪/渲染

- 交付的 `casino/cloudbet.svg`（viewBox 0 0 775 64）是站内 Next.js bundle 内联 SVG 组件提取的**多图层 sprite**：4 个 path，path 2–4 是同一 lockup 在不同缩放/偏移下的副本，纵向延伸到 y≈125–213；展平后副本顶部落入 0–64 的 viewBox 内，与 path 1 的左半叠加，糊成白团块并盖住 "C"，云朵图标随之丢失。Chromium 实渲原 SVG 与交付 PNG、交付卡片 JPG 三方一致，均为 ") [团块] LOUDBET"。
- 修复：仅用 path 1（云朵 4 弧线 + 完整 "CLOUDBET"）重渲染 PNG，900×74（尺寸不变），`public/platforms/cloudbet.png` sha256 由 `b31f6fab…` 变为 `f2c8a91c…`；`lib/logo-manifest.ts` 注释已记明 sprite 结构。**未伪造任何图形**——path 1 即官方文件内的完整 lockup。
- 线上核验：staging `/platforms/cloudbet.png` sha256 = `f2c8a91c…`；详情页实测 hero 771.2×63.4，目视完整 "))))CLOUDBET"。

### 7.2 1inch 裁切 + 引号残影——残影在官方文件里，是碎片不是字标

- 交付的 `dex/1inch.svg`（viewBox 0 0 84 24）右上角有两条互不相连的小竖条（x=75.35–78.48 与 80.87–84，y=0–6.78），下方无连接，渲染成 `"` 状残影；与 1inch.io 现网 `https://1inch.io/assets/images/logo.svg` 逐字节比对**完全一致**——碎片就在官方文件里（1inch.io 首页亦引用同一文件作 logo）。但它是 viewBox 顶缘被切断的碎片（顶部 y=0 处齐切）、与字标无任何连接，1inch 字标本身不含该元素；上下"被切"另因字形贴到 viewBox 顶底边（无留白）。
- 修复：去掉两条竖条后重渲染 PNG，按字标包围盒重裁为 **791×257**（原 900×257），`public/platforms/1inch.png` sha256 由 `aa49de18…` 变为 `007c8ece…`；`lib/logo-dims.ts` PNG_BBOX 与 `lib/logo-manifest.ts` 宽高同步改为 791×257，注释记明碎片来源与去除依据。
- 线上核验：staging `/platforms/1inch.png` sha256 = `007c8ece…`；DEX 卡片与详情页实测 img 为 791×257 自然尺寸，目视 "1inch" 完整、无残影、无裁切。
- 修复轮 3（2026-11-30）：贴边裁切未解决——包围盒外加透明留白（左右各 56px、上下各 32px），文件改为 **903×321**，sha256 变为 `586ab479…`（字形像素逐像素一致）；`lib/logo-dims.ts` 与 `lib/logo-manifest.ts` 同步改为 903×321；staging 线上核验 sha256 全等。

### 7.3 白瓷砖改细条——根因是瓷砖顶满卡宽，不是本地/线上不一致

- 线上实测（受控 DPR 本地复现一致）：亮瓷砖 img 为 `max-h-16 + max-w-full`，宽字标被宽度上限顶到卡宽（CEX 230×50.9、品牌页 358×63.4），在深色卡上成大白块。瓷砖即 img 自身 bg-white，不是外层容器。
- 修复：亮瓷砖收成 `max-h-12 + max-w-44`、在 Logo 区内居中；详情页主 Logo 由 max-h-20 降到 max-h-16。实测：CEX kraken 230×50.9 → **176×38**、upbit 230×45.6 → 176×34.1、bitget 228.5×64 → 175.4×48、mexc 230×39.7 → 176×29.6；DEX 1inch 230×61.1 → 163.7×48、uniswap 230×52.1 → 176×38.9；详情页 uniswap hero 352.8×80 → 287×64、1inch hero 304.1×80 → 221×64。深色 Logo 保持 max-h-16 max-w-full（同样居中）。
- 修复轮 3（2026-11-30）：轮 2 的收窄线上仍读作大白块——根因是瓷砖 = img 自身 bg-white 且字形贴边、零留白；改由带留白的外层容器承载（span bg-white + px-3 py-1.5），img 在里面小一圈（max-h-8 + max-w-40），实测 Kraken 瓷砖 159×44、Upbit 174×44、Bitget 130×44、KuCoin 161×44，截图目视读作细条/芯片。

### 7.4 字体基线对齐——根因是 Logo 区高度随长宽比浮动

- 实测基线散开：跑马灯名字 top 在 390px 与 1280px 下均散开 **48px**（Cloudbet 宽字标图高仅 9px、方形标 48px，名字被顶到不同高度）；分类卡片行内 h2 top 散开达 26px（Casino 行），Link 高度 34.9–80px 不等。
- 修复：跑马灯 Logo 区包一层定高 `h-12` 容器（img 垂直居中）；分类卡片与品牌页 Logo 区统一定高 `h-20`（64px 图高 + py-2）+ 居中。实测：跑马灯名字 top 散开 **48px → 0.0px**（390px 与 1280px 均全行同一值）；分类卡片每行 h2 top 散开 **0.0px**（CEX/DEX/Casino 三页），Link 高度全部 80。描述行因 h2 定高（min-h-11）同步对齐；截断/省略号不影响行高。

### 7.5 手机 390px 适配

- 横向溢出：16 个页面/宽度组合实测 `scrollWidth <= innerWidth`，0 溢出（修复前后均无）。
- 跑马灯边缘切断：移动端此前无遮罩（rtl.css 只给桌面加 32px 淡出），手指滑动后卡片在边缘被拦腰切断（用户实拍左缘 "etpanda"、右缘 "Dexs..."）。修复：移动端同样加 24px 边缘淡出遮罩（`@media (max-width: 767px)`，两端对称、LTR/RTL 通用）；名字居中在卡片内、距卡边 30px 以上，不受遮罩影响，滑到头时首卡名字完整。实测 390px 下 mask-image 已生效，截图边缘卡片呈淡出。
- 行情卡 ETH "Ether..."：此前名字挤在第一行（代号 + 名字 + 涨跌幅），390px 两列卡片内容宽约 141px 容不下。修复：第一行只留代号 + 涨跌幅，名字独占第二行整行显示。实测 390px：ETH "Ethereum" `scrollWidth == clientWidth`（139px），**0 截断**；同行名字/价格 y 全部对齐。
- "mixed" 来源标签（只确认、未改）：`lib/market.ts` 在多家行情源混合聚合时 source 即为 `"mixed"`，前台原样输出（中文界面显示 "来源: mixed"）。技术上准确，但属于未翻译的内部术语；是否改成本地化文案待用户定夺，本轮未动。

### 7.6 待云端浏览器补拍（本轮未用真机，本地 390px/1280px 已验）

- 首页（跑马灯基线 + 边缘淡出 + 行情卡片）、CEX、DEX、Casino、品牌页、Uniswap/Cloudbet/1inch 详情页——390px 与桌面各一版，重点对照用户 12:32 手机实拍（Cloudbet 名字高度、Cloudbet 左切、边缘 "etpanda"/"Dexs..."、ETH "Ether..."）。


## 8. 重制轮记录（2026-11-30，下午，协调人 f04d811e）

- 范围：12 家质量不足（Binance、OKX、Bybit、Gate.io、BingX、BC.GAME、Stake、Roobet、Rollbit、Duelbits、Dexsport、Sportsbet.io）+ Paradex（受限，纯文字处理）。只改树、只做 staging，正式站不动，不改 D1、不动生产库。
- 取图出口：通用子代理无 live 浏览器，取图只用 curl / browser.search / browser.open；写 `~/workspace/jb8-ai-logo-delivery/remake-round1/`（a/、b/、c/ 子目录 + `rendered/`），不写项目树、不碰 D1、不部署。
- 决定（用户 2026-11-30 15:50 授权"自己定"）：OKX 钱包版矢量不用（冒充交易所版）；Paradex 只留纯文字品牌名，绝不用存档 SVG（Media Kit 禁止用在自有产品），不发邮件要许可；纯文字 chip 兜底接受（品牌色底 + 系统字体，不装成官方标，不临摹、不 AI 生成）；Dexsport / Sportsbet.io 重取不到立刻走兜底，不放大 favicon；站内 SVG 提取算官方源（与 Cloudbet、Thrill、BetFury、imToken 同口径）。
- 来源优先级：(a) 官方（Brand Kit / 官网站内 SVG / 官方 GitHub / 官方 Press 页 / 官方通稿配图）；(b) 用户新授权的九家博彩评测平台（Smart Betting、Casino Guru、AskGamblers、Casino.org、Casinos Analyzer、SlotsSpot、Gambling.com、Bojoko、SlotCatalog），取回后须核对是现行正确版本；(c) 拿不到走 JB8 纯文字 chip。第三方 logo 聚合站（Brandfetch / seeklogo / logohub / CDNLogo 等）只作外观对照，不作正式来源。

### 8.1 结果表（清单状态：ready 40 / text_chip 3 / quality_insufficient 0 / restricted 0；2026-11-30 浏览器下载整合后，见 §8.5）

| 品牌 | 状态 | 来源 | 交付文件 / 尺寸 |
|---|---|---|---|
| Binance | ready | Binance 自家静态 CDN `public.bnbstatic.com/unpkg/common-widget/header@1.6.63.min.js` 内嵌官方头图备用 asset（base64，alt="Binance"）；binance.com 遭 CloudFront WAF，首页经 Wayback 2026-11-28 快照定位；另附菱形标 SVG（路径与快照 sprite `id="logo"` 逐字节一致，固定品牌金 #F0B90B） | `public/platforms/binance.png` 358×72（alpha bbox 裁剪），亮度 167.9，深底；**浅色版（深字 lockup）官方根本不提供该文件**（本站浅色头图是菱形 SVG + HTML 文字） |
| Bybit | ready | 官方 Press 页 `https://www.bybit.com/en/press/overview` 站内内联 SVG，深/浅双版本矢量（viewBox 363×146 / 362×146，各 5 条路径，黑/白字 + 橙色 #FF9C2E 的 I 竖条），XML 解析通过，路径与页面逐字节一致 | `public/platforms/bybit.png` 915×327（原渲染 899×311，左下角抗锯齿致角 alpha 33，加 8px 透明留白后四角 alpha 全 0），亮度 240.2，深底 |
| BingX | ready | 官方站内 SVG 深/浅双版本：深字 `bingx-wordmark-dark.svg`（76×24，取自首页页脚内联 data-URI SVG，逐字原样）；白字 `bingx-wordmark-light.svg`（116×54，取自站点头栏样式表 `.nav-logo-link` mask，逐字原样）。本站头栏 logo 本来就是纯字标，无"标志+字标"合体文件；`cs-logo.svg` 是客服吉祥物、32×32 白色 data-URI 是礼物盒图标，已排除 | `public/platforms/bingx.png` 586×187（viewBox padding 经 bbox 裁剪去掉），亮度 245.6，深底 |
| Gate.io | ready | 浅色版官方头图 lockup（208×48，webp + 像素完全一致的无损 PNG 转码），来源 `gimg2.gateimg.com/logo/1747103171632394180-open_sesame_light.webp`（gate.com 首页 JSON-LD 的官方 "Gate logo"，Gate 自有 CDN 实抓；gate.com live 遭 403，页面经 Wayback 2026-11-25 快照恢复） | `public/platforms/gate-io.png` 207×48（按 alpha bbox 裁剪），亮度 24.4，浅底；208×48 是头图 CSS 框（104×24）的 2 倍 retina 图，230px 卡槽约放大 1.1 倍。**白字版未找到**（同名 `_dark.webp` 404；Media Kit 为 Google Drive 需申请访问），深底卡片走白瓷砖 |
| BC.GAME | ready | 官方站内 PNG，取自当日 bc.game JS bundle（`bc.game/assets/logo-*.png`）：绿标+白字、绿标+黑字、全白单色、全黑单色、146×146 绿标 | `public/platforms/bc-game.png` 304×80（原文件 288×64，左上角绿标触边致角 alpha 207，加 8px 透明留白后四角 alpha 全 0），亮度 211.7，深底。2025 新版已核对（b+c 合一标 + 主绿 #31EE93，与 2025-05-14 PR 通稿图同标同色） |
| Stake | ready | Wikimedia Commons `Stake logo.svg` 原样（fill=currentColor），深/浅双版本只换 fill；stake.com 本站无法取（首页、/blog/、stake.us 均 Cloudflare 403）；favicon 只有白 S 标且深底 baked，已否决。Commons 元数据：描述 "This is a logo for gambling website Stake.com"，Credit 链接 stake.com，作者 Stake，2022-04-29 上传——目前能取得的最接近官方的字标忠实副本 | `public/platforms/stake.png` 900×447，亮度 248.1，深底；白字手写体字标，渲染目视确认为官方字标。**来源为 Commons，非官方直取**，父级可决定是否换 chip |
| Roobet | ready（mark-only） | 官方站内 SVG：`roobet-mark.svg`（40×40 金色袋鼠头 + 虚线筹码圈，#eeaf0e，取自官网 JS bundle，站内标注 `alt="Roobet Logo"`）；另附首页加载画面内联袋鼠头剪影。字标缺口：197 个 JS chunk + CSS + /images/ 全查过——官网头栏 lockup 是标志 + Excon 字体 HTML 文字，不是文件；九家评测站无可用文件 | `public/platforms/roobet.png` 471×473，亮度 170.3，金色深浅底均可用。字标缺口在 manifest 注明；卡片本身在 logo 下方显示品牌名，故可读。先例：Coinbase / dYdX / Lighter / FortuneJack 均为仅标 |
| OKX | text_chip | 高清交易所版 lockup 在官方与授权渠道均不存在（okx.com CDN 221/、226/、225/、253/291/258 全查过；/about、/learn、/press 404；Wikimedia 只有黑色方形标；earnokx.com 所谓 press kit 重定向到 rynguard.com 伪装链接，不可信；九家评测站均无）。**钱包版 SVG 一次未碰** | 白底 `#FFFFFF` + 黑字 `#000000` chip（OKX 品牌为黑白，白 chip 是深底上的可读反转）。交付文件夹里只放了官方头图 `okx-exchange-lockup-official-160x48.png`（164×72，内容 160×48）作核对基准，manifest 明确标注 `is_remake_improvement: false`——sha256 与旧包文件**完全一致**（`272ae70c…e2dfefc565`），不是重制成果，勿当新交付用 |
| Rollbit | text_chip | 只有 113px 官方小图：官方博客 `blog.rollbit.com`（Ghost 站）的 `Logo-1.png`（113×32，透明底、四角 alpha 全 0，白字 + 黄色 O 标，与用户提供的首页截图一致）。不合格：原生仅 113×32，卡片需渲染宽 ≥180px，放大 1.6× 必虚。`rollbit.com` / `www` / favicon 均 HTTP **451**（第三次确认）；help 站、英国白标站均 Cloudflare 403；Southampton FC 合作新闻页的 2000×1076 JPG 四角红色 baked 背景，不可用。**2026-11-30 云端浏览器下载失败**（见 §8.5）：rollbit.com 卡 Cloudflare Turnstile，5 次验证点击全部重置，未取到文件，不再从云端出口重试 | 黄底 `#FFFC39` + 黑字 `#000000` chip（黄色采自实测的官方博客 logo O 标核心色，样本均值 (255,245,92)，最常见饱和黄像素 (255,252,57)=#FFFC39） |
| Duelbits | ready | AskGamblers 现行版 PNG（绿交叉骰子 + 白字 Duelbits），云端浏览器 2026-11-30 下载（400×400，文件 46,568 B，深色底 #1D2C31 baked）；双色 color-to-alpha 去底（白字 + 品牌绿 #33C16C / 高光 #35D072 双色 unmix，残差均值 0.13，0 像素残差 >15），锁形包围盒 318×71 + 8px 留白；品牌绿 #33C16C 与 `lib/data/brands.ts` 既有核实值逐字一致 | `public/platforms/duelbits.png` 334×87（四角 alpha 全 0），亮度 233.8，深底；原生分辨率，未放大 |
| Dexsport | ready | 官网站内体育分区字标 SVG（dexsport.io 体育分区内联 `logo.svg`，viewBox 120×15，白字 DEXSPORT + D 闪电标，8 条路径，云端浏览器 2026-11-30 下载，4,252 B）；官网站内 `https://dexsport.io/assets/logo.svg`（viewBox 161×52）渲染出来读作 **"DEXCASINO"，不是 "DEXSPORT"**——这是赌场分区锁形，不得冒充主锁形上卡，已排除 | `public/platforms/dexsport.png` 976×129（cairosvg 渲染 960×120，alpha bbox 960×113 + 8px 留白，四角 alpha 全 0），亮度 255.0，深底 |
| Sportsbet.io | ready | AskGamblers 2022 更新版 PNG（白环 + 绿点 + 白字 Sportsbet.io），云端浏览器 2026-11-30 下载（400×400，文件 42,478 B，深色底 #1A212A baked）；双色 color-to-alpha 去底（白字 + 品牌绿 #0AD664 / 高光 #09EF6C 双色 unmix，残差均值 0.06，仅 2 像素残差 >15，均在绿点高光区），锁形包围盒 344×60 + 8px 留白。品牌归属已核对：AG 评测页明确为 sportsbet.io（成立 2016，Curaçao/Anjouan 牌照，Yolo Group 系），**不是**澳大利亚 Sportsbet（sportsbet.com.au，Flutter 旗下） | `public/platforms/sportsbet.png` 360×76（四角 alpha 全 0），亮度 249.2，深底；原生分辨率，未放大 |
| Paradex | text_chip | 受限：Media Kit 明文禁止用在自有产品，只留纯文字品牌名（方案 P1），绝不用存档 SVG（存档 SVG 为单色黑标，仅 fill #000000） | 白底黑字 chip（可读反转） |

- 集成：新建 `components/LogoTextChip.tsx`（`LogoTextChip({ slug, name, size })`，xs/sm/md/lg 四档，字号按品牌名长度自适应：≥12 字降一档，≤4 字升一档）；6 处渲染点接 chip 分支（`components/LogoTrack.tsx` 跑马灯 sm；`app/[locale]/apps/PlatformCard.tsx` 分类卡 md；`app/[locale]/platform/[slug]/page.tsx` 详情页主 Logo lg + 详情页奖励卡 xs；`app/[locale]/brand/page.tsx` 品牌页 md；`app/[locale]/(home)/page.tsx` 首页奖励卡 xs；`app/admin/platforms/page.tsx` 后台预览）；`lib/logo-manifest.ts` 新增状态 `"text_chip"` + 可选字段 `chipBg`/`chipFg` + helpers `logoNeedsTextChip` / `getLogoTextChip`，`logoManifestCounts()` 返回 4 键对象；`lib/logo-dims.ts` PNG_BBOX 同步 7 家新尺寸（浏览器下载整合后 +3 家，见 §8.5）；`tests/logo-manifest-staging.test.ts` 同步（计数 40/3/0/0 等）。
- 8 张旧 baked 文件全部退出渲染（7 家换新透明 PNG：bingx、bybit、gate-io、roobet、stake、duelbits、sportsbet；1 家走 chip：rollbit）。白字 ready 品牌现为 20 家，surface dark 25 家、surface light 15 家（40 = 25 + 15）。

### 8.2 本轮更正（任务前提有误处，以实测为准）

- **BC.GAME**：旧包里的 288×64 文件与当日官网头栏文件像素完全相同——sha256 均为 `85a7b717db725cd8…`——**它本来就是 2025 新版，不是旧版**。任务前提"当前 288×64 是旧版"不成立；真正的局限只是原生分辨率 288×64（官网不提供更大栅格图、无 SVG）。
- **Stake**：**全网未找到绿色手写体字标**——字标只以白色（头栏、App 图标徽章）和黑色出现，绿色只在 App 图标外环/点缀出现。没有凭空做绿色版，方案 §1.2 所称"绿色字标"有误。
- **Sportsbet.io**：方案所称"橙色圆形 S 标"未见于 2024–2026 年来源，疑为旧版描述；现行锁形为黑环 + 绿点标 + "Sportsbet.io" 字标，下载后须以现行顶栏为准复核。
- **Dexsport**：官网站内 logo.svg 是 DEXCASINO 分区锁形（见 §8.1），不是 DEXSPORT 主锁形。
- **OKX**：交付文件夹里的 160×48 官方头图与旧包 sha256 完全一致（`272ae70c…e2dfefc565`），不是重制成果，仅作核对基准。
- **Gate.io**：浅色版 208×48 是头图 CSS 框（104×24）的 2 倍 retina 图，230px 卡槽约放大 1.1 倍；白字版未找到，深底走白瓷砖。

### 8.3 待云端浏览器下载（4 项，通用子代理无 live 浏览器，做不了）——2026-11-30 晚已回 3 项，见 §8.5

1. **Rollbit**：打开 `https://rollbit.com` 取站内 SVG（白字版 + 深色字版）；前期"已知官方 SVG 地址"在交付记录里查无此 URL，不可凭记忆拼。——**失败**：rollbit.com 卡 Cloudflare Turnstile，5 次验证点击全部重置，未取到文件；仍走黄 chip，不再从云端出口重试，不用旧截图裁切冒充。
2. **Duelbits**：直接打开 `https://www.askgamblers.com/uploads/original/casinoreview_logo/0d/b3/57/2d8b40b709827f73579d8928feced6a7ba/duelbits-casino-logo.png` 下载，下载后核验四角 alpha、原生尺寸、现行绿标+白字锁形一致；另需深色字版。——**已取回并翻为 ready**（§8.5）。
3. **Sportsbet.io**：直接打开 `https://www.askgamblers.com/uploads/original/casinoreview_logo/b3/79/db/bde7a33239ac501bc928199d78873feffb/sportsbet-io-casino-logo-update-2022.png` 下载，下载后核验四角 alpha、原生尺寸、锁形为现行环+绿点版且字标为 Sportsbet.io；另需白字深底版。——**已取回并翻为 ready**（§8.5）。
4. **Dexsport**：打开 dexsport.io 体育分区，从页面源码提取 DEXSPORT 字标内联 SVG（白字 D 闪电标 + DEXSPORT）；若仍无，继续走 chip。——**已取回并翻为 ready**（§8.5）。
- 下载到文件后翻为 ready（改 manifest + dims + 换 PNG + 补测试 + 重验截图），再排期推 staging。各家 manifest 的 `fetch_for_parent` 字段已有浏览器下载指引与下载后核验清单。

### 8.4 本地验收实测（2026-11-30 下午，生产构建，`http://localhost:3100`，`/api/health` 200，`{"ok":true,"chains":21,"platforms":43,"locales":10}`——本地库 43 家，无 BK8）

- **tsc 0 错误；ESLint 0 错误（改的 10 个文件）；生产构建通过（`npm run build` exit 0）；logo 单测 12/12 通过**（`tests/logo-manifest-staging.test.ts`）。
- **全套 vitest：1233 测试中 1229 通过、4 失败（95 个文件，4 个文件失败、91 通过）**。4 个失败均不在 Logo lane，归属并行聊天剩余工作 lane：(a) `tests/admin-e-audit.test.ts` 弹窗按语言分行（`ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint`，`tests/fake-d1.ts:13`）；(b) `tests/i18n-c-community.test.ts` D-06 弹窗按语言取（同一 ON CONFLICT 错误）；(c) `tests/i18n-e-categories.test.ts` `getPublishedRewardSummaries`（期望英文标题 'A Reward'，实得中文 'A 奖励'，语言回退问题）；(d) `tests/jb8.test.ts` 语言路由（`proxy.ts` 存在，旧测试期望其不存在——该文件由并行聊天 AD-7 新建，2026-11-30 08:17 UTC，untracked）。**注意：全套基线此前为 1223 测试，现为 1233（+10，含本轮新增的 1 个 chip 测试，其余 9 个为并行 lane 新增）。4 个失败须由并行 lane 修好或由主协调人定夺后，方可推 staging（部署门禁要求全套绿）。**
- **截图验收：46 张，全部目视通过**，证据在 `~/workspace/data-files/logo-remake-round1/`（`shots.json` 46 条记录）：
  - 首页 390/1280：跑马灯名字同一基线，边缘淡出正常；390px 下 Binance 金字 lockup 与 OKX 白 chip 完整，无横向溢出（`scrollWidth == innerWidth`）。
  - 分类卡 13 家（1280）+ OKX / Gate.io / Sportsbet.io / Rollbit（390）：Binance 金字、Bybit 白字+橙 I、 BingX 白字、BC.GAME 绿标+白字、Stake 白字手写体、Roobet 金袋鼠标全部完整清晰；OKX 白 chip、Rollbit 黄 chip、Duelbits / Dexsport / Sportsbet.io / Paradex 白 chip 全部居中、无截断（Sportsbet.io 13 字长名单行完整）；Gate.io 白瓷砖为窄条。**初拍 3 张 DEX 卡（stake/roobet/dexsport）失败是脚本分类错误——三家属 Casino，不在 DEX 页（DEX 页实测 13 家：1inch、Pancake、GMX、Uniswap、Hyperliquid、TokenPocket、imToken、MetaMask、Aster、dYdX、Jupiter、Lighter、Paradex；Casino 页 15 家），补拍已通过。**
  - 品牌页 13 家（1280）：chip 与 PNG 均正常。
  - 详情页 8 家（1280）+ OKX / Sportsbet.io（390）：主 Logo 完整；OKX 详情页大白 chip（lg）无溢出。
  - xs chip（奖励卡小字标）：本地无实拍路径——本地 D1 里 chip 品牌均无已发布奖励（详情页"奖励信息"显示"暂无奖励信息"），首页亦无精选奖励区渲染；改用真实页面注入探针实测（与 `LogoTextChip.tsx` 的 xs class 逐字一致，真实 Tailwind + 系统字体）：OKX 41.7×20、Rollbit 54.7×20、Duelbits 65.2×20、Dexsport 69.8×20、Sportsbet.io 83.1×20（11px 降档已生效）、Paradex 83.1×20，高均为 20px，0 截断。证据 `xs-chip-probe.png`。
  - 后台预览未验：需管理员登录，无凭证，待 staging 实拍时由有权限者核对。
- **未部署**：集成完成只改树，staging 仍为联合重推版 **25f024e5**（2026-11-30 16:03 落地），正式站仍为 **2cff7340**，生产 D1 0 写。部署等主协调人排期（另需确认部署线空闲并核对并行聊天的文件清单，确认无冲突再推）。验收铁律：本地通过不算过，以线上 staging 实拍为准。
- 本地验证服务器仍在 `http://localhost:3100` 运行（生产构建，pid 48277）；临时截图脚本已从 `scripts/` 清理（证据与复现命令见本节）。

### 8.5 浏览器下载整合（2026-11-30 晚，云端浏览器下载回 3 项 + Rollbit 失败）

- 下载来源：`~/workspace/browser_downloads/sess-3686907000/`（云端浏览器任务，16:39–16:45 核实落盘）：
  - Duelbits：AskGamblers 现行版 PNG 400×400，46,568 B，深色底 #1D2C31（四角不透明）。
  - Sportsbet.io：AskGamblers 2022 更新版 PNG 400×400，42,478 B，深色底 #1A212A。
  - Dexsport：dexsport.io 体育分区内联 `logo.svg`，viewBox 120×15，4,252 B，8 条白字路径（D 闪电标 + DEXSPORT），透明底。
  - Rollbit：未取到——rollbit.com 卡 Cloudflare Turnstile，5 次验证点击全部重置；不再从云端出口重试，不用旧截图裁切冒充。
- 去底方法（Duelbits / Sportsbet.io）：双色 color-to-alpha unmix——每像素按 `bg + a·(fg − bg)` 建模，fg 候选为纯白字标 + 品牌绿（Duelbits #33C16C / 高光 #35D072；Sportsbet #0AD664 / 高光 #09EF6C），取残差最小者；alpha < 0.04 杀为透明。实测：Duelbits 残差均值 0.13、0 像素 >15；Sportsbet 残差均值 0.06、仅 2 像素 >15（绿点高光区）。锁形包围盒 Duelbits 318×71、Sportsbet 344×60（400×400 画布内实测，阈值 12/30/60 三档一致）；+8px 透明留白（bc-game / bybit 同例），四角 alpha 全 0。原生分辨率，未放大（与 mexc / gate-io / bc-game 同口径）。
- Dexsport：cairosvg 渲染 960×120（8×；CLI `-W` 未生效，改 Python API `output_width=960`），alpha bbox 960×113 + 8px 留白为 976×129，四角 alpha 全 0，纯白字（亮度 255.0）。
- 文件级目视（`verify-{slug}.png`）：深底/白底原生 + 96px 跑马灯 / 230px 分类卡 / 320px 详情 + 3× 居中放大——三家字标完整可辨认，白底放大无灰色光晕、无锯齿（白字在白底上不可见是预期；绿标/绿点边缘无深色边）。
- 接线：manifest 三家 text_chip → ready（duelbits 334×87 亮度 233.8；sportsbet 360×76 亮度 249.2；dexsport 976×129 亮度 255.0；均为 white / surface dark）；dims PNG_BBOX 同步；单测计数 40/3/0/0；清单状态 ready 40 / text_chip 3（仅剩 OKX、Rollbit、Paradex）；8 张旧 baked 文件现为 7 家换新透明 PNG + 仅 Rollbit 走 chip。
- 本地验收实测（生产构建，`http://localhost:3100`，`/api/health` 200）：**tsc 0；ESLint 0（改的 3 个文件）；生产构建通过（exit 0）；logo 单测 12/12；全套 vitest 1237/1237 通过（95 文件全绿——此前并行 lane 的 4 个失败文件现已通过；部署门禁的测试条件已满足，但推 staging 仍须主协调人确认部署线空闲并核对并行聊天文件清单）**。
- 截图验收：15 张主拍（`shots.json`）+ 15 张补拍（`shots-extra.json`：跑马灯单卡 6 + 品牌页单家视图 6 + 文件级验证图 3），全部 HTTP 200、0 横向溢出：跑马灯三家 1280/390 均走新 PNG（卡片 144×110，图 110px 宽，字标完整；390 下 sportsbet/dexsport 首次量测 natural 0x0 是 lazy-load 时序问题——8 秒显式等待后加载成功并已补拍，非缺陷）；分类卡三家 1280 元素特写 + 1280/390 视口（长宽比与文件一致，0 变形）；品牌页 1280/390（Rollbit 仍黄 chip，Paradex 仍白 chip）；详情页三家 ×1280/390（主 Logo 完整，0 溢出）。证据在 `~/workspace/data-files/logo-remake-round1/`。注意：本轮 `shots.mjs` 覆盖了重制轮的 `shots.json`（46 条记录），已按 §8.4 重建为 `shots-remake-round1.json`（44 个存世文件 + 2 个被同名新拍覆盖：detail-sportsbet-390 确认，另一张为三家 detail-1280 之一，无法从存世文件辨认；新拍显示 PNG 而非旧 chip，是正确当前状态）。
- **未部署**：只改树，staging 仍为 **25f024e5**，正式站仍为 **2cff7340**，生产 D1 0 写。本地验证服务器仍在 `http://localhost:3100` 运行（生产构建，setsid 启动）；临时截图脚本已从 `scripts/` 清理。
