# JB8.ai 赌场返佣文案清理 — 命中清单（H2，2026-11-28）

**定位日期**：2026-11-28（UTC+8）｜**线上版本**：8a1091bf（`https://jb8-ai.tronglanh39.workers.dev`）｜**数据来源**：线上 D1 `jb8-ai` 实查（`scripts/d1-exec.py`，只读查询）

**任务**：用户 2026-11-28 04:23 决定：赌场项目也去掉联盟返佣类内容，并丰富其他内容。本清单为 H2 清理范围的全部命中；改写与迁移见 `docs/CASINO_REBATE_CLEANUP_REWRITE_20261128.md` 与 `database/migration-034-casino-rebate-cleanup-20261128.sql`（ enrichment 另见 `database/migration-035-casino-content-enrichment-20261128.sql`）。

**平台基数核对**：`platforms` 表 category='casino' 且 active=1 共 **16 家**：bc-game、betfury、betpanda、bk8、cloudbet、dexsport、duelbits、fortunejack、gamdom、rainbet、roobet、rollbit、shuffle、sportsbet、stake、thrill。

**红线（用户决定）**：FAQ Q2 披露句「本页包含联盟佣金链接…」**赌场保留**（只去掉了交易所的，2026-11-28 03:07 决定；本轮迁移 034 不动 Q2）。单行免责小字「具体优惠信息以官方网站为准。」保留（奖励行 `disclaimer` 列，144 行全有，九语言版本齐全）。

## 1. 汇总

| 层 | 范围 | 行数 | 说明 |
|---|---|---|---|
| **A 清理清单** | 赌场介绍（platforms + platform_translations）+ FAQ Q1（sort_order=1） | **145 行** | 介绍 100 行 + Q1 45 行；涉及 **5 家**（duelbits、fortunejack、gamdom、rollbit、sportsbet），其余 11 家介绍与 Q1 全干净 |
| **B 保留** | FAQ Q2（sort_order=2）模板披露句 | **144 行** | 16 家 × 9 语言；逐行核对：144 行全部含有本语言披露句（见 §5），**不动** |
| **C 奖励卡改写** | `platform_rewards` 推荐人/联盟口径行 | **63 行** | gamdom body 9、rollbit body 9、cloudbet terms 9、roobet terms 9、stake body 9、stake terms 9、shuffle body 9（见 §4） |
| **D 已确认干净** | FAQ Q3（144 行）、`platform_detail_sections`（2 行，bc-game risk en/zh-CN）、`lib/detail-sections.ts` 三区模板（casino 九语言 + rollbit 专属指引）、`lib/platform-i18n.ts` | 0 命中 | 三区 DB 行与代码模板均无返佣词 |
| **E 保留（用户向）** | 奖励卡用户向返现/返水行 | 19 行命中词表但保留 | 每周返现、Rakeback/返水等面向新用户与持续玩家的奖励，非推荐人佣金（见 §4.3） |
| **F 丰富内容** | 新增 FAQ Q4（sort_order=4）活动/VIP/赛事 | **135 行** | 15 家 × 9 语言；dexsport 无可核实内容，本轮不加（见 §6） |

### A 层按平台分布（行数 = 介绍行 + FAQ Q1 行）

| 平台 | 介绍行 | FAQ Q1 行 | 小计 | 返佣口径（zh-CN 要点） |
|---|---|---|---|---|
| duelbits | 20 | 9 | 29 | 推荐计划与专业合作伙伴计划并行，专业计划 RevShare 20%–40% |
| fortunejack | 20 | 9 | 29 | 合作伙伴返佣最高 70%（首月），无负结转 |
| gamdom | 20 | 9 | 29 | 联盟计划固定 40% 净收益分成，无负结转；站内推荐返佣 house edge 的 10%–20% |
| rollbit | 20 | 9 | 29 | 站内推荐返佣为 house edge 的 10% |
| sportsbet | 20 | 9 | 29 | 联盟返佣最高 35%（Partners.io 运营） |

介绍行 20 = `platforms` 基础行 2（tagline + description）+ `platform_translations` 18（9 语言 × 2 字段）。5 家 en tagline 原存**中文原文**（与交易所轮的 8 行同类问题），本次一并补译为英文。

### A 层按语言分布（行数 = 介绍 + Q1）

| 语言 | 介绍行 | FAQ Q1 行 | 小计 |
|---|---|---|---|
| zh-CN | 10（基础行）+ 10（翻译行） | 5 | 25 |
| zh-TW | 10 | 5 | 15 |
| en | 10 | 5 | 15 |
| ko | 10 | 5 | 15 |
| ja | 10 | 5 | 15 |
| ar | 10 | 5 | 15 |
| th | 10 | 5 | 15 |
| es | 10 | 5 | 15 |
| fr | 10 | 5 | 15 |
| **合计** | **100** | **45** | **145** |

> 计数修正说明：按上一轮词表（`docs/REBATE_CLEANUP_HITS_20261128.md` §10.2）初扫为介绍 92 行；本轮补“仅提及计划存在、无数字”的 A2 类表述后为 100 行。漏检的 8 行：duelbits zh-TW tagline（推薦與合作夥伴計劃並行，繁体字不在简体词表内）、duelbits ar tagline（برنامجي إحالة وشراكة，إحالة 无定冠词 ال 前缀）、duelbits en tagline（中文原文“推荐与合作伙伴计划并行”）、fortunejack es/fr tagline（participación en los ingresos / partage des revenus，不含 programa 一词）、duelbits zh-CN tagline（“推荐与合作伙伴计划并行”，仅提及计划存在）等。另有 fortunejack es/fr Q1 与 zh-TW 各行此前已命中，不重复计。改写组已按“提及即改”口径复核：介绍与 Q1 中任何推荐/联盟/合作伙伴计划表述，无论有无数字，一律改写。

## 2. A 清单 · 平台介绍（逐行原文要点，九语言全量见改写文档）

- **duelbits**：tagline/description 九语言。zh-CN 原文见上表；en tagline 原存中文原文，en description 为 “refer-a-friend program and professional Duelbits Partners program (RevShare 20%–40%)”；其余 7 语言均为“推荐计划 + 专业合作伙伴计划 + 20%–40% 收益分成”译句。
- **fortunejack**：tagline/description 九语言。zh-CN “合作伙伴返佣最高 70%”；en description “partner program pays RevShare up to 70% in the first month”；es/fr tagline 为“收益分成最高 70%”译句（无 programa 一词，初扫漏检）。
- **gamdom**：tagline/description 九语言。zh-CN “联盟计划固定 40% 净收益分成，无负结转，按月结算；站内推荐返佣为 house edge 的 10%–20%”；en tagline 原存中文原文。
- **rollbit**：tagline/description 九语言。zh-CN “站内推荐返佣为被推荐人下注 house edge 的 10%”；en tagline 原存中文原文；en description “in-account referral pays 10% of the house edge on referred wagers”。
- **sportsbet**：tagline/description 九语言。zh-CN “联盟计划经 Partners.io 运营，RevShare 最高 35%”；en tagline 原存中文原文。

其余 11 家（bc-game、betfury、betpanda、bk8、cloudbet、dexsport、rainbet、roobet、shuffle、stake、thrill）介绍（全部 9 语言）与 FAQ Q1 **0 命中**。

## 3. FAQ

- **Q1（`…是什么？`，sort_order=1）**：45 行，全部命中，答案与介绍 description 同文（J 组规则），随介绍一并改写。
- **Q2（`您是否可以使用X？`，sort_order=2）**：144 行，**全部保留**。逐语言核对：zh-CN 16 行含“联盟佣金链接”、zh-TW 16 行含“聯盟佣金連結”、en 16 行含 “affiliate commission links”、ko 16 行含“제휴 수수료 링크”、ja 16 行含“アフィリエイトリンクが含まれています”、ar 16 行含“روابط عمولة تابعة”、th 16 行含“ค่าคอมมิชชันพันธมิตร”、es 16 行含“comisión de afiliados”、fr 16 行含“commission d'affiliation”；缺失 0 行。
- **Q3（`如何提交评价？`，sort_order=3）**：144 行，0 命中。

## 4. 奖励卡（`platform_rewards`，16 家 × 9 语言 = 144 行）

### 4.1 改写 63 行（推荐人/联盟口径）

| 平台 | 字段 | 语言 | 改写方式 |
|---|---|---|---|
| gamdom | body | 9 | 删“联盟计划固定 40% 净收益分成，无负结转”一句；保留“注册后 7 天内 15% 返水”用户向部分 |
| rollbit | body | 9 | 删“站内推荐返佣为被推荐人下注 house edge 的 10%”一句；保留“无迎新奖金；首 24 小时 15% 返水，之后 5% 持续返水” |
| cloudbet | terms | 9 | “个别联盟站/affiliate sites/مواقع الشركاء…”→“个别第三方网站/third-party sites…”；150 免费旋转仍标注“未经官网证实” |
| roobet | terms | 9 | “联盟站/Affiliate sites…”→“第三方网站…”；100% 首存匹配说法仍标注“与官网政策冲突，未采用” |
| stake | body | 9 | “联盟站专属/Affiliate exclusive…”→“专属优惠码/Exclusive code…”；SICOM 200% 最高 $4,000 数字与条款不动（用户决定：奖励数字按联盟站版本，见 §4.2） |
| stake | terms | 9 | “奖励数字为联盟站口径…”→“奖励数字为第三方网站口径…”；其余不动 |
| shuffle | body | 9 | “联盟站专属/Affiliate exclusive…”→“专属优惠码/Exclusive code…”；CORG 200% 最高 $2,000 数字与条款不动 |

### 4.2 口径说明（与用户决定一致）

- Stake/Shuffle 的 200% 首存匹配数字（SICOM 最高 $4,000、CORG 最高 $2,000）**保留**：用户 2026-11-27 决定奖励数字按联盟站版本，单行免责小字「具体优惠信息以官方网站为准。」保留；本轮只把“联盟站/Affiliate”这一**渠道标签词**改为中性表述“第三方网站/专属优惠码”，数字与来源口径不动。
- 用户向迎新奖励数字一律保留：如 FortuneJack 500% 分 4 项任务免费旋转共最高 5,000 次、BetFury 590% + 225 免费旋转、BK8 三存合计最高 $300 等，均不在清理范围。

### 4.3 保留 19 行（用户向返现/返水，命中宽口径词表但非推荐人佣金）

| 平台 | 字段 | 语言 | 内容（用户向） |
|---|---|---|---|
| bc-game | body | ar、th | 第四次存款 BCD 返水最高 360%（迎新礼包一部分） |
| betpanda | body | 9 | 每周返现 10%、每周四 20% Reload |
| cloudbet | body | ar | 娱乐场 10% Rakeback（迎新礼包一部分） |
| duelbits | body | ar | Ace's Rewards 最高 50% 返水 |
| gamdom | badge | ar | 注册 7 天 15% 返水 |
| rollbit | title、badge | ar | 返水奖励（首 24 小时 15%） |
| roobet | body | ar | 即时 Rakeback |
| thrill | body、terms | ar | 即时 Rakeback |

> 注：ar `استرداد`（返还/返水）、zh `返现`、en `cashback` 在奖励卡语境中均为面向玩家的返水/返现，与推荐人佣金无关，按上一轮边界（`REBATE_CLEANUP_HITS_20261128.md` §8.2 同款口径）保留。测试断言对奖励行使用**推荐人侧窄口径**（affiliate/referral/RevShare/联盟/推荐计划等），不把用户向返现/返水计入。

## 5. 三区（`platform_detail_sections` + 代码模板）

- DB 行：全表仅 2 行（bc-game risk en/zh-CN），内容为 40x–45x 流水要求与 18+ 提示，0 命中。
- 代码模板 `lib/detail-sections.ts`：casino 类别三区（参与条件/操作指引/风险披露）九语言 + rollbit 专属操作指引（九语言），全文 grep 返佣/佣金/分成/联盟/推荐/RevShare/referral/affiliate/commission/revenue share/partner program **0 命中**。
- `lib/platform-i18n.ts`：0 命中（赌场平台在该代码表里无介绍条目）。

## 6. 丰富内容（新增 FAQ Q4，见 migration-035）

新增 `platform_faqs` sort_order=4「X 有哪些持续活动、VIP 或赛事？」15 家 × 9 语言 = 135 行，内容为各家已核实的活动/赛事/VIP 体系（返水池、等级档、排行榜、抽奖、任务玩法等），每家来源 URL + 核验日期 2026-11-28 + 核验人 `h2-casino-enrichment-20261128` 记录在迁移文件头与改写文档 §6；FAQ 表无来源列，来源不写入正文，正文末句统一为“具体活动与条款以官方网站为准。”（各语言译句）。

- 已核实 15 家：bc-game、betfury、betpanda、bk8、cloudbet、duelbits、fortunejack、gamdom、rainbet、roobet、shuffle、sportsbet、stake、thrill（另 fortunejack/rollbit 的迎新任务玩法已写入新介绍，见改写文档）。
- **dexsport 未加**：本轮未核实到可写入的 VIP/赛事事实（官网活动页仅有迎新体育/娱乐场二选一，已在奖励行），标待核实，不编造。
- 冲突口径处理：BC.GAME VIP 总级数各来源说法不一（37 级 vs 140+ 级），正文不写总级数，只写档名与解锁规则；Rainbet 月竞赛奖金池说法不一（$500,000 vs $1,000,000），正文不写月赛金额，只写日赛 $25,000 与周赛 $100,000（两来源一致）；Duelbits 周排行榜奖金池说法不一，正文不写周榜金额；FortuneJack “Scooter/Tesla/Lambo”车库档名与 Jack Points 等级表冲突，采用三来源一致的 Jack Points 等级表（Bronze→Legend），车库档名不用；BK8 各区域站 VIP 体系不同（bk8.com 五档存款制 vs bk8.io 投注额制），本站平台为 BK8.io，采用 BK8.io VIP 页口径（投注额升级）。

## 7. 代码/种子副本（改写组同步改，见改写文档 §7）

| 位置 | 内容 |
|---|---|
| `lib/data/platforms.ts` | 5 家 zh-CN tagline/description（duelbits、rollbit、gamdom、sportsbet、fortunejack） |
| `database/seed.sql` L69–73 | 同上 5 家平台基础行 |
| `database/migration-022-content-enrichment.sql` | 5 家翻译行（`INSERT OR IGNORE`，§1）+ FAQ Q1/Q2 行（`INSERT OR REPLACE`，§2；**只改 Q1，Q2 一字不动**） |
| `database/seed-expansion-candidates-20261127.sql` | 5 家 `cand_*` 平台行 + FAQ 行（`INSERT OR REPLACE`）+ gamdom/rollbit 奖励行（en/zh-CN） |
| `database/migration-021-rewards-completion.sql` | gamdom/rollbit 奖励行（ar/es/fr/ja/ko/th/zh-TW，7 语言） |
| `database/seed-platform-rewards-20261127.sql` | cloudbet/roobet/stake/shuffle 奖励行（9 语言 × 4 家） |
| 不动 | 推广链接（`affiliate_url`/`official_url`）、`platform_rewards.disclaimer`、Q2 全部行、其余 11 家赌场全部内容、Fun Web |

## 8. 核对方法

D1 查询（只读，与上一轮同款，见 `docs/REBATE_CLEANUP_HITS_20261128.md` §10.1，把 `category IN ('cex','dex')` 换成 `= 'casino'`）；词表：上一轮 §10.2 全语言并行词表 + 本轮补项——zh `推荐/合作伙伴/联盟站/聯盟/推薦/合作夥伴`、es `participación en los ingresos/programa de socios`、fr `partage des revenus/sites affiliés/affiliés`、ar `شركاء/إحالة/للشركاء`（无 ال 前缀变体）、ja `紹介/パートナー`、ko `추천/파트너`、th `แนะนำ/พันธมิตร/เว็บพันธมิตร`；拉丁文去重音匹配；逐句人工复核（奖励卡用户向返现/返水剔除出清理清单，见 §4.3）。
