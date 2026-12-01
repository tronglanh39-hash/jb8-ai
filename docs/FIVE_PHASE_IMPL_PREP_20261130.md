# JB8.ai 五阶段整改 · 实施准备文档（多路并行开工包）

- 日期：2026-11-30（报告日）
- 依据：`docs/COMPETITOR_RESEARCH_RECTIFICATION_20261130.md`（竞品报告，818 行）§5 差距对照 + §6 H5 清单 + §7 五阶段计划；`docs/PHASE1_INSPECTION_20261130.md`（第一阶段只读检查）文件:行。
- 性质：**只做实施准备，不改代码、不动 D1、不部署。** 用户一点头（“先看报告，晚点再定”之后）即按本文多路开工，不用再等拆解。
- 范围：Phase 2 浏览器、Phase 3 Web3 App、Phase 4 广告 + 导航语言。**不含 Logo 替换轮（主聊天单独跑，测试环境）与三篇 Top-5 专题（另有一路并行准备），本文不碰 Logo 与专题文件。**
- 基线（实施开始时先核对）：线上版本 f7d9d4be 之后，Aster 修复已部署（2bbea68e，迁移 048）、俄语已部署（2e4f14cd）及俄语修复批次 2（2cff7340）。本文引用的文件:行于 2026-11-30 11:24 在工作树上抽查核对过一次（见各包“核对”栏）；实施开始时各包先复核一次行号，树已移动的以复核为准，不硬套旧行号。
- 评分规则（全阶段通用，用户 2026-11-30 10:25 改定，取代 P0-2 的真实聚合 / <5 条显示“评价不足”规则）：**默认评分 = 35 人真实模拟评分；没有评分时显示“暂无评分”，绝不显示空星星。** 任何包不得渲染 `☆☆☆☆☆` 空星占位，不得回退到“评价不足”。

## 0. 并行工作方式（先读，违反即撞车）

### 0.1 一条硬约束

同树 / 同 D1 / 同部署线一次只跑一路（报告 §7.5）。“同时工作”指**并行编写 + 并行评审**，不指并行合入、并行迁移、并行部署：

- 每个包 = 一个独立 git worktree + 一个分支，分支名 `jb8/p2/p2-a-search` 这种格式，包内文件独占（见各包“独占文件”）。
- 合入顺序固定：Phase 2 各包 → Phase 3 各包 → Phase 4 各包；同一阶段内按 §4 合并队列顺序合入，不得插队。
- D1 迁移号按合入顺序分配，不得两个包各写一个同号迁移；迁移号在共享台账里预占（实施启动时建 `docs/MIGRATION_QUEUE_20261130.md`，先到先占）。报告 §8 称下一个可用迁移号为 049（截至报告时，048 已被 Aster 修复使用），实施前以 `database/migrations/` 现状核对为准。
- 每次部署前先做新备份（1012 备份已过期，早于俄语修复批次 1+2，见报告 §7.5）。
- 每个包独立通过 TS 0 / ESLint 0 / 生产构建 / 相关测试后才进合并队列；合入后整树再跑一次全量测试。

### 0.2 三个必须先冻结的契约（串行瓶颈，见 §5）

1. **分页契约**（P2-0/P2-B 前置，约 1 小时）：`queryChain20` 的分页返回形状（page / cursor / total / hasMore / 每页条数）冻结后，各链适配器才能并行写。
2. **底部间距契约**（AD-A 前置）：CSS 变量 `--jb8-floating-bar-h` 与 `padding-bottom` 补偿规则冻结后，E-14、W-7、AD-3 才能各自写移动端布局而不互相覆盖。
3. **35 人模拟评分规约**（W-D 前置，见 §7.3）：分布形态、种子、存储位置（D1 `default_rating` 还是计算得出）目前报告里**没有定义**，开工前必须先写一页规约，否则 W-D 无法动手。

### 0.3 通用验收底线（所有包）

- 真实数据优先：无数据的模块不渲染或写“不支持 / 不提供”，绝不拿别链数据冒充、不编数；失败态与真实零值明确区分（不显示 $0 空态当真实余额，OKLink 的教训，报告 §1.5）。
- 移动端 390px 真机验收：无整页横向溢出（页面 `overflow-x: clip`）、正文 ≥16px、触摸目标 ≥44×44px、复制按钮有反馈。
- 十语言：所有面向用户的文案走词典（含 ru）；语言数按十语言算（俄语已上线，报告 §5.4 D-2）。
- 返佣规则：返佣 / 佣金数字不向用户展示，任何包不得新增返佣数字渲染（Aster 标准：9 语言 0 返佣 badge，复验为准）。
- 凡报告标“未核实”的项，原样保留为未核实，不补编数据（清单见 §8）。

---

## 1. Phase 2 — 浏览器（报告 §7.1：14 项，P0 12 项 + P1 2 项 E-3/E-12）

### 1.1 包总览

| 包 | 报告项 | 目标（一句话） | 独占文件（实施开始时复核行号） | 可并行否 |
|---|---|---|---|---|
| P2-0 | 前置 | 把 `result/page.tsx` 按详情类型拆成独立组件文件，不改行为，解锁并行 | `app/[locale]/explorer/result/page.tsx`（1736 行）；产出 `result/_components/` 下 AddressResult / TxResult / BlockResult / TokenResult 等 | 否 — 最先做，机械拆分 |
| P2-A | E-1、E-2、E-3 | 统一搜索：自动识别 + 建议下拉 + 历史 | `app/[locale]/explorer/page.tsx`（247 行，搜索区）；新建 `components/explorer/SearchSuggestions.tsx`；`lib/chains/types.ts:474` detectQuery20、`:561` matchChainsForQuery | 是（与 P2-B、W-A、AD-C、AD-B 同批） |
| P2-B | E-10 | 逐链真实分页（链适配器层，不含 UI） | 见 1.2 链分组；契约入口 `lib/chains/index.ts:147` queryChain20 | 是（链分组之间互相并行） |
| P2-C | E-4、E-5 | 链选择器 + 浏览器首页（概览卡 / 14 天图 / 双栏 / 热门代币） | 新建 `components/explorer/ChainWall.tsx`、`components/explorer/HomeModules.tsx`；`app/[locale]/explorer/page.tsx` 的合入行由 P2-A 包主理，P2-C 只交组件 | 是（只交新文件，合入串行） |
| P2-D | E-6、E-7、E-8、E-9 | 四个详情页补齐（地址三段式 / 交易双状态+确认数 / 区块交易列表 / 代币持有人+转账） | P2-0 拆出的对应组件文件；链适配器只读，不改 P2-B 拥有的分页逻辑 | 是（P2-0 完成后；四个详情按文件分，可再拆 4 人） |
| P2-E | E-14、B-5 | 浏览器 H5：390px 单列卡片、交易列表列精简、资产卡去留白、复制按钮 ≥44px | P2-0 拆出的 AddressResult + TxTable；`app/[locale]/explorer/result/CopyButton.tsx`；`app/globals.css:99` 的 `.card` 移动端内边距（与 W-7 共用，见 §4） | 是（P2-0 完成后；与 P2-D 按组件文件分工） |
| P2-F | E-11、E-12、E-13 | 筛选（快筛+高级筛+底部弹出层数量筛）+ CSV 导出真实页 + 不支持/N/A/失败态标注 | `result/page.tsx:659` FilterForm（P2-0 后在其组件内）；`app/api/blockchain/export`（CSV 导出接口）；`lib/chains/types.ts:391,427` notSupported 标注；`result/page.tsx:124-131` exportHref | 是（P2-0 完成后；CSV 接口文件独立，可先行） |

### 1.2 P2-B 链分组（E-10 的并行切法）

现状（Phase-1 B3 表，实施前复核）：真实分页仅 TRON（TronGrid 游标，`lib/chains/wrapped.ts:412-462`）、BTC/LTC（Blockchair offset，`lib/chains/utxo.ts:310-349`）、DOGE（BlockCypher before 游标）、XRP（marker，`lib/chains/xrp.ts:200-234`）。以下分组每组一个分支，组间零共享文件：

| 子包 | 链 | 改动点（Phase-1 所载行号，复核为准） | 验收 |
|---|---|---|---|
| P2-B1 | EVM ×7（ETH/BSC/ARB/OP/POL/Base/AVAX） | `lib/chains/evm.ts:180` 写死 `page=1&offset=10`、` :280` `txHasMore=false`；`getAddress` 不接收 page 参数 | 翻页真实请求新数据，总数真实；无 key 时交易列表仍走 `notSupported` 标注，不静默变空白 |
| P2-B2 | Cardano | `lib/chains/cardano.ts:141-146` 全量取回后内存 `slice` → 改服务端/游标分页 | 不再内存切片；大数据量地址不全量取回 |
| P2-B3 | TON / SUI / Aptos / NEAR / Cosmos / Stellar / Solana | `ton.ts:5`（注释“分页暂不支持”）、`sui.ts:168`、`aptos.ts:176`、`near.ts:191`（`page=1` 写死）、`cosmos.ts:127`、`stellar.ts:158`、`wrapped.ts:1136` 的 `txHasMore=false` | 每链翻页后数据变化；可再拆 2 人（B3a：TON/SUI/Aptos；B3b：NEAR/Cosmos/Stellar/Solana） |
| P2-B4 | Polkadot | `notSupported: ["tx-list","tx-lookup"]`，无交易列表 → 补交易列表 | 有交易列表 + 真实分页；接不通则明确写“不支持”，不编数 |
| P2-B5 | TRON / BTC / LTC / DOGE / XRP（验证包，不写新分页） | 只复验现有真实分页 + 总数口径 | 逐链点通翻页，总数、每页条数真实 |

**P2-B 前置条件**：分页契约冻结（§0.2-1）。P2-B 与 P2-D 的接口：链适配器只负责“给某一页数据 + 总数/hasMore”，UI 的 25 条先览 + View all 模式（E-6）由 P2-D 在组件层实现，不进适配器。

### 1.3 Phase 2 各包验收标准（对齐头部浏览器水平，不只抄 OKLink）

- E-1：粘贴 6 类输入（0x 地址/哈希、T 地址、Solana Base58、BTC 格式、区块数字、代币名）各 2 个，全部进正确详情页；识别不出时出现手动选链下拉，不跳错链（对标：OKLink 跨链识别；Aptos 零前置选择 + `/?search=` 可分享；Blockchair 按哈希格式识别链）。
- E-2：输入 TRON 地址，出现与 OKLink 用户截图同结构的建议（类型 Tab + TRON 链 chip + 地址 (1) 计数 + 完整地址卡片 + 清除 × + 取消）；移动端联想建议 3–4 条；无效输入有明确错误提示；零结果页给推荐 / 清空筛选 / 热门，不可空白；弱网超时提示与重试（对标：OKLink §1.6 图 1；Arbiscan Trending 代币/地址；Etherscan 分组建议）。
- E-3（P1）：历史本地保存，可逐条清除与全部清空，可点回填；不上传、不跨设备同步。
- E-4：链下拉可搜索；链墙每卡币价 / 最新块 / 平均费三项真实数据；URL 含链参数、可分享 / 回退；未接通的链不出现（对标：Blockchair 48 链卡片墙；Aptos 网络选择器置顶；Snowtrace 交易页首行标 `Blockchain: C-Chain (43114)` + URL `?chainId=`）。
- E-5：首页首屏有概览卡（币价 / 市值 / TPS / Gas / 最新块）与最新区块 / 交易双栏各 6 条 + 热门代币；只接真实数据，无数据的模块不渲染、不编数（对标：Etherscan 双栏各 6 条；Tronscan 区块流 + TVL 表 + 热门代币表）。
- E-6：地址页三段完整（完整地址 + 复制按钮 + 标签 / 原生币余额币+美元 + 代币持仓总数与价值 + 链原生资源 / Tab 分组交易先给 25 条 + View all）；复制按钮 ≥44px 且有反馈；持仓可排序 / 搜索 / 分页；垃圾币默认折叠（已有功能保留）（对标：Solscan 三数并列 + Portfolio；Etherscan Tab + 25 条先览；OKLink §1.6 图 2）。
- E-7：交易页 Result + Status 双字段（成功/失败原因 + 已确认/未确认）；确认数直接给数字；核心字段在上，Nonce / Position / Gas 明细 / 事件日志折叠在“更多详情”内；时间相对与绝对 UTC 并列；代币转账列表（对标：Tronscan 双字段；Snowtrace 确认数大数字 + 时间双列；Etherscan More Details 折叠 + 事件日志表）。
- E-8：区块页含高度 / 状态 / 时间 / 交易数 / 大小 / Gas 用量与上限 / 出块方或验证者 / 奖励 / 哈希链 + 交易列表（对标：Etherscan 区块详情；BscScan 区块行突出验证者）。
- E-9：代币页含合约 / 精度 / 供应量 / 持有人数 / 转账记录 / 价格与市值（注明来源）；同名代币以合约 / mint 地址为准并显式提示同名风险（对标：Etherscan 代币页；Solscan 同名多候选提示——反面：无假币强提醒不可学）。
- E-10：21 条链逐项点通翻页，总数真实、每页条数真实、翻页后数据变化；Cardano 不再内存切片；Polkadot 有交易列表（对标：Tronscan 页码 + 总数 + 20/页 + 跳页框；Solscan Item 1 to 10；Etherscan/Basescan 25 条先览 + View all；OKLink 代币转账总数 351）。
- E-11：快筛（全部 / 原生币 / 各代币标准）与高级筛选（时间范围、方向、状态、代币、金额范围）逐项点通；筛选后回第一页；参数进 URL，可收藏分享；数量筛选为底部弹出层（最小值–最大值 + 重置/确定）（对标：Tronscan 按代币标准过滤；Blockchair URL 查询串；OKLink §1.6 图 3）。
- E-12（P1）：CSV 导出内容与当前筛选 / 页码一致，不再恒为第 1 页 10 笔；导出按钮与筛选同行放置（对标：NearBlocks CSV Export）。
- E-13：不支持字段逐页核对，写“不支持 / 不提供”或 “N/A”；接口故障时显示错误与重试，不显示 $0；价格有来源标注（对标：Blockchair “N/A”；CoinGecko N/A / - / “unavailable”；反面：OKLink 数据失败显示 $0/暂无交易）。
- E-14：390px 真机逐页验收：无横向溢出、无标题截断、无右侧留白；交易列表列精简为时间 / 收发 / 金额 / 状态（IN/OUT 徽章），其余列进详情页；正文 ≥16px；分页用 “Page X of N”；详情卡列表卡片模式 + 标题手机堆叠；哈希 break-all 换行 + 行内复制图标；链切换器进全宽下拉或抽屉；汉堡抽屉选后即关（对标：Etherscan 390px 实测无溢出 + Page 1 of 4；NearBlocks PR #1468；Aptos 汉堡抽屉选后即关；OKLink §1.6 单列卡片 + 底部弹出层筛选）。图三标题左缘截断静态检查未定位，需真机复现确认（未核实，见 §8）。

---

## 2. Phase 3 — Web3 App（报告 §7.2：7 项，P0 5 项 + P1 2 项 W-5/W-6）

| 包 | 报告项 | 目标（一句话） | 独占文件（2026-11-30 11:24 核对） | 可并行否 |
|---|---|---|---|---|
| W-A | W-1 | 总览页与分类页搜索 / 筛选 / 排序 + 筛选进 URL | `app/[locale]/apps/page.tsx`（295 行）；`app/[locale]/apps/[category]/page.tsx`（661 行）；`lib/platform-sort.ts`（已定口径：评分 → sort_order → 评价数，`:35-38`）；`lib/search.ts` 加权搜索 | 是（与 P2-A、P2-B、AD-C、AD-B 同批；与 W-B/W-G 共享 PlatformCard 与分类页，需按 §4 排队） |
| W-B | W-2 | 推荐与自然列表区分标记 + 推广链接标记与免责 + 奖励数字按联盟站口径 | `app/[locale]/apps/PlatformCard.tsx`（卡片渲染区）；`app/[locale]/apps/page.tsx` 推荐区；免责句为单行小字“具体优惠信息以官方网站为准。”；复验 9→10 语言 0 返佣数字（Aster 标准） | 是（与 W-A 错开 PlatformCard 的行范围，或 W-A 先合入；见 §4） |
| W-C | W-3 | 详情页统一标准：结构化支持链 / 语言 / 地区限制 / 功能特点 / 更新时间 + 奖金卡固定字段 + 问答式 About + 官方外链 | `app/[locale]/platform/[slug]/page.tsx`（675 行）；`lib/detail-sections.ts`（现仅 eligibility / guide / risk 三节）；结构化字段如需 D1 新列则走迁移（号按 §0.1 预占） | 是（文件独立，与 W-A/W-B 无共享文件） |
| W-D | W-4 | 评分：默认 35 人真实模拟评分；无评分显示“暂无评分”，绝不空星星；评分旁给评分数与方法说明入口 | `lib/ratings.ts`（`getEffectiveRating :243`，现逻辑：真实评价 <5 条 → rating null，`~:268-274`；`getEffectiveRatings :276`；`DEFAULT_RATING=5.0 :29` 仅供后台读取）；`app/[locale]/apps/PlatformCard.tsx:62` 空星星 `☆☆☆☆☆`（删除）；文案 `strings.noRating` 已定义未使用：`lib/apps-strings.ts:15,168`，`locales/zh-CN.json:551` “暂无评分”（zh-CN/en/ar 已核对有该文案，其余 7 语言实施时核对） | 是，但须等 §0.2-3 评分规约冻结后动手；与 W-B/W-G 共享 PlatformCard，按 §4 排队 |
| W-E | W-5 | 外链检查：官网 / 推广链接逐条有效性校验，失效标注并走回退（无真实 Affiliate 链接走官方网址 307，不带 UTM/click_id、不记 Affiliate 事件；两者皆无返回 503） | 新建 `scripts/link-check.*`（巡检脚本）+ 详情页回退接线（`platform/[slug]/page.tsx` 的链接区，与 W-C 按行分工或 W-C 先合入） | 是（脚本文件独立；回退接线等 W-C 合入后） |
| W-F | W-6 | 点击榜单白名单 + 内容安全审核；榜单卡 4 条要点混列优缺点（含缺点直写） | `lib/leaderboard.ts`（`getLeaderboard :162`，`minClicks :27`，`leaderboard_overrides :144`；现无白名单/审核，grep whitelist/allowlist/audit 零命中）；白名单与审核表需 D1 新表/新列，走迁移（号按 §0.1 预占）；后台审核 UI（新文件） | 是（文件独立） |
| W-G | W-7 | Web3 App 移动端重适配：单列大卡片一屏 3–5 条；筛选进底部抽屉；触摸 ≥44px；正文 ≥16px；禁整页横向滚动 | `app/[locale]/apps/PlatformCard.tsx`（移动端卡片区）；`app/[locale]/apps/[category]/page.tsx`（移动端列表区）；新建底部抽屉组件（与 E-11 的数量筛选抽屉、AD-A 的浮条共用底部间距契约 §0.2-2）；`app/globals.css:99` `.card` 移动端内边距（与 P2-E 共用，单主人：P2-E 先定，W-G 跟随） | 是（P2-E 定好 `.card` 与抽屉规范后；与 W-B/W-D 共享 PlatformCard，按 §4 排队） |

### Phase 3 验收要点（逐项对标）

- W-1：筛选逐项点通且结果真实；排序切换生效；URL 含筛选参数、可分享 / 回退（对标：DappRadar 左侧链筛选树 + 筛选进 URL；Chipy 三维筛选 + 排序；AskGamblers 八维筛选）。
- W-2：推荐与自然视觉区分明确；推广链接有图标标记与统一免责；10 语言 0 返佣数字（对标：CMC affiliate 图标标记 + 详情页统一免责句；头部加密评测站 Sponsored 标注 + 独立披露页）。
- W-3：详情页字段逐项核对；奖金字段（适用人群 / 流水 / 最低存款 / 最高提现 / 适用游戏 / 有效期）缺失时写明、不编数；官方外链逐条点通（对标：CoinGecko 事实字段 + Trust Score 五项拆解；CMC 问答式 About；Chipy 奖金卡固定字段）。
- W-4：无评分平台显示“暂无评分”而非空星星；评分方法页可打开（对标：Chipy “0 Not rated (0)”；CoinGecko N/A；头部加密评测站 方法页公开权重 + 锚点）。
- W-5（P1）：43 家外链逐条点通；失效链接有标注与回退（竞品未核实外链检查机制，按 JB8.ai 已定链接规则执行）。
- W-6（P1）：白名单与审核流程可演示；榜单卡有缺点直写（对标：CasinoGuru 榜单卡 4 条要点混列优缺点；AskGamblers 投诉统计卡）。
- W-7：390px 真机：分类页与详情页单列卡片、无横向溢出、筛选抽屉可用、触摸目标达标（对标：六家评测站与四家榜单站单列纵向卡片流；Chipy 奖金卡字段按图标行堆叠；CasinoGuru 每卡 Safety Index + 4 条要点 + Read more/Read less 折叠）。

---

## 3. Phase 4 — 广告 + 导航语言（报告 §7.3：7 项，P0 5 项 + P1 1 项 AD-5 + P2 1 项 AD-7）

| 包 | 报告项 | 目标（一句话） | 独占文件（2026-11-30 11:24 核对） | 可并行否 |
|---|---|---|---|---|
| AD-A | AD-1、AD-2、AD-3 | 底部悬浮广告：懂球帝式横条 + 咖菲式最右侧 ×，关闭记忆、与弹窗互斥、不挡操作 | 新建 `components/FloatingAd.tsx`（暂定名）+ `components/FloatingAdClient.tsx`；挂载点 `components/DeferredExtras.tsx:14,20`（PopupAd 挂载处，`dynamic ssr:false`）；互斥逻辑进 `lib/popup.ts`（服务端频控 `:146-160`）与新 `lib/floating-ad.ts`；底部间距契约拥有者（§0.2-2）；`app/layout.tsx` 的 viewport meta（`viewport-fit=cover`，见 §6.3） | 是（新文件为主；挂载点与互斥逻辑与 AD-B 无共享文件；与 P2-E/W-G 通过底部间距契约解耦） |
| AD-B | AD-4 | 渲染统一走 serveAd + 全站去重 + 频次控制 + 删插槽 B + 后台表单补字段与预览 + 赞助标注逐页核对 | `lib/content.ts:642` d1AdForSlot、`:902-912` getAdForSlot、`:323` staticAdForSlot；`lib/ads.ts:390-483` serveAd；`app/[locale]/(home)/page.tsx:480-482` 删插槽 B、`:486-488` 插槽 E（去重后保留其一，见下）；`app/admin/ads/page.tsx`（770 行；表单缺频次/曝光/点击上限字段与预览——2026-11-30 核对：页面内 grep freq_cap/max_impressions/max_clicks/preview 零命中；但后台 API `app/api/admin/ads/campaigns/route.ts:54,63` 已接受这三字段，表单只需补前端字段，不用新写写入接口）；D1 `ad_campaigns.freq_cap_per_day / max_impressions / max_clicks` 全库 NULL，需数据回填方案（不编数：回填值由用户/运营定，包内只做“NULL 时的默认行为”——默认不限频但后台显式标“未设置”） | 是（与 P2-A、P2-B、W-A、AD-C 同批；合入顺序在 Phase 2 UI 包之后，见 §4） |
| AD-C | AD-6 | 导航除“Web3 App”外只显示当前语言；补 ru 标签；ar RTL 逐项核对；汉堡抽屉选后即关 | `components/Header.tsx:171-184` 桌面双语分支、` :294-308` 手机菜单双语分支（`bilingual = item.labelEn !== item.label`）；`lib/site-config.ts` getNavItems（labelEn 取值来源）；D1 `nav_items`：explorer 行已有 ru 标签（`Обозреватель блокчейна`），其余 3 行缺 ru 标签（Phase-1 D1 结论，实施前以 D1 现状复核）；`app/[locale]/layout.tsx:134-135` `dir=rtl` 接线 + `rtl.css` | 是（与 P2-A、P2-B、W-A、AD-B 同批；无共享文件） |
| AD-D | AD-5 | 浏览器右侧广告桌面端保留、手机端重设计（不插核心数据之间、不挡操作） | `app/[locale]/explorer/result/page.tsx:1309` 插槽 A（P2-0 拆分后在其组件内） | 否 — 必须在 P2-D/P2-E 合入之后做（同一文件、同一区域），排 Phase 4 末尾 |
| AD-7 | AD-7（P2） | `<html lang>` 冷访问不一致：按用户定夺后执行 | `app/layout.tsx:29-52`（根布局拿不到 `[locale]` 参数；`proxy.ts` 已删；OpenNext 中间件遇 Cookie 崩溃，见 Phase-1 D2） | 否 — 不是包，是待用户决策项；用户未定夺前不开工 |

### Phase 4 验收要点

- AD-1：逐项对照两张用户截图（懂球帝 §1.7：位置、高度、滚动固定、内容上方滚动、CTA 形态；咖菲 §1.8：× 在最右侧）+ §6 底部悬浮广告定稿；桌面与手机布局分别验收。
- AD-2：关闭后本页不再出现；关闭状态记忆跨页生效；弹窗与悬浮条不同时出现；频次上限后台可配；关闭率 >25% 即复核侵扰度（对标：Google 锚点关闭后本页会话内保持关闭；咖菲 × 在最右侧；反面：懂球帝条无可见关闭 ×、虎扑关闭键位置不定、工信部通报乱跳转）。
- AD-3：390px 真机：滚动、点击、输入、手势全程不受遮挡；键盘弹出时输入框不被遮挡；iOS/Android 安全区均有留白；客服浮钮与横条不重叠（对标：懂球帝客服浮钮在条上方不重叠 §1.7；Google 锚点底部留内容 padding、不盖浏览器 UI）。
- AD-4：插槽 B 已删除；手机首页同一广告只出现一次；后台频次改动前台实时生效；广告有预览；赞助标注逐页核对（对标：Etherscan 首页 “Ad” 标记；头部加密评测站 Sponsored 标注 + 独立披露页；反面：Blockchair 四条无标注赌场广告堆叠）。**B/E 去重后的保留方案**：删 B（指令要求删除的首页底部独立广告位），E（仅移动端）保留为首页唯一底部广告插槽；去重规则为“同一页面、同一视口、同一创意只出现一次”，渲染统一走 serveAd（设备端 + 上限 + 频次校验）+ 跨插槽去重（同一创意在先渲染的插槽出现后，后续插槽跳过该创意，取次优）。
- AD-5（P1）：桌面右侧广告保留；手机端重设计后不插核心数据之间、不挡操作（反面：Basescan 地址页 Sponsored 栏夹在地址与余额之间，不可学；Etherscan 交易页 Sponsored 栏与数据表分离）。
- AD-6：十语言逐一切换，导航均为单语；汉堡菜单打开 / 选择 / 关闭全程可用；ar 镜像逐项核对通过（对标：十二家浏览器、六家评测站、四家榜单站导航均为单语；Aptos 汉堡抽屉选后即关）。
- AD-7（P2）：按用户决定执行并验收（中间件架构变更或维持现状）。

---

## 4. 并行矩阵与合并队列

### 4.1 共享文件冲突表（谁和谁不能同时改同一文件）

| 共享文件 | 争用的包 | 解法 |
|---|---|---|
| `app/[locale]/explorer/result/page.tsx`（1736 行） | P2-D、P2-E、P2-F、AD-D | P2-0 先机械拆分为组件文件；之后按组件文件分工，不再多人改同一文件；AD-D 最后 |
| `app/[locale]/explorer/page.tsx`（247 行） | P2-A（搜索区）、P2-C（首页模块合入行） | P2-A 拥有该文件；P2-C 只交新组件文件，合入行由 P2-A 主理 |
| `app/[locale]/apps/PlatformCard.tsx` | W-B（标记）、W-D（评分）、W-G（移动端卡片） | 按行范围分工 + 合并队列：W-B → W-D → W-G，依次合入，不并行改同一文件 |
| `app/[locale]/apps/[category]/page.tsx` | W-A（筛选/排序）、W-G（移动端列表） | W-A 先合入，W-G 跟随；或按行范围分工后由 W-A 主理合入 |
| `app/[locale]/platform/[slug]/page.tsx` | W-C（结构化字段）、W-E（外链回退接线） | W-C 先合入，W-E 跟随 |
| `app/globals.css`（`.card p-5 :99`、overflow-x） | P2-E、W-G、AD-A（底部间距变量） | 单主人制：P2-E 定 `.card` 移动端内边距与 `overflow-x: clip`，W-G 跟随；AD-A 只增不改底部间距变量 |
| `lib/chains/types.ts` | P2-A（detect/match）、P2-F（notSupported 标注） | P2-A 拥有 detect/match 区；P2-F 只动 notSupported 标注区，按函数分工 |
| `lib/chains/index.ts:147` queryChain20 | P2-B 各子包 | 契约冻结后只改契约约定的返回形状，不改入口签名；入口签名改动须 P2-B 全员同步 |
| `components/DeferredExtras.tsx` | AD-A（挂载浮条） | 仅 AD-A 动；PopupAd 现有挂载不动 |
| `lib/ratings.ts` | W-D | 仅 W-D 动 |
| D1 迁移 | W-C、W-F、AD-B（数据回填非迁移） | 迁移号按 §0.1 台账预占，按合入顺序分配 |

### 4.2 合并队列（合入顺序，部署顺序仍为 Phase 2 → 3 → 4）

1. P2-0（拆分 result/page.tsx，无行为变化，可独立部署验证）
2. P2-A、P2-B1～B5、P2-C（组件合入）、P2-D、P2-E、P2-F —— 阶段内按“契约 → 适配器 → UI → H5”合入
3. W-A、W-B、W-C、W-D、W-E、W-F、W-G —— PlatformCard 相关按 W-B → W-D → W-G
4. AD-B（渲染走 serveAd + 删 B）、AD-A（浮条）、AD-C（导航）、AD-D（右侧广告手机端）
5. Phase 5 回归（PC / Android / iOS 真机，报告 §7.4 R-1～R-5）—— 不是本文的包，列出以便排队

### 4.3 用户拍板后第一批能同时开工的 5 个包（零共享文件，可真正并行）

| # | 包 | 为什么能并行 | 产出 |
|---|---|---|---|
| 1 | P2-B（链分页适配器，B1～B5） | 只动 `lib/chains/*` 各链文件，不碰任何 UI 文件 | 逐链真实分页 |
| 2 | P2-A（统一搜索 E-1/2/3） | 只动 `explorer/page.tsx` 搜索区 + 新建议组件 + `types.ts` detect 区 | 搜索建议 + 历史 |
| 3 | W-A（Web3 App 筛选/排序 W-1） | 只动 `apps/page.tsx`、`apps/[category]/page.tsx`、`lib/platform-sort.ts`、`lib/search.ts` | 筛选 + 排序 + URL 状态 |
| 4 | AD-C（导航单语 AD-6） | 只动 `Header.tsx` + `getNavItems` + D1 nav_items ru 标签 + RTL 核对 | 十语言单语导航 |
| 5 | AD-B（广告后端 AD-4） | 只动 `lib/content.ts`、`lib/ads.ts`、后台广告表单、首页 B/E 插槽行 | serveAd 接线 + 去重 + 删 B |

前置一步（半天以内）：P2-0 拆分 + 三个契约冻结（分页契约、底部间距契约、评分规约启动）。P2-0 完成后，第二批立即加 P2-D、P2-E、P2-F、P2-C、W-C、W-F、AD-A（共 7 个包，与第一批文件无重叠）。

---

## 5. 串行瓶颈（不能靠加人解决，必须按顺序过）

1. **P2-0 拆分**：`result/page.tsx` 1736 行单文件塞了四种详情 + 三页签 + 筛选 + 分页，P2-D/E/F/AD-D 四路并行改它必撞车。先机械拆分（不改行为），再分组件并行。
2. **分页契约冻结**：`queryChain20` 返回形状未冻结，P2-B 五个子包写出的分页互相接不上 UI；契约冻结是 P2-B 的前置，约 1 小时，不可跳过。
3. **35 人模拟评分规约缺失**：分布形态、种子、存储位置在报告里没有定义（见 §7.3）。W-D 在规约冻结前无法动手；规约本身需要一次决策，不是编码工作。
4. **PlatformCard 三路排队**：W-B → W-D → W-G 依次合入同一文件，加人并行改同一文件只会制造合并冲突。
5. **单条 D1 迁移 / 部署线**：迁移号按合入顺序分配；部署一次只跑一路，每阶段部署 + 线上复验后汇报，再进下一阶段（报告 §7.5）。
6. **AD-7 待用户决策**：`<html lang>` 冷访问不一致，中间件架构变更或维持现状，用户未定夺前不开工；也不阻塞其他包。
7. **真机验收关口**：E-14、W-7、AD-1～AD-3 的验收（390px 视口、键盘顶起、安全区、图三标题截断复现）只能真机做，云端浏览器做不了（报告 §9.2 清单第 1、2、4 项）；Phase 5 回归是最终关口，不可提前宣布完成。
8. **EVM API Key 生产状态未核实**：Phase-1 未核实项——代码路径依赖 key，但密钥在生产环境的实际配置状态不在检查范围内。P2-B1 动手前先核对，否则 EVM 分页可能因无 key 直接走 `notSupported`。

---

## 6. 底部悬浮广告定稿（实施规格）

形态结论（报告 §1.7–1.8 + §7.3）：**懂球帝式底部固定横条布局（图标 + 标题 + 副文案 + 右侧药丸 CTA）+ 咖菲式最右侧 × 关闭符号。** 学懂球帝的固定黑条形态，不学它“无关闭按钮”的做法；学咖菲的 × 位置与关闭行为。

### 6.1 形态与尺寸

| 项 | 移动端（≤767px） | 桌面端（≥768px） |
|---|---|---|
| 定位 | `position: fixed; left: 0; right: 0; bottom: 0`，随滚动保持可见 | `position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%)`，悬浮卡片 |
| 宽度 | 全宽贴底 | `width: calc(100% - 48px); max-width: 720px` |
| 高度 | 内容高 60px（用户截图约 60–70px，定稿取 60px 内容高）+ `env(safe-area-inset-bottom)`；总高 ≤ 视口 15%（硬线 30%，Better Ads 标准） | 内容高 64px |
| 圆角/阴影 | 无圆角（贴底横条） | `border-radius: 16px` + 阴影，与正文明确区分 |
| 背景/文字 | 深色表面（与站内现有深色组件一致，如 `Top5BackToTop #1b1038/90`），文字白色 | 同移动端 |
| 内容（从左到右） | 图标 40×40 圆角 10px（左，12px 边距）｜ 标题 15px/600 单行省略 + 副文案 12px 单行 ｜ 药丸 CTA（`padding: 8px 16px; border-radius: 999px; 14px/600`，最小宽约 88px）｜ 最右侧 × | 图标 44×44；标题 16px；CTA `padding: 10px 20px`；× 同移动端 |
| × 关闭符号 | 固定在最右侧，图标 20×20，触摸目标 44×44，颜色 60% 白、hover 100% 白；`aria-label` 走词典（十语言） | 同移动端 |
| 赞助标注 | “推广 / Sponsored”小字（11px，60% 白）置于副文案行首或标题上方小徽章；CTA 链接 `rel="sponsored nofollow noopener"`，点击走 `/api/ads/click` | 同移动端 |
| 窄屏（<360px） | CTA 文案缩短（如“查看/下载”），标题副文案单行省略；390px 真机验收为准 | — |

### 6.2 出现时机与动画

- 首屏不立即弹出；滚动超过 120px 或加载后 5 秒（先到为准）以 250ms ease-out 滑入。
- 同一视口只允许一个 sticky 单元；顶部 + 底部不可同时出现；容器不透明、有明确边界/阴影。

### 6.3 关闭 / 收起 / 记忆 / 频控

- **关闭（×）**：一次点击整个容器消失（`display: none`，不是缩成更小尺寸）；关闭状态记忆：localStorage（键 `jb8_floating_ad_dismissed_v1`，值含时间戳与 creativeId）+ Cookie 双写（复用 `lib/popup.ts` 的双写模式）；**默认关闭后 7 天内不再出现**（后台可配 1–30 天；7 天为建议默认值，拍板时由用户确认）；同一会话内即使存储失效也不重现（内存标志兜底）。
- **收起**：条内另设收起按钮（chevron，44×44），点击后横条收成右下角 44px 圆形浮钮（位于底部导航/横条原位置上方 16px），点击浮钮重新展开；收起状态仅会话内有效，不跨天记忆。
- **频控**：创意经 `serveAd` 投放（设备端 + `max_impressions/max_clicks` + `freq_cap_per_day` 校验，AD-B 接线）；同一会话同一创意只计一次曝光（IntersectionObserver 阈值 0.5，复用 `AdSlotClient` 模式 + `ad_events.dedupe_key`）；关闭率 >25% 即复核侵扰度（报告 §7.3 AD-2）。
- **与弹窗互斥（状态机，挂在 `components/DeferredExtras.tsx`）**：每会话先判弹窗资格（服务端频控：每天 1 次、延迟 5 秒，`lib/popup.ts:146-160`）；弹窗符合展示条件 → 本会话浮条不出现；弹窗不符合（当日已展示/已关闭）→ 浮条可按 §6.2 出现；两者同一会话只出现一种；浮条被 × 关闭后，弹窗仍按自身规则次日可展示。

### 6.4 不挡操作（硬性）

- 内容区补偿：`:root` 变量 `--jb8-floating-bar-h: 60px`；页面 `padding-bottom = 广告高 + 底部导航高 + 安全区`（底部导航与悬浮广告垂直分区，导航在最底、广告在其上，或二选一；二者高度之和计入补偿）。
- 浏览器 UI 间隙：广告条与浏览器 UI（iOS 地址栏 / 底部导航）之间至少留 10px 空隙。
- 安全区：`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` 为前提（否则 `env()` 不生效）；底部固定条用 `padding-bottom: env(safe-area-inset-bottom)`（iPhone X+ Home Indicator 约 34px），同时写 `constant()` 回退，两者顺序不可换；左右可用 `max(16px, env(safe-area-inset-left/right))`。
- 键盘避让：监听 `visualViewport.resize`，当 `visualViewport.height < innerHeight × 0.75` 判定键盘打开 → 隐藏底部固定条，键盘关闭后恢复；`focusin/focusout` 作备用触发；Android 用 `interactive-widget=resizes-content` 让布局视口随键盘收缩，iOS 用 JS `visualViewport` 回退；输入框 `scrollIntoView` 后不被固定条遮挡；输入字号 ≥16px，避免 iOS 自动缩放。
- 横屏：视口高度 <500px 时隐藏横条或缩至 48px。
- 客服浮钮：独立在横条上方，不与横条重叠（懂球帝截图 §1.7 的分层做法）。

### 6.5 验收（390px 真机 + 桌面，逐项打勾）

1. 滚动全程横条固定在底部，内容在上方滚动，不盖操作区；2. 关闭 × 在最右侧，44×44 可点，一次点击整个容器消失；3. 关闭后本页与跨页不再出现（7 天规则内）；4. 收起后变圆形浮钮，点击可重新展开；5. 弹窗与浮条同一会话只出现一种；6. 滚动、点击、输入、手势全程不受遮挡；7. 键盘弹出时输入框不被遮挡，键盘收起后横条恢复；8. iOS/Android 安全区均有留白，Home Indicator 不遮挡内容；9. 横屏时横条隐藏或缩小；10. 客服浮钮与横条不重叠；11. 赞助标注可见，CTA 点击走 `/api/ads/click`；12. 桌面布局（720px 居中卡片）与移动布局分别验收。

---

## 7. 跨包契约与待决策项

### 7.1 已定契约（包内直接执行）

- URL 状态：筛选 / 搜索 / 分页参数进 URL，可收藏、可分享、回退正常（E-11、W-1；对标 DappRadar、Blockchair `q=/s=/a=`）。
- 分页 UI：移动端用 “Page X of N” 文字分页；桌面端数字分页 + 每页条数选择；筛选后回第一页；翻页真实请求新数据。
- 底部抽屉规范（E-11 数量筛选、W-7 筛选抽屉共用）：最大高度 50–70%（不超过 80%），顶部拖拽把手（40×4），背景点击关闭，内有滚动区，底部常驻 CTA；筛选条件以标签形式置顶显示，可逐个取消。
- 无障碍：触摸目标 ≥44×44px；相邻目标间距 ≥8px；正文 ≥16px；焦点可见；键盘可操作；对比度 ≥4.5:1。

### 7.2 待决策项（阻塞对应包，需用户或协调人拍板）

| # | 问题 | 阻塞包 | 建议 / 现状 |
|---|---|---|---|
| D-1 | 35 人模拟评分的分布形态、种子、存储位置 | W-D | 报告未定义。需先写一页规约：分布形状（例如以平台基础分为中心、35 人评分的聚合分布）、是否固定种子保证同一平台每次展示一致、存 D1 `default_rating` 还是运行时计算、与 `getEffectiveRatings` 真实聚合的优先级。**不编造分布，规约未定前 W-D 不动手。** |
| D-2 | 浮条关闭后不再出现的天数默认值 | AD-A | 建议 7 天（后台可配 1–30 天），拍板时确认。 |
| D-3 | 下一个可用 D1 迁移号 | W-C、W-F | 报告 §8 称 049，实施前以 `database/migrations/` 现状核对。 |
| D-4 | `<html lang>` 冷访问不一致：中间件架构变更或维持现状 | AD-7 | 等用户定夺；不阻塞其他包。 |
| D-5 | `freq_cap_per_day / max_impressions / max_clicks` 全库 NULL 时的回填值 | AD-B | 包内只做“NULL = 未设置、后台显式标注、默认不限频”；具体数值由用户/运营定，不编数。 |
| D-6 | 浮条桌面端宽度与配色终稿 | AD-A | 建议：720px 居中卡片 + 站内深色表面（`#1b1038/90` 系），拍板时确认。 |

---

## 8. 未核实事项（原样保留，不补编数据）

以下全部照抄报告 §9.1 与 Phase-1 未核实项，实施中遇到须真机/实地复核，不得当作已证实来写代码或验收：

1. **像素级结论一律未核实**：精确按钮尺寸、是否横向溢出（除 Etherscan 390px 实测一处外）、真实触摸大小、键盘弹出时固定元素行为、safe-area 数值、底部广告是否挡操作——文本抓取看不到，需要真机复核才能补。
2. **懂球帝底部条**：云端两环境均 Forbidden，无法实地观察；已证实的部分只来自用户手机截图（§1.7–1.8）：位置、高度、滚动固定、内容上方滚动、条内无可见关闭 ×、客服浮钮分层。仍未核实：关闭/收起行为、关闭记忆、频次、键盘、安全区。需可正常访问该站的网络/真机复核。
3. **OKLink 动态数据与约 390px 手机视口**：云端两环境均为 1919×998 桌面宽度且数据加载失败；OKLink 最新区块/交易、链切换列表、搜索类型识别、地址真实持仓与交易列表均未验证成功。用户手机截图（§1.6）补上了 H5 交互形态，但地址资产数值以截图显示为准，未独立核实。
4. **各竞品移动端像素级结论**：触摸尺寸、溢出、键盘、安全区、底部条是否挡操作——十二家浏览器、六家评测站、四家榜单站基本全部未核实；筛选器是抽屉还是折叠条，十二家均未核实，不可凭空选型。
5. **图三标题左缘截断**：静态检查未定位，需真机复现。
6. **Basescan 首页**：直接 open 返回 HTTP 403，证据来自 search 缓存文本，未做直接 open 验证。
7. **末批 open 遇 429**：Aptos /account/0x1、NearBlocks 地址页、Snowtrace 交易页、Solscan 地址页、Blockchair /bitcoin/blocks、OKLink /zh-hans/btc 六次 open 在同一批中均返回 429，未重试；上述页面的字段证据来自此前 search 缓存，已在正文中标注来源，未冒充直接打开。
8. **OKLink 链数口径冲突**：官网称 40+，另有资料称 170+，未解决；以官网 40+ 为准。
9. **第三方商店 App**：OKLink / Tronscan / Blockchair 的同名 App 发布者均为 Blokz.DEV，属第三方封装、非官方；OKLink 版已于 2024-08 下架。引用时须注明。
10. **CoinGecko 榜单页抓取件**：爬取于 2026-10-31，排名与数字已过期，仅作结构参考；BscScan 首页为 2026-06-11 缓存、Polygonscan 首页为 2026-05-31 缓存、Basescan 首页 129 天前缓存，结构与 Etherscan 同源。
11. **工信部通报与用户投诉**：针对的是 App（主要开屏广告），是否同样存在于 H5 移动站未核实，不可直接等同。
12. **EVM 浏览器 API Key 在生产环境的实际配置状态**（Phase-1 未核实）：代码路径明确依赖 key，但密钥本身不在检查范围内；P2-B1 动手前先核对。
13. **ar RTL 各组件镜像完整度**（Phase-1 未核实）：接线存在（`layout.tsx:134-135` dir=rtl + rtl.css），逐项核对是 AD-C 的验收内容。
14. **外链巡检是否存在于计划任务中**（Phase-1 未核实）：W-E 实施时核对，不假设已有。

---

## 9. 用户拍板后开工检查单

- [ ] 报告实施拍板（“先看报告，晚点再定”的定）。
- [ ] D-1 评分规约决策（或指定由谁写规约、W-D 暂缓动手）。
- [ ] D-2 浮条关闭记忆天数确认（建议 7 天）。
- [ ] D-3 迁移号核对 + `docs/MIGRATION_QUEUE_20261130.md` 台账建立。
- [ ] 第一批 5 个包（§4.3）派工：P2-B、P2-A、W-A、AD-C、AD-B；前置 P2-0 + 分页契约冻结先行。
- [ ] 部署前备份流程确认（1012 备份已过期，每次部署前新备份）。
- [ ] Phase 5 真机回归资源确认（Android + iOS 真机各一台，390px 验收）。

---

## 附：包数统计

- Phase 2：7 个包（P2-0 前置 + P2-A～P2-F），其中 P2-B 再拆 5 个链子包（B1～B5），B3 可再拆 2 人。
- Phase 3：7 个包（W-A～W-G）。
- Phase 4：4 个包（AD-A～AD-D）+ 1 个待决策项（AD-7，不开工）。
- 合计 18 个包。第一批可真正并行的 5 个包：P2-B、P2-A、W-A、AD-C、AD-B（零共享文件）；P2-0 完成后第二批加 7 个包（P2-D、P2-E、P2-F、P2-C、W-C、W-F、AD-A）。
- 串行瓶颈（§5）：P2-0 拆分 → 分页契约冻结 → 评分规约缺失 → PlatformCard 三路排队（W-B→W-D→W-G）→ 单条 D1 迁移/部署线 → AD-7 待用户决策 → 真机验收关口 → EVM API Key 生产状态未核实。
