# JB8.ai 已知遗留项核查报告（C 组）

- 核查时间：2026-11-28 02:55–03:25 CST（线上检查时刻约 2026-11-27 18:55–19:25 UTC）
- 线上版本：任务给定的当前版本 8a1091bf；核查时 `/api/health` 返回 200 `{"ok":true,"chains":21,"platforms":44,"locales":9}`
- 核查方式（只核查，不部署、不动线上 D1、不改线上数据）：
  - 线上 D1 只读查询（`scripts/d1-exec.py --command "SELECT …"`，全部为 SELECT）
  - 线上页面 / 接口 curl 抓取（`https://jb8-ai.tronglanh39.workers.dev`）
  - 代码阅读核对（`app/`、`lib/`、`database/`、`docs/`）
  - 外部复核仅用于第 6、7、9 项的事实核对（公开搜索结果）
- 结论图例：✅ 已解决　⚠️ 未完全解决（有明确缺口）　❓ 需用户定

## 总览

| # | 遗留项 | 结论 |
|---|--------|------|
| 1 | Fun Web 子类目后台管理面板 | ⚠️ 未完全解决：面板与接口基本接通，仅 1 处缺口（新增时填不了九语言名） |
| 2 | 首页行情板与奖励精选区顺序 | ✅ 已解决：行情在奖励之上（配置 + 代码 + 线上 HTML 占位顺序三方一致） |
| 3 | 已下线三站 + GMGN 的详情页呈现 | ⚠️ 未完全解决：内容层面已下线干净，但详情页 HTTP 状态是 200 而非 404，且服务端直出为空白骨架 |
| 4 | TikTok / YouTube 的 communities.url | ✅ 已解决（TikTok 部分）；YouTube 占位链接仍在，属已知待用户替换项 |
| 5 | Gate.io 操作指引 2026-12-04 到期 | ⚠️ 未完全解决：内容现状正常，但无任何到期机制，到期后仍照常展示 |
| 6 | Rollbit / FortuneJack 品牌主色占位值 | ⚠️ 未解决：仍为未核实的暂用值 |
| 7 | FortuneJack 奖励有效期 14 天 vs 7 天 | ⚠️ 未完全解决：14 天与当前主流评测一致，可保留，但缺官方源、文案未区分两种期限 |
| 8 | BK8 流水 25x vs 35x | ✅ 已解决（按“标注分歧、以官网为准”口径） |
| 9 | Jupiter / Phemex / CoinEx 标签待复核 | ⚠️ 未解决：三家均缺真实产品的对应标签 |
| 10 | Phemex Affiliate 入口 | ✅ 已解决（字段现状正常，兜底生效；等用户自己加链接） |
| 11 | FAQ Q2 披露句统计 | ❓ 需用户定：396 行（44 平台 × 9 语言），只统计、未改动 |

---

## 1. Fun Web 子类目后台管理面板 ⚠️ 未完全解决

**原遗留**：此前只测过 API 层，面板本身未在浏览器里点过。

**核查方法**：通读 `app/admin/platforms/page.tsx`（Fun Web 子类目专区 + 平台表单归属勾选）与三条 API 路由（`app/api/admin/fun-web-subcategories/route.ts`、`[id]/route.ts`、`assign/route.ts`），逐按钮核对调用关系；D1 实查子类目现状。

**已接通（代码层面全部闭环）**：

| 面板操作 | 调用的接口 | 后端实现 |
|---|---|---|
| 列表加载（含站点数、缺译语言） | `GET /api/admin/fun-web-subcategories` | 查 `fun_web_subcategories` + 翻译表，返回 `names` / `missing_locales`；表不存在时返回 `migration_missing: true`，面板显示“请先应用 migration-019”提示，不阻塞整页 |
| 新增子类目 | `POST /api/admin/fun-web-subcategories` | 校验 slug、写主表 + 翻译行、记审计、`revalidateFunWebList()` 失效各语言 `/apps/fun-web` 缓存 |
| 改名 / 翻译（9 语言 Tabs） | `PATCH /api/admin/fun-web-subcategories/[id]` | 改英文标准名、排序、显隐、各语言名（某语言传空 = 删除该翻译行，前台回退英文）；记审计 |
| 启用 / 停用 | `PATCH …/[id]`（仅 `active`） | 同上 |
| 删除 | `DELETE …/[id]`（经二次确认弹窗） | 守卫：仍有关联未软删除站点的拒绝删除（409，需先移走归属或隐藏）；无站点时删主表 + 翻译 + 残留归属行；记审计 |
| 平台表单“所属子类目”多选 | `GET …?platform_id=`（读当前归属）+ 保存平台时 `POST …/assign`（全量替换） | 仅 `fun-web` 分类平台可挂；子类目 id 须存在；记审计；失效列表页与详情页缓存 |
| 站点数 / 缺译栏展示 | 列表接口返回 `platform_count` / `missing_locales` | 面板如实展示 |

**D1 现状**：4 个子类目全部启用——`adult-video`（5 站）、`movies-tv`（0 站）、`vpn`（2 站）、`sports-live`（1 站），与前台一致。

**未接通 / 缺口（1 处）**：

- **新增表单填不了九语言名**。面板新增表单只有三个字段（slug、英文标准名、排序，`subForm = { slug, name, sort_order }`，`app/admin/platforms/page.tsx:54,587-591`），提交时不传 `names`；而 `POST` 接口本身是支持 `names` 的。结果：新建子类目九语言翻译全缺，前台全部回退英文标准名，必须建好后再点“改名 / 翻译”逐语言补。修复建议：在新增表单加九语言名输入（至少 zh-CN + en），或新增后自动打开翻译编辑框。

**次要观察（不算缺口）**：

- 排序只有数字输入框，无上下移动按钮——与“平台分类”管理一致，可接受。
- 平台表单里的子类目复选框显示英文标准名 + slug，未显示当前语言译名，不影响使用。

**修复建议**：补新增表单的九语言名输入；其余按钮已接通，无需动；浏览器点按验证仍建议由有后台权限的人走一遍（本组无浏览器操作权限，未实际点击）。

---

## 2. 首页行情板与奖励精选区视觉顺序 ✅ 已解决

**核查方法**：D1 查 `page_layouts`、读 `app/[locale]/page.tsx` 渲染逻辑、抓线上首页 HTML 分析 Suspense 占位顺序。

**证据（三方一致）**：

1. **配置层**：D1 `page_layouts` 表 `page='home'`、`status='published'`，`modules = ["search","partners","prices","rewards","official","community"]`——`prices`（行情）在 `rewards`（奖励精选）之前。
2. **代码层**：`app/[locale]/page.tsx` 按 `layoutModules.map(...)` 顺序渲染（注释亦写明默认顺序“搜索 → Partners → 价格 → 奖励 → 官方帖 → 社区”）；奖励区只取后台配置分类（默认 cex / dex / casino，Fun Web 不进精选区）。
3. **线上 HTML 层**：首页 HTML 的 Suspense 占位顺序即视觉顺序——行情占位 `B:2`（fallback 为 `aria-label="Loading prices…"` 的行情骨架屏）位于字节 19098，奖励占位 `B:3`（通用卡片骨架）位于字节 22197；行情内容段 `S:7`（`aria-label="实时行情"`）经 `$RC("B:7","S:7")` 填入嵌套在行情段内的占位。行情段在奖励段之前。

**注意一个易误读的点**：原始 HTML 字节流里奖励内容段 `S:3`（字节 161131）先于行情内容段 `S:7`（字节 175039）到达——这只是 React 流式渲染的到达先后，不是视觉顺序；最终 DOM 顺序由占位顺序决定，仍是行情在上。

**附加观察**：`system_settings` 中未查到 `home_*` 配置键（`LIKE '%home%'` / `'%layout%'` 均 0 行），奖励精选分类按代码默认值 cex / dex / casino 生效，与用户决定一致；不是缺陷。

**修复建议**：无。

---

## 3. 已下线三站（Brazzers、JavDB、OnlyFans）与 GMGN 的详情页呈现 ⚠️ 未完全解决

**核查方法**：D1 查四站行状态；curl 线上详情页、搜索页、`/api/apps/platforms`、Fun Web 分类页。

**内容层面 ✅ 已解决**：

- D1：四站全部 `active=0` 且有 `deleted_at`——Brazzers / JavDB / OnlyFans 为 `2026-11-27 16:32:00`，GMGN 为 `2026-11-27 13:46:56`。
- 详情页内容：`GET /zh-CN/platform/{brazzers,javdb,onlyfans,gmgn}` 均走 `notFound()`（`app/[locale]/platform/[slug]/page.tsx:67`，查不到平台即 404 分支），正文无任何平台信息。
- 搜索无结果：站内搜索页 `/zh-CN/search?q=brazzers` 显示“搜索 "brazzers" 共找到 0 条结果 / 未找到相关结果”；`/api/apps/platforms?locale=zh-CN&q=brazzers` 与 `q=gmgn` 均返回 `{"ok":true,"items":[]}`。
- 分类计数不含它们：D1 未删除平台按分类计数为 cex 15、dex 13、casino 16、fun-web 8，共 52 站；GMGN 已不在 DEX 计数内。`/zh-CN/apps/fun-web` 全页无 Brazzers / JavDB / OnlyFans / GMGN 字样。

**未解决：HTTP 状态与服务端直出 ❌**：

- 四站详情页（含对照组：一个随机的不存在 slug）HTTP 状态均为 **200**，不是 404。
- 服务端直出的 HTML `<main>` 区只有一段 `animate-pulse` 骨架屏（`<template data-dgst="NEXT_HTTP_ERROR_FALLBACK;404">`），剥离 `<script>` 后可见正文只剩页头 + 页脚（297 字符），**没有“页面不存在”文字、没有“返回首页”链接**。
- 404 界面（`app/[locale]/not-found.tsx` 的 “404 / 页面不存在 / 返回首页”）只存在于 RSC 数据载荷中，需浏览器 JS 水合后才渲染。真实浏览器用户大概率能看到 404 页，但爬虫 / 无 JS 访问看到的是空白页 + 200 状态。

**定性**：这是全站 `notFound()` 的共性表现（任意不存在的 slug 都一样），不是四站独有；疑似 OpenNext / Workers 下 `notFound()` 状态码未正确透传，需排查确认，不宜直接断言成因。

**附带发现（GMGN 残留推广链接）**：GMGN 软删除行的 `affiliate_url` 仍保留旧 UTM 占位链接 `https://gmgn.ai?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-gmgn`。清理轮“占位 affiliate_url 44 → 0”只覆盖了在营平台；该行现无前台出口，但若将来误恢复，将直接上线一条假推广链接。建议清空该字段，或在恢复接口加校验（恢复时 affiliate_url 为空或须重新审核）。

**修复建议**：

1. 排查并修复下线/不存在详情页返回 200 的问题（核查 OpenNext 的 `notFound()` 状态透传；或在路由层对已删除 slug 显式返回 404），并让 404 文案服务端直出。
2. 清空 GMGN 行的 `affiliate_url`（D1 一行更新，需走正常变更流程，本组未改）。

---

## 4. TikTok / YouTube 的 communities.url 值 ✅ 已解决（TikTok 部分）

**核查方法**：D1 全表实查 + 线上首页 HTML 锚点核对。

**D1 现状（`communities` 表，8 行）**：

| slug | url | enabled | note |
|---|---|---|---|
| telegram | `https://t.me/wwnn` | 1 | 真实官方链接（用户提供） |
| youtube | `https://www.youtube.com` | 1 | 占位链接：平台官方首页，待替换为 JB8.ai 官方账号链接（2026-11-28 用户授权占位） |
| x | `https://x.com` | 1 | 占位链接（同上） |
| whatsapp | `https://www.whatsapp.com` | 1 | 占位链接（同上） |
| threads | `https://www.threads.net` | 1 | 占位链接（同上） |
| **tiktok** | **NULL** | **0** | （空） |
| facebook | NULL | 0 | （空） |
| instagram | NULL | 0 | （空） |

**结论**：

- **TikTok 错地址已清空属实**：`url` 为 NULL、`enabled = 0`。前台首页只渲染 5 个社区锚点（`t.me/wwnn`、youtube.com、x.com、whatsapp.com、threads.net）；“tiktok”只出现在 RSC 数据载荷中（`"slug":"tiktok","url":null,"enabled":false`），无链接、无图标渲染。代码层亦有过滤（`app/[locale]/page.tsx` 的 `CommunitySection` 只取 `url && enabled` 的入口）。
- **YouTube 仍为占位链接**（`https://www.youtube.com` 平台官方首页，已启用、前台可点）：属用户授权的已知待办，待用户提供 JB8.ai 官方 YouTube 账号链接后替换，不是缺陷；X / WhatsApp / Threads 同为占位，一并待用户替换。

**修复建议**：无（TikTok 项已闭合）；YouTube 等占位链接等用户提供真实账号链接后在后台替换。

---

## 5. Gate.io 操作指引 2026-12-04 到期 ⚠️ 未完全解决

**核查方法**：D1 查 `platform_detail_sections` 与 `platform_rewards` 的 Gate.io 行；读 `lib/detail-sections.ts` 回退逻辑；curl 线上 `zh-CN` 与 `fr` 详情页；查奖励过期机制代码。

**内容现状（正常）**：

- 指引内容为 Gate App 迎新活动操作步骤，文内写明“本次核实活动：2026-11-20 至 2026-12-04 UTC”，活动期限与全部条件以官方公告为准。
- D1 `platform_detail_sections` 中 Gate.io 的 `guide` 区只有 **2 行**（`en`、`zh-CN`，均为 `published`）；其余 7 语言无 D1 行，走 `lib/detail-sections.ts` 的代码内覆盖（`getDetailSectionsForPlatform`：D1 行优先 → 代码覆盖 → 类别模板；代码内含 9 语言 Gate.io 指引）。
- 线上验证：`/fr/platform/gate-io` 与 `/zh-CN/platform/gate-io` 均含 `2026-12-04`（各命中 2 处），回退链路实际生效。
- Gate.io 奖励行 9 语言均为 `published`（`verified_at='2026-11-27'`，`source_url='https://blockchainhub.net/gate-com-referral-code/'`）。

**到期后表现（问题所在）**：

- **没有任何到期机制**。`platform_rewards` 表无 `expires_at` / 结束日期字段；公开读取只按状态过滤（`PUBLIC_STATUS_FILTER = status IN ('published','pending_verification','ended','no_activity')`，`lib/rewards.ts:210`），代码中无任何拿 `verified_at` 或文案日期与当前日期比较的逻辑。2026-12-04 过后，该指引与奖励行仍以 `published` 状态照常展示，文案里的活动期将过期，但页面不会自动隐藏、不会自动转 `ended`、不会提示过期。
- 附带的前后台对应缺口：7 语言的指引正文目前只在代码里、不在 D1；后台面板虽支持为任意语言新建覆盖行（保存后即优先于代码覆盖），但现状是代码兜底，改文案要么改代码、要么逐语言在后台建行。

**修复建议**：

1. 在 2026-12-04 前重核 Gate.io 官方活动（新活动期或是否转为常驻奖励），更新 `guide` 区 + 奖励行并刷新 `verified_at` / `source_url`；若活动结束，把奖励行状态改为 `ended`、指引文案同步改写。
2. 评估给 `platform_rewards` 增加 `ends_at` 字段 + 到期自动转 `ended` / 前台隐藏（需用户定是否做）。
3. 把 7 语言的 Gate.io 指引行落库到 D1（后台新建覆盖行即可），消除“代码兜底”的对应缺口。
4. 顺带注意：Upbit 奖励文案中也有“奖励计划 2026-12-04 前发放”的表述，同日到期，可一并重核（不在本项范围内，仅提示）。

---

## 6. Rollbit / FortuneJack 品牌主色占位值 ⚠️ 未解决

**核查方法**：D1 查两家 `brand_color`；核对 `lib/data/brands.ts`、`database/seed-expansion-candidates-20261127.sql`、`docs/EXPANSION_CANDIDATES_20261127.md` 的标注；尝试抓取 Rollbit 官方 Logo 取色。

**现状**：

- D1：Rollbit `#FFD100`，FortuneJack `#D9A441`，与清理前一致，**未变**。
- 三处来源一致标注为**暂用值、未核实**：
  - `lib/data/brands.ts:87,90`：“品牌主色 #FFD100（暂用值，未核实——上线前须从官方 Logo 资产提取真实值并更新 brand_color 与品牌牌）”、“#D9A441（暂用值，未核实——……）”；
  - `database/seed-expansion-candidates-20261127.sql:9` 与两家种子行 `logo_source` 同样标注；
  - `docs/EXPANSION_CANDIDATES_20261127.md:145,173,207,210,220`：Rollbit“黑底 + 白字标 + 黄色 O，黄色精确色值未核实（官网 451 屏蔽……）”，FortuneJack“黑底金字……金色精确色值未核实（官网挡爬虫……）”，两处均标 `UNVERIFIED`。
- 本组复核尝试：Rollbit 官方 Logo SVG（`https://rollbit.com/static/rollbit-logo-glow-Btqk-iqM.svg`）用本机 curl 请求返回 **451**（“service is not available in your country”），仍无法下载取色；FortuneJack 官网挡爬虫、未暴露官方 Logo 文件 URL，同样无法提取。

**修复建议**：由用户或可访问两家官网的浏览器环境从官方 Logo 资产提取真实色值后，在后台平台管理把 `brand_color` 改掉，并同步更新 `lib/data/brands.ts` 与品牌牌；若用户接受以近似值上线，需由用户定夺并去掉“未核实”标注（本组不擅自定）。

---

## 7. FortuneJack 奖励有效期 14 天 vs 7 天 ⚠️ 未完全解决

**核查方法**：D1 查 FortuneJack 奖励行全文；读 `docs/REWARDS_RESEARCH_20261127.md` 的未决项记录；公开搜索多家 2026 年评测交叉核对。

**D1 现状**：

- `zh-CN` / `published` / `verified_at='2026-11-27'` / `source_url='https://fortunejackpartners.com'`。
- `body`：“娱乐场 500% 分 4 项任务免费旋转共最高 5,000 次（100%/150%/100%/150%，10 倍流水，最低 20 美元，14 天）；体育 100% 免费投注最高 200 美元（3 倍流水）。”
- `terms`：仅“具体条款以官方网站为准。”——**未写任何有效期细化**。

**外部复核（2026-11-28 搜索，多家 2026 年评测一致）**：

- 当前迎新（500%、4 项任务）：**14 天内完成全部 4 项任务**——Cryptomaniaks、CasinoBee、CCN、online.casino 四家说法一致；到账的免费旋转须 **3 天内**用完。
- **“7 天”对应的是别的奖励**：每周 Reload 奖励（40x 流水、7 天有效期）；以及通用条款中“奖金 7 天未用过期”的兜底句。不是迎新任务期限。
- 另有不同时期 / 渠道的旧口径并存（110% + 250 spins、30x / 14 天；500% + 380 spins、35x / 14 天），说明该站不同时期、不同渠道的奖励方案确实在变，单一数字难以一劳永逸。
- 研究文档 `docs/REWARDS_RESEARCH_20261127.md:21` 亦记录：“FortuneJack 免费旋转有效期仍冲突（14 天 vs 7 天 vs 无公布到期日），本次保持旧行 14 天不动。”

**结论**：站内现行 **14 天与当前主流评测一致，可以保留**；冲突的根源是“7 天”指另一项奖励、且无官方 T&C 原文佐证。真正的缺口是两点：(1) `source_url` 是联盟站（fortunejackpartners.com），不是官方 Bonus Terms 页；(2) 文案把“14 天”直接缀在免费旋转后，未区分“完成任务期限 14 天”与“到账免费旋转 3 天内用完”，易被误读为免费旋转本身 14 天过期。

**修复建议**：保留 14 天；在 `body` / `terms` 补一句区分两种期限（例：“4 项任务须在选择奖励后 14 天内完成；到账的免费旋转须在 3 天内使用，细则以官方条款为准”）；把 `source_url` 换成 FortuneJack 官方奖励条款页（须先核实官方链接，不可编造）；9 语言同步改。

---

## 8. BK8 流水 25x vs 35x ✅ 已解决

**核查方法**：D1 查 BK8 奖励行 `zh-CN` 全文。

**现状**：`terms` 已写明分歧，不编造单一数字：

> “18+；首存最低 10 美元；流水要求各来源说法不一（25x–35x），以官网条款为准；免费旋转限 Pragmatic Play 指定游戏；另有来源称国际站为按产品三选一的首存版本，请以官网实际显示为准。”

与 `docs/REWARDS_RESEARCH_20261127.md:21` 记录的“BK8 流水 25x vs 35x 已在文案中标注”一致。`official_url` 已为用户定的国际站 `https://bk8.io`。

**修复建议**：无。若用户后续拿到 BK8 官方条款原文（截图 / 链接），可再收敛为单一数字并补 `source_url`。

---

## 9. Jupiter / Phemex / CoinEx 标签待复核 ⚠️ 未解决

**核查方法**：D1 查三家现有标签及全站标签体系；公开搜索核对三家真实产品线。

**标签体系现状**：共 16 个标签（现货、合约、期权、质押、跟单、兑换、聚合器、钱包、体育博彩、真人娱乐、老虎机、直播、体育直播、成人视频、VPN、影视）。三家现有标签：

| 平台 | 现有标签 | 缺失（经外部复核确认的真实产品） |
|---|---|---|
| Jupiter（DEX） | 聚合器、兑换 | **合约**（必补）：Jupiter Perps 是旗舰产品，永续合约（SOL / ETH / wBTC，100–250x 杠杆，JLP 池做对手方）；另可补**质押**（JupSOL 流动性质押、JUP 质押参与 DAO 治理） |
| Phemex（CEX） | 跟单、合约、现货 | **质押**（必补）：PT 质押得 vePT（治理权 + 质押收益 + 手续费折扣，见 phemex.com 官方 PT 页面）；Phemex Earn 另有 ETH / SOL 链上质押 |
| CoinEx（CEX） | 合约、现货 | **质押、兑换、跟单**（均必补）：质押支持 SOL / TRX / ADA / CET 等；Swap 一键兑换；跟单交易（镜像领先交易员的合约仓位）；另有 AMM，但标签体系无 AMM 标签，不强求 |

**横向对照**：同类平台标签明显更全——GMX（合约、质押、兑换）、dYdX（合约）、Bybit / Bitget / OKX / KuCoin（跟单、合约、现货、质押等）、MEXC / Kraken（合约、现货、质押）。三家缺失的标签均已存在于标签体系内，**无需新建标签**，只须在后台补关联。

**修复建议**：在后台标签管理为三家补标签——Jupiter += 合约（+ 质押）；Phemex += 质押；CoinEx += 质押、兑换、跟单；补后复核卡片展示与 `?tag=` 筛选是否出现对应平台。

---

## 10. Phemex Affiliate 入口 ✅ 已解决（字段现状正常，兜底生效）

**核查方法**：D1 查 `affiliate_url`；线上测点击跳转与响应头；查详情页主按钮链接；核对 Phemex 联盟计划是否存在（公开资料）。

**D1 现状**：`affiliate_url = ''`（空），`official_url = 'https://www.phemex.com'`，`active = 1`。与“用户后续自己加链接，不追链接本身”的口径一致。

**兜底生效验证（线上实测）**：

- `GET /api/affiliate/click?slug=phemex` → **307** → `Location: https://www.phemex.com/`，响应头 `x-jb8-link-kind: official`、`x-jb8-affiliate-recorded: skipped`（无真实推广链接时不记 Affiliate 事件、不拼 UTM / click_id，符合清理轮的兜底约定）。
- 详情页主按钮直接链官方网址（线上 `/zh-CN/platform/phemex` 含 2 处 `href="https://www.phemex.com"`，无 `/api/affiliate/click` 中转），符合 2026-11-28 链接兜底决定。
- 对照：已删除的 GMGN 点点击接口返回 400（已删平台拒绝跳转），符合预期。

**后续路径**：Phemex 确有 Collaborator 联盟计划（公开资料称最高 60% 交易手续费佣金）。用户拿到自己的推广链接后，在后台平台管理把 `affiliate_url` 填上即可生效，无需改代码；填入后建议复测一次点击（应变为 `x-jb8-link-kind: affiliate` 并带 UTM / click_id）。

**修复建议**：无。

---

## 11. FAQ Q2 披露句「本页包含联盟佣金链接…」❓ 需用户定（只统计，未改动）

**核查方法**：D1 逐语言实查 Q2（`sort_order = 2`，问题为“您是否可以使用 X？”）答案中的披露句；逐语言用各自译文匹配（zh-CN“本页包含联盟佣金链接”、zh-TW“本頁包含聯盟佣金連結”、en“affiliate commission links”、ar“روابط عمولة”、es“enlaces de comisión”、fr“liens de commission”、ja“アフィリエイトリンク”、ko“제휴 수수료 링크”、th“ลิงก์ค่าคอมมิชชันพันธมิตร”）。

**统计结果**：

- **含披露句：396 行 = 44 个平台 × 9 语言**（9 个语言逐一实查，均为 44 行）。
- Q2 全量：468 行（52 个在营平台 × 9 语言）；FAQ 总行数 1404 行（52 平台 × 9 语言 × 3 问：Q1 平台介绍、Q2 使用资格 + 披露、Q3 如何提交评价）。
- **无披露句的 8 个平台**：恰为 Fun Web 8 站——eslive、missav、nordvpn、pornhub、surfshark、xhamster、xnxx、xvideos。其 Q2 答案为分类专属文本（成人站为 18+ 合规提示，VPN 站为“大多数国家使用 VPN 合法，少数国家限制……”），且 8 站的 `affiliate_url` **全部为空**——无联盟链接故无披露句，逻辑自洽，不是遗漏。
- 例句（Binance，zh-CN）：“仅限18+合规地区用户。本页包含联盟佣金链接，但不影响平台的独立客观排名。请遵守当地法律法规。”（各语言为对应译文。）

**去留由用户定，本组未改任何行**。各选项的影响：

- 保留：无动作。
- 删除：须删 396 行（或改 Q2 模板后重生成），且须注意这是全站合规披露，删后页面将不再提示联盟佣金关系。
- 若 Fun Web 8 站后续接了联盟链接：须同步给它们的 Q2 补披露句，否则会出现“有联盟链接、无披露”的缺口。

---

## 附：本次核查中发现的、原清单之外的两点

1. **GMGN 软删除行残留 UTM 占位推广链接**（见第 3 项附带发现）：`affiliate_url` 仍为 `https://gmgn.ai?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-gmgn`。建议清空或在恢复接口加校验。
2. **全站 not-found 返回 200 + 服务端空白骨架**（见第 3 项）：影响所有不存在的详情页 slug，不只四站。建议排查 OpenNext / Workers 下 `notFound()` 的状态码透传。

## 方法与局限说明

- 本组只有核查权限：未部署、未写 D1、未改任何线上数据与代码；文档本身写在 `docs/`，是本次任务的交付物。
- 未做浏览器实际点击验证（子代理无 live browser 操作权限）：第 1 项的面板按钮为代码级逐项核对（调用关系、参数、后端实现、审计与缓存失效均已闭环），建议有后台权限的人在浏览器里走一遍确认；第 2、3、4、5、10 项有线上 HTML / 接口实测佐证。
- 外部复核（第 6、7、9 项）基于 2026-11-28 的公开搜索结果，未使用官方付费 / 登录后数据源；FortuneJack 官方 T&C 原文、Rollbit / FortuneJack 官方取色仍待官方渠道确认。
