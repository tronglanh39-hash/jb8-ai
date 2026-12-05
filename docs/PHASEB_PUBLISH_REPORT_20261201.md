# Phase B 文章发布专案报告（2026-12-01）

协调人：Phase B 发布专案。用户授权：CTO 自动审核 76 篇 CMS 草稿并安排发布，发布前不用再问用户。

## 一、审核结果：76/76 通过，0 不通过

### 审核范围
生产 D1（jb8-ai）cms_articles：88 行（84 草稿 + 4 已发布 top5）。
76 篇新导入草稿（created_at 2026-12-01T15:13，Phase B 73 篇 + Phase A 样稿 3 篇 bc-game/binance/metamask），
排除 4 篇已发布 top5 与 8 篇旧草稿（2026-11-19 至 11-24，无配图）。

### 机械检查（全部通过）
- 禁词：返佣/佣金/分成/联盟计划/获得佣金/事实核验清单/外部来源/FAQ/预测词（将上涨/已见底/值得买入）——0 命中。
- “可能”13 处：全部在标准风险提示语里（“杠杆交易可能导致全部本金损失”“赌博可能成瘾并导致财产损失”），不是对事实的 hedging，通过。
- 表格：0。FAQ 节：0。第三方链接/域名当链接文本：0（Gate.io、Sportsbet.io 是品牌名本身；工具名 mempool.space/Blockstream/DefiLlama/Etherscan/CoinGecko/RWA.xyz 仅正文纯文本提及，无链接，符合模板）。
- slug 唯一：76/76。featured_image 均为 SVG 且文件齐全：76/76，0 缺失。
- 分类：news 30、tutorial 12、cex-review 9、platform-review 8、casino-review 8、community-feature 6、dex-review 3，内容与分类一致（web3-monthly-review-method-2026 为月度回顾方法说明，归 news 合理）。
- seo_title/meta_description/h1/body_markdown：76/76 齐全，0 空。
- 奖励文案：8 篇含奖励数字的赌场评测均带单行小字“具体优惠信息以官方网站为准。”；另 2 篇提到奖励的指南（fun-community-guide、staking-finance-guide）未写具体平台奖励数字（前者是站内积分、后者明确“不写具体收益率”），无需该小字。

### 关键日期/数字联网核实（全部属实）
- BC.GAME 莱斯特城赞助 2026-11-18 双方协议终止：多家信源一致（soloscore、straitstimes、igamingrepublic、gamblersconnect 官方声明 11 月 18 日）。
- 币安热钱包事件 2026-10-29 暂停提现：属实（CoinDesk、Binance 官方报告，约 63.4 亿美元受影响）。
- MetaMask Solana 原生支持 2025-07-08、比特币原生支持 2025-12-15：属实（多家信源一致）。
- 美国现货比特币 ETF 2026 年 11 月净流出约 53.9 亿美元、创单月最大纪录、比特币月内跌幅约 20%：属实（CoinDesk/SoSoValue，53.9 亿、跌 22%）。
- 以太坊 Fusaka 2025-12-03 主网上线、PeerDAS、Blob 目标 14/上限 21、Glamsterdam 10 月 6 日上 Sepolia、Hoodi 推迟、主网日期未定：属实。
- CLARITY 法案参议院程序性表决 2026-09-15 以 49 票对 50 票未达 60 票门槛、法案搁置；GENIUS 法案 2025-07-18 签署：属实。
- 香港《稳定币条例》2025-08-01 生效、MiCA 稳定币条款 2024-06-30、发牌规则 2024-12-30、过渡期 2026-07-01 结束：属实。

### 篇幅说明
按类型判定（模板口径），不按单一字数卡：
- 评测 28 篇：384–626 字，均为 6 段完整结构（创立/产品/费率或奖励/安全/CTA/风险提示），通过。
- 资讯 30 篇：185–300 字，3 段短资讯（模板要求 300 字内），通过。
- 教程/指南 12 篇 + 社区 6 篇：步骤式，483–995 字，结构完整，通过。
- 两处轻微观察（不构成不通过，留 CTO 定夺是否改）：binance-review-2026 正文括号“（据CoinDesk报道）”；web3-ama-events-guide-2026 提到“CoinDesk 活动页”。均为纯文本提及、无链接、无来源节，事实已核实无误。

### 结论
**通过 76 篇，不通过 0 篇。** 全部进入排期。

## 二、排期表（76 篇，2026-12-03 至 12-08）

- 方式：每天 08:00–20:00 CST，每小时一篇（12-03 至 12-07 每天 13 篇；12-08 11 篇，08:00–18:00）。
- publish_at 已写入生产 D1（UTC ISO 格式），status 仍为 draft。
- 首篇：bitget-review-2026，2026-12-03 08:00 CST（2026-12-03T00:00:00Z）。
- 末篇：metamask-review-2026，2026-12-08 18:00 CST（2026-12-08T10:00:00Z）。
- 每日篇数：12-03：13；12-04：13；12-05：13；12-06：13；12-07：13；12-08：11。合计 76。
- 完整逐篇排期见 /tmp/phaseb-schedule.json（slug、id、publish_at UTC、CST 时间）。
- 排期写入前已备份 76 篇原状态：~/workspace/jb8-ai-backups/phaseb-pre-schedule-snapshot-20261201.json。

注：76 篇 zh-CN 翻译行已随审核通过置为 published（CTO 审核通过即批准），
文章本身仍为 draft、到点前不在前台显示；到点后 cron 只翻文章状态，前台即正常显示内容。

## 三、追加导入的 3 篇独立草稿（均 status=draft，publish_at=NULL，不发布、不排期）

| slug | 分类 | 语言 | 状态 |
|---|---|---|---|
| how-to-use-jb8-blockchain-explorer | tutorial | zh-CN | draft |
| jb8-fun-community-guide | community-feature | zh-CN | draft |
| bc-game-review-2026-en | casino-review | en | draft |

- 前两篇是 docs/drafts/ 根目录的独立草稿（不在 76 篇 Phase B 批次内）；第三篇是 BC.GAME 英文版重译（CTO 已审核通过，6 段 312 词，关键日期 2026-11-18 已核实）。
- 注意：这 3 篇与 76 篇中的 blockchain-explorer-intro-2026、fun-community-guide-2026、bc-game-review-2026 主题重叠、文本不同（独立草稿为旧版，其中 how-to-use-jb8-blockchain-explorer 仍含“常见问题”节，Phase B 版已按模板去掉）。三篇均只作草稿入库，未发布，后续去重/取舍由 CTO 定。
- 导入后全库：91 行（87 草稿 + 4 已发布 top5）。

## 四、定时发布 cron

- 名称：cms-phaseb-scheduled-publish（“Phase B 文章定时发布（每小时）”）。
- 频率：每小时一次（interval 1h）。首跑：2026-12-01 23:51 CST；此后每小时。
- 归属：goal:jb8-ai-web3。
- 逻辑（每轮）：查 Phase B 排期窗口内到点的草稿（status='draft' 且 publish_at 已到），确认有已发布翻译行后，将文章 status 改为 published（不改 publish_at、不改内容）；只在有发布时汇报，否则一句“无到点文章”。
- 现成机制：代码里已有 publish-due 路由（scheduled_at + status='scheduled' 机制），但无 cron 调用它；且本批按任务要求走 publish_at + draft 机制，故新建本 cron，不复用 publish-due。

### 两个关键修正（已落实到 cron 任务体）
1. **窗口守卫**：8 篇旧草稿的 publish_at 在 2026-11-19 至 11-24（已过去）。若 cron 只比 publish_at <= now，会误发布这 8 篇。已加下限 publish_at >= '2026-12-03 00:00:00'，只认 12-03 至 12-08 排期窗口。3 篇追加草稿 publish_at 为 NULL，永不触发。
2. **时间比较必须用 datetime() 解析**：publish_at 存 ISO 8601（带 T 与 Z），datetime('now') 返回空格格式，二者裸文本比较会错（T 的 ASCII 大于空格，导致到点文章判为未到点）。已实测确认：裸比漏判，datetime(publish_at) 解析后比较正确。cron 的 SQL 已改用 datetime(publish_at)。

## 五、读回核实

- publish_at：76 篇全部在排期窗口内（2026-12-03T00:00:00Z 至 2026-12-08T10:00:00Z），status 均为 draft；首三篇 bitget 12-03T00:00Z、bybit 01:00Z、coinbase 02:00Z 正确。
- 翻译行：76 篇 zh-CN 翻译 status='published'，共 76 行。
- 3 篇追加草稿：入库核实（slug、分类、语言、draft、publish_at NULL、翻译行 draft 且正文齐全）。
- cron：已建（cms-phaseb-scheduled-publish，每小时），首跑 2026-12-01 23:51 CST；任务体含窗口守卫与 datetime() 修正。
- 发布流程验证（临时草稿，0 残留）：建临时草稿 __test-phaseb-publish-20261201（publish_at 1 小时前、翻译已 published）→ 手动执行与 cron 相同的发布 UPDATE，文章 draft→published 成功（1 行）→ 删除临时文章与翻译行，读回 0 残留；全库恢复 87 草稿 + 4 已发布。另实测 cron 的 SELECT（窗口守卫 + datetime 解析）在当前时点返回 0 篇到点（正确：排期未开始、旧草稿被窗口排除）。
- cron 首跑（手动触发）已排队，待回执确认 worker 能执行并读生产 D1。

## 六、待 CTO / 主会话注意

- 首次真正发布在 2026-12-03 08:00 CST（bitget-review-2026）；cron 每小时跑，到点即发。
- BC.GAME 英文版（bc-game-review-2026-en）目前只有 en 翻译行，无 zh-CN 行；如后续要出中文版需另走翻译流程。另 bc-game-review-2026（zh-CN，76 篇内）已排期。
- 8 篇旧草稿与 3 篇追加草稿均未排期、未发布；旧草稿是否发布、追加 3 篇与 76 篇重叠主题的取舍，待 CTO 定。
