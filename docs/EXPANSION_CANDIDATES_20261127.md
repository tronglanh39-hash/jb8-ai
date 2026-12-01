# JB8.ai 平台扩容候选清单（2026-11-27 核验）

> 核验日期：2026-11-27 · 核验人：A 组（GMGN 下线 + 平台扩容调研）
> 状态：**只交付、不启用**。候选数据未落库、未上线，等总协调人确认后再落库。
> 配套交付物：
> - 本文档（逐家核实记录 + 来源 URL + 核验日期）
> - `database/seed-expansion-candidates-20261127.sql`（可直接落库的 SQL，**未执行**，文件头有 DO NOT APPLY 警示）
> - `docs/EXPANSION_CANDIDATES_20261127.json`（单源数据 sidecar：平台行 + Affiliate 计划详情 + 奖励 + FAQ 骨架 + Logo 来源）
> - `public/platforms/<slug>.svg` × 14（品牌牌，见 §5 Logo 清单）

## 0. 口径（用户 2026-11-27 决定，最终版）

- GMGN 已取消（另见 `database/migration-010-gmgn-removal.sql`）；平台数量**不固定 31 家**，按 CEX / Chain DEX / Crypto Casino 分类继续添加，原有平台排名在前，新增一律排在原有平台之后。
- **Trust 不加，Chain DEX 第 10 家保持 Aster**（2026-11-27 20:40 最终决定，不再变动）。本清单不含 Trust；Aster 保持原有排名与全部现有数据（FAQ、奖励、Affiliate 入口）不动。
- 优先国际站为准（BK8 = BK8.io）；新添加的尽量选有联盟推广计划的。
- **Logo：以官方的为准，同时二次设计**（2026-11-27 20:39/20:40）：先查各平台官方 Brand Kit / 官方发布的 Logo 资源，能取到的官方资源优先使用并逐家核对（品牌色、字标、图形与官方一致，不得 AI 伪造商标）；官方资源取不到时，用与官方品牌身份一致的 JB8.ai 二次设计顶上（统一容器与呈现方式不变）。数据文件里 `logo_kind` 按实际来源如实记录（`official` / `jb8`），不把二次设计标成官方。
- 奖励数字**采用联盟站口径**（用户 2026-11-27 20:35 决定），并保留单行免责小字「具体优惠信息以官方网站为准。」；官方口径与联盟站口径不一致时，本文件如实标注两方数字与差异。
- 9 语言与前后端对应：本批数据只给 zh-CN + en 两种语言的 FAQ 与奖励内容，其余 7 语言（zh-TW/ko/ja/ar/th/es/fr）**不做机器翻译**（用户要求精确翻译，机翻质量风险高），留待人工翻译后补；未提供语言的前端按现有机制回退到 en（`lib/rewards.ts` withFallback / FAQ 回退 en 组），并在 §6 标注为待办。
- 分类功能（评分、热度、最新排序与展示）由现有机制承接：新平台 `featured=false`，评分默认 5.0（与现有默认值一致），点击/热度自上线后按真实数据累计。

## 1. 候选总览（14 家：CEX 5 / DEX 4 / Casino 5）

| # | 平台 | 分类 | 官网 | Affiliate 计划 | 奖励（联盟站口径） | Logo |
|---|---|---|---|---|---|---|
| 1 | MEXC | CEX | mexc.com | 最高 70% + 10% 次级 | 最高 10,000 USDT | jb8 |
| 2 | HTX（火币） | CEX | htx.com | 最高 60%，门槛 5,000+ 粉丝 | 最高 1,500 USDT + 30% 返佣 | jb8 |
| 3 | BingX | CEX | bingx.com | 最高 50%，每日结算 | 最高 7,700 USDT + 20% 费折 | jb8 |
| 4 | CoinEx | CEX | coinex.com | 大使计划 40–50%，每日 USDT 结算 | 最高 100 USDT + 20% 费折 | official |
| 5 | Phemex | CEX | phemex.com | 合作者计划 30–60% + 10% 次级 | 最高 15,000 USDT | official（图形） |
| 6 | dYdX | DEX | dydx.trade | 30–50% taker 费，链上 USDC 即时结算 | 无现金迎新；被推荐人最高省 $550 手续费 | official |
| 7 | Jupiter | DEX | jup.ag | 兑换推荐最高 1%（钱包自助） | 卡推荐好友得 20 USDC + 2% 返现 | official |
| 8 | Lighter | DEX | lighter.xyz | 10–30% 分级，Weekly 结算 | 无现金迎新；被推荐人 10% 费返还 | official |
| 9 | Paradex | DEX | paradex.trade | 最高 25% + 25% XP，Google 表单申请 | 无现金迎新；被推荐人 5% XP + 5% 费折 | official |
| 10 | Duelbits | Casino | duelbits.io | 专业计划 RevShare 20–40% + 5% 次级 | 500 免费旋转 + $100 免费投注 + 最高 50% 返水 | jb8 |
| 11 | Rollbit | Casino | rollbit.com | 站内推荐 10% house edge；合作计划分级最高 60% | 无迎新；首 24h 15% 返水，后 5% | jb8 |
| 12 | Gamdom | Casino | gamdom.com | 固定 40% 净收益分成，无负结转 | 注册 7 天 15% 返水 | official |
| 13 | Sportsbet.io | Casino | sportsbet.io | Partners.io，RevShare 最高 35% | 100% 首存匹配最高 300 USDT | jb8 |
| 14 | FortuneJack | Casino | fortunejack.com | 合作伙伴 RevShare 最高 70%（首月），无负结转 | 娱乐场 500% 免费旋转最高 5,000 次；体育 100% 免费投注最高 $200 | jb8 |

排序（SQL 中的 `sort_order`，沿用 `lib/d1.ts` 种子“每分类 ×10”编号，原有平台在前）：
CEX 新 110/120/130/140/150（原有 10–100）；DEX 新 105/110/120/130（原有 10–100，Aster 占 100；G 组 2026-11-27 修正：原文案 100 与 Aster 冲突，
dydx 改为 105，见种子文件头注；GMGN 下线后 16 号空缺保留）；
Casino 新 120/130/140/150/160（原有 10–110）。

## 2. 逐家核实记录

### 2.1 CEX

#### MEXC（mexc.com）
- 官网：https://www.mexc.com —— 2026-11-27 curl 返回 Akamai「Access Denied」（数据中心出口被挡，非网站下线）；同日浏览器抓取可正常打开首页（标题「MEXC Exchange: Your 0-Fee Gateway…」），确认站点在线。
- Affiliate：https://affiliates.mexc.com —— curl 200。返佣最高 70% + 10% 次级联盟奖励；标准推荐 40%（现货+合约），资格最长 1,080 天。
- 奖励（联盟站口径）：最高 10,000 USDT（2026 年由 8,000 上调；官方 MEXC 博客与联盟站口径一致），含 10–20 USDT 即时奖励与 20% 永久手续费折扣。任务制礼金券，非现金。
- 品牌事实：名称 MEXC；品牌主色 **#1972E2** Ocean Blue（官方 MEXC 博客：2022 年 9 月品牌升级为「Ocean Blue」；altcoinsbox / logohub 一致）；Logo 为两个蓝色圆角三角形组成的 M 字标，字标黑色「MEXC」。
- 入选理由：全球化大所，现货 1,325 / 合约 1,184 交易对，联盟返佣 70% 为候选最高档，国际站可达。
- Logo：官方资源未取到（官网挡爬虫，首页抓取未暴露 Logo 文件 URL）→ **jb8 二次设计**（Ocean Blue #1972E2，双层 chevron 原创几何）。

#### HTX / 火币（htx.com）
- 官网：https://www.htx.com —— curl 200。2023 年 9 月由 Huobi 更名为 HTX。
- Affiliate：官方指南 https://www.htx.com/support/24910822979208 —— curl 200，申请表单链接在指南内。返佣最高 60%（L1 现货 30% / 合约 30%，L8 现货 50% / 合约 60%）；门槛：5,000+ 社交粉丝，或 500+ 社群成员，或 2,000+ 用户基数，或自有网站；按交易量分档 40–50%。
  ⚠️ 不要使用 `https://www.htx.com/affiliate-to-list?invite_code=qqj68223`——内含他人邀请码。
- 奖励：最高 1,500 USDT + 30% 手续费返佣（官方 HTX 页面页脚：「Refer friends to win up to 1,500 USDT and 30% of their trading fees」）。
- 品牌事实：名称 HTX（曾用名 Huobi / 火币）；品牌为蓝绿配色；旧火币蓝 #008CD6（logohub）；官方 Logo PNG 像素实测主色 **#007FFF**（见下）。HTX 当前官网强调色未在首页 CSS 中单独核实，标注待查。
- 入选理由：老牌全球大所，联盟计划分级清晰、门槛明确，国际站可达。
- Logo：官方 Logo 为 PNG（`logo-en-lg-light.dd47cb9d.png`，219×108，黑字 + #007FFF 图形），黑字在深色站底不可读，且无官方 SVG 版本 → **jb8 二次设计**（#007FFF，地球仪原创几何，呼应全球化定位）。官方 PNG URL 已记入 JSON（`official_logo_png_url`），供将来 LogoTrack 支持 PNG 后替换。

#### BingX（bingx.com）
- 官网：https://www.bingx.com —— curl 200。
- Affiliate：https://www.bingx.com/en/global-partner —— curl 200（`affiliate.bingx.com` 已不再解析）。返佣最高 50%（现货 10–20%、合约 20–50%、跟单 10–20%），每日结算；官方示例：推荐人 40% + 被推荐人 10% 返佣。
- 奖励（联盟站口径）：**7,700 USDT** + 20% 手续费折扣（memeburn / ventureburn）。⚠️ 官方推荐落地页曾显示「5,685+ USDT 迎新礼」（2026-09-03，perpcompass）——两口径不一致；按用户决定采用联盟站口径 7,700 USDT，SQL/JSON 中已标注差异。
- 品牌事实：名称 BingX；品牌主色 **#0F5FFF**（Brandfetch；#2A54FF 为 logohub/logofav 的变体）；Logo 为蓝色 X 领结形字母。
- 入选理由：跟单交易见长，联盟计划每日结算、门槛友好，国际站可达。
- Logo：官网 HTML 仅暴露客服图标 `cs-logo.*.svg`（32×32 客服小图标，非品牌 Logo）→ **jb8 二次设计**（#0F5FFF，双层圆角方 + 对勾原创几何，呼应跟单交易）。

#### CoinEx（coinex.com）
- 官网：https://www.coinex.com —— curl 200。
- Affiliate：大使计划 https://www.coinex.com/en/activity/ambassador —— curl 200。银 40% / 金 45% / 钻石 50%，每日 USDT 结算，身份维持期间永久有效；标准推荐 15–40%（VIP 分级，12 个月窗口）。
- 奖励（联盟站口径）：最高 **100 USDT** + 20% 手续费折扣（联盟站共识 + 官方 GlobeNewswire 通稿）。⚠️ beincrypto 引用注册页称 159 USDT——口径差异已标注，具体以官方网站为准。
- 品牌事实：名称 CoinEx；品牌主色 **#0EAD98** 竹绿（官方品牌指引，logohub + web3icons 一致）；Logo 为两个交错弧线组成的青色「C」。
- 入选理由：大使计划分级与结算规则最透明（每日 USDT 结算），国际站可达。
- Logo：**official**——官网白字 lockup SVG `https://www.coinex.com/_assets/img/logo-white.svg`（324×92），已取用并原样嵌入品牌牌。

#### Phemex（phemex.com）
- 官网：https://www.phemex.com —— curl 200（首页抓取 2026-11-27：成立于 2019 年，1,000 万+ 用户，100% 储备证明）。
- Affiliate：合作者计划 https://www.phemex.com/affiliate-program —— curl 跟随重定向回首页；同日浏览器抓取亦只返回首页内容（SPA 跳转）。计划存在性经多个联盟来源证实，但**实际申请入口上线前须用浏览器复核**。返佣 30–60%（按 vePT 持有量分档：700 vePT=30% … 1,000,000 vePT=60%）+ 10% 次级联盟；标准推荐 15–25%（分级，2025-12-25 数据）。
- 奖励（联盟站口径）：标准迎新最高 **15,000 USDT**（Rewards Hub 神秘盒：新人 5,000 + 挑战 10,000；cryptotips 2026-11 核实）；不同推荐码礼包不同（部分 4,800 美元；高量级存入/交易挑战最高 30,000 美元）。
- 品牌事实：名称 Phemex；2025 年 11 月 11 日启用新视觉：双烛台图形，渐变深绿 → 亮蓝，官方 Logo SVG 渐变 **#87EC26 → #59D9D9**；旧配色 #38D102 / #3CEAF3 / #0B5BE0。
  ⚠️ 风险备注：2025 年 1 月安全事件，损失约 8,500 万美元（已在详情描述中如实记载）。
- 入选理由：合约见长的大所，合作者计划返佣上限 60%，国际站可达。
- Logo：**official（图形）**——官方新版 lockup SVG `https://static.phemex.com/s/home/logo/logo-black-newhome-v3.svg`（385×87）已取用；但官方 lockup 字母为黑色，在深色站底不可读，故品牌牌仅取官方渐变双烛台图形，字标以 Arial Bold 白字重排（文件内已注释说明；白字版官方 Logo 未找到，`logo-white-newhome-v3.svg` 同路径返回 403）。

### 2.2 Chain DEX

#### dYdX（dydx.trade）
- 官网：https://dydx.trade —— curl 200。
- Affiliate：https://dydx.trade/referrals —— curl 200（自助开通）；FAQ：`help.dydx.trade/en/articles/240149-affiliate-program-faq`。返佣为被推荐人 taker 费 30%（基准）/ 40%（30 天被推荐交易量 >$1M）/ 50%（>$10M），终身有效，链上 USDC 即时结算；单人 30 天上限 10,000 美元。美国/加拿大及受限地区不可用。
- 奖励：无现金迎新奖金；被推荐人起步享受第 3 档费率，最高可省 $550 手续费；Surge 计划已于 2026 年 6 月结束。
  ⚠️ 资格口径差异：早期记录称 ≥$10 交易量即可；canborsa / cipher-intelligence（2026-09-24 核查）称需 $10,000 交易量解锁——已标注，SQL 奖励文案未写具体门槛。
  ⚠️ 交易量提示：2026 年 dYdX 交易量显著下滑（2026-09-24 约 $74M/24h），团队重心转向 Arcus。
- 品牌事实：名称 dYdX；品牌靛紫 **#6966FF**（官方 logomark 强调色；#7774ff 为官网 CTA 色）；Logo 为斜切「d」字形 mark。
- 入选理由：头部去中心化永续合约平台，推荐计划链上自助、即时 USDC 结算，联盟链路最完整。
- Logo：**official**——官方 `dydx.trade/logos/` 的 mark SVG（浅色版 `#FAFAFD` 笔画 + #6966FF 渐变，38×41），已取用；字标 Arial Bold 白字重排。

#### Jupiter（jup.ag）
- 官网：https://jup.ag —— curl 200（Solana 生态 DEX 聚合器）。
- Affiliate（兑换推荐）：https://referral.jup.ag —— curl 200。链上推荐计划，钱包自助开通推荐账户，推荐人自设最高 1% 兑换费分成。Jupiter 抽成比例按集成代际不同：旧版为推荐费的 2.5%，v2 订单 API 为集成商费用的 20%（官方文档两处说法并存，已标注）。
  ⚠️ 不要混淆：`getjupiter.com` 的 Affiliate Program T&Cs（合格净销售额 10%，首次购买）针对 Jupiter 商店，并非兑换推荐；「30/3/2 分级」说法来自第三方博客（setproduct.com），非官方，未采用。
- 奖励：兑换无新人现金奖金（仅推荐人分成）；Jupiter 卡推荐（官方 `docs.jup.ag`）：好友在开卡后 30 天内消费 $1,000 得 20 USDC，推荐人在好友 KYC 后 30 天内消费 $50 时得 10 USDC；持卡消费 2% 基础返现（每月最高 $100，2 个以上合格推荐可达 4% / $200 每月）。
- 品牌事实：名称 Jupiter；品牌青柠 **#C7F284**，底色近黑 #090D10；官方 Brand Kit 在 `docs.jup.ag/user-docs/more/brand-kit`。
- 入选理由：Solana 头部聚合器，推荐计划链上自助，国际站可达。
- Logo：**official**——官方 Brand Kit 压缩包 `https://raw.githubusercontent.com/jup-ag/docs/main/static/files/brand-kit/jupiter-brand-kit.zip` 内的 `JupiterLogo/logowithtext-dark.svg`（104×32，白字 + #C7F284→#00BEF0 星球渐变，深色底版），已取用。品牌页另有 mintcdn 的 `Logo - Bright.png` / `Logo - Dark.png`（PNG，未采用，品牌牌规范为 SVG）。

#### Lighter（lighter.xyz）
- 官网：https://lighter.xyz —— curl 200。零知识证明二层永续 + 现货 DEX，自研 L2；主网 2025 年 10 月 1 日上线；另为 Robinhood Chain 提供交易场所。
- Affiliate：推荐计划 2026 年 7 月 28 日上线，站内开通。推荐人按被推荐人总手续费分成：铜 10% / 银 20%（15+ 活跃推荐）/ 金 30%（50+ 推荐），按周结算；被推荐人享 10% 手续费返还（按周，以 LIT 计）。
  ⚠️ 结算资产口径不一：USDC（exchange-compare / canborsa）vs LIT（cipher-intelligence，2026-11-18 核查）——已标注，SQL 文案未写结算币种。
  ⚠️ 首周 Premium 免费已于 2026 年 11 月取消；推荐码永久有效，注册后不可添加/更改；标准账户 0% 手续费，奖励仅来自付费/Premium 类型。
- 奖励：无现金迎新奖金（见上）。
- 品牌事实：名称 Lighter；品牌主色 **#0099FF** 青蓝，底色近黑 #06060C，次色 #5FE0AC；Logo 为白色斜体「L」（两个错位平行四边形）。
- 入选理由：替代已否决的 Drift 后的 zk-rollup  perp DEX 候选，推荐计划分级清晰、已上线运行。
- Logo：**official**——官网白字 mark SVG `https://lighter.xyz/media/logo-mark.svg`（14×26），已取用；字标 Arial Bold 白字重排。

#### Paradex（paradex.trade）
- 官网：https://paradex.trade —— curl 200。Starknet 生态 / 自有 Paradex Chain 永续合约 DEX，2023 年上线。
- Affiliate：第二季联盟计划，最高 25% 被推荐人 taker 费分成 + 最高 25% XP 加成；分级 VIP 1–4（10%/15%/20%/25%）；申请为 Google 表单 https://forms.gle/T4UKjinSefnVgiJx8 ；门槛 1 万社交关注（更高档需个人 $1M 交易量；VIP 2–4 需被推荐交易量 $100M/$500M/$1.5B）；次级联盟 10%（1 级）；基础推荐 10% XP / 被推荐人 5% XP 加成，需 $10k 被推荐交易量才达标。TAP 计划（占完全稀释供应量 1.0% 的池子，2025-10-08 – 2026-04-21）已结束。
- 奖励：无现金迎新奖金；被推荐人 5% XP 加成 + 5% taker 费折扣。
- 品牌事实：名称 Paradex；品牌主色 **#CC38FF** 紫（logohub + web3icons 一致）。
- 入选理由：Starknet 头部 perp DEX，第二季联盟计划规则完整，国际站可达。
- Logo：**official**——官方 Media Kit `https://paradex.trade/media-kit` 的白字 lockup SVG（836×114，取自 Paradex 自有 Webflow CDN），已取用。
  ⚠️ Media Kit 使用条款（供总协调人判断）：「Don't use in your own products and services」「Don't alter or change the logo files in any way」「Don't distribute to third parties without Paradex consent」。本站为导航展示用途；如法务口径认为不宜直接使用官方文件，可改用 jb8 二次设计顶上（SQL 中 `logo_kind` 届时改为 `jb8` 并替换文件）。

### 2.3 Crypto Casino

#### Duelbits（duelbits.io；duelbits.com 亦存在）
- 官网：https://duelbits.io —— curl 403（Cloudflare 机器人拦截，非下线）；同日浏览器抓取可正常打开（4,000+ 游戏，Curaçao 牌照 365/JAZ），确认站点在线。
- Affiliate：两个并行计划，**不要混淆**——(a) 站内 refer-a-friend：https://duelbits.io/en/referralprogram ，推荐人得 house edge 的 2.5%（基础），5 个活跃被推荐账户后最高 10%；条款称推荐人「cannot be a professional affiliate with promotional assets」；(b) 专业 Duelbits Partners：RevShare 20–40% + 5% 次级联盟，最低支付 $200，按月以 BTC/ETH 结算，无负结转，联系 affiliates@duelbits.com。专业计划 URL 未逐字捕获，SQL/JSON 以已核实的 referralprogram 页为 `affiliate_program_url` 并附注。
- 奖励：Rookie Rush 500 次免费旋转（分阶段下注；各来源门槛说法不一：$200/$500/$1,000 vs $50/$250/$500——本站采用 CCN 版本 $50/$250/$500，最低存款 $20，已标注差异）+ $100 免费投注（100% 体育首存匹配，5 倍流水）+ 最高 50% 返水（Ace's Rewards）。
- 品牌事实：名称 Duelbits；品牌主色 **#33C16C** 翠绿（+ #74FEAB 湖绿，Brandfetch）；Logo 为绿色骰子/机器人 + 交叉剑（「Diceman」吉祥物）。美国/英国/澳大利亚及多数欧盟国家受限。
- 入选理由：头部加密娱乐场 + 体育博彩，4,000–5,000+ 游戏，专业合作计划 RevShare 达 40%。
- Logo：官方资源未取到（官网挡爬虫，首页抓取未暴露 Logo 文件 URL）→ **jb8 二次设计**（#33C16C，交叉斜杠 + 圆环原创几何）。

#### Rollbit（rollbit.com）
- 官网：https://rollbit.com —— curl 451（因法律原因不可用，系本出口地域限制）；同日浏览器抓取可正常打开首页（「Rollbit - Crypto Casino, NFT Gambling & 1000x Trading」），确认站点在线。
- Affiliate：站内推荐为被推荐人下注 house edge 的 10%，最多 10 个自定义推荐码，终身有效；合作计划分级：基础 10% / Promising 20% / Esteemed 最高 60% 或定制，RevShare/CPA 可谈，按需结算。未找到公开联盟注册表单——入口为站内推荐或谈判合作。
- 奖励：无迎新奖金；注册后首 24 小时 15% 返水（部分来源称 10% Rakeboost，口径待核，已标注），之后 5% 持续返水。
- 品牌事实：名称 Rollbit；黑底 + 白字标 + 黄色「O」；**黄色精确色值未核实**（官网 451 屏蔽，Wayback 无归档，Brandfetch 无该品牌页，搜索未见权威色值；多来源仅证实「黄色 O / 黑黄配色」与 Southampton FC 球衣黑黄赞助条幅）。SQL/JSON 暂用 #FFD100 并明确标注 UNVERIFIED，上线前须从官方 Logo 资产提取真实值。
  ⚠️ 牌照提示：2026 年 9 月牌照由 Curaçao（到期/吊销）变更为 Anjouan ALSI-042308006-FII；存款前须完成 KYC Level 1；美国/英国/澳大利亚/印度/德国不可用。
- 入选理由：头部加密娱乐场（10,000+ 游戏）+ 最高 1000 倍杠杆期货，推荐与合作计划并行。
- Logo：官方 Logo SVG `https://rollbit.com/static/rollbit-logo-glow-Btqk-iqM.svg` 已由浏览器抓取确认存在，但 curl 因地域 451 无法下载、浏览器亦无法提取 SVG 文本内容 → **jb8 二次设计**（#FFD100，娱乐场筹码原创几何）。官方 SVG URL 已记入 JSON，地域允许时可替换为官方文件。

#### Gamdom（gamdom.com）
- 官网：https://gamdom.com —— curl 200。
- Affiliate：https://gamdom.com/affiliates —— curl 200。固定 40% 净收益分成（2026-10–11 多个联盟目录一致），无负结转，按月结算，最低 €100；站内推荐为 house edge 的 10–20%；定制 CPA/混合模式可与经理谈。
  ⚠️ 第三方数字冲突：affcaptain 称 25% revshare / 10% wagershare——采用 40%（多来源一致）并标注差异。
- 奖励：注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求），4 个来源核实。⚠️ cryptotips 标题「存 $1,500 得 $1,500」与其正文矛盾（无匹配存款），未采用；以 15% 返水为准。
- 品牌事实：名称 Gamdom；深色底 + 鲜明绿色强调；Logo 为城堡/门形「G」。官方 SVG 实测绿色 **#00FF77 / #01D363**。
- 入选理由：联盟计划固定 40% 且无负结转，规则最友好，国际站可达。
- Logo：**official**——官网 lockup SVG `https://gamdom.com/static/img/logo.svg`（174×33），已取用。

#### Sportsbet.io（sportsbet.io）
- 官网：https://sportsbet.io —— curl 403（Cloudflare 机器人拦截，非下线）；浏览器抓取返回工商登记摘要（Yolo Group 旗下，2016 年成立），确认站点在线。
- Affiliate：经 Partners.io 运营 https://partners.io/en/ —— curl 200。Sportsbet.io 的 RevShare 最高 35%（按 FTD 分级 25–35%），最低支付 100 USDT，按月结算，两级次级联盟；负结转：有（igamingaffiliateprograms）。官方条款：`sportsbet.io/about/affiliate-terms-and-conditions`。
  ⚠️ 不要混淆：AskGamblers 的「Sportsbet Partners」（`partners.sportsbet.io`，最高 45%）是**另一个**项目（Sportsbet Casino），非 Sportsbet.io。
- 奖励：100% 首存匹配最高 300 USDT（体育或娱乐场；最低存款 10 USDT；体育流水 10x–25x 各来源说法不一，娱乐场 40x；7 天有效；仅部分存款用户；存款在流水期间锁定）。
- 品牌事实：名称 Sportsbet.io；品牌主色 **#49B356** Chateau Green（Brandfetch）。运营方 mBet Solutions N.V.，Curaçao 牌照 OGL/2023/110/0072；2025 年 9 月 8 日关闭印度账户；46 个受限国家。
- 入选理由：Yolo Group 旗下头部加密体育博彩（2016 年成立），联盟经 Partners.io 运营，规则完整。
- Logo：官方资源未取到（官网挡爬虫，抓取未暴露 Logo 文件 URL）→ **jb8 二次设计**（#49B356，足球五边形原创几何）。

#### FortuneJack（fortunejack.com）
- 官网：https://fortunejack.com —— curl 403（Cloudflare 机器人拦截，非下线）；同日浏览器抓取可正常打开首页（用户评价页），确认站点在线。
- Affiliate：FortuneJack Partners https://fortunejackpartners.com —— curl 200。RevShare 最高 70%（第 1 月 70%、第 2 月 60%、第 3 月 50%，之后 25–55%），无负结转，次级联盟 5%，最低支付 0.005 BTC，按月 5 日前结算，CPA/混合模式可谈。
- 奖励：娱乐场 500% 分 4 项任务**免费旋转**共最高 5,000 次（100%/150%/100%/150%，10 倍流水，最低 $20，14 天）；体育 100% 免费投注最高 $200（3 倍流水）——三来源共识（cryptomaniaks 实测 + ccn + cryptocasinos）。
  ⚠️ 冲突版本：online.casino 称现金匹配 500% 最高 $10,000 + 380 旋转（35 倍奖金+存款流水，最高提现 $3,800）——已标注，未采用。
- 品牌事实：名称 FortuneJack；黑底金字；Logo 为戴高顶礼帽的绅士剪影 + 金色字标。**金色精确色值未核实**（官网挡爬虫，Wayback 无归档，Brandfetch 无该品牌页；gosubetting 仅证实「yellowish gold」Logo）。SQL/JSON 暂用 #D9A441 并明确标注 UNVERIFIED，上线前须从官方 Logo 资产提取真实值。运营方 PlayWave SRL，Anjouan 牌照 ALSI-202411021-FI1；2014 年成立；AffPapa 2026 奖项。
- 入选理由：2014 年成立的老牌比特币娱乐场，合作伙伴首月 RevShare 70% 为候选最高档。
- Logo：官方资源未取到（官网及合作伙伴站 HTML 均未暴露 Logo 文件 URL）→ **jb8 二次设计**（#D9A441，高顶礼帽原创几何）。

## 3. 拒绝清单（已核实，不列入候选）

| 平台 | 分类 | 拒绝原因（2026-11-27 核实） |
|---|---|---|
| BitMart | CEX | **已停业**：官方 Zendesk 公告 2026-07-26（TradingView / PYMNTS / CoinMarketCap / BeInCrypto 佐证）：2026-07-26 01:30 UTC 起暂停新注册、充值与新订单；2026-08-26 01:00 UTC 结束全部现货/合约交易；2027-01-31 15:59 UTC 正式停止运营。 |
| Drift Protocol | DEX | **已遭黑客攻击并改头换面**：2026 年 4 月 1 日被盗约 $2.85 亿（2026 年最大 DeFi 攻击事件，涉朝鲜黑客）；7 月 1 日宣布改名为 Velocity DEX，9 月 29 日在 velocity.exchange 重新上线；截至 2026-11-26 交易已恢复，但新开户与充值仍暂停；DRIFT 代币较历史高点跌约 99.5%。旧推荐计划（官方文档 35%，2026-02-27 更新；2023 年上线时为 15%）已不适用于现有产品。⚠️ 搜索结果中出现的 Bitget 6,200 USDT 迎新礼包是 Bitget 的，不要归于 Drift。 |
| Vertex Protocol | DEX | **已关停**：官网（2025-09-22 缓存，2026-11-27 抓取）公告「Vertex Joins the Ink Foundation & The Shutdown Sequence」——2025 年 7 月 8 日 14:00 UTC 起分四阶段关停全部 9 个 EVM 部署的 DEX 业务；VRTX 代币将退役，持有者可获 INK 总量 1% 的空投；用户须在 2025 年 7 月 14 日 14:00 UTC 前平掉永续仓位、还清借款并提现。curl 对 `vertexprotocol.com` 与 `app.vertexprotocol.com` 均返回 404；VRTX 价格/TVL 近零佐证关停。其推荐计划（被推荐人 10% VRTX 奖励加成、推荐人得被推荐人奖励的 10%，2023 年来源）已失效；从未找到公开迎新奖金；品牌主色无法核实（搜索结果被无关「Vertex」品牌污染）。 |
| Trust Wallet（Trust） | DEX | **用户最终决定不加**（2026-11-27 20:40）：Chain DEX 第 10 家保持 Aster，Trust 不列入候选、不落库。 |

## 4. URL 可达性核验（curl，2026-11-27）

- HTTP 200：htx.com、bingx.com、coinex.com、phemex.com、dydx.trade、jup.ag、lighter.xyz、paradex.trade、gamdom.com、affiliates.mexc.com、bingx global-partner、coinex ambassador、htx support 指南、dydx referrals、referral.jup.ag、paradex media-kit、gamdom affiliates、partners.io、fortunejackpartners.com。
- HTTP 403（数据中心出口被机器人拦截，非下线；站点经搜索引擎/浏览器抓取确认在线）：mexc.com、duelbits.com、duelbits.io、sportsbet.io、fortunejack.com。
- HTTP 451（本出口地域因法律原因不可用）：rollbit.com。
- HTTP 404：vertexprotocol.com、app.vertexprotocol.com（佐证 Vertex 关停）。

## 5. Logo 清单（14 张，全部 480×160，透明底）

| slug | logo_kind | 来源 | 备注 |
|---|---|---|---|
| mexc | jb8 | JB8.ai 二次设计 | Ocean Blue #1972E2（已核实）；官方资源未取到 |
| htx | jb8 | JB8.ai 二次设计 | #007FFF（官方 PNG 像素实测）；官方仅 PNG 且黑字不可读 |
| bingx | jb8 | JB8.ai 二次设计 | #0F5FFF（已核实）；官网仅暴露客服图标 |
| coinex | official | coinex.com/_assets/img/logo-white.svg | 官网白字 lockup，原样嵌入 |
| phemex | official | static.phemex.com/s/home/logo/logo-black-newhome-v3.svg | 仅取官方渐变双烛台图形；字标白字重排（官方字母黑色） |
| dydx | official | dydx.trade/logos/（mark 浅色版） | 官方 mark；字标白字重排 |
| jupiter | official | jup-ag/docs 官方 Brand Kit（logowithtext-dark.svg） | 官方 lockup，原样嵌入 |
| lighter | official | lighter.xyz/media/logo-mark.svg | 官方白字 mark；字标白字重排 |
| paradex | official | paradex.trade/media-kit（白字 lockup） | 官方 lockup，原样嵌入；Media Kit 使用条款见 §2.2 |
| duelbits | jb8 | JB8.ai 二次设计 | #33C16C（已核实）；官方资源未取到 |
| rollbit | jb8 | JB8.ai 二次设计 | #FFD100 **UNVERIFIED**（官网 451 屏蔽）；官方 SVG URL 已记入 JSON |
| gamdom | official | gamdom.com/static/img/logo.svg | 官方 lockup，原样嵌入；绿色 #00FF77/#01D363 |
| sportsbet | jb8 | JB8.ai 二次设计 | #49B356（已核实）；官方资源未取到 |
| fortunejack | jb8 | JB8.ai 二次设计 | #D9A441 **UNVERIFIED**（官网挡爬虫）；上线前须从官方资产提取 |

校验：14 个 SVG 全部通过 XML 解析；SHA-256 互不相同；与现有 38 个 `public/platforms/*.svg` 无哈希碰撞；二次设计渐变角度 7 个互不相同且不在原有 31 家角度集合内；未复制任何官方图形商标矢量文件（官方文件为原样嵌入并标注来源），未使用 AI 伪造商标。
呈现说明：`components/LogoTrack.tsx` 首页轮播硬编码 `/platforms/${slug}.svg`，故本批全部交付为 `.svg`；HTX / Jupiter / Rollbit 的官方 PNG 资源 URL 已记入 JSON（`official_logo_png_url` / 备注），待 LogoTrack 改为按 `logo_path` 渲染后可替换。

## 6. 落库前待总协调人确认 / 待办

1. **本文件与 SQL/JSON 只交付、不启用**：SQL 文件头有 DO NOT APPLY 警示；落库须总协调人确认后执行（并先在本地 D1 演练）。
2. **其余 7 语言翻译待补**：FAQ 与奖励目前只有 zh-CN + en；zh-TW/ko/ja/ar/th/es/fr 须人工精确翻译后补种（不做机翻）；未补之前前端按现有机制回退 en。
3. **Phemex 联盟申请入口须浏览器复核**：`phemex.com/affiliate-program` 当前重定向回首页（SPA），计划存在性已证实，申请入口上线前须复核。
4. **Rollbit / FortuneJack 品牌主色精确值未核实**（#FFD100 / #D9A441 为暂用值，已在 SQL/JSON/本文标注 UNVERIFIED）：上线前从官方 Logo 资产提取真实值并更新 `brand_color` 与品牌牌。
5. **Paradex Media Kit 使用条款**：官方白字 lockup 已取用；如法务口径认为不宜直接使用，改用 jb8 二次设计顶上（`logo_kind` 改 `jb8` 并替换文件）。
6. **落库时须同步改动的代码位置**（不属本次交付，提醒总协调人）：`lib/data/platforms.ts`（平台静态数据）、`lib/d1.ts` 种子与 Affiliate 点击白名单 + URL 映射（`lib/affiliate.ts` 或等效位置，新 slug 须加入白名单否则 `/api/affiliate/click?slug=<新 slug>` 返回 400）、`lib/data/brands.ts`、`lib/platform-i18n.ts`、9 语言 `locales/*.json` 的 `partnersSub` 计数（30→44）、首页 fallback 文案；`tests/*` 中写死的平台计数须同步更新。
7. **奖励口径差异已标注**（BingX 7,700 vs 5,685+ USDT；CoinEx 100 vs 159 USDT；Duelbits 免费旋转门槛两版；Rollbit 返水 15% vs 10%；FortuneJack 现金匹配冲突版；Sportsbet.io 体育流水 10x vs 25x；dYdX 资格门槛 $10 vs $10,000；Jupiter 抽成 2.5% vs 20%；Lighter 结算币种 USDC vs LIT；Gamdom 40% vs 25%）：上线前建议最后一次浏览器复核，确认官方当前页面数字。
8. **GMGN 相关**：GMGN 已下线（migration-010），其原 Affiliate 入口 `docs.gmgn.ai/index/referral-link`（10–30%）与 ToS 18.1 合规风险（禁止在商业网站发布推荐链接）随之下线，不再适用。
