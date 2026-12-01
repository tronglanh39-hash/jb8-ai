# J 组：内容丰富度补齐（2026-11-27）

用户 2026-11-27 23:47 追加决定：尽可能完善丰富内容。本轮只补 J 组缺口，
不部署、不 git commit（部署由 F 组统一做）。

## 改了哪些文件

| 文件 | 改动 |
|---|---|
| `database/migration-022-content-enrichment.sql`（新建） | 527 行：§1 新 14 家介绍 112 行；§2 新 14 家 FAQ 378 行；§3 ESLive 三区逐家行 27 行；§4 Fun Web 打标 10 行。全部幂等（INSERT OR IGNORE / INSERT OR REPLACE），可重复执行。不建表、不改其他迁移文件、不动奖励行。 |
| `lib/detail-sections.ts` | +654 行：Fun Web 三类新模板（adult-video / sports-live / vpn，各九语言 × 三区 = 81 段）；`FUN_WEB_TEMPLATE_CATEGORY` 映射 + `resolveTemplateCategory`；6 家逐家覆盖（dydx / jupiter / lighter / paradex / rollbit / phemex，各一区九语言 = 54 段）；`DetailSectionCategory` 由三类扩为六类；`getDetailSectionsForPlatform` 对 `fun-web` 按 slug 查表。 |
| `lib/data/tags.ts` | `TAG_ASSIGNMENTS_FUN_WEB_PROPOSED` 补 `nordvpn: ["vpn"]`、`surfshark: ["vpn"]`（与 022 §4 落库一致，静态回退保持一致）。未新建标签、未改标签表。 |
| `tests/detail-sections.test.ts` | 模板完整性断言由三类扩为六类（D 组原断言只列三类，随模板扩展同步更新）。 |
| `tests/j-group-content-enrichment.test.ts`（新建） | 7 个测试，内存 D1 实测（见“验证”）。 |

## 补齐清单（逐家）

### 新 14 家（CEX 5 / DEX 4 / Casino 5）

| 平台 | 三区 | FAQ | 介绍 | 标签 | 翻译 |
|---|---|---|---|---|---|
| MEXC、HTX、BingX、CoinEx、Phemex | CEX 类别模板九语言原文直读；Phemex 另有 risk 逐家覆盖（2025-01 约 8,500 万美元安全事件） | 9 语言 × 3 条新增 | zh-TW + 7 语言新增（直译种子文本） | 已在 016（mexc 3 / htx 4 / bingx 4 / coinex 2 / phemex 3） | 同介绍 |
| dYdX、Jupiter、Lighter、Paradex | DEX 类别模板；逐家覆盖：dYdX eligibility（仅永续、USDC 结算、美/加受限）、Jupiter guide（Solana 聚合兑换）、Lighter eligibility（自研 L2 零知识证明、2025-10 主网）、Paradex eligibility（Starknet、2023 上线） | 9 语言 × 3 条新增 | 同上 | 已在 016（dydx 1 / jupiter 2 / lighter 2 / paradex 1） | 同介绍 |
| Duelbits、Rollbit、Gamdom、Sportsbet.io、FortuneJack | Casino 类别模板；Rollbit 另有 guide 逐家覆盖（最高 1000 倍杠杆期货） | 9 语言 × 3 条新增 | 同上 | 已在 016（duelbits 3 / rollbit 4 含 futures / gamdom 3 / sportsbet 3 / fortunejack 3） | 同介绍 |

- FAQ：Q1 答案 = 该语言介绍译文；Q2 逐字沿用 `seed-platform-faqs.sql` 的九语言统一合规答案（18+ 与联盟佣金声明）；Q3 复用同一文件的通用提交评价文本。Q1/Q2 提问与 Q2/Q3 答案已用脚本逐字比对既有种子（binance 行），九语言零差异。
- 介绍：zh-CN 文本逐字取自 `seed-expansion-candidates-20261127.sql`（脚本比对 14/14 一致），其余 8 语言为直译，数字与事实一字未改。

### Fun Web 8 站

| 站点 | 三区 | FAQ | 介绍 | 标签 | 翻译 |
|---|---|---|---|---|---|
| MissAV、Pornhub、XVideos、XNXX、xHamster | 新增 adult-video 模板九语言（18+、地区限制、隐私与合规） | 已由 B 组补齐（`seed-fun-web.sql`，九语言 × 3 条，Q2 为成人站 18+ 版），022 未重复 | 已由 B 组补齐九语言 | 022 §4 落库：成人视频 5 站各 `adult-video`；xHamster 另加 `live-stream` | 已由 B 组补齐九语言 |
| ESLive | 新增 sports-live 模板九语言 + 022 §3 逐家 DB 行 27 行（试用：验证邮箱 1 小时 / 验证 Telegram 12 小时，与用户 2026-11-27 23:28 决定及介绍行同源） | 已由 B 组补齐（九语言 × 3 条，Q2 为体育合规版），022 未重复 | 已由 B 组补齐九语言 | 022 §4 落库：`sports-live` + `live-stream` | 已由 B 组补齐九语言 |
| NordVPN、Surfshark | 新增 vpn 模板九语言（合法使用提示、订阅与续费、不用未核实数字） | 已由 G 组补齐（`migration-018`，九语言 × 3 条，Q2 为 VPN 合法使用版），022 未重复 | 已由 G 组补齐九语言 | 022 §4 落库：`vpn` 各 1 行 | 已由 G 组补齐九语言 |

- Fun Web 此前三区为零：`platforms.category` 只有 `fun-web` 一个值，旧模板查不到任何类别，前台不渲染三区。现按 `migration-019` 子类目映射到三类模板；未列入映射表的 Fun Web slug 仍只读 DB 行（无行即空，不编造）；GMGN 仍排除。
- 新 14 家其余各区继续走 CEX / DEX / Casino 类别模板（D 组设计：不逐平台逐语言种 594 行 DB 行）；逐家覆盖只写已核实事实的区，与 kraken / gate-io / bc-game 的单区覆盖同款做法。

## 九语言翻译 parity 审计（本轮新增内容）

| 内容 | 审计结果 |
|---|---|
| 新 14 家介绍 | 112 行齐全（zh-TW + 7 语言 × 14 家）；zh-CN 行由 seedIfEmpty 落库。 |
| 新 14 家 FAQ | 378 行齐全（9 语言 × 3 条 × 14 家）；Q1 答案与介绍译文逐行一致（测试断言）。 |
| Fun Web FAQ / 介绍 | 各 8 站 × 9 语言齐全（B/G 组种子）；022 未改动。 |
| 详情页三区 | 新模板 3 类 × 9 语言 × 3 区齐全；逐家覆盖 6 家 × 9 语言齐全；ESLive DB 行 27 行齐全；新 14 家另三区走类别模板九语言原文直读（测试断言 native）。 |
| 标签名 | 16 标签 × 9 语言 = 144 行齐全（016）。 |
| 子类目名 | 4 子类目 × 9 语言 = 36 行齐全（019）。 |
| 字典 key 集 | `locales/*.json` 九语言各 504 个 key，零缺失、零多余（与 en 比对）。本轮新增内容为 DB/代码层数据，不新增字典 key。 |
| **奖励** | **新 14 家与 Fun Web 8 站在 `seed-platform-rewards-20261127.sql` + `seed-platform-rewards-bcgame.sql` 中均为 0 行**（有奖励行的 30 家全为原 30 家）。按分工属 I 组（奖励核实与交易所展示口径），J 组未改奖励行，特此标注，不算作本轮已完成。 |

## 注意事项（需总协调人 / 用户定夺，非本轮已完成）

1. 介绍文案口径：新 14 家 zh-CN 种子介绍本身含有联盟返佣数字（如 MEXC 最高 70%、HTX 最高 60%），022 的 8 语言译文如实直译，未删改，以保持九语言一致。若按用户 2026-11-27 23:47“交易所奖励不展示返佣/佣金计划、只展示迎新奖励”的口径也要改介绍文案，需另行定夺（改 zh-CN 原文 + 8 语言译文，属文案决策，非翻译问题）。
2. 无独立“隐私保护”标签：016 只有 16 个标签，无 privacy-protection 标签；两家 VPN 只打了 `vpn` 标签。是否新增标签由 C 组评估（J 组只写关联数据，不建标签）。
3. `tests/e-round2.test.ts` 的 tsc 报错（161 行）在首轮全量 tsc 时出现过一次，重跑后消失（并行组正在改该文件及相关路由），与 J 组改动无关；最终 `tsc --noEmit` 0 错误。
4. 全量测试中 `tests/f-group-expansion.test.ts` 的 Logo 回滚断言在两次全量跑中各失败 1 次、单跑通过、第三次全量 547/547 全过，属并行负载下 flaky；失败代码在 `app/api/admin/platforms/[id]/route.ts`（另一组未提交改动中），J 组未碰该文件。

## 验证（本地，内存 D1 + 静态检查，未部署）

- `npx vitest run tests/j-group-content-enrichment.test.ts tests/detail-sections.test.ts tests/tags.test.ts`：25/25 通过。
- `npx vitest run`（全量，跑 3 次）：第 1 次 536/537（上条 flaky 失败 1 个）；第 2 次 546/547（同 1 个失败，另有 1 个文件当时未能收集，疑似并行组正在写文件）；第 3 次 547/547 全过（含 J 组 7 个）。
- `npx tsc --noEmit`：0 错误。`npx eslint`（4 个改动文件）：0 问题。
- 生成器校验（`/tmp/gen_j022_all.py`，未入仓）：Q1/Q2 提问与 Q2/Q3 答案与 `seed-platform-faqs.sql` binance 行九语言逐字一致；新 14 家 zh-CN 介绍与 `seed-expansion-candidates-20261127.sql` 逐字一致（14/14）；022 执行两次行数不变（测试内断言）。
- 未验证：生产构建、线上部署与真实手机/后台联调（部署由 F 组统一做；022 应用顺序：须在 006/012/016/019 建表与平台行落库后执行）。
