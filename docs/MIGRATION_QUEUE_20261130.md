# D1 迁移号台账（五阶段整改，2026-11-30）

- 依据：`docs/FIVE_PHASE_IMPL_PREP_20261130.md` §0.1 — 迁移号按合入顺序分配，先到先占；同一阶段内不得两个包各写一个同号迁移。
- 核对：`database/` 下迁移文件为 `migration-NNN-*.sql` 平铺（无 `database/migrations/` 子目录）。
- 已用：048（Aster 返佣徽章移除，2026-11-30 已部署）、049（`migration-049-ru-nav-explorer-label-20261130.sql`，俄语导航 explorer 行 ru 标签）。
- 预占：
  - **050 — W-D 评分**（35 人模拟评分，方案 A 已定）：加 `platforms.default_stars_3 / default_stars_2 / default_stars_1` 三列 + 按方案 A 回填。W-D 轮到时才写，不提前占位写文件。
  - **051 — AD-C 导航单语**：`nav_items` 其余 3 行补 ru 标签（explorer 行已有 ru 标签，049 已做）。AD-C 只写迁移文件、不执行；执行走主会话部署流程。
- 已写（未执行）：
  - **050 — W-D 评分**：`database/migration-050-rating-default-stars-20261130.sql`，加 `default_stars_3/_2/_1` 三列 + 方案 A 回填（优先 7 家 30/3/1/1/0、其余 24/7/2/1/1）。本地临时 sqlite 库验证幂等（UPDATE 重复执行结果不变）。只写文件、不执行；执行走主会话部署流程。
  - **052 — CMS 新分类**：`database/migration-052-cms-new-categories-20261130.sql`，cms_articles category CHECK 扩为 11 值（+ `exchange-review` / `fun-web-review`）。代码侧 `lib/cms-articles.ts` 与 10 语言 `locales/*` 已同步。只写文件、不执行；执行走主会话部署流程。
  - **053 — 榜单白名单 + 审核**：`database/migration-053-leaderboard-whitelist-20261130.sql`，新建 `leaderboard_whitelist` 与 `leaderboard_reviews` 两表 + 状态索引，无种子数据。本地临时 sqlite 库验证幂等。只写文件、不执行；执行走主会话部署流程。注意：应用后、首轮审核通过之前点击榜单为空。
  - **054 — 平台事实 JSON 列**：`database/migration-054-platform-facts-json-20261130.sql`，加 `platforms.facts_json` 与 `platform_rewards.bonus_facts_json` 两列（TEXT NULL），只加列、不回填任何值（待运营逐家以官方来源核查后填）。本地临时 sqlite 库验证通过。只写文件、不执行；执行走主会话部署流程。
- 规则：新迁移先查本台账取下一个空号，写完登记；不执行、不部署、不动生产 D1。

## Staging 部署实录（2026-11-30，staging 8c565661）

- **没有独立的 staging D1**：`wrangler d1 list` 只有 `jb8-ai`（31ac45d1，生产）与无关的 `w_lucky_db`；`wrangler.staging.toml` 直接绑定生产 D1（只读展示，`STAGING=1` 短路一切写操作）。因此任务单里的“在 STAGING D1 上执行 050→054”无法按字面执行——执行即写生产 D1，已禁。
- **050–054 本轮均未执行**，状态仍为“已写未执行”（截至 2026-11-30 15:15；此后已变，见下 §Staging 独立 D1——050–054 已执行到 staging D1）。Staging 上的实际表现（已核实）：W-D 方案 A 评分不显示（`/api/apps/rating` 对 stake/bybit/coinbase/bc-game 均返回 `rating: null`，详情页显示“暂无评分”，与生产现状一致，无回归、无空星）；榜单白名单门控返回 null → 旧行为；事实列缺失 → 显示“暂未提供”；导航 ru 标签缺失时回退英文；CMS 新分类暂不可导入。
- **出路（需用户定夺）**：(a) 新建专用 staging D1 并从生产导数据做种子（需主会话跑 D1 导出，后台会话 policy-denied）；或 (b) 050–054 随生产部署时在主会话应用到生产 D1——此情形下方案 A 只能以本地 sqlite 幂等验证 + 代码走查作为验收依据，无法先在 staging 看到 4.8/4.5。

- **055 — Pancake 改名**：`database/migration-055-pancake-rebrand-20261130.sql`，platforms 行改名 Pancake + 官网改 https://pancake.xyz + 品牌色 #FFA158 + logo_kind official；translations / rewards / faqs / glossary 同步去 "Swap"。本地临时 sqlite 库验证（与 staging D1 只读预检一致）：第一遍 37 行（platforms 1 + translations 8 + rewards 9 + faqs 18 + glossary 1），第二遍 0 行（2026-11-30 15:30 第 1 条补 `AND name <> 'Pancake'` 守卫后；此前原文第二遍 1 行，仅 updated_at 重打时间戳）。只写文件、不执行；修复 lane（bfb43364）空闲后应用代码 + 执行到 staging D1。

## Staging 独立 D1（2026-11-30 15:15–15:35，用户定“新建专用 staging D1，从生产数据做种子”）

- **新库**：`jb8-ai-staging`，id `afb2bf95-25b1-4820-a561-6387b6ce2c1c`（`wrangler d1 create jb8-ai-staging`，2026-11-30 15:17）。生产库仍为 `jb8-ai`（`31ac45d1-16c7-4019-9e15-c8cfbe007b0f`），本轮 0 写。
- **种子**：主聊天 15:17 跑出的生产导出 `~/workspace/staging-backups/d1-jb8-ai-20261130-1517.sql`（3,458,266 字节，sha256 `0c49a4ecd83d271f20cca9401c26aa33a7b4d5eb63e614916dc3e9a5301645a8`，84 表 / 3,795 INSERT）。导入走 `wrangler d1 execute jb8-ai-staging --remote --file`（/import 路径）。
  - 原始导出直接导入失败两次，原因都在 D1 的 FK 强制上：(1) 导出按表交错排列（子表 INSERT 在父表 CREATE 之前），首错 `no such table: main.platforms`；(2) 仅把 CREATE 前置后仍 `FOREIGN KEY constraint failed`（INSERT 顺序仍是子表在前）。(3) 第三次又遇 `statement too long: SQLITE_TOOBIG`——D1 单语句上限实测在 60KB 与 100KB 之间（60KB 探针通过，100KB 失败）。最终种子文件为重建产物 `~/workspace/data-files/staging-seed-final-20261130.sql`（sha256 `b78030a2cef2786d21a633782cffd287238fb38cd63622b0c97a860fc9c5c5e5`，生成脚本 `~/workspace/automation-scripts/build-staging-seed.py`）：全部 CREATE TABLE 在前、INSERT 按 FK 拓扑排序、索引在后、删 `PRAGMA defer_foreign_keys` 行、去掉 7 条 >60KB 的 audit_logs INSERT。本地 sqlite 在 `PRAGMA foreign_keys=ON` 下应用通过，`foreign_key_check` 0 违规。
  - **种子保真度（staging vs 生产，只读 SELECT 逐表对照，2026-11-30 15:22）**：表数 85=85；platforms 总 56=56、在营 51=51（cex 15 + dex 13 + casino 15 + fun-web 8；下架 5：bk8/brazzers/gmgn/javdb/onlyfans）；platform_translations 467=467；platform_rewards 414=414；platform_faqs 1503=1503；glossary 46=46；nav_items 4=4；cms_articles 9=9；ad_creatives 15=15；ad_campaigns 51=51；popup_ad 9=9；traffic_events 121=121；platform_categories 4=4；community_posts 15=15；cms_article_translations 17=17；platform_detail_sections 40=40；platform_tags 144=144；fun_sites 9=9；users 5=5；ad_slots 6=6；site_texts 0=0；platform_reviews 2=2。**唯一缺口：audit_logs 52 vs 59，少的 7 行就是上面因单语句超长删掉的审计日志行（与内容无关，staging 不影响验收）；其余全等。** 注意：无 `cms_categories` 表（分类是 cms_articles.category 的 CHECK 约束）；本地 sqlite 的表数 84 与线上 85 差 1 是 `sqlite_sequence` 计口径。
- **改绑**：`wrangler.staging.toml` 的 DB 绑定由生产 D1（只读展示）改为新 staging D1（`jb8-ai-staging` / `afb2bf95-…`），旧绑定记在该文件注释里。改绑前 `git status` 确认该文件未被修复 lane 动过（untracked，内容与 15:16 读取一致）。
- **050–054 已执行到 staging D1（2026-11-30 15:24–15:29，每次写前核对库 id afb2bf95…，生产 0 写）**：
  - **050**：3 列在；优先 7 家全为 4.8/35/30/3/1/1/0；其余在营 0 不符；星数和 ≠35 的行 0。本地 sqlite 第二遍 UPDATE 0 实效变化（ALTER 重跑报错是设计如此）。
  - **051**：4 行导航全有 ru 标签（home Главная、community Fun-сообщество、apps Web3 App、explorer Обозреватель блокчейна）。
  - **052**：**原文件在 D1 上直接执行失败**（`FOREIGN KEY constraint failed`——`DROP TABLE cms_articles` 时 cms_article_translations / cms_article_reviews / cms_article_stats 三张子表仍引用它；本地 sqlite 默认 FK OFF 所以此前验证没发现；生产 D1 同样强制 FK，**052 原文在生产上也会失败，生产应用前须同样处理**）。解决：未改 052 文件本身，用临时包装文件 `/tmp/migration-052-fkoff.sql`（首尾各加 `PRAGMA foreign_keys=OFF/ON`，其余语句与原文逐字相同）经 wrangler /import 执行成功。验证：CHECK 含两新值；cms_articles 仍 9 行；三张子表完好（17/2/3）；`foreign_key_check` 0 违规；实测 INSERT 一条 exchange-review 行后删除，全程无残留。附带现象：`PRAGMA foreign_keys` 读数在包装导入后持续报 0（此前读数为 1），但功能性探针证明强制仍在（孤儿 INSERT 报 `FOREIGN KEY constraint failed`，0 残留）——读数是连接池假象，不代表强制已关；如实记录，勿据此判断。
  - **053**：两表在，均 0 行（白名单/审核均空——应用后榜单为空是 fail-closed 设计，见 053 文件头）。
  - **054**：两列在，全为 NULL（待运营逐家核实后填）。
  - 本地 sqlite 预验证：050–054 首遍全绿；第二遍 UPDATE/重建 0 实效变化；054 重跑报 `duplicate column name: facts_json`（设计如此）。
- **055**：见上条。staging 只读预检已做（首遍预期 [1, 8, 9, 18, 1] = 37 行；奖励归档链接 `docs.pancakeswap.finance` 9 行不受影响；platforms 表无 verified_at 列）。**已于 2026-11-30 15:52 执行到 staging D1**（首遍 [1,8,9,18,1]，复核全过，第二遍 [0,0,0,0,0]；代码同日应用到树，tsc/ESLint/build/vitest 1223 全过，未部署）。回滚 SQL：database/migration-055-pancake-rebrand-ROLLBACK-20261130.sql（仅 staging，未执行）。PNG（`public/platforms/pancakeswap.png`，900×170，sha256 `8c342d33601293d2060fd5e15304d1be76182fbf3eea80ce2e304682baa8924c`，亮度 215.8，四角 alpha=0）与逐文件改法清单（`docs/drafts/pancake-rename-change-list-20261130.md`）已就绪。
- **未部署**：staging 站仍为 8c565661（绑生产 D1）；联合重推由并行聊天负责。重推后验收见协调人汇报。

## 052 生产应用包装（2026-11-30，生产就绪、未执行）

- **包装文件**：`database/migration-052-apply-prod-wrapper-20261130.sql`（新建，052 原文件未动）。第一行 `PRAGMA foreign_keys=OFF;`，中间 052 原文逐字照抄（脚本校验：中间 4207 字节与原文件字节一致），末尾 `PRAGMA foreign_keys=ON;`。与 staging 用的临时包装 `/tmp/migration-052-fkoff.sql` 同法，区别是本文件进仓库、供生产部署时用。
- **失败原因（已复现）**：052 原文在 `PRAGMA foreign_keys=ON` 的 scratch 库（种子 `~/workspace/data-files/staging-seed-final-20261130.sql`，源自 15:17 生产导出）上执行，第 73 行 `DROP TABLE cms_articles` 报 `FOREIGN KEY constraint failed (19)`——三张子表 cms_article_translations / cms_article_reviews / cms_article_stats 仍引用它；随后 RENAME 亦报 `there is already another table or index with this name: cms_articles`。原表未损（仍 9 行、旧 9 值 CHECK）。本地 sqlite 默认 FK OFF，所以此前验证没发现；生产 D1 同样强制 FK，原文在生产上也会失败。
- **包装验证（同一 scratch 种子重建库，2026-11-30 15:34）**：包装文件执行 exit=0；cms_articles category CHECK 已含 11 值（+ `exchange-review` / `fun-web-review`）；行数与种子一致（cms_articles 9、translations 17、reviews 2、stats 3）；4 个索引重建齐全；`PRAGMA foreign_key_check` 0 违规；功能探针：INSERT 一条 exchange-review 行 + 一条引用它的 translation 均成功，孤儿 translation INSERT 报 `FOREIGN KEY constraint failed`（包装执行后 FK 强制仍在），探针行删除后全表恢复 9/17/2/3、0 残留。
- **生产应用**：仍待用户验收后随正式部署执行（主会话，`wrangler d1 execute` /import 方式对生产 D1 `31ac45d1` 执行本包装文件；绝不用原文直接执行）。本次 0 生产写、0 staging 写，未调 wrangler；scratch 库在 `/tmp/scratch-052-a.db`（复现用）与 `/tmp/scratch-052-b.db`（验证用）。

## 联合重推实录（2026-11-30 15:52–15:58，staging 25f024e5）

- **部署**：当前树（五阶段两批 + Logo 轮 4 + 4 缺陷修复 + Pancake 代码 + staging-D1 改绑）→ staging，旧版 8c565661 → 新版 **25f024e5**（Version ID `25f024e5-621e-4093-b843-ac16bcee685a`）。流程：`NEXT_PUBLIC_STAGING=1 NEXT_PUBLIC_SITE_URL=https://jb8-ai-staging.tronglanh39.workers.dev npm run cf:build` → `python3 scripts/cf-run.py deploy --config wrangler.staging.toml`，exit 0。绑定确认：`env.DB (jb8-ai-staging)`、`STAGING="1"`、`NEXT_PUBLIC_STAGING="1"`、自引用 `jb8-ai-staging`。
- **部署前关卡**：tsc 0、ESLint 0（lib/app/components）、`npm run build` 通过、vitest 1223/1223。代码快照：`workspace/staging-backups/code-20261130-1552-staging-joint-repush.tar.gz`（110 MB，sha256 前 16 位 `0b16c8bea6d00658`）。Staging 部署不写 D1，无需 D1 导出备份（policy-denied 的步骤未触发）。
- **Logo 重叠核查（补充提醒）**：部署窗口与主聊天 12 家 Logo 重制协调人（f04d811e）重叠。部署前复核 git status（673 个改动文件，与构建前一致）：最近 3 分钟零文件变动、最近 10 分钟零 `public/platforms` 文件变动；重制 lane 当时处于取图阶段（3 个子组均为取图-only，不改项目代码），协调人本身已静默约 3 分钟。快照与构建输出（内含 `pancakeswap.png` 33,605 字节）与当时稳定树一致。快照 Logo 范围：修复轮 1–4 的累积状态（29 张裁切 PNG、1inch 留白 903×321、Cloudbet 完整 lockup、跑马灯瓷砖细条、轮 4 手机跑马灯修复）+ Pancake 新标 PNG 900×170（`pancakeswap.svg` 已删，归档于 `docs/archive/pancakeswap-jb8-secondary-20261129.svg`）+ 43 品牌 PNG 集；12 家重制未落任何新文件进本次快照（取图进行中），下一轮重推须重新核对。
- **迁移**：未重跑。050–055 已在 staging D1 `afb2bf95` 上，部署后只读核查：`default_stars_1..5` 列齐全、cms_articles CHECK 含 `exchange-review` + `fun-web-review`、白名单表存在且 0 行、Pancake D1 名 `Pancake`。全部 D1 读操作 `rows_written: 0`。
- **HTTP 核查（只读，全部通过）**：health 200（21 链 / 43 平台 / 10 语言）；9 关键页 200；评分优先 7 家 4.8/35、其余 4.5/35（API 实测 13 家）；Stake 页渲染 `4.8 / 5 · 35 有效评价`、空星 0（2 处“暂无评分”仅为 RSC 词典 payload 字符串，未渲染）；ru 导航 `Главная` ×6 / `Fun-сообщество` ×16；榜单 `/zh-CN/apps` 渲染“暂无数据”空态；事实区“暂未提供”×18；Pancake 详情标题 `Pancake | JB8.ai`、Pancake ×38 / PancakeSwap ×0、新标 200（33,605 字节）、DEX 列表含 Pancake、搜索 pancake/cake/swap 均找到、affiliate 307 → `https://pancake.xyz/`；奖励行 BC.GAME/Stake 均只显示“最后核验：2026/11/27”、来源域名 0 次；浮条 payload `dismissDays: 7`；浏览器首页每次抓取均渲染 6 条 ETH 区块链接（冷/热均通过，失败句仅以词典值出现 1 次、未渲染）；/en 入口标题 `Blockchain Explorer` 完整 ×12、截断 0。
- **生产未动**：未部署生产；生产评分 stake 仍为 null（迁移前行为）、生产 health 200、生产 /zh-CN 200。生产版本仍为 2cff7340。
- **未验（等父代理云端浏览器实拍）**：跑马灯白瓷砖（轮 4）、1inch/Cloudbet 渲染、浮条手机可读性（390px）、H5 各页视觉；Pancake 新标拼合从未截图渲染过——实拍是硬门槛，本报告不写“可上生产”，只写 staging 核查结论。

## 060 — 推广链接改官网链接（2026-11-30 16:11 用户决定，三选一选第二项）

- **文件**：`database/migration-060-affiliate-to-official-20261130.sql`（56 条显式 UPDATE）+ 回滚 `database/migration-060-affiliate-to-official-ROLLBACK-20261130.sql`（56 条还原为空）。取号依据：056–059 已由 `~/workspace/data-files/remaining-work-20261130/DECISIONS_20261130.md` §1 分配给并行聊天二阶段（浮条 F 位 / 社区 name_ru / 弹窗 frequency / SEO seo_* 表），按“被占就顺延”取 060；写前核对 `database/migration-06*.sql` 无 060 文件、本台账无 060 登记。
- **审计结论（staging D1 只读，执行前）**：platforms 56 行 affiliate_url 全为空 ''、official_url 全有；**真实 Affiliate 链接 0 条、占位 jb8 UTM 链接 0 条**。2026-11-28 的 migration-023 已把 44 条占位值清为空（生产亦然：15:17 生产导出核对，platforms INSERT 56 行 0 行含 utm_source=jb8；仅 audit_logs 历史快照里有 3 处旧值，非线上数据，不动）。platform_translations 467 行 affiliate_url 与 official_url 全为空，无覆盖行，无语句。种子 `lib/data/platforms.ts` 含 utm_source=jb8 0 条。
- **迁移语义**：按任务书“只动 affiliate_url 是占位或空的行”，56 行（含已下线 bk8/brazzers/gmgn/javdb/onlyfans）affiliate_url 由 '' 置为该行 official_url；official_url 为空的行 0 条。改完 affiliate_url 字面等于 official_url，按 `lib/link-fallback.ts` 仍属占位，前台继续直接链官网、hasAffiliate 全 false，行为不变。幂等：每条 `AND affiliate_url = ''` 守卫旧值。
- **执行（仅 staging D1 afb2bf95…）**：首遍 56 行；线上重跑 56 条 0 行写入；复核 affiliate_url = official_url 56/56、空 0、jb8 UTM 0；translations 仍全空。本地 sqlite（FK ON，种子 + 055 Pancake 官方 URL 镜像）验证：首遍 56 行、重跑 0 行、回滚首遍 56 行、回滚重跑 0 行、foreign_key_check 0 违规。staging 站（25f024e5，未重部署，D1 直读）验证：/api/content（source: d1）51 家 affiliate_url = official_url 全数、jb8 UTM 0；/api/affiliate/click 抽查 binance/stake/pancakeswap/cloudbet/1inch 均为 307 + `x-jb8-link-kind: official` + Location 官网；详情页 binance 200，主按钮裸链 https://www.binance.com、无 jb8 UTM、无 sponsored 标记。
- **本地验证**：tsc 0；ESLint lib/app 0 errors（10 warnings 为并行 Logo lane 新文件的既有警告）；vitest tests/link-fallback.test.ts + tests/admin-affiliate-settle.test.ts 17/17。
- **未做**：未部署（随第二次 staging 部署走）；生产 D1 0 写（全部写命令均指名 jb8-ai-staging；未用硬编码生产库的 scripts/d1-exec.py / apply-d1.py）；未动浮条/Top-5/Logo/种子/应用代码。

## 062 — platform_rewards body/terms 返佣表述清理（2026-11-30 17:02 主理人定夺，staging D1 已执行）

- **文件**：`database/migration-062-platform-rewards-rebate-cleanup-20261130.sql`（206 条显式 UPDATE）+ 回滚 `database/migration-062-platform-rewards-rebate-cleanup-ROLLBACK-20261130.sql`（206 条还原旧值）。取号依据：056 留空备用、061 已预留给 SEO（`DECISIONS_20261130.md` §1），取下一空号 062。
- **口径**：migration-048 词表 + 简/繁变体（推荐/返現/返傭）。实查 staging D1 只读：命中 **231 格**（body 164 + terms 67，178 行，26 家平台），比 048 清单的 221 多 10 格——048 扫词漏了简体“推荐”（bybit/coinbase/pancakeswap body、1inch/imtoken terms）与繁体“返現”（betpanda/coinex/jupiter body、jupiter/okx terms）。
- **清理 206 格**：只删返佣从句、保留原文其余内容；整格即返佣表述的置空 18 格（gamdom body 9、rollbit body 9）；binance body 8 格与 upbit body 2 格中性改写（只保留原文已有的任务/指向事实）；cwallet/htx body 删“手续费返还”定语。改写后逐格复核 0 命中词、无双空格、无首尾空格。
- **保留不动 25 格**（无返佣表述，仅关键词误触）：否定表述 12 格（1inch/imtoken terms 各 4、pancakeswap body 4，均在陈述无公开推荐计划）；30 天退款保证 12 格（nordvpn/surfshark body/terms 各 3，money-back guarantee）；UNI 流动性奖励 1 格（uniswap ja body）。清理后复核 grep 仍命中这 25 格，属已知例外，不是遗漏。
- **执行（仅 staging D1 afb2bf95…，cf-run.py 指名 staging，未用 d1-exec.py / apply-d1.py）**：首遍 206 行写入；线上重跑 206 条 0 行写入；复核 body 命中 11 格、terms 命中 14 格（均为上述 25 格例外）；platform_rewards 仍 414 行；抽查 gamdom/rollbit body 已空、binance/aster/okx 新值已落地、1inch/nordvpn 例外行未动。本地 sqlite（FK ON，15:17 种子）验证：首遍 206 行、重跑 0 行、回滚首遍 206 行且 206 格逐值还原、回滚重跑 0 行、foreign_key_check 0 违规；新值与改写清单 0 偏差。
- **披露**：本次含用户向返水/返现内容（约 90 格），按 11-30 048 口径与主理人 17:02 决定执行，推翻 11-28 migration-034 刻意保留用户向返水的决定；凭回滚文件可逐行恢复。**未做**：未部署；生产 D1 0 写（生产清理随正式部署另行执行）；未动其他表/种子/应用代码。

## 061 — SEO 竞品情报（免费部分）seo_* 表（2026-12-01，G1–G8 决议已闭环）

- **文件**：`database/migration-061-seo-intel-free-20261130.sql`（10 张表 + 索引 + 种子行）+ 回滚 `database/migration-061-seo-intel-free-20261130-ROLLBACK.sql`（10 张表倒序 DROP）。取号依据：061 已预留给 SEO（`DECISIONS_20261130.md` §1；056 留空备用、060 已被推广链接取用、062 已被返佣清理取用）；写前核对 `database/migration-06*.sql` 无 061 文件、本台账无 061 登记。
- **内容**：`seo_engines`（7 行种子，official_status 一律 `not_connected`）、`seo_providers`（6 行种子，status 一律 `not_connected`；dataforseo/serpapi 为付费源占位，一期不接线）、`seo_keyword_targets`、`seo_snapshots`、`seo_snapshot_items`、`seo_competitor_domains`、`seo_competitor_articles`（只存结构化字段，不存竞品整页正文）、`seo_originality_checks`（check_type 五项一次建全）、`seo_opportunities`、`seo_provider_usage`（UNIQUE provider_id, date）。cost_usd 口径：单次快照 6 位小数、日汇总 2 位小数。幂等：CREATE TABLE/INDEX IF NOT EXISTS + INSERT OR IGNORE，第二遍 0 行变更。
- **执行状态**：**已执行到 staging D1**（2026-12-01 10:2x，cf-run.py 指名 jb8-ai-staging）：首遍 21 条语句、13 行变更（7 引擎 + 6 服务商），复核 10 张表齐全、种子 7/7 + 6/6 均为 `not_connected`、9 个 `idx_seo_*` 索引；线上重跑 0 行变更（幂等）。本地 scratch 演练通过（FK ON：两遍 0 变更 + 回滚 + 恢复；`check-migrations.py --local` 通过，90 张表、45 个新增列）。生产 D1 0 写，生产不部署。

## 063 — 六维评测 evaluation_* 表 + Crypto Casino → We3 Betting 更名（2026-12-01，六维实施 lane）

- **文件**：`database/migration-063-six-dim-evaluation-20261201.sql`（5 张新表 + 索引 + 3 行模块种子 + 更名 UPDATE）+ 回滚 `database/migration-063-six-dim-evaluation-20261201-ROLLBACK.sql`（5 张表倒序 DROP + 更名还原）。取号依据：056 被并行 lane 预留（无文件）、061 已预留给 SEO、062 已用；063 无文件，是下一空号（`docs/MIGRATION_QUEUE_20261130.md` §062 条）。
- **内容**：`evaluation_modules`（betting/cex/dex，维度与权重 JSON + 评级标尺 JSON，均为 draft）、`evaluation_scores`（UNIQUE platform_slug, module, dimension_key；score 0–100 CHECK；evidence/source 必填）、`evaluation_meta`（PRIMARY KEY platform_slug, module；composite/grade 为发布锁定值；fund_ref_breakdown_json 未知项为 null）、`evaluation_countries`（UNIQUE platform_slug, module, country_iso, status；status restricted/supported/unconfirmed）、`evaluation_audit`（改前/改后/操作人/时间/原因）。只建新表，不动现有表；不设跨表外键（052 教训）；全部 IF NOT EXISTS + INSERT OR IGNORE，幂等。数据不进迁移文件，17 家品牌走 `import-betting-15.json` + 后台导入 API。
- **更名**：同一迁移内 `UPDATE platform_categories SET name='We3 Betting' WHERE slug='casino'`（执行前 SELECT 核对行存在；幂等）。
- **本地 scratch 演练**（node:sqlite 内存库，FK ON，`~/workspace/data-files/six-dim-impl-20261201/tools/rehearse-063.mjs`）：10/10 全过——首遍 5 表 + modules 3 行 + 更名 We3 Betting；第二遍 0 变更（行数与类名一致）；回滚 5 表消失 + 更名还原 Crypto Casino；再执行恢复。
- **执行（仅 staging D1 afb2bf95…，cf-run.py 指名 jb8-ai-staging，未用 d1-exec.py / apply-d1.py）**：首遍 success，changes 4（3 行种子 + 1 行更名），num_tables 101；第二遍 success，DB 大小不变（5181440）、表数不变（101）、行数不变——报告的 1 行写入为更名 UPDATE 重设同一值（SQLite 对匹配行计数），无实际变更。直接 SQL 复核：evaluation_modules 3 行（betting/cex/dex 全 draft）、platform_categories casino = 'We3 Betting'、scores/meta/countries/audit 均为 0 行（待导入）。
- **未做**：未部署；生产 D1 0 写（生产执行由主会话做，备份先行）；未动 SEO 的 061 文件与 061 节。

## 064 — 六维评测 evaluation_meta 补三列展示文案（2026-12-01，六维实施 lane）

- **文件**：`database/migration-064-six-dim-evaluation-meta-notes-20261201.sql`（3 条 ADD COLUMN）+ 回滚 `database/migration-064-six-dim-evaluation-meta-notes-20261201-ROLLBACK.sql`（3 条 DROP COLUMN）。取号依据：063 已被六维取用，064 为下一空号。
- **原因**：063 建表时漏了导入文件的三个逐家展示字段——`restricted_count_label`（D14 要求一字不改保留，如 Stake“受限 45-46”、BetFury“受限约 71-73”、Roobet“受限 25（帮助中心）/ 35（条款）两套并列”）、`restricted_note`、`supported_note`（逐家说明文字，文章页受限国家区渲染用）。准备阶段的 PLAN/MIGRATION_063 未给这三个字段留列，实施时发现后补。
- **幂等**：ADD COLUMN 不可重复执行（与 migration-013 同例），本文件只执行一次；重跑前先 SELECT pragma_table_info 核对，列已存在则跳过。
- **本地 scratch 演练**（node:sqlite 内存库，FK ON，`~/workspace/data-files/six-dim-impl-20261201/tools/rehearse-064.mjs`）：7/7 全过——063 后补列、回滚删列且 063 对象完好（5 表 + modules 3 行）、再执行恢复。
- **执行（仅 staging D1 afb2bf95…，cf-run.py 指名 jb8-ai-staging）**：执行前 pragma_table_info 核对三列不存在；执行 success，rows_written 3；执行后 pragma_table_info 核对三列齐全。生产 D1 0 写（生产执行由主会话做，备份先行）。
- **未做**：未部署；未动 SEO 的 061 文件与 061 节。

## 065 — 六维评测文章内细长条 G 位（2026-12-01，六维实施 lane 前端）

- **文件**：`database/migration-065-ad-slot-g-20261201.sql`（INSERT OR IGNORE 一行 slot-g）+ 回滚 `database/migration-065-ad-slot-g-20261201-ROLLBACK.sql`（DELETE WHERE code='G'）。取号依据：063、064 已被六维取用，065 为下一空号。
- **原因**：六维评测文章式详情页在逐项解析与牌照与资金之间加约 50px 细长条（slot G，PLAN.md §9 / 设计 §8），走现有广告系统；代码侧白名单同步放行 G（lib/data/ads.ts AD_SLOTS + AdSlotCode、components/AdSlot.tsx AdSlotId、AdSlotClient variant="strip"）。D1 须有 slot-g 行，后台才能给 G 位建活动，否则细长条永不渲染。
- **本地 scratch 演练**（python sqlite3 内存库，FK ON）：首遍 G 行 1、总行 +1；第二遍 0 变更；回滚 G 行消失、F 行完好；再执行恢复。
- **未做**：未执行到 staging D1（由后端 coordinator 或主会话执行，执行前 SELECT COUNT(*) WHERE code='G' 应为 0）；未部署；生产 D1 0 写；未动 SEO 的 061 文件与 061 节、六维的 063/064 文件与节。

## 066 — 六维评测“最新动态” evaluation_accounts + evaluation_updates（2026-12-01，六维最新动态 lane）

- **文件**：`database/migration-066-evaluation-updates-20261201.sql`（2 张新表 + 3 个索引；无种子行）+ 回滚 `database/migration-066-evaluation-updates-20261201-ROLLBACK.sql`（2 张表倒序 DROP）。取号依据：063、064、065 已被六维取用，066 为下一空号（UPDATES_PLAN.md §0）。
- **内容**：`evaluation_accounts`（官方账号登记：platform_slug/module/channel 8 枚举/handle/url/display_name/is_official/auto_publish/status；UNIQUE platform_slug, channel, handle）+ `evaluation_updates`（动态流：platform_slug/module/account_id 可空/channel 8 枚举/kind official|hot/title/summary/url/media_url/published_at/status draft|published|archived/sort_order/is_pinned/source_batch/verified/created_by；UNIQUE platform_slug, url 去重）。只建新表，不动现有表；不设跨表外键（052 教训；account_id 只存整数，应用层关联）；全部 IF NOT EXISTS，幂等。审计复用 `evaluation_audit`（action 自由文本：update_import/update_publish/update_unpublish/update_edit/update_sort/update_delete/account_create/account_update/account_delete，另有手工新建用 update_create）。
- **本地 scratch 演练**（node:sqlite 内存库，FK ON，`~/workspace/data-files/six-dim-impl-20261201/tools/rehearse-066.mjs`）：14/14 全过——首遍 2 表 + 3 索引；第二遍 0 变更；账号 UNIQUE 拒绝重复、CHECK 拒绝 8 枚举外渠道（tiktok）；动态 UNIQUE (slug, url) 拒绝重复、CHECK 拒绝 kind/status 枚举外值；回滚 2 表消失；再执行恢复且为空。
- **供料联调**（实施 lane 校验，非 D1 写）：数据填充 `accounts.json`（349 条，28 家）经真实校验器全过（0 错误 0 警告；333 已核实可自动发布）；补充批次 `accounts-supplement.json`（71 条，全已核实）全过，0 错误，与 v1 的 (slug, channel, handle) 重叠仅 1 条（imToken 博客 URL 修正，upsert 覆盖）。首批动态批次 `updates-20261201-13.json`（53 条）校验全过（0 错误，0 文档内重复）；结合 v1 账号模拟分流：可发布 9 / 草稿 44 / 跳过重复 0（9 条为已登记官方账号 + 已核实 + 自动发布开启；其余为热帖、无账号、未登记账号或未核实）。
- **未做**：未执行到 staging D1（由主会话按部署手册执行，执行两次、第二次 0 变更）；未部署；生产 D1 0 写（生产执行由主会话做，备份先行）；未动 SEO 的 061 文件与 061 节、六维的 063/064/065 文件与节。

## 074 — 六维评测内容译文 evaluation_translations（2026-12-02，六维译文落地 lane）

- **文件**：`database/migration-074-evaluation-translations-20261202.sql`（1 张新表 + 1 个索引 + 72 行种子）+ 回滚 `database/migration-074-evaluation-translations-20261202-ROLLBACK.sql`（DROP TABLE evaluation_translations；译文随表删除）。取号依据：067–073 已被链数据源 / 角色矩阵 / 页面缓存 / 风险地址 / 平台动向 / 删除 guide-risk / B 组 lane 取用，074 为下一空号。部署顺序 067 → 068 → 069 → 070 → 071 → 072 → 073 → 074。
- **内容**：`evaluation_translations`（entity_type brand/fund_risk/history_snapshot CHECK；entity_key；module；field；locale；text；status draft/reviewed/published 默认 published；source 默认 cto-batch-20261202；UNIQUE entity_type, entity_key, module, field, locale；索引 idx_eval_translations_lookup）。种子 72 行（P3 intro 3 家×9、P5 受限标签 3 家×9、P6 历史快照说明×9、P7 Stake restricted_note 全文×9），译文见 `data-files/six-dim-impl-20261201/eval-i18n-translations-20261201.json`；仅 9 个非中文语种，zh-CN 为原文不存行。**资金风险 5 值不进表**（CTO 2026-12-02：只走词典 evaluation.fundRisk*，45 行 fund_risk 种子已从本迁移删掉，不留双源头）。幂等：CREATE TABLE/INDEX IF NOT EXISTS + INSERT OR IGNORE，第二遍 0 行变更。
- **读路径**：`lib/evaluation-translations.ts`（getEvalTranslations 批量查已发布译文，缺表/空库回空 Map，缺译文回退中文原文）；`lib/evaluation.ts` getPublishedDetail 加可选 locale 参数（覆盖 intro / restricted_count_label / restricted_note / 各维度 evidence，field='evidence:<dimKey>'）；资金风险走词典（labels.ts fundRiskValues，FUND_RISK_DICT_KEYS）；P6 历史 note 进翻译表（hub 页查 note 传 HistoryTable）；后台管理入口 `app/api/admin/evaluation/translations/route.ts`（GET 筛选分页 + PUT upsert，action=translation_upsert）+ `TranslationsPanel.tsx`。
- **本地 scratch 演练**（node:sqlite 内存库，FK ON，`~/workspace/data-files/six-dim-impl-20261201/tools/rehearse-074.mjs`）：13/13 全过——首遍 1 表 + 1 索引 + 72 行（0 fund_risk 行、63 brand 行、9 history_snapshot 行）；第二遍 0 变更；UNIQUE 拒绝重复、CHECK 拒绝枚举外 entity_type/status；回滚表消失；再执行恢复 72 行。
- **未做**：未执行到 staging D1（由主会话按部署手册执行，执行两次、第二次 0 变更）；未部署；生产 D1 0 写（生产执行由主会话做，备份先行）；详情页 page.tsx 传 locale 的 1 行待 SEO 释放后补（本 lane 未动 page.tsx）；未动 067–073 的文件与节（本台账 067–073 节缺失，属台账 hygiene，另行补）。
