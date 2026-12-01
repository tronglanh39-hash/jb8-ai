# JB8.ai 12 张质量不足 Logo 重制方案（Plan only）

- 日期：2026-11-30
- 性质：**只出方案，不动图、不改代码、不部署、不动 D1、不碰修复轮 2 正在处理的文件**
- 依据：`docs/LOGO_REPLACEMENT_INVENTORY_20261130.md`（A 组像素审计）+ `~/workspace/jb8-ai-logo-delivery/inventory-20261130.json`（机器清单）+ `lib/logo-manifest.ts`（站内清单）+ 交付包 `pkg/原始素材/` 与 `pkg/标准化Logo/` 实测；官方渠道现状为 2026-11-30 当日公开检索核实
- 现状前提：**这 12 家目前线上仍是旧 JB8 SVG**（`public/platforms/<slug>.svg` 仍在，staging `public/platforms/` 只有 29 张新 PNG，没有这 12 家的 PNG）。它们不在修复轮 2 的处理范围内，互不干扰。

## 0. 名单核对：12 家与审计口径是否对得上

**结论：对得上，无差异。** 三处来源逐家比对一致：

| 来源 | quality_insufficient 数量 | 名单 |
|---|---|---|
| A 组审计报告 §3 总表 | 12 | bc-game、dexsport、duelbits、rollbit、roobet、sportsbet、stake、binance、bingx、bybit、gate-io、okx |
| `inventory-20261130.json` | 12（`counts.quality_insufficient=12`） | 同左 |
| `lib/logo-manifest.ts` | 12 条 `status: "quality_insufficient"` | 同左 |

29 ready / 2 restricted（Paradex、PancakeSwap）同样三处一致。**但“质量不足”的成因不是单一的“分辨率低”，而是三类**，重制路径因此不同：

| 成因 | 家数 | 名单 |
|---|---|---|
| A. 光栅源原生太小（未放大冒充高清，属实） | 5 | Dexsport（48×48 favicon）、Sportsbet.io（48×48 favicon）、OKX（160×48）、BC.GAME（288×64）、Binance（200×200，仅标无字标） |
| B. 截图来源 + 深色底 baked 进文件（非透明底） | 3 | Gate.io（305×75 截图）、Duelbits（470×85 截图）、Rollbit（415×102 用户截图） |
| C. 有一定像素但背景 baked / 无字标 | 4 | BingX（512×512 白底方块，无字标）、Roobet（512×512 深蓝方块，无字标）、Stake（256×256 深色方块，无字标）、Bybit（源文件 1600×900 并不小，问题是白底 baked + 带标语 "The New Financial Platform."） |

> 注意：Bybit 不要再按“分辨率不足”去重取——它的源文件已有 1600×900，缺的是**无标语、透明底、深/浅双版本**的官方 workmark。

## 1. 12 家对照表

### 1.1 现状与“若原样上卡”的渲染尺寸（换算，非实测截图）

换算几何取自修复轮 1 已实测的站内几何：卡片槽宽 230px，跑马灯 `max-h-12`（48px），详情/卡片 `max-h-16`（64px），`max-h-*` 按比例缩放。12 家尚未裁剪、尚未上 staging，因此分两列：

- **原样上卡**：把现有 1024×640 画布 PNG 直接放进 230px 槽，包围盒按 230/1024 ≈ 0.225 缩放（再受 max-h 封顶）——这就是“现在这张图能看成什么样”。
- **裁剪后上卡**：若先按修复轮 1 的做法裁掉透明边再上卡，包围盒按 230/包围盒宽缩放（同样受 max-h 封顶）——说明“裁剪能救多少”，以及 Dexsport / Sportsbet 这类裁剪后会被迫放大 4–5 倍、上卡必糊。

| # | 品牌 / slug / 分类 | 当前文件与来源 | 原生尺寸 | 包围盒（占画布） | 底 / 色 | 原样上卡渲染（230px 槽） | 裁剪后上卡渲染（230px 槽，max-h-16=64px 封顶） |
|---|---|---|---|---|---|---|---|
| 1 | Binance / `binance` / CEX | `pkg/原始素材/cex/binance.png`，官方下载 `https://bin.bnbstatic.com/static/images/bnb-for/brand.png` | 200×200 | 200×200（6.1%） | 透明 / 金色标 | 约 45×45px | 64×64px（方形标，上限即此） |
| 2 | OKX / `okx` / CEX | `pkg/原始素材/cex/okx.png`，官方下载 `https://www.okx.com/cdn/assets/imgs/221/187957948BD02D97.png` | 164×72（实测） | 160×48（1.17%） | 透明 / 纯白字标 | 约 36×11px | 213×64px（宽够、高被封顶，字标仍偏小） |
| 3 | Bybit / `bybit` / CEX | `pkg/原始素材/cex/bybit.png`，官方下载 `https://www.bybit.com/common-static/fht-static/cms/7ef736d3-a12d-4e27-9bc6-42b0b0b47d8a.png` | 1600×900 | 889×500（67.8%） | **白底 baked** / 黑字+橙 I+标语 | 约 200×112px → 高封顶 114×64px | 同左（问题不在尺寸，在白底+标语） |
| 4 | Gate.io / `gate-io` / CEX | `pkg/原始素材/cex/gate-io.png`，首页截图裁切 `https://www.gate.io/`（跳转 gate.com/zh） | 305×75 | 305×75（3.49%） | **深底 baked** / 深色 | 约 69×17px | 230×57px（清晰度上限 = 305px 源，2× 屏下发虚） |
| 5 | BingX / `bingx` / CEX | `pkg/原始素材/cex/bingx.png`，官方下载 `https://static-app.bb-os.com/social_feed_pictures/20260203/da74d3b2504c48a94a91e299fad8c8c081aee1c7f6b1549f336a7f93bcafab23.png` | 512×512 | 500×500（38.15%） | **白底 baked** / 蓝 X 标，无字标 | 约 112×112px → 高封顶 64×64px | 同左（问题在白底方块+无字标，不在尺寸） |
| 6 | BC.GAME / `bc-game` / Casino | `pkg/原始素材/casino/bc-game.png`，官方下载 `https://bc.game/assets/logo-CBzjipjR.png` | 288×64 | 288×64（2.81%） | 透明 / 白字 | 约 65×14px | 230×51px（勉强可用，但须注意：见 §1.2 第 6 条，品牌已换新 logo） |
| 7 | Stake / `stake` / Casino | `pkg/原始素材/casino/stake.png`，官方下载 `https://stake.com/favicon.ico` | 256×256 | 256×256（10.0%） | **深底 baked** / 白 S 标，无字标 | 约 58×58px | 64×64px（方形标，上限即此；且无字标） |
| 8 | Roobet / `roobet` / Casino | `pkg/原始素材/casino/roobet.png`，官方下载 `https://roobet.com/images/android-chrome-512x512.png` | 512×512 | 500×500（38.15%） | **深底 baked** / 金袋鼠头，无字标 | 约 112×112px → 高封顶 64×64px | 同左（问题在深蓝方块+无字标，不在尺寸） |
| 9 | Rollbit / `rollbit` / Casino | `pkg/原始素材/casino/rollbit.png`，用户提供的 rollbit.com 首页截图裁切 | 415×102 | 415×102（6.46%） | **深底 baked** / 白字+黄 O | 约 93×23px | 230×57px（清晰度上限 = 415px 源） |
| 10 | Duelbits / `duelbits` / Casino | `pkg/原始素材/casino/duelbits.png`，首页截图裁切 `https://duelbits.com/zh-Hans` | 470×85 | 470×85（6.1%） | **深底 baked** / 深色 | 约 106×19px | 230×42px（清晰度上限 = 470px 源） |
| 11 | Dexsport / `dexsport` / Casino | `pkg/原始素材/casino/dexsport.png`，官方下载 `https://dexsport.io/favicon.ico` | 48×48 | 44×46（0.31%） | 透明 / 彩色 | 约 10×10px（近乎不可见） | 61×64px，但系 44px 源放大 5.2×，**必糊，不可接受** |
| 12 | Sportsbet.io / `sportsbet` / Casino | `pkg/原始素材/casino/sportsbet.png`，官方下载 `https://sportsbet.io/favicon.ico` | 48×48 | 48×48（0.35%） | **深底 baked** / 深色方块 | 约 11×11px（近乎不可见） | 64×64px，但系 48px 源放大 4.8×，**必糊，不可接受** |

### 1.2 逐家重制路径（二选一，理由写明）

通用规则：**(a) 官方渠道重取优先**——Brand Kit / 官网站内 SVG / 官方 GitHub / 官方 PR 通稿配图；**(b) 官方取不到时用 JB8.ai 二次设计兜底**：统一呈现（品牌色底 chip + 系统字体纯文字品牌名），**不重绘、不临摹品牌标志，不用 AI 生成假标志**；截图重裁只作过渡，并注明清晰度上限。第三方聚合站（Brandfetch / seeklogo / logohub / CDNLogo 等）的文件**一律不作为正式来源**，只可作“该长什么样”的对照参考。

| # | 品牌 | 路径 | 官方链接 / 取法 | 理由与备注 |
|---|---|---|---|---|
| 1 | Binance | **(a) 官方重取** | 官网 `https://binance.com` 站点头栏内联 SVG：用云端浏览器打开首页，从页面源码 / `_next` bundle 中提取 logo SVG（与本轮 Cloudbet、Thrill、BetFury、imToken 已验证过的取法相同）。BNB Chain 品牌页可作备选对照。无公开 Brand Kit 下载页（2026-11-30 检索未找到），不要用第三方聚合站的 SVG 充数。 | 金色菱形标几何极简，站内 SVG 提取成功率高；取回后要**带字标的 lockup**（当前只有标、无字标），深/浅双版本。 |
| 2 | OKX | **(a) 官方重取，目标：交易所版高清 PNG 或 SVG；(b) 兜底待定** | ① OKX 官网 CDN 同一目录下找更大尺寸的 logo PNG（当前取到的只是 160×48 的小变体，`okx.com/cdn/assets/imgs/221/` 目录内有多个尺寸）；② 钱包版矢量 lockup 已知地址 `https://web3.okx.com/cdn/assets/imgs/258/4C0F53E9427468A2.svg`（黑白 checker + "Wallet" 字样，见 react-web3-icons 考证），**仅钱包版，不可冒充交易所版**；③ OKX 官方 Press / 品牌页申请。A 组已证实：官方无交易所矢量。 | 交易所版矢量官方未公开，这是 12 家里官方渠道最弱的一家；若只拿到钱包版，需用户定夺能否用（见 §5）。 |
| 3 | Bybit | **(a) 官方重取** | 官方 Press 页 `https://www.bybit.com/en/press/overview`——页面明确提供 "Logo：Download the official Bybit workmark for use on light and dark background"（深/浅双版本官方下载，2026-11-30 已核实页面文案）。另有官方 Media Kit Google Drive（Brand Assets / Official Logo 文件夹）。 | 最容易的一家：官方直接给双版本 workmark，取回即解决白底 baked + 标语两个问题；注意不要取成带 "The New Financial Platform." 标语的宣传图。 |
| 4 | Gate.io | **(a) 官方重取** | ① `https://www.gate.io`（现跳转 gate.com）站点头栏 logo SVG 提取（站内即 SVG 渲染，与 Cloudbet 同法）；② Gate 官方 Media Kit（Google Drive，内含 Brand Guidelines + Logos 文件夹）申请访问；③ PR Newswire 官方通稿配图 `https://mma.prnewswire.com/media/1828517/Gate_Logo_c_rgb_Logo.jpg` 作过渡对照（JPG 非透明，仅应急）。 | 官网 Media Kit 无直接文件链接是 A 组已确认的；站内 SVG 提取是最现实的 (a) 路径。注意 Gate.io 2022 年换过新品牌（3/4 圆 G 标 + 蓝绿配色），取回后须核对是现行版。 |
| 5 | BingX | **(a) 官方重取** | ① `https://bingx.com` 站点头栏 SVG 提取；② PR Newswire 官方通稿配图 `https://mma.prnewswire.com/media/2310183/BingX_logo_Logo.jpg`（多家通稿共用，JPG 非透明，仅过渡）；③ BingX 官方无公开 Brand Kit 下载页（2026-11-30 检索未找到）。 | 当前 512×512 白底方块的真正缺陷是**无字标 + 白底 baked**，不是像素不够；站内提取要取**带 "BingX" 字标的横版 lockup**，深/浅双版本。 |
| 6 | BC.GAME | **(a) 官方重取——注意品牌已换新** | ① `https://bc.game` 站点头栏新 logo SVG 提取；② 官方 PR 联系人 Olivia Dixon `oliviadi@bcgame.com`（PR Newswire 通稿署名联系人）索取新品牌包；③ PR Newswire 官方通稿配图：2024 版 `https://mma.prnewswire.com/media/2496049/BC_GAME_Logo.jpg`、2025 版 `https://mma.prnewswire.com/media/2685837/BC_GAME_Logo.jpg`（JPG 非透明，仅过渡对照）。 | **关键**：BC.GAME 已于 2025 年 5 月 14 日发布新品牌（小写 b+c 合一的新标 + "Stay Untamed" 口号 + 更深的绿色），当前 288×64 是**旧版白字标**。重取必须取新版，旧版即使放大也不得上线。 |
| 7 | Stake | **(a) 官方重取** | ① `https://stake.com` 站点头栏绿色 "Stake" 字标 SVG 提取（站内即 SVG 渲染）；② Stake 官方无公开 Brand Kit 下载页（2026-11-30 检索未找到）；③ affiliate / 合作伙伴渠道索取（Stake 有成熟的 affiliate 体系，品牌素材通常随合作提供）。 | 当前只有 favicon 的白 S 标、无字标、深底 baked；站内提取要取**绿色字标 lockup**（Stake 的正式字标是绿色 "Stake" 文字），深/浅双版本。 |
| 8 | Roobet | **(a) 官方重取** | ① `https://roobet.com` 站点头栏 SVG 提取（站内 logo 为 SVG）；② Roobet 官方无公开 Brand Kit / Press Kit 下载页（2026-11-30 检索未找到）；③ affiliate / 合作伙伴渠道索取。 | 当前 512×512 应用图标只有金袋鼠头、无字标、深蓝方块 baked；要取**袋鼠头 + "ROOBET" 字标的横版 lockup**，深/浅双版本。 |
| 9 | Rollbit | **(a) 官方重取（换出口重试）** | ① 用**用户手机浏览器或非屏蔽出口**重新打开 `https://rollbit.com`，取站内 SVG（前期已知官方 SVG 地址，但云端出口遇 451 地区屏蔽 + Cloudflare 墙，两次均未取到；地址见前期交付记录，执行时复核，不要凭记忆拼 URL）；② Rollbit 官方 X / 合作伙伴渠道索取；③ 过渡：现有用户截图裁切（415×102，深底 baked）仅可作临时过渡，清晰度上限 415px 宽。 | 唯一被地区屏蔽卡住的一家，问题不在“找不到”，在“出口”；换出口重试是成本最低的 (a) 路径。取回后要白字版（深底用）+ 深色字版（浅底用）。 |
| 10 | Duelbits | **(a) 官方重取（走合作伙伴通道）** | ① Duelbits 合作伙伴站 `duelbitspartners.com` 注册/登录后取品牌包（A 组已确认：品牌 kit 仅合作伙伴登录后可见；affiliate 工具内含 banners、logos 等多尺寸素材）；② `https://duelbits.com` 站点头栏 SVG 提取作备选；③ 官方帮助中心 `https://help.duelbits.io/en/articles/16539036-duelbits-streamers-ambassadors` 有合作申请入口。 | 公开渠道无 kit 是已知事实，不要反复在公开渠道空转；合作伙伴通道是正路。过渡：现有截图裁切（470×85，深底 baked）清晰度上限 470px 宽。 |
| 11 | Dexsport | **(a) 官方重取（站内提取 + 邮件索取并行）** | ① `https://dexsport.io` 站点头栏 SVG 提取（站内 logo 为 SVG 渲染的 "DEXSPORT" 字标）；② 邮件 `support@dexsport.io`（affiliate 页公开邮箱）索取品牌包；③ affiliate 计划 Dexsport Partners 渠道。 | 48×48 favicon 已是死胡同——**不要再从 favicon 想办法**；站内字标 SVG 是唯一现实的 (a) 路径。若站内提取失败，立即转 (b) 兜底，不要拖延。 |
| 12 | Sportsbet.io | **(a) 官方重取（站内提取 + 合作伙伴渠道）** | ① `https://sportsbet.io` 站点头栏 SVG 提取（站内 logo 为 SVG：橙色圆形 S 标 + "Sportsbet.io" 字标）；② affiliate / 合作伙伴渠道索取品牌包；③ 官方无公开 Brand Kit 下载页（2026-11-30 检索未找到）。 | 与 Dexsport 同理：48×48 favicon 是死胡同；站内 SVG 提取是正路。注意与澳大利亚 Sportsbet（sportsbet.com.au，Flutter 旗下）是**不同品牌**，不要取错。 |

## 2. PancakeSwap 单独一节：更名 Pancake，新锁形拿不到

### 2.1 时间纠正（与 MEMORY 出入，先说明）

MEMORY 记为“品牌 2026-11-29 前后宣布更名”。经 2026-11-30 核实多家报道，**官宣实际日期是 2026 年 11 月 18 日**：Pancake 官方 X 账号 `@PancakeFi` 当日发文 "new brand, who dis? PancakeSwap is now Pancake 🥞"（配图新 logo），同日博客发文；TradingView / CoinMarketCap / Blockonomi 等均以 11 月 18 日为准。11 月 29 日只是本轮发现该更名的时间，不是官宣时间。**新官网为 `https://pancake.xyz`，新 X 账号为 `@PancakeFi`，CAKE 代币、合约、用户仓位全部不变，无新代币、无需迁移。**

### 2.2 拿到了什么（已有）

- 旧版 2021 kit：`https://docs.pancake.xyz/files/pancakeswap-logos-0f919191.zip`（官方文档包，A 组已下载存档，`pkg/原始素材/dex/pancakeswap.svg` 即出自该 kit 的兔子标 lockup，bbox 900×140）。
- 旧版品牌页：`https://docs.pancakeswap.finance/welcome-to-pancakeswap/about-us/brand`（链接该 kit）。
- 旧版前端仓库：GitHub `pancakeswap/pancake-frontend`（uikit 内含旧 logo 组件与 CDN 资产引用）。

### 2.3 还缺什么（缺口）

- **新 "Pancake" 锁形（lockup）矢量文件**：新 logo 为兔子头 + "Pancake" 字样，线条更粗、颜色更亮（据官宣配图描述），**官方尚未在 docs 品牌页或 GitHub 发布新 kit**；2026-11-30 检索未找到新品牌包下载地址。
- 新站 `pancake.xyz` 的站内 logo SVG：本站在 2026-11-30 文本抓取时**无内容返回（JS 渲染站，需浏览器实访）**，未能确认站内是否已换新标、SVG 地址是什么——**这是本节最大的未核实项**，需父级安排浏览器任务实访 `https://pancake.xyz` 与新品牌博客页，从页面源码提取新 logo SVG。
- 新品牌指南（clear space、配色、深/浅版本、最小尺寸）：未见公开。

### 2.4 谁能给（按成功率排序）

1. **新站站内提取**（最快）：浏览器实访 `https://pancake.xyz`，取 header logo SVG（与本轮其他品牌同法）；同时检查 `https://pancake.xyz` 是否有 press / brand 入口。
2. **官方 GitHub**：`pancakeswap/pancake-frontend` 仓库看新 logo 资产是否已合入（`packages/uikit` logo 组件 / `ASSET_CDN` 引用的 `pancakeswap-logo.png` 是否已换新）；以及 `pancakeswap/pancake-document` 仓库的 `.gitbook/assets/` 是否更新了新 kit。
3. **官方 X / 博客**：`@PancakeFi` 官宣推文配图（`pic.twitter.com/J3P7Mocu2P`）只有位图预览，不可作正式源；博客全文页可能附品牌包链接，需实访确认。
4. **邮件索取**：通过新站联系方式 / 官方 Discord、Telegram 向 Pancake 团队索取新品牌包（适用于以上三路都落空时）。

### 2.5 在拿到之前，站内怎么呈现（不代定，见 §5）

- 旧版 2021 kit **不得作为现品牌上线**（A 组已定）；旧 logo 继续挂在站上等于向用户展示一个已不存在的品牌。
- 候选方案（需用户拍板）：① 暂时下架 PancakeSwap 的 logo 位、只留纯文字名 "Pancake"；② 沿用旧兔子标但改名 "Pancake"（不推荐：标与名不匹配）；③ 暂停该品牌卡片展示直至新标到手。**本方案不代定。**（已决 2026-11-30：用新标上线，见 §2.6。）

### 2.6 更新（2026-11-30 13:26）：新锁形已拿到，不再是缺口

- 从官网 JS bundle 资源清单定位到官网自有 CDN `assets.pancakeswap.finance/web/homepage-v4/`，直接下载官方文件：`nav-logo-mark.svg`（新兔子头）、`nav-logo-wordmark.svg`（深色 "Pancake" 字标）、`footer-logo-wordmark.svg`（白色字标）、`logo.png`（512 圆形应用图标）。
- 拼合锁形已做（`docs/drafts/pancake-new-logo-20261130/pancake-lockup-dark.svg` / `pancake-lockup-light.svg`，透明底，viewBox 142.435×26.94，路径数据与官方文件逐字节一致）。
- 浏览器截图核验 13:29：字标逐字母为 P-a-n-c-a-k-e（7 字母，无 "Swap"）；标志为浅橙色兔子头、深棕色描边。
- 旧 GitHub 仓库 `pancake-frontend` / `pancake-document` 已 404；官网品牌页仍只提供旧版 2021 kit。待用户拍板的只剩：是否改名/改 slug、是否按新品牌上线（本节 §2.5 的三选一已过时，新标到手后改为二选一：用新标上线 vs 先放着）。
- 2026-11-30 14:42 用户已决：用新标上线，品牌 Pancake，slug 保持 pancakeswap 不变；§2.5 的三选一不再待决。

## 3. Paradex 单独一节：Media Kit 明确禁止在自有产品中使用

### 3.1 条款原文（2026-11-30 实访官方页核实）

官方 Media Kit 页 `https://www.paradex.trade/media-kit` 原文：

> "Access and download Paradex brand logos and product photos. For media inquiries please contact marketing@paradex.trade"
>
> - **"Don't use in your own products and services."**
> - "Don't alter or change the logo files in any way."
> - "Don't distribute to third parties without Paradex consent."

另据 Paradex Foundation《Terms of Use》（`https://www.paradex.foundation/terms-of-use`）商标条款：Paradex 的名称与 logo 是 Paradex Foundation 或其关联方的商标，**未经 Paradex Foundation 事先书面许可不得使用**。

### 3.2 结论

JB8.ai 是一个自有产品（ listings / 评测站），把 Paradex logo 放在品牌卡与品牌页上，**正落在 "Don't use in your own products and services" 的禁止范围内**。A 组下载的 `pkg/原始素材/dex/paradex.svg` 只能存档，**不得上线**——这一点不是“质量”问题，是授权问题，与其他 12 家的性质不同。

### 3.3 授权路径：要找谁、要什么形式的许可

- **找谁**：`marketing@paradex.trade`（Media Kit 页指定的媒体联络邮箱）。
- **要什么**：**书面许可（written permission）**，邮件往来即可，但必须明确写清以下五点并得到对方肯定答复，口头 / 默示 / “媒体包可下载即代表可用”一律不算：
  1. 许可主体：JB8.ai（说明站点性质：Web3 平台收录与评测站，非 Paradex 关联方）；
  2. 许可范围：在品牌列表卡片、品牌详情页展示 Paradex logo（列出具体位置与 URL 形式）；
  3. 许可文件：使用 Media Kit 提供的哪个版本（深/浅、横版/竖版/仅标），不得改动文件；
  4. 许可期限与可撤销性：有无期限、对方可否随时撤销；
  5. 附带条件：是否需要署名、回链、不暗示背书或合作关系。
- **留档**：对方的肯定答复邮件全文存档（与 Media Kit 文件放在一起），上线时在内部记录中注明许可来源与日期；许可一旦被撤销，立即下架 logo。

### 3.4 拿不到许可时的站内呈现方案（不代定，见 §5）

- **方案 P1（推荐候选）**：logo 位下架，卡片与品牌页只显示纯文字品牌名 "Paradex"（系统字体，不画标、不临摹），其余内容（介绍、评分、链接）不变。
- **方案 P2**：整条品牌卡片暂时隐藏，直至拿到许可（影响收录完整性，需用户权衡）。
- **不可选**：继续用存档 SVG 上线；用第三方聚合站的 Paradex SVG 绕过条款；自己画一个“近似”标志代替。以上三项本方案明确排除。

## 4. 验收线（每家重制后，卡片与品牌页通用）

### 4.1 文件验收

| 项 | 验收线 |
|---|---|
| 格式 | **SVG 矢量优先**；拿不到矢量时用透明底 PNG，且横版 lockup 原生宽 ≥ 900px、方形标原生宽 ≥ 480px（@2x 余量） |
| 透明底 | 四角 alpha 均为 0；**任何 baked 背景（白底/深底方块）一律不合格**，Bybit / BingX / Duelbits / Gate.io / Rollbit / Roobet / Sportsbet / Stake 八家的旧病不得重犯 |
| 深/浅双版本 | 白字/浅色主体必须有深底版，深色主体必须有浅底版；双版本文件分开存放、分别验收（白字 logo 在浅色卡上隐身是本轮已实测的事故） |
| 字标完整 | 必须含品牌字标 lockup；**仅标（无字标）的文件只可作小尺寸辅助位，不可作卡片主 logo**（Binance、Coinbase 前例：仅标是降级项，需在验收单上注明） |
| 无标语/无水印 | 不得含 slogan、tagline、"The New Financial Platform." 之类附加文字，不得含截图中的浏览器 UI、地址栏、页面底色 |
| 来源留档 | 每个新文件记录来源 URL / 提取方法 / 下载日期，与 Media Kit 许可（如 Paradex）一并存档；第三方聚合站文件不得入库 |

### 4.2 渲染验收（按修复轮 1 已验证的几何）

| 位置 | 最小清晰渲染尺寸（验收下限） |
|---|---|
| 首页/分类卡片（槽宽 230px，`max-h-16`） | 横版 lockup 渲染宽 ≥ 180px、高 ≥ 28px，字标字母可辨认；方形标渲染 ≥ 48×48px |
| 跑马灯（`max-h-12` = 48px） | 横版 lockup 渲染高 ≥ 32px；方形标 ≥ 40×40px |
| 品牌详情页（大 logo 位） | 横版 lockup 渲染宽 ≥ 200px；方形标 ≥ 64×64px |
| 移动端（390px 宽） | 同卡片标准，不得出现裁切、压扁、基线错位（修复轮 2 正在修的同类问题，验收时复用其检查法） |
| 通用 | 宽高比与文件内在比例一致（0 变形）；深/浅底各截一张图对照；@2x 屏下无可见锯齿或模糊 |

### 4.3 否决项（任一即不通过）

- 源像素低于验收文件线（如 Dexsport / Sportsbet 的 48px favicon 放大上卡）；
- 截图重裁当作正式版（只可作过渡，且须在验收单标注“过渡、上限 XXXpx”）；
- AI 生成或临摹的假标志；用错品牌（如 Sportsbet.io 取成澳大利亚 Sportsbet）或旧版品牌（BC.GAME 旧标、PancakeSwap 旧标）。

## 5. 执行顺序（先影响最大的卡片位、再品牌页）

按“流量 × 缺陷严重度”排序；每批做完先在 staging 验收（沿用本轮“先 staging、用户验收后再生产”的规矩），再进入下一批。

| 批次 | 品牌 | 为什么先做 |
|---|---|---|
| 第 1 批 | Binance、OKX、Bybit、Gate.io、Bin
...[truncated 15817 chars]