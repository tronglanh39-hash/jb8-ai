# JB8.ai 全球 SEO 自动运营平台 — 七大搜索引擎竞品情报及原创内容系统设计

> 设计协调人：SEO 竞品情报设计轮
> 日期：2026-11-30
> 状态：**审计 + 设计（未实施）**。本轮不改代码、不写 D1、不部署、不提交 git。
> 基线：内容运营 Phase A（2026-11-28）、SEO 管理后台 Phase A（另一聊天进行中，撰写时设计文档尚未落盘）、P0 优化轮（主聊天进行中）。
> 调研基准日：2026-11-30（三位数据源调研员当日核实；价格与状态以官方页为准，签约前须复核）。

## 1. 目标与范围

### 1.1 目标

在已有 SEO 自动发文系统（选题—关键词—草稿—审核—九语言翻译—定时发布—数据监控）之上，增加完整的全球搜索引擎监控与竞品分析功能，最终形成 **JB8.ai 全球 SEO 自动运营平台**。

用户 2026-11-30 04:44 的十项需求（原文要点）：

1. 七大搜索引擎 Google、Bing、Yandex、Yahoo! JAPAN、Yahoo、DuckDuckGo、Naver，分别配置合规数据源。
2. 多语言关键词排名（九语言），每个关键词按搜索引擎、国家地区、语言、设备独立监控。
3. 竞品排名分析 TOP 10/20/50，提取标题、描述、URL、文章结构、内容主题、图片、内链与外部引用。
4. 原创内容引擎：参考竞品搜索意图、内容覆盖与信息缺口，独立设计角度、结构与论述；禁止复制、轻微改写、机器翻译冒充原创、拼接竞品文章。
5. 原创性检测：竞品文字相似度、自有文章重复度、结构相似度、来源核验、图片版权检查；设风险等级，未通过审核的文章禁止发布。
6. 竞品机会分析：找出竞品未解决的问题、缺少的数据、缺少的地区指南、不完整的品牌测评，生成 JB8.ai 专属选题与原创大纲。
7. 排名追踪：自动记录排名快照，展示关键词进入 TOP 50/20/10/3 的变化，统计各搜索引擎表现。
8. 数据源管理：独立搜索引擎适配器，可更换 API 服务商，显示成本、调用量、数据更新时间、失败状态；不得使用未经授权的搜索抓取方式。
9. 后台七个独立模块：搜索引擎监控、关键词库、竞品域名库、竞品文章分析、原创检测、内容机会推荐、排名报表。
10. 验收：必须真实接入数据源并完成测试，不能用模拟排名冒充真实排名；没有 API 权限或无法取得的数据明确显示"未接入"，不允许伪造。

### 1.2 补充：三层总体架构与"先理顺逻辑"（用户 2026-11-30 04:49 决定）

系统按三层架构组织：(1) **搜索情报层**——七大引擎、九语言 + ru（第 10 语言）、竞品排名；(2) **内容生产层**——自动选题、竞品缺口、原创写作、翻译、审核；(3) **增长分析层**——收录、排名、自然流量、Affiliate 点击与转化。目标不是只做自动发文，而是持续发现搜索机会、研究竞品、产出独立价值内容、按真实排名调整运营。用户 04:49 明确要求"先全部理顺逻辑再去做"：**本设计须完整自洽并经审阅通过后，才能进入实施**；实施轮次不得跳过设计评审。本设计 §4 为三层架构总述，§8 为原创工作流与原创性控制规则（04:49 原文照录执行）。

### 1.3 本设计最重要的一条诚实前提（调研结论）

**Google、Bing 两家官方路径都只能做自有站验证，不能做竞品排名监控。** Google Search Console API 只给自有已验证站点的平均位置（无语言维度、无 SERP 列表）；Bing Web Search API v7 已于 2025-08-11 退役；Google Custom Search 已关闭新客、2027-01-01 全面停服；微软的 Grounding with Bing Search 与 Web IQ 都是给模型做 grounding 的产品，条款禁止缓存/存储结果，不能做排名快照。

因此本系统的竞品排名数据**只能走第三方 SERP API 的合规合同路径**（供应商与搜索引擎之间的法律关系由供应商承担，JB8.ai 与供应商签合同取得结构化数据）。这不是"官方授权"，设计与界面中不得把第三方写成官方；签约前须法务复核供应商条款（注：Google 已于 2025-12 起诉 SerpApi，指控其绕过反抓取保护，案件进行中——该信息来自第三方报道，仅作风险提示，不做法律定性）。

### 1.3 适用范围与非目标

- 适用：站内文章（`cms_articles`）与平台/品牌内容的 SEO 运营；九语言关键词（现状库 210 词，见 §5.3）。
- 非目标：不做站外发帖、不做外链购买、不做任何未经授权的抓取；不改动现有平台/社区/广告后台；不替用户申请 API 账号（只列出需要用户提供的东西，见 §13）。
- 与三篇 Top-5 专题的关系：三篇主稿调研时已确认聚合检索无法做七家引擎逐一实测（Yandex 俄文榜、Naver 韩文原创榜未覆盖）。本系统建成后，Top-5 类选题的"各引擎前几名"应以本系统快照为准，发布前复核；本设计不改动 `docs/drafts/` 下的三篇主稿。

## 2. 优先级矩阵（用户 2026-11-30 04:45 决定）

**本节替代"七家引擎一视同仁"的假设，是全文的定价依据。** 一期只按矩阵接引擎，不按七家平均铺量。

| 语言 | 重点市场 | 一期引擎（按优先级排序） | 备注 |
|---|---|---|---|
| zh-CN | 中国及海外华人 | Google、Bing、Yahoo | Yahoo 走第三方 |
| zh-TW | 香港、台湾 | Google、Bing、Yahoo | Yahoo 走第三方 |
| en | 全球英语市场 | Google、Bing、Yahoo、DuckDuckGo | DDG 仅英语，可暂缓 |
| ko | 韩国 | Naver、Google、Bing | Naver 为第一优先级，官方直连 |
| ja | 日本 | Yahoo! JAPAN、Google、Bing | Yahoo! JAPAN 为第一优先级，但无官方路径，见 §3 |
| ar | 阿拉伯语市场 | Google、Bing | — |
| th | 泰国 | Google、Bing | — |
| es | 西班牙及拉美 | Google、Bing | — |
| fr | 法国及法语市场 | Google、Bing | — |
| ru | 俄罗斯语市场 | **二期**：Yandex；一期 ru 关键词只接 Google、Bing | 第二阶段扩展项目；Yandex 监测不是一期范围；ru 已于 2026-11-30 04:46 定为第 10 个站点语言（另轮负责接入），与 Yandex 监测分开排期 |

一期"语言 × 引擎"组合共 **24 个**（3+3+4+3+3+2+2+2+2），平均每个关键词约 2.67 个引擎。

### 2.1 一期数据源接入顺序

1. **第一批（P0 必接）**：Google + Bing（全部 9 语言），主力 DataForSEO SERP API；Naver（ko），官方 NAVER API HUB 直连；自有站校准 GSC API + Bing Webmaster Tools API。
2. **第二批**：Yahoo（zh-CN / zh-TW / en），经第三方 SERP API；DuckDuckGo（仅 en），经 Bright Data 免费额度补位，预算紧张时可暂缓。
3. **单独立项**：Yahoo! JAPAN。官方通道标"未接入"，ja 先用 Google（google.co.jp / hl=ja / gl=jp）+ Bing 覆盖；如业务坚持要 Yahoo! JAPAN 真实排名，须单独验证 ReefAPI 或另寻日本本地 SERP 源（见 §3.4），不要为它换掉主力。
4. **一期不接**：Yandex。状态标"**二期待接入**"；一期仅做最小覆盖评估（即本设计 §3.7 的调研内容归档为二期计划输入），不采购、不接线。

### 2.2 俄语（ru）— 第 10 个站点语言（用户 2026-11-30 04:46 已定）

> 用户 2026-11-30 04:46 决定全局做俄罗斯语言适配，俄语（ru）成为第 10 个站点语言（另有独立设计轮负责 ru 接入方案）。**Yandex 监测仍留在二期**，与站点语言支持分开排期（04:45 矩阵不变）。因此一期 ru 关键词按 ar/th/es/fr 模式只接 Google、Bing（每词 +2 个引擎组合）；ru 关键词库尚未建立（现状库无 ru 词），待 ru 词库补齐后按 §12 公式另算成本。

## 3. 七家引擎数据源对照表

### 3.1 总表（来源 / 覆盖 / 成本 / 状态）

| 引擎 | 官方路径 | 官方状态 | 第三方路径 | 一期状态 | 一期推荐度 |
|---|---|---|---|---|---|
| Google | GSC API（自有站，免费）；Custom Search 已关新客、2027-01-01 停服；Keyword Planner 只给搜索量 | 官方无竞品排名 | DataForSEO / Bright Data / SerpApi | 已接入（第三方主力 + GSC 校准） | ★★★★★ |
| Bing | Webmaster API（自有站，免费）；Web Search v7 已于 2025-08-11 退役；Grounding / Web IQ 条款禁存 | 官方无竞品排名 | DataForSEO / Bright Data / SerpApi | 已接入（第三方主力 + Webmaster 校准） | ★★★★★ |
| Naver | NAVER API HUB（官方，当前免费） | 官方直连可用 | DataForSEO / SerpApi / Bright Data 亦有 | 一期首批接入（官方直连） | ★★★★★ |
| Yahoo（美） | BOSS 已于 2016-03-31 停用，无官方 API | 无官方路径，官方通道标"未接入" | SerpApi / DataForSEO / Bright Data 均有 Yahoo | 一期接入（第三方） | ★★★☆☆ |
| Yahoo! JAPAN | 搜索 API 已于 2013-08-14 下线；结果自 2010 年起由 Google 提供（协议至 2027-03-31） | 无官方路径，官方通道标"未接入" | **未确认任一供应商覆盖 search.yahoo.co.jp** | 一期单独立项，标"未接入" | ★★★★☆（必需但未接入） |
| DuckDuckGo | 无官方 SERP API；Instant Answer API 不返回排名；ToS 禁抓取 | 无官方路径，官方通道标"未接入" | SerpApi / Bright Data 有 DDG | 一期仅 en，可接可不接 | ★★☆☆☆ |
| Yandex | Yandex Search API（官方，$4.00/千次同步），Webmaster API v4（自有站） | 官方直连可用，但仅俄语市场 | DataForSEO SERP 无；SerpApi / Bright Data 有 | 一期暂缓，标"二期待接入" | 一期 ★☆☆☆☆；二期 ★★★★☆ |

### 3.2 Google（细则）

| 项 | 核实结果（2026-11-30） |
|---|---|
| 自有站校准：Search Console API | 免费；OAuth 2.0 或服务账号（仅 API key 不行）；返回 clicks / impressions / ctr / **平均位置**（非精确名次）；维度 query / page / country（ISO alpha-3）/ device（DESKTOP/MOBILE/TABLET）/ date；**无 language 维度**；16 个月历史；延迟 2–3 天；每天每搜索类型最多 50,000 行；需用户提供 Google Cloud 项目 + 已验证的 GSC 资产 + 服务账号凭证 |
| Custom Search JSON API | **已关闭新客，2027-01-01 对现有客户全面停服；新项目无法开通，P0 排除**。且它查的是自配的 Programmable Search Engine，不是 google.com 自然排名 |
| Keyword Planner / Ads API | 只给搜索量（无投放时为区间）、广告竞争、CPC 出价；**无任何自然排名位置、无竞品排名**；仅作关键词库补充（P1） |
| 竞品排名主数据源 | 第三方 SERP API：首选 DataForSEO（Standard $0.60/千次，Priority $1.20，Live $2.00；$1 试用金；最低充值 $50；余额不过期），备选 SerpApi（见 §3.8） |

### 3.3 Bing（细则）

| 项 | 核实结果（2026-11-30） |
|---|---|
| 自有站校准：Bing Webmaster Tools API | 免费；API key 或 OAuth；`GetQueryStats` / `GetPageStats` 返回曝光/点击/**平均位置**（按周更新）；`GetKeyword` 支持 country + language 参数（仅自有站关键词曝光量）；**排名接口未查到 device 维度**；URL 提交配额 100/天、1,400/月；读取接口官方速率上限未查到（接入时实测 429 并退避） |
| Bing Web Search API v7 | **已于 2025-08-11 全面退役，无任何价格可买，P0 排除** |
| Grounding with Bing Search | $14/千次；无原始结果、不可存储复用；P0 排除 |
| Microsoft Web IQ | $7/千次；条款禁止缓存/存储结果内容；无 SLA；P0 排除（仅未来"AI 回答引用 Bing"时再评估） |
| 竞品排名主数据源 | 第三方 SERP API，与 Google 同一路（DataForSEO 首选） |

### 3.4 Yahoo! JAPAN（细则）

- 官方搜索 API（Web / 图片 / 视频 / 相关搜索词 / 博客搜索，含付费版）**已于 2013-08-14 全部提供終了**；现 developer.yahoo.co.jp（LY Corporation 运营）提供的 API 中无任何 Web 搜索/排名 API，仅剩 YOLP（地图/本地商户搜索）、文本解析、购物、拍卖等。YOLP 是本地商户数据，不是网页排名，不可用。
- 背景事实：Yahoo! JAPAN 的网页结果自 2010 年起由 Google 提供（协议签于 2020-05-29，期限至 2027-03-31），即 Yahoo JP SERP ≈ Google 日本索引 + 雅虎自有模块/广告/知恵袋等。**Google 日语排名可作近似参考，但不得记为 Yahoo! JAPAN 排名。**
- 第三方覆盖：本次核实的 6 家主流服务商（DataForSEO、SerpApi、Bright Data、Oxylabs、ValueSERP、Scrapingdog）**无一家列出独立的 Yahoo! JAPAN 端点**，其"Yahoo"均为美国/全球 Yahoo。采购前必须向供应商书面确认是否覆盖 search.yahoo.co.jp。
- 唯一线索（待核实，不列入推荐）：小众服务商 ReefAPI 的 Yahoo! JAPAN Search API（7 个端点，Pro $15/月=10,000 credits），须单独验证其官网定价、成功率与合规性。
- 一期处理：官方通道标"未接入"；ja 语言先用 Google + Bing 覆盖；是否立项验证 ReefAPI 由用户决定（见 §13）。

### 3.5 Yahoo（美国，细则）

- Yahoo Search BOSS（BOSS JSON Search API 等）**已于 2016-03-31 全部停用**，继任者 Yahoo Partner Ads 是广告分发项目，不是搜索 API；Yahoo Local Search API 亦早已失效。当前 Yahoo Developer Network 主推身份认证、Fantasy Sports 等，**无搜索 API**。
- 一期处理：官方通道标"未接入"；走第三方 SERP API（SerpApi / DataForSEO / Bright Data 均在其引擎清单中列有 Yahoo）。

### 3.6 DuckDuckGo（细则）

- **无任何官方排名 API**。唯一官方端点 Instant Answer API（`api.duckduckgo.com`，免费、无需 key）仅返回即时答案（多为维基百科摘要），2026-11-11 实测 301 个关键词仅 19 个（6%）有返回，**无标题/URL/排名位置/snippet 列表**；官方文档页已于 2022-09 下线，端点属无文档维持状态，不得作为正式数据源依赖。
- `ddgs` Python 库、html.duckduckgo.com / lite.duckduckgo.com 解析均为非官方抓取；多方来源确认 DuckDuckGo 服务条款禁止抓取，**走此路即违反"不得用未经授权的抓取"的要求，不合规**。
- 另需注意：DDG 传统网页结果主要来自 Bing 索引（辅以自有爬虫及 400+ 来源），其排名与 Bing 高度重叠，**不得用 Bing 数据冒充 DDG 排名**。
- 一期处理：官方通道标"未接入"；仅 en 组，如接则走第三方（SerpApi、Bright Data 引擎清单中有 DuckDuckGo）；预算紧张时可一期暂缓。

### 3.7 Yandex（细则，二期）

| 项 | 核实结果（2026-11-30） |
|---|---|
| 官方 SERP API | **Yandex Search API**（现归属 Yandex AI Studio，原 Yandex Cloud Search API；旧 xml.yandex.ru 已重定向）。需注册 Yandex Cloud / AI Studio 账号、建 billing 账户并绑卡/付款方式，创建 service account + API key + folder ID；无邀请制门槛说明 |
| 返回字段 | 排序后的结果列表：URL、标题、snippet、domain、语言、缓存链接；`response/found`（总结果数）；分页 page、每页 groups 数；**排名位置需自行由 page×每页数+页内序号推导，无独立 rank 字段**。另有 Wordstat 方法：GetTop、GetDynamics、GetRegionsDistribution（可补关键词量数据） |
| 覆盖参数 | searchType：RU（默认）、TR、COM、KK、BE、UZ；`region` 数字地区 ID（如 225 俄罗斯）；`l10n`：RU/UK/BE/KK/TR/EN；query 最长 400 字符/40 词；**未查到移动/桌面设备参数**（仅 `userAgent` 请求头字符串参数）；语言按查询文字自动选索引 |
| 价格 | 官方定价页（美元，不含 VAT）：日间同步 **$4.00/千次**、日间延迟 $0.25/千次、夜间同步 $3.00/千次、夜间延迟 ~$0.21/千次；图片搜索 $7.50/千次；Wordstat $0.16–0.41/千次。**当前官方定价页无免费额度**（旧资料"每月免费 2,000 次"已过时，不得采用） |
| 调用限制 | 同步 10,000/小时、1/秒；延迟 35,000/小时、1/秒；单次最多返回 250 条；延迟请求仅限莫斯科时间 00:00–06:00 提交、最少处理 5 分钟、结果保留 12 小时；配额可申请上调 |
| Webmaster API v4 | 仅限自有已验证站点：`search-queries/popular` 返回 query_text + TOTAL_SHOWS / TOTAL_CLICKS / AVG_SHOW_POSITION / AVG_CLICK_POSITION；OAuth，免费，约 5 req/s；**不能用于竞品排名**，二期作自站补充 |
| 认证（需用户提供） | Yandex Cloud/AI Studio 账号 + 付款方式 + API key + folder ID。注意：美元结算签约主体是 Iron Hive doo（塞尔维亚）或 Direct Cursus Technology（迪拜），**从中国付款的可行性未查到，需开户时确认** |
| 一期处理 | 不接；状态标"二期待接入"；二期俄语市场扩展时以官方 Yandex Search API 接入，Wordstat 同时补关键词量数据 |

### 3.8 Naver（细则，一期首批）

| 项 | 核实结果（2026-11-30） |
|---|---|
| 官方 API | **NAVER API HUB**（NAVER Cloud Platform 上的 NAVER 官方 API 中继平台）。旧入口 NAVER Developers Center 搜索 API **新申请已于 2026-07-31 停止受理；现有旧用户可用至 2027-06-30**。新集成必须走 NAVER API HUB，不得再基于旧中心搭建 |
| 返回字段 | Search API（Web 搜索 `GET /search/v1/webkr` 等，另有新闻/博客/图片/百科/咖啡馆/知识 iN）：`lastBuildDate`、`total`、`start`、`display`、`items[{title, link, description}]`；**无独立 rank 字段，排名位置 = start + 页内序号推导**。Data Lab 另有搜索关键词趋势（2016-01-01 起，每请求最多 5 组×5 词）和购物洞察 |
| 覆盖参数 | **韩文/韩国市场专用**：`webkr` 即韩国网页搜索，**无语言、国家、设备参数**（官方文档中未查到）；非韩文查询返回的仍是 Naver 韩文索引结果；API HUB 服务本身仅限 Korea Region；**无移动/桌面区分参数**（ko 的设备维度一期记为"引擎不支持"，不得伪造设备分排名） |
| 价格 | **当前临时免费**，官方文档明确"转为付费前会提前通知"；**付费后的价格未查到**（去向：ncloud.com 的 NAVER API HUB 定价页或开户控制台） |
| 调用限制 | Search 类合计 **775,000 次/月/key**（按月不按日，超限自动阻断；50%/80%/100% 用量邮件提醒）；Data Lab 趋势与购物洞察各 50,000 次/月；每 key 50 RPS，平台总量 Search 1,000 RPS / Data Lab 500 RPS，超限返回 429；免费试用期内配额不可上调 |
| 认证（需用户提供） | NAVER Cloud Platform 账号（Korea Region）+ 控制台订阅 NAVER API HUB、注册应用领取 key；调用头 `X-NCP-APIGW-API-KEY-ID` + `X-NCP-APIGW-API-KEY`。**是否需要韩国本地身份/手机号注册未查到，需开户时确认** |
| Search Advisor | 无公开 API（纯控制台工具：提交 sitemap/RSS、管理 robots.txt、查看索引/抓取/曝光点击报告、反链数据），仅作自站监测参考 |
| 实施前核对项 | 付费价格与免费期结束时间；开户是否需韩国身份/手机号；API HUB 版 web 搜索的 `display` 上限（旧版 100）与 `start` 上限（旧版 1,000） |

### 3.9 第三方 SERP API 对照表（P0 竞品排名主数据源）

价格统一按 **TOP10（1 页 10 条）、单设备**折算；"—" = 无此引擎。价格以官方定价页/文档为准；SerpApi 与 Bright Data 官网本次因域名屏蔽未能直接打开，标注为三源交叉验证，签约前须复核。

| 服务商 | Google | Bing | Yahoo | Yahoo! JAPAN | DuckDuckGo | Naver | Yandex（二期） | 9 语言支持 | 价格/千次搜索 | 免费额度 |
|---|---|---|---|---|---|---|---|---|---|---|
| **DataForSEO（主力）** | ✅ | ✅ | ✅ | ❌（仅全球 Yahoo） | ❌ | ✅（仅关键词，无地区/语言参数） | ❌ SERP 无；其他 API 有 | ✅ `language_code` | **$0.60** Standard / $1.20 Priority / $2.00 Live | $1 试用金 |
| **SerpApi（备选）** | ✅ | ✅ | ✅ | ❌ 未找到独立引擎（待官网确认） | ✅ | ✅ | ✅ | ✅ `hl` 参数 | $25.00 起（$25/1k），量大降至 $3.75 | 250 次/月 |
| **Bright Data（补位/备用）** | ✅ | ✅ | ✅ | ❌（仅全球 Yahoo） | ✅ | ✅ | ✅ | ✅ `hl` 参数 | **$1.50** PAYG；量大 $1.00 | **5,000 次/月** |
| Oxylabs | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅（Google/Bing） | ⚠️ 按结果计费，折合 **$10/千次搜索**（Starter）；/Search $1/千次但覆盖未查到 | $5 一次性试用金 |
| ValueSERP | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅（仅 Google） | $2.50 PAYG；套餐 $2.24→$1.00/千次 | 100 credits |
| Scrapingdog | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ | ✅（`language` 参数） | 完整搜索 $2.00（Lite）/$0.90（Standard）；Light 版减半 | 100 credits 一次性 |

补充说明：

- **DataForSEO 计费细节**：按每 SERP（10 条结果）计费，无订阅、无月费；Standard 队列约 5 分钟、Priority 约 1 分钟、Live 约 6 秒；`site:` 等搜索运算符 ×5 计费；depth 超过 10 按每 10 条加收一份基础价（**TOP50 = 5 倍**）；速率限制 2,000 calls/分钟；返回字段最完整（`rank_group` / `rank_absolute` / `position`、domain、title、url、description、SERP 特征 50+ 种、AI Overview 引用）。
- **SerpApi 计费细节**：`num=50/100` 一次调用计 1 次搜索（TOP50/100 仍计 1 次），是它在深翻页场景下唯一的计费优势；只计成功搜索，失败/缓存不计费，1 小时内完全相同的请求走缓存免费；覆盖引擎最广，但同量级约为 DataForSEO Live 的 3.6 倍，月度额度按月清零。
- **Bright Data 计费细节**：PAYG $1.50/千次（仅成功请求计费，无月费，可设消费上限）；Scale $499/月含 380,000 次（$1.31/千次）起；Google `num` 参数已于 2025-09 停用，翻页须按页请求（TOP50 = 5 倍）。
- **Oxylabs 陷阱**：Web Scraper API 按**每条结果**计费（Starter $1.00/千结果），TOP10 换算即 $10/千次搜索，不是 $1/千次；且缺 Yahoo/Naver/DDG，不能做主力。
- **ValueSERP 标价矛盾**：官网同时印着"$0.50/千次"与 25k 卡片上的"$1.60/千次"，均与套餐价算术不符（$56÷25,000=$2.24），以套餐价为准，下单前须在购物车复核；且仅 Google，不能做主力。
- **Yahoo! JAPAN 是本次最大缺口**：6 家主流服务商无一家列出独立的 Yahoo! JAPAN 端点。
- **合规诚实标注**：第三方供应商是通过抓取/渲染公开 SERP 再结构化提供数据，并非搜索引擎官方授权的数据分发；Google 2025-12 起诉 SerpApi 一事正在进行中，签约前须法务/产品评估后才能决定是否采用；不得在系统中把第三方写成"官方授权"。

---

## 4. 三层总体架构详解（用户 2026-11-30 04:49 决定）

```
┌─────────────────────────────────────────────────────────────────┐
│ (1) 搜索情报层：七大引擎 × 九语言(+ru) × 竞品排名                │
│  适配器 → 快照 → 竞品域名/文章库 → 排名报表                        │
│  数据源：DataForSEO(主力) / Bright Data(补位) / Naver API HUB    │
│          GSC + Bing Webmaster(自有站校准)                         │
└──────────────────────┬──────────────────────────────────────────┘
                       │ 关键词目标 / 竞品缺口 / 排名信号
┌──────────────────────▼──────────────────────────────────────────┐
│ (2) 内容生产层：自动选题 → 竞品缺口 → 原创写作 → 翻译 → 审核 → 发布│
│  选题库(cms_article_topics) → 草稿(cms_articles draft)            │
│  → 原创检测(拦截) → 人工审核(cms_article_reviews)                  │
│  → 九语言翻译(translation_jobs + glossary) → 定时发布(publish-due) │
└──────────────────────┬──────────────────────────────────────────┘
                       │ 发布文章 / 收录与排名变化
┌──────────────────────▼──────────────────────────────────────────┐
│ (3) 增长分析层：收录、排名、自然流量、Affiliate 点击与转化         │
│  排名报表 → 流量统计(现有 traffic_events) → Affiliate 事件         │
│  → 复盘 → 新一轮机会分析（闭环）                                   │
└─────────────────────────────────────────────────────────────────┘
```

三层之间的数据流是闭环，不是单向流水线：增长分析层的排名/流量变化回流为内容生产层的选题输入（表现差的文章进入改写队列，表现好的主题扩展为系列选题）；搜索情报层的竞品缺口直接生成选题（§9）。

本设计的章节与三层对应：§5–§6、§10 属搜索情报层；§7（模块 2/4/5/6）、§8、§9 属内容生产层；§7（模块 7）与 §11 属增长分析层与整合。

## 5. 数据源架构（适配器层）

### 5.1 分层

| 层 | 数据源 | 用途 | 成本 |
|---|---|---|---|
| 自有站校准层 | GSC API、 Bing Webmaster Tools API | JB8.ai 自身在 Google / Bing 的真实曝光、点击、平均位置；作为第三方 SERP 数据的交叉验证 | 免费 |
| 竞品排名层（主力） | DataForSEO SERP API（Standard 队列） | 逐关键词 × 国家 × 语言 × 设备 的竞品排名快照（TOP 10/20/50） | $0.60/千次 |
| 竞品排名层（补位） | Bright Data SERP API（PAYG） | 仅 en 的 DuckDuckGo；DataForSEO 故障时的备用；二期 Yandex 的现成备用 | $1.50/千次，5,000 次/月免费 |
| 竞品排名层（备选） | SerpApi | TOP50 常态化或需要 Legal Shield / 超多 Google 垂直时启用 | $25/千次起（量大 $3.75） |
| 关键词量层 | Google Ads Keyword Planner、Naver Data Lab、Yandex Wordstat（二期） | 搜索量、竞争度、趋势（回填关键词库的 `search_volume_note` / `difficulty_note`，属 Phase B 已规划工作） | 免费（Planner 需 Ads 账号；精确量需投放） |
| 官方直连 | NAVER API HUB | ko 关键词的 Naver 排名（官方、当前免费） | 当前免费，付费价未知 |

### 5.2 适配器接口（设计，不实施）

- 每个引擎一个适配器（建议位置 `lib/seo/adapters/<engine>.ts`），底层统一为一次 SERP 任务模型：`{ keyword, engine, location_code, language_code, device, depth }` → 统一快照记录。日后按语言优先级逐个接入新引擎时只换适配器，不改上层。
- Provider 可换：适配器不直连固定服务商，改为读 `seo_providers` 表（见 §6）：同一引擎可配主 provider + 备用 provider；切换只改配置行，不改代码；每次调用记 provider、调用量、费用、成功/失败。
- 快照与频率：DataForSEO Standard 队列（$0.60/千次，约 5 分钟）适合每日/每周批量快照；Live（$2.00/千次，约 6 秒）只用于用户点查或 TOP 3 紧盯；GSC / Webmaster 数据延迟 2–3 天 / 按周更新，只能做趋势校准，不能做实时排名。
- 失败与退避：调用失败记 `last_error` + 失败计数；同一 provider 连续失败 3 次自动停用并标红、告警管理员、自动切备用 provider（同引擎）；429 时指数退避；Bing Webmaster 读取接口速率上限未查到，接入时实测。
- "未接入"状态机：每个"引擎 × 数据源"行有明确状态：`connected`（已接入）/ `not_connected`（未接入）/ `pending_phase2`（二期待接入）/ `retired`（已退役）/ `failed`（故障）。**已退役的 Bing Web Search v7、Google Custom Search 必须标"已退役 / 未接入"，不得显示为可用**；Web IQ、Grounding 标"官方存在但条款禁存，不适用排名存储"；无数据处显示"—"，不得显示 0 或编造排名。
- 成本记账：每次快照调用写入成本（provider 单价 × 调用量）；每日汇总 `seo_provider_usage`；月预算阈值可配，超阈值告警并暂停非核心快照（TOP 3 紧盯与新文章首月快照除外）。

### 5.3 与现有关键词库的关系

- 现状库：`docs/KEYWORD_BANK_202612.md`，7 语言组 × 30 词 = 210 词（zh-CN、zh-TW、en、ja、ko、es、ar）；fr、th 两组本月未覆盖，次月补齐各 30 词；ru 词库尚未建立（04:46 决定后另行补齐）。搜索量与竞争度均未填，须在 Phase B 以关键词工具实测后补列，不得凭空填写。
- 本系统不另建一套关键词库：**复用 `cms_article_keywords` 表**（字段 keyword/locale/category/search_volume_note/difficulty_note/status，见 §6.1），新增 `seo_keyword_targets` 表承载"引擎 × 国家 × 语言 × 设备"四维监控目标（见 §6.2）。关键词库模块（§7.2）是这两张表的管理界面。
- 赌场类关键词仅用于合规地区版本；ar 与其他对赌场敏感的语言版本，发布前须经合规复核（沿用关键词库规则）。

## 6. 数据模型（SQL 草案，未应用、不写 D1）

约定（沿用现有 D1 惯例）：主键 `id TEXT`（应用层生成，如 `seoeng_*` 前缀）；时间 `TEXT`，默认 `datetime('now')`；状态用 `CHECK` 约束枚举；D1 不强制外键，以下"引用"均为逻辑引用，应用层保证一致性；索引列在每表后。

### 6.1 引擎与服务商

```sql
-- 搜索引擎字典（7 家 + 状态；一期只启用矩阵内的组合）
CREATE TABLE IF NOT EXISTS seo_engines (
  id TEXT PRIMARY KEY,            -- 如 'google' / 'bing' / 'naver' / 'yahoo' / 'yahoo_jp' / 'duckduckgo' / 'yandex'
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,             -- 如 'Google' / 'Yahoo! JAPAN'
  official_status TEXT NOT NULL DEFAULT 'not_connected'
    CHECK (official_status IN ('connected','not_connected','retired','not_applicable')),
  phase INTEGER NOT NULL DEFAULT 1,   -- 1 一期 / 2 二期
  priority_note TEXT NOT NULL DEFAULT '',  -- 如 'ko 第一优先级' / 'ja 第一优先级但无官方路径'
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 第三方/官方服务商（适配器可换的 provider）
CREATE TABLE IF NOT EXISTS seo_providers (
  id TEXT PRIMARY KEY,            -- 如 'dataforseo' / 'brightdata' / 'serpapi' / 'naver_api_hub' / 'gsc' / 'bing_webmaster'
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('serp_api','official','keyword_planner')),
  api_base_url TEXT NOT NULL DEFAULT '',
  auth_type TEXT NOT NULL DEFAULT 'api_key',  -- api_key / oauth / service_account / basic_auth
  cost_per_1k_usd REAL NOT NULL DEFAULT 0,   -- 单价（美元/千次）；官方免费为 0
  monthly_free_quota INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'not_connected'
    CHECK (status IN ('connected','not_connected','degraded','failed','pending_phase2')),
  last_success_at TEXT,
  last_error TEXT NOT NULL DEFAULT '',
  fail_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',    -- 如 '签约前须法务复核' / 'Yahoo JP 覆盖待书面确认'
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_providers_status ON seo_providers(status);
```

### 6.2 关键词与监控目标（复用现有表 + 新增目标表）

```sql
-- 复用现有 cms_article_keywords（不重建）：keyword / locale / category /
-- search_volume_note / difficulty_note / status 已存在；本系统只新增目标表。
-- 监控目标：一个关键词 × 一个（引擎，国家，语言，设备）组合 = 一行。
CREATE TABLE IF NOT EXISTS seo_keyword_targets (
  id TEXT PRIMARY KEY,
  keyword_id TEXT NOT NULL,       -- 引用 cms_article_keywords.id（逻辑引用）
  keyword_text TEXT NOT NULL,     -- 冗余存一份，便于报表不 JOIN 也能读
  engine TEXT NOT NULL,           -- google / bing / naver / yahoo / yahoo_jp / duckduckgo / yandex
  country TEXT NOT NULL,          -- ISO 国家码，如 US / JP / KR / TW / HK / FR；'global' 表示不限定
  locale TEXT NOT NULL,           -- zh-CN / zh-TW / en / ko / ja / ar / th / es / fr / ru
  device TEXT NOT NULL DEFAULT 'desktop' CHECK (device IN ('desktop','mobile')),
  depth INTEGER NOT NULL DEFAULT 10 CHECK (depth IN (10,20,50)),
  frequency TEXT NOT NULL DEFAULT 'weekly' CHECK (frequency IN ('daily','weekly','manual')),
  provider_id TEXT NOT NULL,      -- 当前主 provider（引用 seo_providers.id）
  fallback_provider_id TEXT,      -- 备用 provider
  enabled INTEGER NOT NULL DEFAULT 1,
  engine_support_note TEXT NOT NULL DEFAULT '',  -- 如 'Naver 无设备维度' / 'Yahoo JP 未接入'
  last_checked_at TEXT,
  last_position INTEGER,          -- JB8.ai 最近一次排名（NULL = 未进 TOP depth）
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_targets_kw ON seo_keyword_targets(keyword_id);
CREATE INDEX IF NOT EXISTS idx_seo_targets_engine ON seo_keyword_targets(engine, locale, enabled);
```

### 6.3 排名快照

```sql
-- 一次 SERP 调用 = 一条快照头（记成本与状态，便于验收"真实接入"）
CREATE TABLE IF NOT EXISTS seo_snapshots (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL,        -- 引用 seo_keyword_targets.id
  provider_id TEXT NOT NULL,
  engine TEXT NOT NULL,
  captured_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','partial','failed')),
  result_count INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  provider_ref TEXT NOT NULL DEFAULT '',  -- 服务商侧任务/调用 ID（验收凭证）
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_snapshots_target ON seo_snapshots(target_id, captured_at);

-- 快照明细：TOP depth 的每条结果
CREATE TABLE IF NOT EXISTS seo_snapshot_items (
  id TEXT PRIMARY KEY,
  snapshot_id TEXT NOT NULL,      -- 引用 seo_snapshots.id
  position INTEGER NOT NULL,      -- 1..depth（服务商给的 rank_absolute 优先，否则按顺序推导）
  domain TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  result_type TEXT NOT NULL DEFAULT 'organic',  -- organic / featured_snippet / ai_overview / local_pack / paid / ...
  serp_features TEXT NOT NULL DEFAULT '[]',     -- JSON：该结果携带的 SERP 特征
  is_jb8 INTEGER NOT NULL DEFAULT 0,            -- 是否 JB8.ai 自有 URL（域名匹配）
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_items_snapshot ON seo_snapshot_items(snapshot_id, position);
CREATE INDEX IF NOT EXISTS idx_seo_items_domain ON seo_snapshot_items(domain);
```

### 6.4 竞品域名与文章

```sql
-- 竞品域名库（自动从快照 TOP50 提取 + 手动添加）
CREATE TABLE IF NOT EXISTS seo_competitor_domains (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL UNIQUE,
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  appearances INTEGER NOT NULL DEFAULT 0,   -- 在快照中出现的总次数
  avg_position REAL,                        -- 平均排名（定期汇总）
  label TEXT NOT NULL DEFAULT 'competitor' CHECK (label IN ('competitor','official','content_farm','excluded')),
  notes TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 竞品文章（抓取的是供应商返回的结构化 SERP 数据 + 人工/定时拉取的页面结构；
-- 注意：只存分析所需的结构化字段，不存整页正文，避免版权与存储风险）
CREATE TABLE IF NOT EXISTS seo_competitor_articles (
  id TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL,        -- 引用 seo_competitor_domains.id
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  headings_json TEXT NOT NULL DEFAULT '[]',  -- JSON：H1–H3 结构树（用于结构相似度）
  word_count INTEGER,
  topics_json TEXT NOT NULL DEFAULT '[]',    -- JSON：内容主题标签
  images_json TEXT NOT NULL DEFAULT '[]',    -- JSON：图片 URL + alt 清单（不存图本身）
  internal_links_json TEXT NOT NULL DEFAULT '[]',
  external_links_json TEXT NOT NULL DEFAULT '[]',
  first_seen_keyword TEXT NOT NULL DEFAULT '', -- 首次因哪个关键词进入分析
  fetched_at TEXT,
  content_hash TEXT NOT NULL DEFAULT '',      -- 结构指纹（用于去重与变化检测）
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_comp_articles_domain ON seo_competitor_articles(domain_id);
```

### 6.5 原创检测、机会与用量

```sql
-- 原创性检测记录（每篇待发布文章 × 每语言一次检测）
CREATE TABLE IF NOT EXISTS seo_originality_checks (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,       -- 引用 cms_articles.id（逻辑引用）
  locale TEXT NOT NULL,
  check_type TEXT NOT NULL CHECK (check_type IN ('competitor_text','self_duplication','structure','source','image')),
  score REAL NOT NULL,            -- 相似度 0–1（越高越相似）；source/image 两项用 1=通过 / 0=不通过
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low','medium','high','block')),
  details_json TEXT NOT NULL DEFAULT '{}',  -- JSON：命中片段（截断存）、对照来源、阈值
  checked_at TEXT NOT NULL DEFAULT (datetime('now')),
  checked_by TEXT NOT NULL DEFAULT 'system', -- system / 管理员 id（人工复核时）
  passed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_seo_orig_article ON seo_originality_checks(article_id, locale, checked_at);

-- 机会选题（缺口分析产出；采纳后进 cms_article_topics）
CREATE TABLE IF NOT EXISTS seo_opportunities (
  id TEXT PRIMARY KEY,
  keyword_target_id TEXT,         -- 引用 seo_keyword_targets.id（可空：通用机会）
  gap_type TEXT NOT NULL CHECK (gap_type IN ('unanswered_question','missing_data','missing_regional_guide','incomplete_review')),
  title TEXT NOT NULL,            -- 建议选题标题
  outline_json TEXT NOT NULL DEFAULT '[]',   -- JSON：原创大纲（H2 结构 + 每节要点 + 来源清单）
  score REAL NOT NULL DEFAULT 0,  -- 机会评分（见 §9）
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','adopted','dropped')),
  topic_id TEXT,                  -- 采纳后对应的 cms_article_topics.id
  created_from TEXT NOT NULL DEFAULT '',  -- 如 'snapshot:2026-12-01'（可追溯）
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_opp_status ON seo_opportunities(status, score);

-- 服务商用量日报（成本报表来源；快照头已记单次成本，本表为汇总）
CREATE TABLE IF NOT EXISTS seo_provider_usage (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  date TEXT NOT NULL,             -- YYYY-MM-DD
  calls INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (provider_id, date)
);
```

### 6.6 与现有表的整合点

- **不重建关键词库**：`cms_article_keywords` 仍是关键词唯一来源；`seo_keyword_targets` 只存监控维度。关键词库模块同时写两张表（关键词行 + 目标行），删关键词时目标行联动停用（`enabled=0`，不硬删，保留历史快照可追溯）。
- **选题**：`cms_article_topics` 仍是选题唯一来源；`seo_opportunities` 采纳后生成 `cms_article_topics` 行（`status='idea'`），`topic_id` 回填。
- **文章**：`cms_articles` / `cms_article_translations` / `cms_article_reviews` 不变；原创检测以 `article_id + locale` 挂接，不改动文章表结构；发布拦截在状态机 `in_review → published` 处加一道检测关（见 §8.4）。
- **统计**：文章表现统计沿用 `cms_article_stats`；增长分析层新增排名报表时，流量统计复用现有 `traffic_events` / `/api/track/*`，Affiliate 转化复用 `affiliate_events`，不另建统计表。
- **sitemap 缺口**：前台文章列表/详情页目前未进 sitemap（`app/sitemap.ts` 未改，见 CMS 缺口评估 §4.5）；SEO 管理后台 Phase A 一期 M2（sitemap）须把 `/articles` 收录进来，否则排名报表无法关联收录状态。本系统不另起一套 sitemap。

---

## 7. 七个后台模块设计

共用规范（沿用现有后台惯例）：全部挂在 `/admin/seo/*` 下、进 AdminShell 菜单；写操作全部走 `app/api/admin/_lib.ts` 的 `guard()` + `audit()`（权限复用现有 `articles` 权限：editor/operator/super_admin；检测配置与 provider 切换建议仅 operator/super_admin）；列表页复用 `app/admin/client.tsx` 与 `app/admin/ui.tsx` 共用组件（分页、筛选、状态 pill、删除二次确认、未保存离开提醒）；九语言界面文案走 i18n 字典，不得中英混杂。

### 7.1 模块一：搜索引擎监控（`/admin/seo/engines`）

- **目的**：一眼看清七家引擎各自的数据源状态、成本与健康度；"未接入"明确展示，不伪造。
- **功能**：
  - 引擎卡片（7 张）：引擎名、官方状态（已接入/未接入/已退役/二期待接入）、主 provider、备用 provider、最近成功时间、最近失败原因、今日调用量、本月费用。
  - Provider 切换：同一引擎的主/备用 provider 下拉切换（改动记审计）；切换后下一次快照即生效。
  - 手动点查：任选一个关键词目标，立即跑一次 Live 快照（DataForSEO Live $2.00/千次，须二次确认并显示预估费用）。
  - 故障区：失败的 provider 标红，显示 `last_error`、连续失败次数、自动停用状态；"重试连接"按钮（记审计）。
- **API 草案**：`GET /api/admin/seo/engines`（状态总览）、`PATCH /api/admin/seo/engines/[engine]`（切换 provider/启用停用）、`POST /api/admin/seo/engines/[engine]/test`（连通性测试，不计入快照）。

### 7.2 模块二：关键词库（`/admin/seo/keywords`）

- **目的**：关键词唯一管理入口；四维监控目标（引擎 × 国家 × 语言 × 设备）可视化管理。
- **功能**：
  - 关键词表（复用 `cms_article_keywords`）：关键词、语言、分类（NEWS/CEX/DEX/CAS/TUT/EXP）、搜索量/难度（Phase B 回填前显示"待实测"，不得编数字）、状态；新增/编辑/停用；CSV 导入/导出。
  - 目标矩阵：每个关键词展开 24 个组合（按 §2 矩阵自动生成默认目标，人工可增删）；每行显示引擎、国家、语言、设备、频率（日/周/手动）、最近排名、趋势迷你图、启用开关。
  - 缺口提示：fr/th/ru 词库未建时，语言筛选器显示"词库待补齐"；Naver 目标行标注"无设备维度"；Yahoo JP 目标行标注"未接入"。
- **API 草案**：复用现有 `/api/admin/cms-keywords/*`；新增 `GET/POST /api/admin/seo/keyword-targets`、`PATCH/DELETE /api/admin/seo/keyword-targets/[id]`。

### 7.3 模块三：竞品域名库（`/admin/seo/competitors`）

- **目的**：沉淀竞品域名画像，知道"谁在跟我们抢排名"。
- **功能**：
  - 域名列表：自动从快照 TOP50 提取（出现即入库，`appearances` 累加）+ 手动添加；每域名显示出现次数、平均排名、覆盖关键词数、最近出现时间。
  - 标注：直接竞品 / 官方 / 内容农场 / 排除（排除后不再进入分析与机会计算）；标注须填理由、记审计。
  - 域名详情：该域名在各关键词的排名分布、TOP10 次数、代表文章列表（链到模块四）。
- **API 草案**：`GET /api/admin/seo/competitors`、`PATCH /api/admin/seo/competitors/[id]`（标注/排除）。

### 7.4 模块四：竞品文章分析（`/admin/seo/competitor-articles`）

- **目的**：把竞品文章拆成结构，供原创引擎参考（只参考结构与事实，不复制文字）。
- **功能**：
  - 文章列表：按域名/关键词/主题筛选；每行显示标题、URL、字数、首次进入分析的关键词、抓取时间。
  - 文章详情：标题/描述/URL、H1–H3 结构树、字数、主题标签、图片清单（URL + alt，不存图本身）、内链清单、外链清单、SERP 特征；与 JB8.ai 同主题文章的覆盖对比（共同覆盖点 / 竞品独有点 / 我方独有点）。
  - 拉取规则：只存分析所需的结构化字段，不存整页正文；页面结构通过供应商返回数据 + 定时拉取更新，`content_hash` 变化时标记"已更新"并重新分析。
- **API 草案**：`GET /api/admin/seo/competitor-articles`、`GET /api/admin/seo/competitor-articles/[id]`、`POST /api/admin/seo/competitor-articles/[id]/refresh`（重新拉取结构）。

### 7.5 模块五：原创检测（`/admin/seo/originality`）

- **目的**：发布前的最后一道原创关；未通过的文章禁止发布（状态机拦截，见 §8.4）。
- **功能**：
  - 检测队列：每篇待发布文章（`in_review` 状态）自动进入队列，按语言逐篇检测；队列显示文章、语言、检测状态（待检测/检测中/通过/复核中/驳回）。
  - 检测结果页：五项检测（§8.3）各自的分数、风险等级、命中对照（截断显示命中片段与来源 URL）、总体风险等级、拦截状态。
  - 人工复核：中风险须人工复核（通过/驳回须填理由、记审计）；高风险与拦截只能驳回修改，不得人工放行；驳回后文章回 `draft`，重新提交时重新检测。
  - 检测记录历史：按文章聚合历次检测（分数变化、复核人、复核意见）。
- **API 草案**：`POST /api/admin/seo/originality/run`（触发检测）、`GET /api/admin/seo/originality/[article_id]`（结果）、`POST /api/admin/seo/originality/[check_id]/review`（人工复核）。

### 7.6 模块六：内容机会推荐（`/admin/seo/opportunities`）

- **目的**：把竞品缺口变成可执行的选题与大纲。
- **功能**：
  - 机会列表：按评分排序；每行显示缺口类型（未回答问题/缺少数据/缺少地区指南/不完整测评）、关键词、建议选题标题、机会评分、来源（哪次快照/哪篇竞品文章）。
  - 机会详情：缺口证据（竞品未覆盖的具体问题清单、缺失的数据项）、原创大纲预览（H2 结构 + 每节要点 + 来源清单）。
  - 采纳/丢弃：采纳 → 生成 `cms_article_topics` 行（`status='idea'`），链到选题库继续走原流程；丢弃须填理由（记审计）；已采纳的显示对应选题与文章状态。
- **API 草案**：`GET /api/admin/seo/opportunities`、`POST /api/admin/seo/opportunities/[id]/adopt`、`POST /api/admin/seo/opportunities/[id]/drop`。

### 7.7 模块七：排名报表（`/admin/seo/rankings`）

- **目的**：回答"我们排第几、在变好还是变差、花了多少钱"。
- **功能**：
  - 排名总表：关键词 × 引擎，显示当前排名（TOP50 内为数字，之外为"—"）、上次排名、位移箭头、进入 TOP 50/20/10/3 的日期；按语言/引擎/分类筛选。
  - 位移时间线：关键词进入/跌出 TOP 50/20/10/3 的事件流（与上次快照对比生成）。
  - 分引擎表现统计：各引擎平均排名、TOP10 占比、可见度份额、环比变化。
  - 成本报表：分 provider / 分引擎的调用量与费用（日/月）、预算阈值与超支告警。
  - 导出 CSV（排名总表、位移事件、成本明细）。
- **API 草案**：`GET /api/admin/seo/rankings`（总表+筛选）、`GET /api/admin/seo/rankings/movements`（位移事件）、`GET /api/admin/seo/rankings/costs`（成本报表）。

## 8. 原创内容引擎与原创性检测（用户 2026-11-30 04:49 原文照录执行）

### 8.1 原创工作流（七步，缺一不可）

1. **调研竞品 TOP 10–50 页面**：读主题、观点、结构、公开事实（只参考，不复制）。
2. **多源交叉验证**：品牌官网、监管机构、官方公告、原始数据优先；**绝不以竞品文章作为唯一事实来源**。
3. **独立选题 + 大纲**：角度从用户搜索需求出发；不得照抄竞品标题、章节顺序与论证。
4. **独立原创写作**：自己的分析、对比、数据整理、指南与结论。
5. **相似度检测**：对照竞品与自有文章，检测文字重合、结构、重复段落（见 §8.3）。
6. **事实 + 版权复核**：引用来源、图片授权、品牌素材、数据来源逐项核对。
7. **通过后发布**：未通过的退回 AI 重写或人工处理，**不得自动放行**；审核通过的文章进入后台待发布队列（沿用 `cms_articles` 状态机：`in_review → scheduled → published`，定时发布走 `publish-due`）。

### 8.2 原创性控制规则（硬规则）

- 不得实质性无引用地复制连续文字；不得大面积自我重复；不得机械复制标题与结构。
- 必须有实质性独立贡献（自己的分析、对比、数据整理、指南、结论中至少其一，且须在审稿时可指出）。
- 事实须可溯源（每篇附来源清单，断言逐条对应来源；含"未核实"断言的文章不得发布；全文不得出现"待核实/未核实"字样，沿用专题标准）。
- 图片须授权核验（来源 + 授权状态必填，无来源图拦截；禁止 AI 生成图冒充实拍/官方图；禁止用别家图顶替）。
- AI 内容须经过质量审核（检测通过 ≠ 免审，仍走 `cms_article_reviews` 人工审核）。

**相似度百分比只是内部风险筛查参考，不是法律上的抄袭判定；通过分数不代表保证原创。** 阈值是运营初值，须以实测语料校准后定终值（见 §13）。

### 8.3 原创性检测管线（五项）

| # | 检测项 | 方法 | 风险等级初值（待校准） |
|---|---|---|---|
| 1 | 竞品文字相似度 | shingle（n-gram）Jaccard + TF-IDF cosine，对照 TOP10 竞品全文（结构化字段 + 摘要；不存竞品整页正文） | >0.25 高；0.15–0.25 中；<0.15 低 |
| 2 | 自有文章重复度 | 同方法对照站内已发布文章（分语言）；防止自我抄袭与站内重复 | >0.30 高；0.20–0.30 中；<0.20 低 |
| 3 | 结构相似度 | H1–H3 大纲树比较（标题语义相似 + 顺序）；对照同主题竞品 TOP3 大纲 | >0.60 高；0.40–0.60 中；<0.40 低 |
| 4 | 来源核验 | 事实清单逐条核对：断言 → 来源 URL → 状态（已核实/冲突/未核实）；任一"未核实"即不通过 | 未核实断言 ≥1 即 block |
| 5 | 图片版权检查 | 每图必填来源 + 授权状态（官方/自有/CC/已授权）；pHash 入库比对（防重复使用他人图）；无来源图即不通过 | 无来源/授权不明即 block |

- 总体风险等级取五项最高者：`low`（通过）/ `medium`（人工复核）/ `high`（驳回修改）/ `block`（禁止发布）。
- 检测在服务端（Workers）执行；语料规模小时可用 D1 全表扫描 + 内存 TF-IDF；规模上去后需外部向量/检索服务（列为二期技术选型，见 §12）。
- 检测记录写入 `seo_originality_checks`（分数、命中对照截断存、阈值版本），并记审计。

### 8.4 发布拦截规则（与状态机挂接）

- `in_review → published`（含批量发布与 `publish-due` 定时发布）前，须满足：五项检测全部完成，且总体风险等级为 `low`，或 `medium` 经人工复核通过（复核人、理由记入 `cms_article_reviews`）。
- `high` / `block` 的文章，发布接口直接拒绝（返回明确原因），文章退回 `draft`；重新提交时重新检测，不得沿用旧检测结果。
- 定时发布（`publish-due`）同样受拦截约束：到期排期中检测未通过的文章跳过发布并记入发布记录（不静默丢弃）。

### 8.5 禁止清单（用户 2026-11-30 04:49 明确禁止，实施与运营均须遵守）

- 同义词替换式抄袭；段落重排后原样发布；把英文竞品文章翻译成九语言冒充原创；复制竞品图片/图表；编造数据与评测体验；虚假用户评价；为规避检测而刻意改写文本。
- 背景：Google 已把轻度改写/翻译/拼接的规模化低价值页面列为高风险（用户原话提醒）。本系统产出的每篇文章必须有独立价值，否则不上线。

## 9. 机会分析方法（竞品缺口 → 选题与大纲）

### 9.1 输入

关键词目标（`seo_keyword_targets`）+ 该词最近一次 TOP50 快照 + 竞品文章库（`seo_competitor_articles`）+ JB8.ai 同主题已发布文章。

### 9.2 四类缺口（与 `seo_opportunities.gap_type` 对应）

| 缺口类型 | 判定方法 | 示例 |
|---|---|---|
| 未回答问题 | 取该关键词的 PAA（People Also Ask）/ 相关搜索问题清单，与竞品 TOP10 文章的 H2/H3 主题取差集；差集中的问题即缺口 | "BC.GAME 提款多久到账"在 TOP10 中无人正面回答 |
| 缺少的数据 | 竞品文章缺少关键数据项（牌照号、费率、返佣口径、更新日期），或数据已过时（`fetched_at` 超 90 天未更新）；以官方来源可核实的数据为准 | 某交易所评测未写 MiCA 牌照状态 |
| 缺少的地区指南 | 某语言/地区无本地化内容：如 ja 关键词只有英文竞品、ko 关键词只有全球榜无 Naver 视角、ar 关键词无合规表述版本 | 日语"仮想通貨 取引所"缺 Yahoo! JAPAN 视角的本地指南 |
| 不完整的品牌测评 | 站内已有平台（`platforms` 表）但无评测文章，或已有评测未覆盖关键维度（牌照/费率/提现/客服/合规） | Gamdom 有平台页但无深度评测 |

### 9.3 评分与产出

- 机会评分（初值公式，实施后校准）：`score = 搜索量分（0–40，Keyword Planner 回填后启用，未回填前用关键词类型分：种子词 40 / 长尾词 25）+ 缺口强度分（0–30，缺口问题数 × 权重）+ 可赢性分（0–20，竞品内容质量低/过时程度）+ 商业价值分（0–10，Affiliate 相关度）`，满分 100。
- 产出：选题标题 + 原创大纲（H2 结构 + 每节要点 + 来源清单），写入 `seo_opportunities`；采纳后生成 `cms_article_topics` 行（`status='idea'`），进入原有选题流程。
- 与 76 篇选题库的关系：`docs/TOPIC_BANK_202612.md` 的 76 篇是 Phase A 人工选题库；机会分析是**持续增量来源**，两者共用 `cms_article_topics`，不另建选题表。
- 已知缺口测试用例（验收用，见 §13）：Top-5 研究的 Yandex/Naver 榜单缺口——系统上线后须能对"加密赌场排名（俄语）""加密赌场推荐（韩语）"产出对应机会选题。

## 10. 排名追踪

- **快照节奏**：周频批量（Standard 队列）；TOP 3 紧盯关键词可日频（Live 点查，人工触发，须二次确认费用）；新发布文章首月周频，之后按常规频率。
- **快照内容**：每次调用记 provider/成本/状态/服务商侧任务 ID（验收凭证）；每条结果记 position/domain/title/url/description/serp_features/is_jb8。
- **位移检测**：与上次快照对比，生成 TOP 50/20/10/3 进入/跌出事件；报表展示时间线 + 分引擎统计（平均排名、TOP10 占比、可见度份额、环比）。
- **数据保留**：快照结构化行保留 13 个月（与 GSC 16 个月对齐的取舍；D1 容量考量）；**原始 HTML 不存**，只存结构化结果；聚合报表长期保留。
- **失败处理**：provider 故障 → 状态 degraded/failed、告警管理员、自动切备用 provider（同引擎）；连续失败 3 次停用该 provider 并标红；Naver 的设备维度缺口在报表中标注"引擎不支持"，不得伪造设备分排名。

---

## 11. 与现有系统整合

### 11.1 全链路（选题 → 排名 → 再生产）

```
选题库 TOPIC_BANK 76 篇 + 机会分析增量（§9）
  → 关键词库 cms_article_keywords + seo_keyword_targets（§5.3、§6.2）
  → 原创引擎：角度/大纲（§8.1 步骤 3–4）
  → 草稿 cms_articles draft
  → 原创检测（§8.3，五项；拦截见 §8.4）
  → 人工审核 cms_article_reviews
  → 九语言翻译（translation_jobs + glossary；按 LOCALIZATION_SPEC，不得机翻冒充）
  → 定时发布 publish-due（cron 鉴权方案待定）
  → 前台 /[locale]/articles
  → 排名监控快照（§10）→ 排名报表（§7.7）
  → 增长分析（流量 + Affiliate 转化）→ 复盘 → 新一轮机会分析（闭环）
```

### 11.2 与 /admin/seo M1–M14 的关系（复用，不另起一套）

- 本系统是 `/admin/seo` 下新增的七个模块（§7），与 M1–M14 复用同一后台壳（AdminShell、guard、audit、共用 UI 组件）；不另建后台入口、不另起一套 SEO 后台。
- M1–M4（robots/sitemap/参数规范化）与 M6（前台接入）是一期先行项，本系统依赖其成果：**sitemap 须收录 `/articles`**（现状未收录），否则排名报表无法关联收录状态；canonical/hreflang 由 P0-1 修复（每页自引用 canonical、独立 title/description、补 hreflang），否则多语言排名无法归因到正确 URL。
- M5/M7/M11/M12/M14（二期）与 M8/M9/M10/M13（三期）按 SEO 管理后台 Phase A 排期并行；本系统不重复做 M1–M14 已覆盖的功能（如 robots.txt 管理、参数规范化）。
- **对齐缺口（撰写时已知）**：SEO 管理后台 Phase A 设计文档在另一聊天进行中，本设计撰写时尚未落盘；两份设计落地前须对齐一次，对齐项：(1) 路由命名（`/admin/seo/*` 下七个模块的子路由）；(2) 表名前缀（本系统用 `seo_*`，CMS 用 `cms_*`，不得混用）；(3) 菜单结构（七个模块在 AdminShell 的入口位置）；(4) 成本字段口径（`cost_usd` 的币种与精度）；(5) M1–M14 各编号的具体定义以 Phase A 设计文档为准，本设计不复述、不编造编号含义。

### 11.3 与 P0-1 的关系

P0-1（canonical/hreflang/独立 title/description）是本系统排名数据可用的前置条件；本系统上线后，排名报表按 canonical URL 聚合（同一内容多语言版本不得重复计数）。P0 轮进行中，实施开工须等 P0 轮完成。

### 11.4 与 Top-5 研究缺口的关系（本系统是正式修复）

三篇 Top-5 主稿的调研用聚合检索，无法做七家引擎逐一实测（Yandex 俄文榜、Naver 韩文原创榜未覆盖）。本系统建成后，Top-5 类选题的"各引擎前几名"以本系统快照为准，发布前复核；尤其是 Yandex/Naver 榜单，须以本系统数据为准，不得再用聚合检索代替。

### 11.5 实施前置依赖（撰写时已知状态）

- P0 优化轮进行中；**已知阻塞**：P0 轮在途损坏 `app/[locale]/community/page.tsx`——`export const dynamic = "force-dynamic"` 重复出现在第 17 行与第 65 行，导致共享开发服务器全页 500；部署前须让 P0 轮修掉并重跑构建。本系统实施开工须等 P0 轮修复并完成。
- SEO 管理后台 Phase A 设计进行中（见 §11.2 对齐项）。
- `publish-due` 的 cron 接入与调用鉴权方案未定；排名快照的定时触发复用同一触发器机制，方案确定前不对外暴露调用方式。

## 12. 分期实施计划与成本

### 12.1 成本表（按 §2 矩阵；假设：每周查一次，桌面端，TOP10）

基数：现状库 210 词（7 语言组 × 30）+ fr/th 待补 60 词 = **270 词**；24 个语言 × 引擎组合 → 每周约 720 次，每月（4.33 周）约 **3,120 次**。

| 场景 | 月调用量 | DataForSEO Standard（主力） | Bright Data PAYG | SerpApi |
|---|---|---|---|---|
| 现状库 270 词 | ~3,120 | **~$1.87/月** | 免费 5,000 额度内 $0 | $150/月（Production 档起步） |
| 场景 A：500 词总量 | ~5,800 | **~$3.48/月** | 免费额度抵扣后 ~$1.20/月 | $150/月 |
| 场景 B：每语言 500 词（共 4,500 词） | ~52,000 | **$31.20/月**；Live $104/月 | ~$70.50/月 | $725/月（Searcher 档） |

- 一次性：DataForSEO 最低充值 **$50**（余额不过期，可作后续抵扣），先充 $50 可跑数月。
- 乘数提醒：(1) 桌面 + 移动双设备监控 → 上述调用量与费用 **×2**；(2) 竞品分析要 TOP50 而非 TOP10 时：DataForSEO **×5**（按每 10 条计费）、Bright Data **×5**（须分页请求），SerpApi **×1**（`num=50/100` 一次调用计 1 次）；(3) ru 词库补齐后（30 词，+2 组合）：每月 +约 260 次，DataForSEO Standard +约 $0.16/月。
- Naver 官方直连当前免费，不计入上表；Yandex 二期按 $4.00/千次同步另算（见 §12.4）。

### 12.2 一期（Phase 1，核心）

- **范围**：Google + Bing（DataForSEO 主力）+ Naver（API HUB 官方直连）+ GSC / Bing Webmaster 自有站校准；关键词库复用 210 词 + 补 fr/th 60 词；快照周频 TOP10、桌面端先行，移动端第二批；七个模块先行版（监控/关键词/域名库/文章分析/报表先行；原创检测先行版 = 文字相似度 + 自有重复度；机会推荐先行版 = 缺口列表）；Yahoo（第三方）与 DDG（en）第二批；Yahoo! JAPAN 标未接入；Yandex 不接。
- **依赖**：P0 轮完成（含 §11.5 的阻塞修复）+ SEO Phase A 设计对齐（§11.2）；`publish-due` cron 鉴权方案确定后，快照定时触发复用同一机制。
- **交付**：7 张 `seo_*` 表迁移（本地验证，不直接写线上 D1；应用前备份）；适配器层（DataForSEO + Naver + GSC + Bing Webmaster）；七个模块先行版；验收测试（§13）。

### 12.3 二期（Phase 2，完整版）

- Yahoo! JAPAN 专项：验证 ReefAPI 或另寻日本本地 SERP 源；未验证前保持"未接入"，ja 先用 Google/Bing。
- 机会分析完整版（§9 四类缺口 + 评分）；原创检测完整版（结构相似度 + 来源核验 + 图片版权检查，§8.3 五项全量）。
- SerpApi 备选接入（TOP50 常态化或需要 Legal Shield 时）。
- Yandex 最小覆盖评估（为俄语市场二期做准备；不采购、不接线，只做方案与成本确认）。
- 相似度计算规模化：语料上去后评估外部向量/检索服务。

### 12.4 三期（二期俄语市场扩展）

- Yandex 官方 Search API 接入（日间同步 $4.00/千次；Wordstat 同时补关键词量数据；Webmaster API v4 作自站补充）；ru 关键词库建立（30 词起）；俄语市场报表。
- 前置：ru 站点语言接入完成（04:46 决定，另轮负责）；Yandex 开户付款可行性确认（美元签约主体在塞尔维亚/迪拜，从中国付款的可行性须开户时确认）。

## 13. 验收测试方案

1. **真实接入验证**：每个"已接入"引擎须有真实 API 调用成功记录（快照行 + `seo_provider_usage` 行 + 服务商侧任务 ID），测试报告附调用 ID/时间；**不得用模拟数据冒充真实排名**。
2. **"未接入"展示**：Yahoo! JAPAN、Yandex（一期）、DuckDuckGo（未接时）在监控页明确显示"未接入"及原因；无数据处显示"—"，不得显示 0 或编造排名；已退役的 Bing v7、Custom Search 显示"已退役"。
3. **失败状态**：断开 provider 模拟失败 → 状态变 failed、告警、备用切换；连续失败 3 次自动停用；成本超预算阈值 → 告警并暂停非核心快照。
4. **原创检测验收**：准备抄袭样本、轻微改写样本、拼接样本、机翻冒充样本各若干，检测须拦截；自有重复样本须命中；图片无来源样本须拦截；人工复核流程（通过/驳回须填理由、记审计）走通。
5. **机会分析验收**：以已知缺口为测试用例（Top-5 研究的 Yandex/Naver 榜单缺口），系统须产出对应机会选题与大纲。
6. **发布拦截验收**：高风险/block 文章调发布接口须被拒绝并返回明确原因；定时发布跳过未通过文章并记入发布记录。
7. **回归**：九语言前台 + 后台七模块 en/zh-CN 回归；D1 迁移本地验证 + 备份；成本报表数字与服务商账单抽样核对。

## 14. 需要用户决定的事项

1. **DataForSEO 账号 + $50 充值**：谁注册、用谁的邮箱/付款方式；充值后余额不过期。
2. **Naver Cloud 开户**：是否需要韩国本地身份/手机号（未查到，开户时确认）；付费后价格与免费期结束时间未知，需在开户控制台确认。
3. **Bright Data 账号**：免费 5,000 次/月（DDG 补位 + 备用），免信用卡即可开。
4. **SerpApi 是否签约**：$150/月 Production 起；Google 2025-12 起诉案须法务复核；仅在 TOP50 常态化或需要 Legal Shield 时考虑，一期不签。
5. **Yahoo! JAPAN**：接受一期"未接入"（ja 先用 Google/Bing），还是立项验证 ReefAPI/日本本地源（需另行预算与合规评估）。
6. **预算**：按 §12.1 的月费 + $50 一次性充值；双设备与 TOP50 的乘数是否接受。
7. **ru 关键词库**：ru 已定为第 10 个站点语言，ru 词库（30 词起）由谁在何时补齐；Yandex 监测仍二期不变。
8. **原创检测阈值初值**：§8.3 的 0.15/0.25/0.60 等为设计初值，须以实测语料校准后定终值；是否接受先按初值上线、再校准。
9. **实施开工时间**：等 P0 轮完成（含 §11.5 的社区页阻塞修复）+ SEO Phase A 设计对齐后开工；用户 04:49 要求"先全部理顺逻辑再去做"，本设计须经审阅通过后才能进入实施。

---

## 附录 A：来源链接（调研员核实，查询日 2026-11-30）

**Google 官方**：Custom Search JSON API 概述（含停服与定价原文）https://developers.google.com/custom-search/v1/overview ；Search Console API 使用限制 https://developers.google.com/webmaster-tools/limits ；Search Console API 取数指南 https://developers.google.com/webmaster-tools/v1/how-tos/all-your-data ；Google Ads API Keyword Ideas https://developers.google.com/google-ads/api/docs/keyword-planning/generate-keyword-ideas

**Bing / Microsoft 官方**：Bing Search APIs 退役公告 https://learn.microsoft.com/es-es/lifecycle/announcements/bing-search-api-retirement ；Bing Web Search API v7 查询参数（历史参考）https://learn.microsoft.com/en-gb/previous-versions/bing/search-apis/bing-web-search/reference/query-parameters ；Bing Webmaster API GetQueryPageStats 方法参考 https://learn.microsoft.com/en-us/dotnet/api/microsoft.bing.webmaster.api/interfaces.iwebmasterapi.getquerypagestats?view=bing-webmaster-dotnet

**Yandex 官方**：Search API 定价 https://aistudio.yandex.ru/en/docs/search-api/pricing ；配额与限制 https://aistudio.yandex.ru/en/docs/search-api/concepts/limits ；接口文档 https://aistudio.yandex.ru/en/docs/search-api/api-ref/WebSearch/search

**Naver 官方**：NAVER API HUB 总览与 FAQ https://guide.ncloud-docs.com/docs/en/apihub-overview ；迁移调研（旧中心停新申请 2026-07-31、现有用户至 2027-06-30）https://github.com/cmdspace-dev/cmds-achmage/blob/HEAD/docs/research/R-014-high-value-fact-checking-research-mcps-and-naver-search.md

**其他官方**：Yahoo! JAPAN 开发者网络（现状：无 Web 搜索 API）https://developer.yahoo.co.jp/ ；Yahoo BOSS 停用（2016-03-31）https://en.wikipedia.org/wiki/Yahoo_Search_BOSS ；DuckDuckGo Instant Answer API 实测 https://serplify.io/blog/duckduckgo-search-api/ ；Yahoo! JAPAN 结果由 Google 提供（协议至 2027-03-31）https://venkatapagadala.com/notebook/schema/engines/yahoo-japan

**第三方（价格/覆盖，签约前须复核原文）**：DataForSEO SERP API 定价（已直开）https://dataforseo.com/apis/serp-api/serp-api-pricing ；DataForSEO 支持的搜索引擎 https://dataforseo.com/help-center/search-engines-serp-api ；SerpApi 定价（三源交叉，官网本次因域名屏蔽未能直开）https://www.stork.ai/en/serpapi-pricing ；Bright Data SERP API 文档 https://brightdata.mintlify.app/products/serp-api/introduction ；Oxylabs 定价（已直开）https://oxylabs.io/pricing ；Yahoo! JAPAN 线索（待核实，非推荐）https://reefapi.com/yahoo-japan-search-api

## 附录 B：未查到 / 待确认清单（实施前确认，不编造）

1. Bing Webmaster Tools API 读取接口的官方 QPS/QPD 数字——官方方法参考页未公布。
2. GSC API load quota 的具体数值——Google 只说按 10 分钟 / 1 天计量，未公布数字。
3. Google Ads API Keyword Planning 的精确 QPM/QPS——官方未公布。
4. Microsoft Web IQ 官方定价页原文（$7/千次）与禁存条款原文——本次为多家第三方 2026-11 汇总转引，签约前必须复核。
5. DataForSEO 对 Yandex / DuckDuckGo 的 SERP 覆盖——帮助中心与端点参考口径不一致，以帮助中心为准（SERP 无），签约前书面确认。
6. SerpApi 对 Bing / Yandex / Naver 各引擎的逐项覆盖与实时价格——本次未逐项打开其定价页核实。
7. Naver API HUB 转付费后的价格、免费期结束时间；开户是否需要韩国本地身份/手机号；API HUB 版 web 搜索的 `display` / `start` 上限。
8. Yandex 从中国付款的可行性（美元签约主体在塞尔维亚/迪拜）。
9. 任一第三方 SERP API 是否覆盖 search.yahoo.co.jp——向 SerpApi / DataForSEO / Bright Data 书面询价确认。
10. Yahoo! JAPAN 搜索 API 2013 年下线公告的官方原文链接（本次引用的是 Tech Blog 公告经 Hatena 转载的文本）。
11. SerpApi / Bright Data 官方定价页的直接打开（本次因域名屏蔽未能直开）；Scrapingdog 非 Google 引擎每次几 credits 的官方口径；Oxylabs /Search 的引擎清单；ValueSERP 官网"$0.50/千次"与"$1.60/千次"标价的真实含义。

## 附录 C：与 Top-5 研究缺口的对照（本系统是正式修复）

| Top-5 研究缺口（2026-11-30） | 本系统建成后的修复方式 |
|---|---|
| 聚合检索无法按七家引擎分别独立出结果 | 快照按引擎独立记录（`seo_snapshots.engine`），排名报表分引擎统计 |
| Yandex 俄文榜单未覆盖（未用俄文关键词） | 二期 Yandex 官方 API + ru 关键词库；一期明确标"二期待接入"，不假装有数据 |
| Naver 韩文原创榜单稀缺 | 一期 Naver API HUB 直连，ko 关键词的 Naver 排名为第一优先级数据源 |
| Yahoo JP 日文榜单与全球榜口径不同 | Yahoo! JAPAN 单独立项；ja 先用 Google/Bing，Yahoo JP 真实排名待第三方确认后接入 |
| 无法指定某一引擎单独检索 | 适配器层每个引擎独立任务模型，可单引擎点查（Live） |
| 对外口径不得写成"已在 Yandex / Naver 实测第 X 名" | 所有排名均有快照行 + 服务商侧任务 ID 作验收凭证；无快照即无排名 |
