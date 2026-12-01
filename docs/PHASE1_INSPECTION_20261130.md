# JB8.ai 五阶段整改 · 第一阶段检查报告（只读，未改代码/未动 D1/未部署）

检查时间 2026-11-30，项目 `~/workspace/jb8-ai`，线上 D1 只读查询。以下每项均给出文件:行与核查依据。

---

## (a) 广告系统

### A1. 广告位现状（5 个插槽，全部存在）

| 插槽 | 插入位置 | 备注 |
|---|---|---|
| A | `app/[locale]/explorer/result/page.tsx:1308-1309`（地址详情右侧栏），仅 `type=address` 时渲染 | 桌面 `lg:grid-cols-[minmax(0,1fr)_300px]`；移动端 aside 排在内容之后，无移动端专属形态 |
| B | `app/[locale]/(home)/page.tsx:480-483`（首页最底部，全端） | 这就是指令要求删除的“首页底部独立广告位” |
| C | `app/[locale]/apps/[category]/page.tsx:655-657`（分类页横幅） | |
| D | 平台详情页 `:417`、`components/SiteDetail.tsx:94`、文章详情 `components/Top5CasinosArticle.tsx:238-240` | 同一插槽被三处共用 |
| E | 首页 `:486-488`，`md:hidden`（仅移动端） | 与 B 在同一页上下相邻 |

渲染组件 `components/AdSlot.tsx`（服务端外壳）+ `components/AdSlotClient.tsx`（曝光 IntersectionObserver 阈值 0.5、点击 POST `/api/ads/click`、`rel="sponsored nofollow noopener"`、顶部有 Sponsored 标注）。无有效投放时返回 null、不留空白。**全站不存在底部悬浮广告组件**（grep `fixed bottom` / `sticky bottom` 零命中）；存在的只有弹窗 `components/PopupAd.tsx`（见 A4）。

### A2. 图二“同一广告出现两次”的真实原因——已定位

首页同时挂了 B（全端）和 E（仅移动端）两个独立插槽。取数函数 `lib/content.ts:642-680` 的 `d1AdForSlot` 是**按插槽独立选一条**（`ORDER BY priority DESC … LIMIT 1`），**没有任何跨插槽去重、没有设备端过滤、没有频次检查**。线上 D1 实测：B 与 E 各有 9 条“TOP5 专题”活动（每语言一条，priority 20，状态 active，device 全部是 `all`），创意标题同为“2026年亚洲五大在线赌场评测”，优先级高于 TEST 活动（priority 10）。因此手机端 B、E 各自选中同一创意，同一张卡连续渲染两次；桌面端 E 被 `md:hidden` 隐藏，只出现一次。**不是文章卡片与广告卡片同源**（首页官方帖区 P2-2 已做 slug 去重，文章卡片是纯文字、无图的另一形态），**是两个插槽重复插入同一创意**。

### A3. 两条投放路径分叉——去重/频次/设备端能力存在但未被渲染路径使用

- **渲染路径**（`AdSlot → lib/content.ts getAdForSlot → d1AdForSlot`）：只校验插槽 active、活动 `status='active'`、创意 `approved`、时间窗、locale。**不查 `device`、不查 `max_impressions/max_clicks`、不查 `freq_cap_per_day`、不做任何去重**。D1 报错时回退静态示例（`staticAdForSlot`，`lib/content.ts:323`），但示例数组 `ADS_SAMPLE` 已清空，实际回退为 null。
- **API 路径**（`lib/ads.ts:390-483 serveAd`，供 `/api/ads/serve`、`/api/ads/impression`、`/api/ads/click` 调用）：校验设备端（`device='all' OR =?`）、`max_impressions/max_clicks`（查 `ad_events` 计数）、广告主 active、locale 优先排序。**渲染不走这条路，所以这些能力在线上实际不生效**。
- `freq_cap_per_day` 列存在于 `ad_campaigns` 表，但**两条路径、任何一处代码都不读取它**；线上全部活动的 `freq_cap_per_day / max_impressions / max_clicks 均为 NULL`。曝光/点击去重只靠 `ad_events.dedupe_key` 唯一键 + `lib/ads.ts` 的进程内内存 Set（单 Worker 实例内有效）。

### A4. 弹窗与后台

- 弹窗：`components/PopupAd.tsx` + `lib/popup.ts`，默认延迟 5 秒、每天最多 1 次（localStorage + Cookie 双写 + 服务端 `popup_events` 频控）、位置 center / bottom-right 二选一、“今天不再显示”复选框。线上 `popup_ad` 只有 1 条弹窗 × 9 语言行，全部 `enabled=1`、`position=center`、`delay_seconds=5`、`frequency=day`、`pages=all`、`devices=all`，标题即 Top-5 专题；**无 ru 行**。弹窗与未来悬浮广告之间**无任何互斥/协调逻辑**。
- 后台 `app/admin/ads/page.tsx`：slots / advertisers / creatives / campaigns / report / schedule 六个 Tab，活动表单含名称、插槽、创意、状态、起止时间、priority、weight、device、locale、country。**缺失：频次上限、曝光/点击上限字段不在表单里（`CAMP_EMPTY` 无此三项）；无广告预览功能（全文件 grep preview/freq_cap/max_impressions/max_clicks 零命中）**。创意图片是 `image_url` 文本字段。
- 趣社区置顶横幅：`app/[locale]/community/_components/BannerAd.tsx` 存在，`COMMUNITY_BANNER` 插槽 active=1，但其唯一活动 `camp-test-community-banner` 状态为 `paused`，当前不渲染。

---

## (b) 区块链浏览器

### B1. 结构

- 首页 `app/[locale]/explorer/page.tsx`（247 行）：链芯片（前 6 条）+ “更多链” `<details>` 下拉（**不可搜索**）；搜索框为普通 GET 表单（**无搜索建议、无历史记录、无错误提示**）；每链一张卡片，只含最新区块高度 + “试一试”示例地址。**无“最新区块 / 最新交易 / 热门代币”模块**；数据源只写链名，无逐卡更新时间。
- 详情页 `app/[locale]/explorer/result/page.tsx`（1,736 行，地址/交易/区块/代币四种详情 + 三页签 + 筛选 + 分页全塞在一个文件）。
- 搜索识别：`lib/chains/types.ts:474 detectQuery20` + `:561 matchChainsForQuery`，地址/哈希/高度/合约格式识别已实现（P1 E-1）；歧义输入进选链页；无法识别时按输入形态给格式提示（结果页内）。结果页链切换器是 21 条链的 `flex-wrap` 药丸行（不兼容的置灰加删除线 + 折叠说明），切换时重置到第 1 页并清空全部筛选（`:925`）。
- 数据来源与更新时间：每种详情底部都有 `SourceLine`（`:524`）“数据来源：X · 更新于：时间”，存在。字段缺失用 `labels.noData`（“—/暂无”）展示；`notSupported` 标注机制存在（`types.ts:391,427`），如 EVM 无 key 时 `["tx-list"]`、Aptos `["holders"]`、NEAR `["tx-count"]`、Polkadot `["tx-list","tx-lookup"]`。

### B2. 各详情页缺口

- **地址详情**：资产总览卡、地址 + 复制按钮、原生余额、notes、垃圾币警告（默认折叠的 `<details>`，P1 E-4）、持仓（原生 + 各代币，每行可展开）、三页签（交易 / 代币转账 / 代币余额）、代币筛选 chips、`FilterForm`（6 个字段**常驻展开**，无“高级筛选”折叠）、交易表、累计“加载更多”、CSV 导出。持仓**无排序/搜索/分页**；垃圾币只打标记、不默认隐藏。
- **交易详情**：哈希、状态、区块、时间、发送方、接收方、金额、手续费。**无确认数、无事件/日志、无代币转账列表**。
- **代币详情**：名称、符号、标准、合约、精度、供应量、持有人数。**无持有人列表、无转账记录**。
- **区块详情**：高度、哈希、时间、交易数、extra。**无区块内交易列表**。
- **持仓/余额页签**：`min-w-[560px]` 纯表格，**无排序/搜索/分页**。

### B3. 分页逐项核查（真实 / 假）

统一入口 `lib/chains/index.ts:147 queryChain20`：UI 只有“加载更多”累计模式（第 N 页时并行取第 1..N 页合并、按哈希去重）、“收起”回第 1 页；**无页码、无上一页/下一页、无上游总数**；上限默认 10 页（后台 `explorer_tx_max_pages` 可配，超限显示 `pageLimitNote`）；带筛选时只扫描前 10 页（100 笔）窗口，窗口外历史不进筛选（`filterScanLimited` 文案如实标注，筛选后“总数”只是窗口内数量，不是真实总数）。CSV 导出恒为第 1 页 10 笔（已用文案说明）。

| 分页项 | 结论 | 依据 |
|---|---|---|
| 首页最新区块 / 最新交易 | **无此模块，无分页** | 首页只有每链最新高度 |
| 地址交易（txs 页签） | **按链分化，见下** | |
| ├ TRON | **真实**：TronGrid fingerprint 游标逐页 | `lib/chains/wrapped.ts:412-462`；总数走 Tronscan，限流时为 null 并注明 |
| ├ BTC / LTC | **真实**：Blockchair offset 分页，真实 `n_tx` 总数 | `lib/chains/utxo.ts:310-349`，`hasMore = offset+len < total` |
| ├ DOGE | **真实**：BlockCypher `before` 游标 | `lib/chains/index.ts` 注释载明游标去重 |
| ├ XRP | **真实**：`account_tx` marker 分页 | `lib/chains/xrp.ts:200-234`，`txHasMore = marker 存在` |
| ├ Cardano | **内存切片**：Koios 取回全量地址交易后内存 `slice` | `lib/chains/cardano.ts:141-146`；数据真实，但不是服务端/游标分页 |
| ├ EVM ×7（ETH/BSC/ARB/OP/POL/Base/AVAX） | **假——只有第 1 页** | `getAddress` 根本不接收 page 参数；`lib/chains/evm.ts:180` 写死 `page=1&offset=10`；`txHasMore=false`（`:280`）；总数仅在不足 10 笔时才知道（`:266-267`）。“加载更多”永不出现，永远只看最新 10 笔。且无 `ETHERSCAN_API_KEY/BSCSCAN_API_KEY` 时交易列表直接 `notSupported`（仅余额） |
| ├ TON / SUI / Aptos / NEAR / Cosmos / Stellar / Solana | **假——只有前 10 笔** | `txHasMore=false` 写死（`ton.ts:5` 注释“分页暂不支持”；`sui.ts:168`；`aptos.ts:176`；`near.ts:191` 且 `page=1` 写死；`cosmos.ts:127`；`stellar.ts:158`；`wrapped.ts:1136`） |
| └ Polkadot | **无交易列表** | `notSupported: ["tx-list","tx-lookup"]` |
| 代币转账（token 页签） | 与地址交易同机制；TRON 有独立 TRC-20 游标列表，其余链从交易列表派生 | 同上 |
| 持仓 / 代币余额 | **无分页**（也无排序/搜索） | 全量渲染 |
| 区块交易 | **无列表，无分页** | BlockResult 无交易区 |
| 代币持有人 | **只有数量，无列表，无分页** | TokenResult 仅 `holders` 数字 |
| 搜索结果 | 无独立列表页（搜索直达详情），无分页 | — |

补充：内存缓存 30 秒（`queryChain20` 内 `Map`）；查询日志写 `browser_query_logs`；时区切换（UTC/本地）已存在（`ExplorerTime.tsx`，localStorage `jb8-explorer-timezone`）。

---

## (c) Web3 App

### C1. 总览页与分类页

- `/apps` 总览（`app/[locale]/apps/page.tsx`）：4 张分类卡（含平台数）、搜索框（GET 到 `/search`，**无站内即时筛选**）、推荐区（`featured` 前 8 名）、右侧点击榜（桌面右栏；页头注释称 H5 为折叠块，本轮未逐行核对该组件）。**无公链/类型/语言/地区/功能筛选；无排序控件**。
- 分类页（`app/[locale]/apps/[category]/page.tsx`）：排序 `?sort=`（rating / clicks / latest / name，默认 rating；`lib/platform-sort.ts`：评分 → sort_order → 评价数）、搜索 `?q=`（名称/别名/标签加权）、标签筛选 `?tag=`、Fun Web 子类目筛选、最多 3 个平台对比。**无公链/语言/地区/功能筛选；无“推荐”排序**。
- 搜索：`lib/search.ts` 加权匹配（精确/别名/前缀/子串/容错/分类/文本），覆盖名称、别名、tagline、描述——搜索能力存在。

### C2. 卡片、详情、评分、榜单

- `PlatformCard.tsx`：Logo、名称、简介、奖励行、标签、分类 chip、18+ 徽章、星级、评价数、浏览/热度/点击、“查看详情”、对比入口。**缺失：无“推荐/推广”标记（推荐区与自然列表在卡片上无法区分）；卡片上无官网直达链接；无支持链；无风险信息（除 18+）**。
- 评分：`lib/ratings.ts:268-269`，真实 approved 评价 < 5 条 → `rating null`，卡片渲染**空星星 `☆☆☆☆☆`**（`PlatformCard.tsx` Stars，`aria-hidden` 占位）+ “评价不足”文字一次。`DEFAULT_RATING=5.0 / DEFAULT_REVIEW_COUNT=10` 只供后台读取。**指令的新规则（默认 35 人真实模拟评分；无评分显示“暂无评分”、绝不显示空星星）均未实现；“暂无评分”文案不存在于评分渲染路径**（`strings.noRating` 已定义但未被渲染分支使用）。
- 详情页（`app/[locale]/platform/[slug]/page.tsx`）：Logo、简介、官网/推广链接（`/api/affiliate/click`，无推广时兜底官网）、奖励区、FAQ、详情区（`lib/detail-sections.ts` 仅三节：eligibility / guide / risk，DB 行优先）、广告位 D。**无结构化的“支持链 / 语言 / 地区限制 / 功能特点”字段**（地区与年龄限制只存在于 risk/eligibility 的自由文本里）；详情页未见结构化“更新时间”展示（卡片有 `updatedAt` 行）。外链：直接使用 D1 `officialUrl`，**本次未检索到外链有效性校验机制**。
- 点击榜单：`lib/leaderboard.ts:162-186 getLeaderboard`，真实 `platform_clicks`，按 `viewer_hash+day` 去重，只取 `active=1` 且未删除的平台；有 `minClicks` 门槛与 `leaderboard_overrides`（隐藏/置顶）。**无分类白名单、无内容安全审核**（全文件 grep whitelist/allowlist/audit/review/approved/eligible 零命中）；任何达标的在营平台（含赌场）均可上榜。Fun Web 站点在独立表，不会经此查询上榜。

---

## (d) 导航与多语言

### D1. 双语导航——位置已定位

`components/Header.tsx`：桌面导航与手机汉堡菜单**都显式渲染双语**（代码注释即写“中英双语”）：主标签 `item.label` + 英文小字 `item.labelEn`（`labelEn !== label` 时渲染）。手机菜单同款（`ms-2` 英文后缀）。“Web3 App”单语是因为 D1 `nav_items` 的 apps 行 9 个语言的 label 全是 "Web3 App"，`labelEn === label`，第二行不渲染——机制上已符合指令对 Web3 App 的例外。

- D1 `nav_items`：4 行全 `visible=1`（home / community / apps / explorer）；`labels` 为 JSON。explorer 行有 ru 标签（`Обозреватель блокчейна`），其余 3 行**无 ru 标签**（仅 9 语言）——ru 导航存在缺口。
- 修复点：`Header.tsx` 桌面导航块 + 手机菜单块的 `bilingual` 渲染分支（及 `labelEn` 取值来源 `lib/site-config.ts getNavItems`）。

### D2. 语言判定与 RTL

- `lib/i18n.ts`：`LOCALES` 现为 **10 项（含 ru，`locales/ru.json` 已存在，文件注释称 AI 初稿待母语审校）**——与指令所说的 9 语言不一致；`vi.json` 仍在仓库但不在 `LOCALES` 内。`resolveLocale`：Cookie `jb8-locale` > Accept-Language > en，**用户选择优先于浏览器自动识别——已实现**；`persistLocaleChoice` 写 localStorage + Cookie；切换保留当前路径与查询串（`replaceLocaleInPath`）。
- `<html lang>` 冷访问不一致**仍存在**：`app/layout.tsx:29-52`，根布局拿不到 `[locale]` 参数，lang 按 Cookie > Accept-Language > en 推断（与 URL locale 可能不一致）；彻底修复需中间件架构改动（`proxy.ts` 已删）。
- RTL：`app/[locale]/layout.tsx:134-135`，`lang={locale}`、`dir={locale === "ar" ? "rtl" : "ltr"}`，`rtl.css` 已引入——接线存在；导航/表格/表单/图标/数字/弹窗的镜像完整度**本轮未逐项核对**。
- 词典：`getDictionary` 按语系兜底（中文→zh-CN，其他→en），不向非中文页漏中文。页面主体混语言：浏览器结果页、筛选、分页、弹窗文案均走词典；平台 tagline/描述走 D1 翻译（缺译回退 en）。

---

## (e) 移动端布局（结合图三）

### E1. 图三红圈：资产总览卡右侧留白——根因定位

`app/[locale]/explorer/result/page.tsx:955-1000`：总览卡是 `flex flex-wrap items-end justify-between gap-4`；左侧是总资产大字 + 币价行，右侧是 `<dl className="grid shrink-0 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">`，内容只有链名、交易笔数等 2–3 项短字段。手机端（<sm）该 dl 为单列且 `flex-wrap` 使其换到下一行，**卡片上半行右侧无任何内容填充**，即红圈处的大片留白。根因是 flex 两端分布 + 右侧信息块内容过少，非容器宽度或横向溢出。

- 同页其他移动端问题：复制按钮 `result/CopyButton.tsx` 为 `text-xs … text-blue-600 hover:bg-blue-50`（浅色主题蓝字落在深色卡上，对比度低、仅 `px-2 py-0.5`，触摸高度不足）——“按钮不突出”属实；交易表 `TxTable` 为 `min-w-[880px]` 9 列、`text-[13px]` 横向滚动表（`:558-560`），**不是信息卡片**——“字体极小、列拥挤”属实；余额页签表 `min-w-[560px]` 同样横向滚动；链切换器 21 颗药丸 `flex-wrap` 挤成两行密集小按钮；筛选表单 6 字段常驻展开，无折叠。
- 图三顶部标题左缘截断：静态检查**未定位到具体溢出元素**——`app/globals.css:24-27` 与 `app/layout.tsx:49` 均有 `overflow-x: hidden`，全部宽表都在 `overflow-x-auto` 容器内；该现象需真机复现确认，本轮不作定论。
- 其他：`.card` 全端 `p-5`（`app/globals.css:99`），移动端内边距未收窄；首页 LogoTrack 移动端停动画改横向滑动（`globals.css:82`）；Header 移动端一行内有 Logo、语言按钮、通知铃、登录、汉堡共 5 个交互元素。

---

## 可直接复用的已有功能（实施轮不必重造）

- 广告：`AdSlot/AdSlotClient`、`/api/ads/*`、后台广告 CRUD 与报表、`lib/ads.ts serveAd` 的设备端/上限校验、弹窗 1 天 1 次机制（localStorage + Cookie + 服务端频控）。
- 浏览器：`detectQuery20/matchChainsForQuery` 格式识别、`notSupported` 标注、`SourceLine`（来源 + 更新时间）、`queryChain20` 累计分页 + 筛选扫描 + 后台分页配置、时区切换、垃圾币标记与折叠。
- Web3 App：分类页排序/搜索/标签/对比、加权搜索、`getEffectiveRatings` 真实聚合 + 手动锁定、榜单真实点击引擎 + 覆盖配置。
- 语言：`resolveLocale` 优先级、`replaceLocaleInPath`、`dir=rtl` 接线、词典兜底。

---

## 按指令五阶段分组的问题总表

### 第一阶段（检查）遗留

| # | 问题 | 位置 |
|---|---|---|
| 1-1 | 图三标题左缘截断无代码级根因，需真机复现 | explorer result 页 |

### 第二阶段（浏览器）

| # | 问题 | 位置 / 现状 |
|---|---|---|
| 2-1 | 顶部搜索无建议、无历史、无首页错误提示 | `explorer/page.tsx` 表单 |
| 2-2 | 链切换器不可搜索；结果页 21 颗药丸挤成密集行 | `explorer/page.tsx`；`result/page.tsx:909` |
| 2-3 | 首页无最新区块/最新交易/热门代币模块 | `explorer/page.tsx` 仅每链最新高度 |
| 2-4 | 交易详情无确认数、无事件/日志、无代币转账列表 | `TxResult` |
| 2-5 | 代币详情无持有人列表、无转账记录；区块详情无交易列表 | `TokenResult` / `BlockResult` |
| 2-6 | 持仓/余额无排序/搜索/分页；垃圾币仅标记不隐藏 | 持仓区、`HoldingRow` |
| 2-7 | EVM ×7 与 TON/SUI/Aptos/NEAR/Cosmos/Stellar/Solana 地址交易无分页（仅最新 10 笔）；EVM 无 key 时交易列表直接不可用 | 见 B3 表 |
| 2-8 | Cardano 分页为全量取回后内存切片，非服务端/游标分页 | `cardano.ts:141-146` |
| 2-9 | 筛选只扫前 10 页窗口；CSV 导出恒为第 1 页 10 笔（已文案说明） | `index.ts` 扫描模式；`result/page.tsx:125-131` |
| 2-10 | 地址总览卡右侧留白（图三红圈）；复制按钮小且对比度低；交易表 9 列横向滚动、字小 | `result/page.tsx:955-1000`；`CopyButton.tsx`；`TxTable` |

### 第三阶段（Web3 App）

| # | 问题 | 位置 / 现状 |
|---|---|---|
| 3-1 | 总览页无筛选/排序；分类页无公链/语言/地区/功能筛选 | `apps/page.tsx`；`apps/[category]/page.tsx` |
| 3-2 | 推荐与自然列表在卡片上无区分标记；卡片无官网链接、无支持链、无风险信息 | `PlatformCard.tsx` |
| 3-3 | 无评分时显示空星星 `☆☆☆☆☆`；“35 人模拟评分”默认与“暂无评分”均未实现 | `lib/ratings.ts`；`PlatformCard.tsx` Stars |
| 3-4 | 详情页无结构化支持链/语言/地区限制/功能特点/更新时间字段 | `platform/[slug]/page.tsx`；`detail-sections.ts` 仅 3 节 |
| 3-5 | 点击榜单无分类白名单、无内容安全审核 | `lib/leaderboard.ts` |
| 3-6 | 外链有效性校验未见实现 | 详情页直用 D1 `officialUrl` |

### 第四阶段（广告 + 导航/语言）

| # | 问题 | 位置 / 现状 |
|---|---|---|
| 4-1 | 同一 Top-5 广告在手机首页出现两次（B + E 双插槽，无去重） | `home/page.tsx:480-488`；`content.ts:642-680` |
| 4-2 | 无全站底部悬浮广告；弹窗与悬浮广告无互斥协调 | 全站无 `fixed bottom` 组件 |
| 4-3 | 渲染路径绕过设备端/上限/频次校验；`freq_cap_per_day` 全库 NULL 且无代码读取 | `content.ts` vs `lib/ads.ts serveAd` |
| 4-4 | 后台广告无频次/曝光/点击上限设置、无预览 | `app/admin/ads/page.tsx` |
| 4-5 | 首页底部广告位 B 仍存在（指令要求删除） | `home/page.tsx:480-483` |
| 4-6 | 浏览器右侧广告 A 移动端无专属形态（仅排到内容后） | `result/page.tsx:1308-1310` |
| 4-7 | 导航双语并列（桌面 + 汉堡菜单），除 Web3 App 外均需改单语 | `Header.tsx` 两处 `bilingual` 分支 |
| 4-8 | `nav_items` 3 行缺 ru 标签；`<html lang>` 冷访问不一致；代码已是 10 语言（含 ru）与指令 9 语言不一致 | D1 `nav_items`；`app/layout.tsx:29-52`；`lib/i18n.ts` |

### 第五阶段（PC / Android / iOS 回归）

| # | 问题 | 位置 / 现状 |
|---|---|---|
| 5-1 | 交易表/余额表移动端为横向滚动宽表，非信息卡片 | `TxTable`、`balances` 表 |
| 5-2 | 筛选区常驻展开，无“高级筛选”折叠 | `FilterForm` |
| 5-3 | `.card` 移动端内边距未收窄；复制按钮触摸目标过小 | `globals.css:99`；`CopyButton.tsx` |
| 5-4 | 汉堡菜单与中文手机版式、弹窗真实视觉、H5 serve 均未在真机验证（历史遗留） | — |

**未核实项（本轮未做，不作结论）**：图三左缘截断的真机复现；EVM 浏览器 API Key 在生产环境的实际配置状态（代码路径明确依赖 key，但密钥本身不在检查范围内）；ar RTL 各组件镜像完整度；外链巡检是否存在于计划任务中。
