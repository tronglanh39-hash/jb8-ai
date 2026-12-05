# 平台详情页“平台动向”设计文档

- 日期：2026-12-01
- 状态：设计稿，供实现 lane 直接开工；只做调查与设计，未改业务代码、未部署、未碰生产 D1、未提交
- 任务来源：用户 2026-12-01 22:54 需求——平台详情页“平台事实”改为“平台动向”，两列（左重大事件人工编辑、右最新动向自动采集官方渠道）
- 迁移号：**071**（067 链数据源、068 角色矩阵、069 页面缓存、070 风险地址已占，见 §7）
- 认领状态：`node scripts/claims.mjs check` 对本文涉及的全部 14 个现有文件返回 **all clear**（2026-12-01 22:5x 核查时；实现 lane 开工前须重新 check 并 claim）

> 本文档引用的行号、文件名均为 2026-12-01 22:5x 时仓库实测值。实现 lane 开工时若仓库已变，以实际代码为准，先复核再动手。

---

## 0. 决策点（需 CTO / 用户拍板，阻塞部分实现）

| # | 决策 | 建议 | 阻塞 |
|---|---|---|---|
| D1 | “改为”是**替换**还是**新增** | 替换：新“平台动向”区块占用“平台事实”现在的同一位置（评测文章区之后、合规区之前），平台事实区块整段下线；事实区的“最后更新”信息由右列“更新于 xx:xx”承接 | Lane A 的 page.tsx 改法 |
| D2 | 右列覆盖范围 | 仅 43 家六维评测品牌有右列（复用 evaluation_updates）；其余平台（Fun Web 等）只有左列，右列整列隐藏 | Lane A 空态逻辑 |
| D3 | 采集频次 30–60 分钟 vs 现有每日 09:41 一次 | 现有链路是每日一次人工采集 + 手动导入，30–60 分钟做不到全量人工；建议分两档：X/Telegram 高频品牌走 30–60 分钟，其余维持每日；或先按每日上线、实时推送只对“导入后 10 秒内可见”负责 | Lane D（流程变更，非代码） |
| D4 | 左列事件类型枚举最终清单 | 建议清单见 §2.3；枚举一旦进迁移 CHECK，新增类型要再发迁移，务必一次定准 | Lane A 迁移 SQL |
| D5 | 左列后台权限挂哪个模块 | 建议 v1 复用角色矩阵现有 `platforms` 模块写权限，不改 068 矩阵（见 §7.2）；如要独立模块，须与角色矩阵 lane 协调改种子 | Lane B |
| D6 | 实时推送 v1 用 SSE 短连接轮询还是直接上 Durable Object | 建议 v1 用 SSE 短连接（60 秒）+ 客户端 30 秒轮询兜底；DO 广播放 v2（见 §3.4） | Lane C |

---

## 1. 现状

### 1.1 详情页结构（`app/[locale]/platform/[slug]/page.tsx`，`export const revalidate = 60`）

页面为 Server Component，按以下顺序渲染（2026-12-01 22:5x 实测）：

1. 面包屑 + 品牌头图区（`article.card`，`lg:col-span-3` 全宽；分类 chip、子类目 chip、18+ 徽章、标签、Logo、简介、Visit 主按钮、Affiliate/官网说明）
2. 六维评测文章区 `EvaluationArticle`——**仅当** `evalDetail` 存在时渲染；`evalModule` 由分类决定：`casino → betting`、`cex → cex`、`dex → dex`，其余分类（fun-web 等）为 `null`，无评测、无动态
3. **平台事实区**（`data-testid="platform-facts"`，`mt-12`）——本次要替换的区块，见 §1.2
4. 合规区（18+ / 体育直播提示，`data-testid="fun-web-compliance"`）
5. 奖励区（`#rewards`）
6. 详情三区（`detail-eligibility` 等；2026-12-01 已删 guide/risk 的**渲染**，22:55 又删了库里 29 行 guide/risk 数据，见 §1.3）
7. 问答式 About（`data-testid="about-qa"`）
8. FAQ 区（答案为空整条隐藏，全空整区不渲染）
9. `ReviewSection`、相关平台

关键取数模式：页面顶部一次 `Promise.all` 并行取数；`db` 为空或取数失败时各路 `catch(() => 空态)`，**绝不 500**。新区块必须沿用同一模式：左列与右列取数失败 → 各自按空处理（整块/整列隐藏），不阻塞页面。

### 1.2 “平台事实”区块现状（要替换的对象）

渲染位置：评测文章区之后，`{visiblePlatformFactsRows.length > 0 ? (<section …>) : null}`——**全空则整区隐藏**，新区块沿用同一规则（§5.1）。

事实行由 `lib/detail-sections.ts` 的 `buildPlatformFacts()` 生成，固定七行：

| key | 值来源 | 现状 |
|---|---|---|
| `category` | 分类本地化名 | 有值 |
| `chains` | `cleanList(input.chains)` | **恒为 null**——D1 无支持链列，调用方未传 |
| `languages` | `cleanList(input.languages)` | **恒为 null**——D1 无语言列 |
| `regions` | `value: null` + `pointsToEligibility` | 有参与条件区时渲染为指向 `#detail-eligibility` 的锚点行 |
| `features` | `platform.tags` | 有值 |
| `rating` | `effective.rating`（`x.x / 5` + 评价数） | 有值 / 无评分显示“评价不足” |
| `updated` | `updatedLabel`（奖励 `verified_at` 或 `platforms.updated_at`，按语言格式化） | 有值时显示 |

空字段过滤（2026-12-01 “删空字段”lane，**已释放认领，详情页目前空闲**）：`lib/detail-sections.ts` 约 1589–1670 行——`isEmptyDisplayValue()`（null/空白/空数组，或命中十语言占位文案整句集合 `EMPTY_PLACEHOLDER_TEXTS`、或包含 `PLACEHOLDER_MARKERS` 四短语之一即视为空）+ `visiblePlatformFacts / visibleBonusFacts / visibleAboutQa / visibleFaqs` 四个过滤函数。**约定：builder 返回的行原样保留，页面只渲染过滤后的行；以后新增字段走同一过滤自动适用。**新区块的卡片字段过滤应复用 `isEmptyDisplayValue`（标题/摘要为空即不发布，见 §2.4）。

元数据：`getPlatformFactsMeta(db, slug)` 读 `platforms.updated_at, backup_url`（现有列，不新增）；查不到返回 null。

已删除、不再渲染的东西（新 lane 不要恢复）：

- 官方链接整个区块（官网行、链接状态徽章、说明文字，2026-12-01 22:45 用户追加删除）。`lib/detail-sections.ts` 里的 `buildOfficialLinks()` / `checkExternalLink()` 函数仍保留在 lib 中未删，页面已无引用。
- 风险披露（risk）与操作指引（guide）两区：页面用 `isVisibleDetailSection()`（`REMOVED_DETAIL_SECTIONS = ["guide", "risk"]`）过滤渲染；**2026-12-01 22:55 库数据也已删完**（生产 + 测试各删 29 行：guide 18 + risk 11，只剩 eligibility 11 行；备份在 `jb8-ai-backups/platform-detail-sections-guide-risk-backup-20261201-2255.json` + restore SQL）。注意：`database/seed-detail-sections.sql` 里仍有这 29 行的 INSERT，重跑种子会插回来（前台过滤仍挡住不显示）。

### 1.3 后台管理现状（左列管理要沿用的模式）

分两套既有模式，新 lane 按对象各取一套（不要自创第三套）：

**模式一：角色矩阵（迁移 068）——左列后台页的直接模板**

- 后台页 `app/admin/roles/page.tsx`（`"use client"`）：中/英切换、从 `../client` 取 `api / Btn / Err / useDirtyGuard / useErr`、从 `../ui` 取 `PageHead / Section / Table / EmptyState / ErrorState`；加载态、失败重试、脏检查（未保存改动离页拦截）、保存后“已保存，立即生效”提示；非 super_admin 只读。
- 数据层 `lib/role-permissions.ts`：代码矩阵是单一事实来源（`ROLE_PERMISSIONS`、`ROLE_LABELS`、`PERMISSION_LABELS`）；D1 表只存“有权限”的行，无行 = 无权限；服务端判定（`lib/auth.ts`）读库，表不存在或无行时回退代码矩阵，迁移前后行为一致。
- API `app/api/admin/role-permissions/route.ts`：`GET` 任意登录管理员可读（返回矩阵 + `source: "db" | "code"`）；`PUT` 仅 super_admin（`guardSuperAdmin()`），写蕴含读、super_admin 强制全权限防锁死、写一条审计。
- 迁移 `database/migration-068-role-permissions-20261201.sql` + 同名 `ROLLBACK` 文件：`CREATE TABLE IF NOT EXISTS` + `INSERT OR IGNORE` 种子，幂等重跑 0 变更；审计复用 `audit_logs`（action 为自由文本，无需改表）。

**模式二：最新动态后台（迁移 066）——左列 CRUD 与导入的直接模板**

- 后台页 `app/admin/evaluation/page.tsx` 挂 `UpdatesPanel`（`app/admin/evaluation/_components/UpdatesPanel.tsx`）：列表（状态/模块/品牌/渠道/类型筛选 + 服务端分页）+ 行内新建/编辑表单 + 发布/下架/置顶/删除按钮 + 批量导入面板（dry-run 先行，见 §1.4）。
- API（`app/api/admin/evaluation/updates/`）：`GET` 列表（`?status=&module=&brand=&channel=&kind=&page=&limit=`）、`POST` 新建（默认 draft）、`[id]/route.ts`（PATCH/DELETE）、`[id]/publish`、`[id]/unpublish`、`[id]/pin`。**约定：迁移未应用时 GET 返回空页、POST 返回 503 `MIGRATION`；写接口一律 `requireAdmin` + `writeAudit`；统一信封 `{ok:true,data}` / `{ok:false,error:{code,message}}`**（`app/api/admin/_lib.ts` 的 `guard / ok / fail / pageParams / pageResult / parseBody / asStr / audit`）。
- 立即生效：`app/api/admin/_lib.ts` 已有 `revalidatePlatformDetail(slug)`（失效 10 语言详情页 `revalidatePath`）与 `revalidateEvaluationHub()`；新 lane 写操作后调用 `revalidatePlatformDetail`，不要自己发明失效逻辑。注意：`app/api/admin/_lib.ts:39` 现有一个 tsc 错误（缓存 lane 的 `revalidateTag`，属 page-cache lane 待修），新 lane 不要碰那一行。

### 1.4 “最新动态”系统现状（右列要复用的全部家底）

**数据表（迁移 066，`database/migration-066-evaluation-updates-20261201.sql`，已部署在生产）**

`evaluation_accounts`（官方账号登记册）：

| 列 | 含义 |
|---|---|
| `id` INTEGER PK AUTOINCREMENT | |
| `platform_slug` TEXT NOT NULL | 43 家之一的 slug |
| `module` TEXT NOT NULL | betting \| cex \| dex |
| `channel` TEXT NOT NULL CHECK | x \| telegram \| youtube \| blog \| discord \| medium \| reddit \| other（8 渠道枚举，v1 定死，新增要发迁移） |
| `handle` TEXT NOT NULL | 账号标识，如 `@Stake`、`t.me/stake` |
| `url` TEXT NOT NULL | 账号主页 URL |
| `display_name` TEXT | 为空时用 handle |
| `is_official` INTEGER DEFAULT 1 | 1 = 已核实为官方账号 |
| `auto_publish` INTEGER DEFAULT 1 | 该账号来稿是否导入即发布（仅 verified 且 is_official=1 时生效） |
| `status` TEXT DEFAULT 'active' CHECK | active \| paused |
| `created_at / updated_at` | |
| UNIQUE `(platform_slug, channel, handle)`；索引 `(platform_slug, module)` | |

`evaluation_updates`（动态流）：

| 列 | 含义 |
|---|---|
| `id` INTEGER PK AUTOINCREMENT | |
| `platform_slug` TEXT NOT NULL；`module` TEXT NOT NULL | betting \| cex \| dex |
| `account_id` INTEGER NULL | 关联 evaluation_accounts.id；热帖无账号时为 NULL |
| `channel` TEXT NOT NULL CHECK | 同上 8 渠道 |
| `kind` TEXT DEFAULT 'official' CHECK | official \| hot |
| `title` TEXT NOT NULL | 供料原文标题或人工编辑标题 |
| `summary` TEXT NULL | 摘要/摘录（可空） |
| `url` TEXT NOT NULL | **原帖/原文链接（必填；前台出站链接）** |
| `media_url` TEXT NULL | 封面/缩略图（可选） |
| `published_at` TEXT NOT NULL | 原文发布时间（ISO 8601） |
| `collected_at` TEXT DEFAULT now | 采集入库时间 |
| `status` TEXT DEFAULT 'draft' CHECK | draft \| published \| archived |
| `sort_order` INTEGER DEFAULT 0 | 手动排序（同时间内越大越靠前） |
| `is_pinned` INTEGER DEFAULT 0 | 1 = 置顶 |
| `source_batch` TEXT NULL | 导入批次号（如 `20261201-14`），供追溯 |
| `verified` INTEGER DEFAULT 0 | 供料是否已核实（0 = 未核实，永不自动发布） |
| `created_by` TEXT NULL | 手工录入的操作人邮箱（导入时为 NULL） |
| `created_at / updated_at` | |
| UNIQUE `(platform_slug, url)`——**去重键，同一品牌同一原文 URL 只存一条，重导入幂等**；索引 `(status, published_at DESC, id DESC)` 与 `(platform_slug, module, status, published_at DESC, id DESC)` | |

**采集链路（实测纠正：不存在 Workers 定时任务）**

1. 登记册：`~/workspace/data-files/six-dim-impl-20261201/accounts.json`，**419 个官方账号**（验算：349 v1 + 71 补充批 − 1 upsert 覆盖 = 419；生成脚本 `tools/gen-accounts-checklist.py` 有 `assert len(final) == 419`）。覆盖 43 家品牌：CEX 15 + DEX 13 + Casino 15（`lib/evaluation-updates-import.ts` 的 `SLUG_TO_MODULE`）。
2. 采集：agent 定时任务 `latest-updates-daily-collection`，**每日 09:41:21 Asia/Shanghai 跑一次**，首跑 2026-12-02 09:41（复核 10:30）。每跑收集过去约 24 小时各官方账号新动态 +  notable 热帖，用 `x_post_fetch` skill（先找官方账号最新帖子 URL，再逐条读全文，不批量），按 `UPDATES_PLAN.md §3.2` 格式写批次文件 `~/workspace/data-files/web-info-collection-20261201/updates/updates-YYYYMMDD-HH.json`，按 URL 与已有批次去重。**v1 只有人工采集 + 手动导入；v2 cron 自动导入是另立项目**（UPDATES_PLAN §11 决议）。
3. 导入：后台 `ImportPanel` → `POST /api/admin/evaluation/updates/import`（`app/api/admin/evaluation/updates/import/route.ts`）：先逐项校验、整批拒绝不写半批 → `dryRun` 只返回统计 → 提交时按账号逐条定状态（**自动发布规则：`kind=official` 且 `verified=true` 且账号已登记且 `is_official=1` 且 `auto_publish=1` → published；其余 → draft**）→ `ON CONFLICT(platform_slug, url) DO NOTHING` 去重（每批 ≤50 条分批写）→ 写一条 `update_import` 审计 + 通用 `audit()` → 调 `revalidateEvaluationHub()` + `revalidatePlatformDetail(slug)`。校验器 `lib/evaluation-updates-import.ts`：`validateUpdatesBatch`（批次内 `(platform_slug, url)` 重复只留首条）、`validateAccountsDoc`（含三条硬拒绝：Coinbase 无 Telegram/Discord、MetaMask 无 Telegram 客服、Binance `discord.gg/binance` 为重定向服务器勿用；Bitget `@bitgetglobal` 待核则警告 + `isOfficial` 降为 false）。
4. 方案原文：`~/workspace/data-files/six-dim-impl-20261201/UPDATES_PLAN.md`（421 行，§0–§11 + 供料方 checklist）。**注意：该文件不在仓库 `docs/` 下**，实现 lane 读它要去 data-files 目录。

**前台读取链路（右列直接复用，不另起）**

- 数据层 `lib/evaluation-updates.ts`：`listPublishedUpdates(db, { module?, brand?, channel?, kind?, limit?, cursor? })`，只返回已发布；排序：首屏先取置顶（`is_pinned=1`，最多 `MAX_PINNED = 3` 条，不计入 limit），再取时间流（`published_at DESC, sort_order DESC, id DESC`）；游标格式 `published_at|sort_order|id`（三段，兼容两段旧格式）；迁移未应用（缺表）时返回空页，**绝不 500**（`isUpdatesUnavailableError`）。
- 公开 API `app/api/evaluation/updates/route.ts`：`GET ?module=&brand=&channel=&kind=&limit=&cursor=`，`limit` 默认 10、上限 50；返回 `{ok:true, data:{items, nextCursor, total:null}}`（总数未知，绝不编造）；无 DB/缺表返回空列表。
- 详情页现状：`page.tsx` 在 `evalModule && db && evalDetail` 时取 `listPublishedUpdates({brand: slug, module, limit: 5})`，有结果才把 `<BrandUpdatesFeed items viewAllHref=…>` 作为 `updatesFeed` prop 传进 `EvaluationArticle`（插槽在视频与分享之后、方法与免责之前；未传入时不渲染任何占位）。**注意：这就是今天详情页里唯一的“动态”入口，且只对 43 家评测品牌生效。**
- 组件 `components/evaluation/BrandUpdatesFeed.tsx`（默认展示最近 5 条 + “查看全部”跳 hub `/{locale}/evaluation?module=…&tab=updates&brand=<slug>`）与 `UpdateCard.tsx`（标题链原文新标签页、不走 Affiliate、不标 sponsored；渠道徽章 + 账号名 + 相对时间；可选配图）。文案与相对时间在 `components/evaluation/updates-labels.ts`：`buildUpdatesLabels(t)`（`updates.*` 词典键，缺 key 英文兜底）与 `formatUpdateTime()`（<60 秒“刚刚”；<60 分钟“x 分钟前”；<24 小时“x 小时前”；<7 天“x 天前”；超 7 天绝对日期，用户本地时区；未来时间按“刚刚”处理）。

**现状缺口（新 lane 必须正视的三点）**

1. **没有 30–60 分钟采集**：现有采集是每日 09:41 一次人工跑批。用户要求的“30–60 分钟一次”与现有链路差一个量级，见 D3 与 §7。
2. **没有实时推送**：现有链路是“导入 → `revalidatePath` → 下一请求可见”，无 SSE、无 WebSocket、无 DO 广播。仓库唯一的 SSE 先例是 `POST /api/blockchain/probe/route.ts`（多链并行探测流，`data: {...}\n\n` 格式，`runtime = "nodejs"`，每 IP 每分钟 30 次）；仓库**没有任何自定义 Durable Object 类**，唯一的 DO 是 OpenNext 的 `DOQueueHandler`（页面缓存队列，`wrangler.toml` 的 `[[durable_objects.bindings]]` + `[[migrations]] tag = "v1"`）。
3. **没有采集状态表**：“更新于 xx:xx”今天无处可读——只能从 `evaluation_updates.collected_at` 的 MAX 值推导上次成功入库时间，失败本身无记录（采集失败发生在 agent 侧，不在 D1 里）。见 §4.4。

---

## 2. 新表设计（迁移 071）

### 2.1 文件与约定

- 新文件：`database/migration-071-platform-major-events-20261201.sql` + 同名 `ROLLBACK` 文件（只删本迁移新建的表，`DROP TABLE IF EXISTS …`）。
- 沿用 063/066/068/070 约定：**只建新表，不动现有表；不设跨表外键**（`platform_slug` 只存文本，应用层关联；平台下架时事件行保留，公开读按 `platforms.deleted_at IS NULL` 再过滤一次，或由公开读函数 join platforms 表判断——见 §3.1）；全部 `IF NOT EXISTS` / `INSERT OR IGNORE`，幂等重跑 0 变更；审计复用 `audit_logs`（action 自由文本，无需改表）。
- 部署顺序（主会话执行）：**067 → 068 → 069 → 070 → 071**。

### 2.2 `platform_major_events`（左列“重大事件”）

```sql
CREATE TABLE IF NOT EXISTS platform_major_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_slug TEXT NOT NULL,              -- 任意平台 slug（不限 43 家评测品牌；须在 platforms 表存在，应用层校验）
  title TEXT NOT NULL,                      -- 标题（必填，人工编辑；上限 200 字符，API 层校验）
  summary TEXT,                             -- 一句话摘要（可空；为空时卡片只显示标题）
  event_type TEXT NOT NULL DEFAULT 'other' CHECK (event_type IN (
    'listing','delisting','partnership','product_launch','security_incident',
    'regulatory','funding','rebrand','maintenance','other')),
  source_name TEXT NOT NULL,                -- 来源名称（如 "Binance 官方公告"；必填，展示用）
  source_url TEXT NOT NULL CHECK (           -- 来源链接（必填；无来源链接不发布，见 §2.4）
    source_url LIKE 'http://%' OR source_url LIKE 'https://%'),
  published_at TEXT NOT NULL,               -- 事件发布时间（ISO 8601；人工填写的事件发生时间，不是入库时间）
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  sort_order INTEGER NOT NULL DEFAULT 0,     -- 手动排序（同时间越大越靠前；与 evaluation_updates 同约定）
  is_pinned INTEGER NOT NULL DEFAULT 0,      -- 1 = 置顶（首屏最多 3 条，复用 MAX_PINNED 语义；是否启用由 Lane B 定，表先留列）
  created_by TEXT,                           -- 录入人邮箱
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT NOT NULL DEFAULT '',
  UNIQUE (platform_slug, source_url)         -- 去重键：同一平台同一来源链接只存一条（与 evaluation_updates 同约定）
);
CREATE INDEX IF NOT EXISTS idx_platform_major_events_feed
  ON platform_major_events (platform_slug, status, published_at DESC, id DESC);
```

字段说明：

- **不设 `module` 列**：重大事件不属于六维评测体系，任意平台可用；如后续要与评测挂钩，公开读时用 `SLUG_TO_MODULE`（`lib/evaluation-updates-import.ts`）在应用层推导，不在表里冗余。
- **不设 `channel` 列**：来源渠道由 `source_name` 自由文本表达（如 “X 官方账号”“官方博客”）；如后续要按渠道筛选，再发迁移加列，不要现在猜。
- **不设 `media_url`**：v1 只存标题摘要（用户要求“只存标题摘要”针对右列采集；左列同样不存图，保持两列卡片结构一致、减少编辑负担）。如后续要配图，再发迁移。
- **`published_at` vs `created_at`**：卡片显示 `published_at`（事件发生时间）；排序同样按 `published_at DESC, sort_order DESC, id DESC`（与 `listPublishedUpdates` 完全一致，前端可共用一套相对时间逻辑）。
- **种子数据：不写**。重大事件是人工编辑内容，无可信的批量种子；迁移只建表。首批事件由后台人工录入。
- **事件类型枚举（D4 待定）**：上表 10 项为建议清单——`listing`（上线/新品）、`delisting`（下架/关停）、`partnership`（合作）、`product_launch`（产品发布）、`security_incident`（安全事件/被盗）、`regulatory`（监管/牌照/处罚）、`funding`（融资/并购）、`rebrand`（品牌变更）、`maintenance`（重大维护/停机）、`other`（其他）。类型只作展示标签（彩色徽章），不参与任何业务判断；枚举进 CHECK 后新增类型必须再发迁移，所以 D4 必须一次定准。

### 2.3 采集状态表 `evaluation_collection_runs`（右列“更新于 xx:xx”与失败态的数据来源）

现状缺口（§1.4 之 3）的补位：每次导入（成功或失败）写一行，公开读只暴露最近一条成功/失败的时间戳。

```sql
CREATE TABLE IF NOT EXISTS evaluation_collection_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform_slug TEXT NOT NULL,              -- '' 空串 = 全站批次（v1 导入是按批次多品牌的，行按品牌写；全站汇总行 slug 为 ''）
  batch TEXT NOT NULL,                      -- 批次号（如 20261201-14；失败时为尝试的批次号或 'manual'）
  status TEXT NOT NULL CHECK (status IN ('success','failed')),
  items_published INTEGER NOT NULL DEFAULT 0,
  items_draft INTEGER NOT NULL DEFAULT 0,
  items_skipped INTEGER NOT NULL DEFAULT 0,
  error TEXT,                               -- 失败原因（人工可读短句；成功时 NULL）
  ran_at TEXT NOT NULL DEFAULT (datetime('now')),
  run_by TEXT NOT NULL DEFAULT ''           -- 'import-api' / 操作人邮箱 / 'agent-cron'
);
CREATE INDEX IF NOT EXISTS idx_eval_collection_runs_brand
  ON evaluation_collection_runs (platform_slug, ran_at DESC, id DESC);
```

- 写入口：`POST /api/admin/evaluation/updates/import` 提交成功后写 `success` 行；校验失败 / 写入异常时写 `failed` 行（失败写行本身失败也不阻塞主流程，try/catch 吞掉）。
- 公开读不直接暴露本表：公开接口在返回右列数据时附带 `lastCollectedAt`（最近 success 行的 `ran_at`）与 `lastRunStatus`（最近一行的 status），见 §3.2。
- **退化方案**（如 Lane C 决定不建本表）：`lastCollectedAt` 改取该品牌已发布动态的 `MAX(collected_at)`。能显示“更新于”，但**无法区分“采集失败”和“无新内容”**，失败态只能显示旧时间。建议建表，成本只是一张小表 + 导入路由多一次写。

### 2.4 “无来源链接不发布”——校验落在哪一层

四层，缺一不可；**权威层是 API 校验（400）+ 发布守卫**，DB CHECK 是兜底：

| 层 | 位置 | 规则 |
|---|---|---|
| 1. API 输入校验 | `POST /api/admin/platform-events` 与 `PATCH /api/admin/platform-events/[id]`（新建/编辑） | `source_url` 必填、去空白后非空、须为 http(s) URL（复用 `lib/evaluation-updates-import.ts` 已有的 `isHttpUrlString()`）；`source_name` 必填非空；任一不满足 → 400 `VALIDATION`，整条拒绝，不写半条 |
| 2. 发布守卫 | `POST /api/admin/platform-events/[id]/publish` | 发布前重读该行：`source_url` 为空/非法、`title` 为空、`platform_slug` 不在 platforms 表 → 400 拒绝发布，行保持 draft；并在返回体写明原因 |
| 3. DB CHECK | 迁移 071（§2.2） | `source_url LIKE 'http://%' OR source_url LIKE 'https://%'` + `NOT NULL`；绕过 API 的直接写库也被挡住 |
| 4. 公开读兜底 | `listPublishedMajorEvents()`（§3.1） | WHERE 条件除 `status='published'` 外再加 `source_url IS NOT NULL AND source_url <> ''`；即使脏数据进了库，前台也绝不渲染无来源事件 |

补充：编辑已发布事件时把 `source_url` 清空 → PATCH 校验直接 400（不允许把已发布行改成无来源）；如下架改 draft 则无此限制。`source_name` 同理必填，但只校验非空，不校验与 `source_url` 域名是否匹配（匹配是人工审核责任，不做机器判定）。

---

## 3. API 契约

通用约定（全部沿用 `app/api/admin/_lib.ts` 与现有路由，不自创）：

- 信封：成功 `{ok:true, data}`；失败 `{ok:false, error:{code, message}}`，message 中文。
- 后台写接口：`guard()`（登录管理员）+ `audit()` 写审计；列表服务端分页（`pageParams / pageResult`）。
- 迁移未应用：后台 **读** 返回空页（与 updates 路由同约定），**写** 返回 503 `MIGRATION`（“迁移 071 未应用，请先执行迁移”）；公开读返回空列表，绝不 500。
- 写操作成功后调 `revalidatePlatformDetail(slug)`（`app/api/admin/_lib.ts` 已有），左列改动下一请求即见；右列导入成功后除现有 `revalidateEvaluationHub()` 外，同样对批次内每个品牌调 `revalidatePlatformDetail`（导入路由今天已做，Lane C 只需确认保留）。
- 所有后台写接口成功后，若 SSE 正在运行，须通知推送层有新内容（见 §3.4 的 `POST /api/evaluation/updates/stream/notify` 内网端点或 DO `publish()` 调用，二选一，Lane C 定）。

### 3.1 左列公开读（服务端直读为主，API 为客户端“查看更多”与实时层复用）

**首选：详情页 Server Component 直接调数据层，不走 HTTP。**

```ts
// lib/platform-events.ts（新文件，Lane A 建；与 lib/evaluation-updates.ts 同模式）
listPublishedMajorEvents(db, { brand: string; limit?: number; cursor?: string | null })
  : Promise<{ items: MajorEventItem[]; nextCursor: string | null }>
```

- 排序与游标与 `listPublishedUpdates` 完全一致：置顶（`is_pinned=1`，首屏最多 3 条，不计入 limit）→ `published_at DESC, sort_order DESC, id DESC`；游标 `published_at|sort_order|id`。
- 过滤：`status='published'` + `source_url` 非空（§2.4 第 4 层）+ 平台未下架（`platforms.deleted_at IS NULL`，join 或二次查询，Lane A 定）。
- 缺表时返回空页（复用 `isUpdatesUnavailableError` 模式，改判 `no such table: platform_major_events`）。

**公开 HTTP 接口（客户端“查看更多”分页用；首屏 5 条由 SSR 直出，不调它）：**

```
GET /api/platform-events?brand=<slug>&limit=<默认5，上限50>&cursor=<不透明游标>
→ 200 { ok:true, data:{ items: MajorEventItem[], nextCursor: string|null, total: null } }
```

```ts
interface MajorEventItem {
  id: number;
  platformSlug: string;
  title: string;
  summary: string | null;
  eventType: string;        // listing | delisting | … | other
  sourceName: string;
  sourceUrl: string;        // 前台“查看原文”出站链接（新标签页，不走 Affiliate、不标 sponsored，与 UpdateCard 同规则）
  publishedAt: string;      // ISO
  isPinned: boolean;
}
```

### 3.2 右列公开读（复用 evaluation_updates，不新建）

```
GET /api/evaluation/updates?brand=<slug>&module=<betting|cex|dex>&limit=5
```

- 就是现有接口（`app/api/evaluation/updates/route.ts`），**一字不改**。详情页右列 SSR 直读继续用 `listPublishedUpdates({brand, module, limit: 5})`；客户端分页/轮询调本接口。
- 唯一扩展：响应 `data` 增加两个字段（Lane C 做，后端改动极小）：
  - `lastCollectedAt: string | null`——该品牌最近一次成功采集入库时间（取 `evaluation_collection_runs` 最近 success 行的 `ran_at`；表未建时回退 `MAX(collected_at)`；都没有为 null）。
  - `lastRunStatus: "success" | "failed" | null`——最近一次采集运行状态（失败时前端显示“更新于 xx:xx”并保留旧内容，见 §5.4）。
- 注意：右列只对 43 家评测品牌有数据（`evalModule` 非 null 且 `evalDetail` 已发布）。其余平台 `module` 无法推导 → 右列空 → 整列隐藏（D2）。

### 3.3 左列后台管理接口（新，沿用 updates 后台路由结构）

| 方法与路径 | 权限 | 请求体 / 查询 | 成功响应 | 失败 |
|---|---|---|---|---|
| `GET /api/admin/platform-events?brand=&status=&eventType=&page=&limit=` | 任意登录管理员 | 筛选 + 服务端分页 | `{ok:true, data: pageResult(rows, total, page, limit)}`，行含全部字段 + `createdBy/updatedBy` | 缺表 → 空页 |
| `POST /api/admin/platform-events` | 写权限（D5：v1 复用 `platforms` 模块写权限） | `{platformSlug, title, summary?, eventType, sourceName, sourceUrl, publishedAt, sortOrder?, isPinned?}` | `{ok:true, data:{id}}`，新建默认 `draft`；审计 action `platform_event.create` | 校验失败 400；`platformSlug` 不在 platforms 表 400；缺表 503 |
| `PATCH /api/admin/platform-events/[id]` | 写权限 | 同 POST（部分字段） | `{ok:true, data:{id}}`；审计 `platform_event.update`（old/new 写 `title` 与 `status` 变化） | 同上；已发布行清空 `source_url` → 400 |
| `DELETE /api/admin/platform-events/[id]` | 写权限 | — | `{ok:true, data:{id}}`；审计 `platform_event.delete` | 缺表 503；不存在 404 |
| `POST /api/admin/platform-events/[id]/publish` | 写权限 | `{}` | `{ok:true, data:{id, status:"published"}}`；调 `revalidatePlatformDetail` + 推送通知（§3.4，v1 为服务端轮询发现、可不通知） | §2.4 发布守卫不满足 → 400 并写明原因 |
| `POST /api/admin/platform-events/[id]/unpublish` | 写权限 | `{}` | 同上，status → `draft`（下架回草稿，不用 archived；archived 只作历史归档） | — |
| `POST /api/admin/platform-events/[id]/pin` | 写权限 | `{pinned: boolean}` | 置顶切换；置顶数超 3 时 400（与 updates 的 pin 路由同规则，MAX_PINNED=3） | — |

校验复用：`isHttpUrlString / parsePublishedAt / isSlug` 全部复用 `lib/evaluation-updates-import.ts` 已有导出，不要重写。`platformSlug` 校验：须在 `platforms` 表存在（`SELECT 1 FROM platforms WHERE slug=? AND deleted_at IS NULL`），不存在 400——重大事件不限 43 家，但必须对应站上真实平台。

### 3.4 SSE 实时推送端点设计（Workers 上能落地的方案）

目标行为：右列新内容（导入发布或左列发布后 10 秒内）在已打开的详情页上出现，无需刷新；推送失败前端自动降级 30 秒轮询（§5.4）。

**v1（推荐，直接落地）：SSE 短连接 + 服务端 D1 轮询**

```
GET /api/evaluation/updates/stream?brand=<slug>&module=<...>&since=<最后一条 published_at|id 或游标>
  → 200 text/event-stream（force-dynamic，runtime = "nodejs"，沿用 probe 路由的 SSE 写法）
  事件：
    event: update     data: {"items":[UpdateItem…], "lastCollectedAt":"…"}   // 有新已发布动态
    event: heartbeat  data: {"ts":"…"}                                        // 每 25 秒一次，防中间代理掐连接
    event: done       data: {"reason":"timeout"}                              // 服务端 55 秒主动断开，客户端立即重连
```

- 服务端实现：连接建立后每 5 秒查一次 D1（`SELECT MAX(id), MAX(published_at) FROM evaluation_updates WHERE platform_slug=? AND status='published'`；有新 id → 取新行推送）。单连接最长 55 秒，超时发 `done` 后关闭；客户端重连时带 `since`，服务端先回放 `since` 之后的新行再进入轮询，**重连不丢不重**。
- 为什么不用长连接：Workers 免费计划下长 SSE 连接占用 Worker 调用时长且易被边缘代理掐断；55 秒短连接 + 客户端指数退避重连（1s → 2s → 5s → 30s 上限）是仓库已有模式（probe 路由的流式思想）且可观测。
- 限流：沿用 probe 路由的每 IP 每分钟 30 次上限思路，但 SSE 是长连接，限流改为**每 IP 同时最多 3 条 stream 连接** + 全局连接数软上限（超限返回 429 JSON，客户端直接进轮询模式）。具体数字 Lane C 实测后定。
- **“10 秒内显示”的诚实口径**：10 秒 = “内容进入 D1 已发布态之后 10 秒内出现在已打开的页面上”。采集本身（agent 每日/每 30–60 分钟跑批 + 人工导入）不在这 10 秒内；文档与前端文案不得把“采集后 10 秒”写成“官方发帖后 10 秒”。D3 定频次后，端到端延迟 = 采集间隔 + 导入耗时 + ≤10 秒推送。

**v2（可选，DO 广播；v1 上线后视连接量决定是否做）：**

- 新建 `Durable Object` 类 `UpdatesFanout`（`wrangler.toml` 加 `[[durable_objects.bindings]] name = "UPDATES_FANOUT"` + `[[migrations]]` 新 tag `v2`，`new_sqlite_classes = ["UpdatesFanout", "DOQueueHandler"]`——注意：v1 的 `DOQueueHandler` 已在 tag v1 注册，v2 须把两个类都列上，否则会注销旧类）。
- 写路径（导入/发布成功后）调 `UPDATES_FANOUT.get(idFromName("updates"))` 的 `publish(brand, items)`；DO 内维护 `brand → Set<WebSocket>`，向订阅该品牌的连接广播；前端 `stream` 端点升级为 WebSocket（`WebSocketPair`，`Response 101`）。
- 收益：写路径主动推，服务端零轮询；成本：新 DO 类 + wrangler 变更 + 部署协调（DO 类注册在部署时生效，须与主会话确认部署窗口）。**v1 不做 DO，不要为实时性提前引入部署风险。**

**推送失败降级（前端，见 §5.4）：**`EventSource` 出错或 3 次重连失败 → 状态变“已暂停” → 启动 30 秒 `setInterval` 调 `GET /api/evaluation/updates?brand=…&limit=5` 全量对比（按 id 去重后置顶新条）；SSE 恢复后停轮询。降级是前端本地状态，不写库。

---

## 4. 前端方案

### 4.1 区块位置与整体结构

- 位置（D1 建议为替换）：删掉现有的“平台事实” `<section data-testid="platform-facts">` 整段，在**同一位置**（评测文章区之后、合规区之前）放新区块 `<section data-testid="platform-updates" className="mt-12">`。
- 标题：`platform.updatesTitle`（新词典键，见 §4.5），中文建议“平台动向”，英文 "Platform updates"。
- 布局：
  - 桌面（`lg` 及以上）：两列并排，各 `lg:col-span-1`（外层 `grid grid-cols-1 gap-6 lg:grid-cols-2`）；左列在左、右列在右。
  - 手机（`<lg`）：上下标签页（Tabs）：两个标签“重大事件 / 最新动向”，默认显示有内容的那一列（都有内容默认左列）；只一列有内容时不渲染 Tabs，直接显示该列；两列都空时整块隐藏（见 §4.2）。
- SSR + 客户端增强：首屏两列各 5 条由 Server Component 直出（与现有 `brandUpdates` 取数方式一致，并行进页面顶部 `Promise.all`）；实时行为（§4.4）由包在右列外层的 Client Component（`PlatformUpdatesLive`，新文件）接管，左列保持纯服务端渲染（人工编辑内容不需要实时推送）。
- **不要动 `EvaluationArticle.tsx`**：现有 `updatesFeed` 插槽（评测文章区内部）与新区块是两回事。Lane A 的做法：`page.tsx` 里不再把 `brandUpdates` 传给 `EvaluationArticle` 的 `updatesFeed`（该插槽留空，不渲染占位），改为新区块自己取数渲染。`BrandUpdatesFeed` 组件可复用为右列的静态列表部分（它已实现“5 条 + 查看全部”），实时层在其外层包一层；如复用成本高于重写，允许新写 `PlatformUpdatesFeed`，但卡片样式必须与 `UpdateCard` 一致（不要另起一套视觉）。

### 4.2 空态规则（与平台事实区、FAQ 区同一约定）

| 情况 | 渲染 |
|---|---|
| 左列有已发布事件、右列有已发布动态 | 两列都渲染（桌面并排 / 手机 Tabs） |
| 只有左列有内容 | 只渲染左列（单列全宽，不留右列空位，不渲染 Tabs） |
| 只有右列有内容 | 只渲染右列（单列全宽；实时 UI 保留） |
| 两列都空 | **整块隐藏**（不渲染 section、不留标题、不留占位文案） |
| 某列有内容但不足 5 条 | 有几条渲染几条，不补空卡片 |
| 某列内容全是草稿/已归档 | 按空处理（公开读只返回 published） |

### 4.3 每条卡片的字段（两列共用同一卡片结构）

| 字段 | 左列来源 | 右列来源 | 渲染 |
|---|---|---|---|
| 标题 | `title` | `title` | 链原文/来源链接，新标签页打开；`line-clamp-2` |
| 一句话摘要 | `summary`（可空） | `summary`（可空） | 有才渲染，`line-clamp-2`；为空不留空行 |
| 发布时间 | `published_at` | `published_at` | 相对时间（复用 `formatUpdateTime`，见 §4.5） |
| 来源名称 | `source_name` | 账号 `accountHandle`（无账号时显示渠道名） | 小字灰色，与渠道/类型徽章同行 |
| 查看原文链接 | `source_url` | `url` | 右下角“查看原文 ↗”（`updates.viewOriginal`），新标签页；**不走 Affiliate、不标 sponsored**（动态不是广告，与 UpdateCard 同规则） |
| 类型标签 | `event_type`（10 枚举，见 §2.2） | `kind`（official = 官方，hot = 热帖）+ `channel` 徽章（X / Telegram / …） | 彩色小徽章；左列用事件类型色（建议：安全事件红色、监管橙色、其余紫色系，**只用站内紫色 token / .card 体系，不写死品牌色**，与 UpdateCard 注释约定一致）；右列沿用现有 `channelBadgeClass / hotBadgeClass` |
| “刚刚”标签 | —（人工编辑不标） | 新推送到达的条目 | 见 §4.4 |

卡片容器复用 `UpdateCard` 的 `.card` 样式（`article.card p-4 sm:p-5`）；左列新建 `MajorEventCard.tsx` 时直接抄 `UpdateCard.tsx` 的结构，只换徽章与字段映射，不要重写样式。

### 4.4 右列实时 UI（精确行为定义）

- **新内容置顶**：SSE/轮询收到新条目 → 按 `published_at DESC` 插到列表顶部（已置顶的 `is_pinned` 条目仍在最前，新条目排在置顶之后、时间流之首，与服务端排序一致）。
- **“刚刚”标签**：本次会话内经推送到达的条目，卡片左上角加“刚刚”徽章（`updates.justNow`，复用 `timeJustNow` 文案）；**“刚刚”只表示“刚推送到你眼前”，不表示发布时间**。徽章保留 5 分钟或直到下一次整页刷新（取先到者），过期后自动消失（客户端定时器清除，不重新取数）。
- **浅蓝边框**：带“刚刚”徽章的卡片加浅蓝边框（`border-sky-300/70`，与站内浅蓝强调色一致；不要用紫色，避免与置顶/热帖徽章混淆）；徽章消失时边框同步恢复为默认 `.card` 边框。
- **相对时间自动更新**：列表内所有条目的相对时间每 60 秒重算一次（客户端 `setInterval` + `formatUpdateTime(item.publishedAt, locale, labels)`，复用现有函数）；不要每秒重算，不要为每条卡片各开一个定时器。
- **右上角状态指示**：右列标题行右侧显示连接状态——SSE 正常：`● 实时更新中`（绿点 + `updates.live`）；SSE 断开/降级轮询中：`● 已暂停`（灰/ amber 点 + `updates.paused`）。文案用词典键，不得硬编码中文。
- **最多 5 条，旧的移出**：右列列表恒为 5 条；新条目进入时末尾最旧的一条移出列表（不是删除数据，只是本页不展示）；“查看更多”跳 hub 全站流（`/{locale}/evaluation?module=…&tab=updates&brand=<slug>`，复用 `BrandUpdatesFeed` 的 `viewAllHref`）。
- **采集失败显示“更新于 xx:xx”**：右列底部常驻一行小字（`updates.lastCollected`，格式“更新于 {time}”，时间按页面语言绝对时间显示，如 `12-01 09:41`）：正常时 `lastCollectedAt` 为最近成功采集时间；最近一次采集失败时（`lastRunStatus === "failed"`）仍显示上次成功时间，并在其后追加失败提示（`updates.collectFailed`，如“最近一次采集失败，显示上次内容”），**失败时保留上次内容、不清空列表、不显示错误大横幅**。`lastCollectedAt` 为 null（从未采集）时整行不渲染。

### 4.5 词典与文案（10 语言）

- 新增词典组 `platform.updates.*`（标题、两列名、查看更多、实时更新中、已暂停、更新于、采集失败提示、事件类型 10 项名）与复用 `updates.*`（`viewOriginal / loadMore / timeJustNow / timeMinutesAgo / …` 已有 10 语言，见 `locales/*.json` 的 `updates` 组）。
- 翻译流程：先写 `en` + `zh-CN` 进 `locales/*.json`，其余 8 语言走现有翻译流程补（参考 docs/i18n-patch-*.json 的补译方式）；**缺 key 时 `t()` 英文兜底，永不显示中文**（与 page.tsx 既有约定一致）。
- 事件类型徽章文案：`platform.updatesEventType.<type>`，10 项各一 key；`other` 的文案为“其他 / Other”，不要显示枚举原值。

### 4.6 每列“查看更多”

- 左列：默认 5 条；超过 5 条显示“查看更多”按钮（`platform.updatesViewMore`），点击后客户端调 `GET /api/platform-events?brand=…&cursor=…` 追加 5 条（游标分页，复用 §3.1）；无更多时按钮消失。**左列不跳外部 hub**（重大事件没有 hub 页）。
- 右列：默认 5 条；“查看全部”跳 hub（见 §4.1），不在本页内展开——与现有 `BrandUpdatesFeed` 行为一致。
- 两列的“查看更多/全部”在各自列内底部居中，样式与现有 `BrandUpdatesFeed` 的按钮一致（圆角边框 `border-white/15`）。

---

## 5. 采集规则落地点

用户要求的采集规则，逐条落到现有链路的具体环节（**没有新采集器**，全部在现有 agent 采集 + 导入链路内加规则）：

| 规则 | 落地点 | 具体做法 |
|---|---|---|
| 只采官方渠道 | 采集登记册 `accounts.json`（`is_official=1` 且 `status=active` 的账号）+ 导入自动发布规则 | 采集任务只读登记册内账号；导入时 `publishable` 判定已要求账号已登记 + `is_official=1` + `auto_publish=1`（§1.4）；非官方来源（热帖 `kind=hot`、未核实账号）一律进 draft，人工审核后才发布。**不要改代码**，这是登记册与导入规则已有的行为，Lane D 只需在采集任务书里写明 |
| 30–60 分钟一次 | agent 定时任务 `latest-updates-daily-collection` 的调度 | **流程变更，非代码**：把每日 09:41 一次改为每 30–60 分钟一次（D3 决策）。注意成本：每次跑批是逐条读帖的人工方法（x_post_fetch），高频跑批的工作量与 X 限流风险须评估；建议先对 X/Telegram 高频品牌试点，再全量。实现前须 CTO 确认新调度，**不要由实现 lane 自行改 cron** |
| 只存标题摘要 | 导入校验 `validateUpdatesBatch` + 采集任务书 | 代码层：`title` 必填、`summary` 可空，`evaluation_updates` 表没有正文列，结构上就存不下全文；任务书层：采集输出只写标题 + 一句话摘要（≤200 字），禁止贴全文/长摘录 |
| 去重 | 三层（已存在，Lane D 只需确认） | ① 采集任务按 URL 与已有批次文件去重；② `validateUpdatesBatch` 批次内 `(platform_slug, url)` 重复只留首条；③ DB `UNIQUE(platform_slug, url)` + 导入 `ON CONFLICT DO NOTHING` |
| 过滤广告与纯转发 | 采集任务书（人工判断）+ 导入后人工审核 | **机器不过滤**：广告（推广帖、空投诱饵）与纯转发（无新增信息的转推）由采集员按 checklist 人工排除；`kind=hot` 的条目默认 draft，须人工点发布。不要在导入代码里加关键词黑名单——误杀官方公告的风险高于收益；如后续要加，先在任务书里积累 20 条以上误判案例再议 |
| 过滤失败不发布 | 导入 API + 发布守卫 | 校验失败 → 整批拒绝（`validateUpdatesBatch` 先校验后写入，不写半批）；单条 `verified=false` 或账号未核实 → 进 draft 不发布（§1.4 自动发布规则）；人工在后台点“发布”前须看到来源链接（UpdatesPanel 列表已显示来源，Lane B 的左列后台同样要在列表行显示来源链接） |
| 失败保留上次内容并显示“更新于 xx:xx” | §2.3 的 `evaluation_collection_runs` + §4.4 底部行 | 采集/导入失败只写 `failed` 行，**不删、不改** `evaluation_updates` 已发布行；前端读 `lastCollectedAt / lastRunStatus` 显示上次成功时间 + 失败提示 |

---

## 6. 实施分工建议

### 6.1 Lane 拆分（4 个 lane，顺序 A → B → C；D 并行但须先定 D3）

**Lane A — 数据层 + 左列公开读 + 详情页静态两列（先做，其他 lane 的地基）**

文件清单：

- 新建 `database/migration-071-platform-major-events-20261201.sql`（§2.2 + §2.3 两张表）与 `ROLLBACK` 文件
- 新建 `lib/platform-events.ts`（`listPublishedMajorEvents` + `MajorEventItem` + `isMajorEventsUnavailableError`，与 `lib/evaluation-updates.ts` 同模式）
- 新建 `components/evaluation/MajorEventCard.tsx`（抄 `UpdateCard.tsx` 结构）
- 新建 `components/evaluation/PlatformUpdatesSection.tsx`（两列静态版：桌面并排 / 手机 Tabs，含空态规则 §4.2；右列静态部分可直接复用 `BrandUpdatesFeed`）
- 改 `app/[locale]/platform/[slug]/page.tsx`：删平台事实 section，取左列（`listPublishedMajorEvents({brand, limit: 5})`）+ 右列（现有 `listPublishedUpdates` 调用保留，但不再传给 `EvaluationArticle` 的 `updatesFeed`），渲染新 section；`buildPlatformFacts / visiblePlatformFacts / getPlatformFactsMeta` 的调用删除（函数本身留在 `lib/detail-sections.ts` 不动，测试不断言渲染）
- 改 `locales/*.json`：新增 `platform.updates.*`（先 en + zh-CN，其余语言 Lane 内补或走翻译流程）
- 测试：`lib/platform-events.ts` 定向测试（缺表空态、游标分页、置顶规则、无来源行过滤）；详情页空态测试（两列都空整块隐藏、单列全宽）

接口约定（给 Lane B/C）：`MajorEventItem` 形状以 §3.1 为准，Lane A 定死后 B/C 不许改；`listPublishedMajorEvents` 的游标格式与 `listPublishedUpdates` 一致。

**Lane B — 左列后台管理（A 之后；只依赖 A 的表与类型）**

文件清单：

- 新建 `app/api/admin/platform-events/route.ts`（GET 列表 + POST 新建）与 `[id]/route.ts`（PATCH/DELETE）、`[id]/publish/route.ts`、`[id]/unpublish/route.ts`、`[id]/pin/route.ts`（§3.3；结构抄 `app/api/admin/evaluation/updates/` 对应路由）
- 新建 `app/admin/platform-events/page.tsx`（抄 `app/admin/roles/page.tsx` 的页面骨架 + `app/admin/evaluation/_components/UpdatesPanel.tsx` 的列表/表单/操作按钮；须含：品牌筛选、状态筛选、类型筛选、来源链接列、发布守卫错误提示）
- 后台导航加入口（找 `app/admin` 导航定义文件，把“重大事件”挂到平台管理分组下；如导航由角色矩阵控制，D5 决议后按决议挂）
- 测试：API 校验测试（无来源链接 400、非法 URL 400、未知 slug 400、发布守卫 400、置顶超 3 条 400）、后台页操作测试、审计记录测试

**Lane C — 右列实时推送 + 采集状态（A 之后；可与 B 并行）**

文件清单：

- 新建 `app/api/evaluation/updates/stream/route.ts`（SSE 短连接，§3.4 v1；`force-dynamic` + `runtime = "nodejs"`，抄 `app/api/blockchain/probe/route.ts` 的 SSE 写法与限流思路）
- 新建 `components/evaluation/PlatformUpdatesLive.tsx`（包右列的 Client Component：EventSource 连接、重连退避、30 秒轮询降级、5 分钟“刚刚”徽章、60 秒相对时间重算、右上角状态指示）
- 改 `app/api/evaluation/updates/route.ts`：响应加 `lastCollectedAt / lastRunStatus`（§3.2；读 `evaluation_collection_runs`，缺表回退 `MAX(collected_at)`）
- 改 `app/api/admin/evaluation/updates/import/route.ts`：提交成功/失败后写 `evaluation_collection_runs` 行（§2.3）；成功后通知推送层（v1：无需通知，SSE 服务端轮询 D1 即能发现；此条写进注释，防后人重复做）
- 改 `components/evaluation/PlatformUpdatesSection.tsx`（Lane A 的文件）：右列外层包 `PlatformUpdatesLive`
- 测试：SSE 端点测试（新行 5 秒内推送、55 秒 `done`、重连 `since` 回放不丢不重、超限 429 进轮询）；前端降级测试（EventSource 失败 → 30 秒轮询接管；恢复后停轮询）

**Lane D — 采集频次与规则（流程变更，0 代码；D3 拍板后执行）**

- 改 agent 定时任务 `latest-updates-daily-collection` 的调度（每日 09:41 → 每 30–60 分钟，高频品牌试点先行）与任务书（§5 的 checklist 写进任务书：只采官方渠道、只存标题摘要、人工过滤广告与纯转发、去重三层、失败不发布）
- 首跑复核：新频次跑 3 次后核对批次文件量、去重数、draft/发布比，向 CTO 汇报
- 注意：Lane D 不改仓库代码、不碰 D1、不部署；cron 的改动由主会话/ CTO 执行

### 6.2 验收标准（各 lane 通用）

- `tsc 0`、`ESLint 0`、定向测试全过、全量相关测试无回归（沿用各 lane 此前的门禁口径）
- 详情页实测（本地 + 部署后生产）：两列/单列/双空三种空态；手机 Tabs 切换；左列“查看更多”游标分页；右列 SSE 新条目 10 秒内置顶 + “刚刚”徽章 + 浅蓝边框 + 5 条上限；断网/SSE 失败 → “已暂停” + 30 秒轮询；采集失败 → 旧内容保留 + “更新于 xx:xx”
- 部署时按 067 → 068 → 069 → 070 → **071** 顺序应用迁移；071 应用前后台写接口报 503、公开读返回空态（与 066/068 同约定）

---

## 7. 风险与冲突

### 7.1 认领状态（2026-12-01 22:5x）

- `node scripts/claims.mjs check` 对本文涉及的 14 个现有文件返回 **all clear**：`app/[locale]/platform/[slug]/page.tsx`、`lib/detail-sections.ts`、`lib/evaluation-updates.ts`、`lib/evaluation-updates-import.ts`、`components/evaluation/BrandUpdatesFeed.tsx`、`UpdateCard.tsx`、`EvaluationArticle.tsx`、`updates-labels.ts`、`app/api/evaluation/updates/route.ts`、`app/api/admin/evaluation/updates/route.ts`、`app/admin/roles/page.tsx`、`lib/role-permissions.ts`、`app/api/admin/_lib.ts`。
- “删空字段”lane（改过详情页与 `lib/detail-sections.ts`）**已释放认领，详情页目前空闲**。
- 实现 lane 开工前必须重新 `check` 并 `claim` 自己的文件清单（§6.1），不要凭本文的“all clear”直接开工——并行 lane 可能在此期间认领同一文件。

### 7.2 与并行 lane 的文件重叠点

| 并行 lane | 迁移 | 可能重叠的文件 | 处理 |
|---|---|---|---|
| 链数据源 | 067 | `lib/chains/config.ts`、管理端 chains API/页 | 无重叠。本 lane 不碰 chains 相关文件 |
| 角色矩阵 | 068 | `lib/role-permissions.ts`、`lib/auth.ts`、`app/admin/roles/page.tsx`、`app/api/admin/role-permissions/route.ts` | **只读复用，不改**。本 lane 的后台页只调用 `guard()` / `guardSuperAdmin()`，不改矩阵本身；D5 如需新增模块，须与角色矩阵 lane 协调改种子（种子改动与 068 的 ROLLBACK 配套），不要各改各的 |
| 页面缓存 | 069 | `open-next.config.ts`、`wrangler.toml`、`.open-next/*`、`app/api/admin/_lib.ts`（`revalidateTag`） | 无直接重叠，但两点注意：① 详情页 `revalidate=60` + R2 增量缓存下，SSR 壳可能返回 60 秒内旧内容——实时内容走客户端 SSE/轮询，不受影响，**不要为实时去改缓存配置**；② `app/api/admin/_lib.ts:39` 现有一个 tsc 错误（缓存 lane 的），本 lane 不碰那一行；③ SSE 路由必须 `force-dynamic`，不得被增量缓存缓存 |
| 风险地址 | 070 | `app/api/admin/risk-addresses/*`、`app/admin/risk-addresses/*`、地址页横幅 | 无重叠。070 是本 lane 的**模式参考**（新表 + 后台 CRUD + 审计的最新完整样本，2026-12-01 22:56 刚落地）；实现时可对照它的路由与页面结构，但不要复用它的表或接口 |
| 详情页其他在途 lane | — | `app/[locale]/platform/[slug]/page.tsx`、`lib/detail-sections.ts` | **最高冲突风险**：page.tsx 是多 lane 的共同入口。Lane A 开工前必须重新 check；改动集中在“平台事实 section”一段，不要顺手重排其他 section；`lib/detail-sections.ts` 只删调用、不动函数体 |

### 7.3 其他风险

- **右列覆盖缺口**：只有 43 家评测品牌有右列；Fun Web 等平台详情页右列恒空（D2）。如用户后续要求全平台右列，须先把这些平台接入 `evaluation_accounts` 登记册与采集（登记册扩容是数据工作，不是代码工作）。
- **X 限流与采集成本**：30–60 分钟高频采集（D3）下，X 官方账号逐条读帖的方法可能触限流；先试点再全量，失败时退回每日频次，前端“更新于 xx:xx”兜底。
- **SSE 连接成本**：Workers 免费计划下大量并发 SSE 短连接会消耗调用时长；v1 上线后观察连接量，超阈值再做 v2 DO 广播，不要提前上 DO。
- **“10 秒内显示”的口径风险**：对外只承诺“入库发布后 10 秒内出现在已打开的页面”，不承诺“官方发帖后 10 秒”（见 §3.4）。
- **事件类型枚举冻结风险**：`event_type` CHECK 进迁移后新增类型要再发迁移；D4 务必一次定准，宁可多留一个 `other` 也不要上线后频繁改枚举。
- **种子重跑风险**：`database/seed-detail-sections.sql` 仍含已删的 29 行 guide/risk INSERT（见 §1.2），与本 lane 无关，但提醒主会话：重跑种子会把已删数据插回来。
- **词典缺 key**：新 `platform.updates.*` 键在 10 语言补齐前，非 en/zh-CN 语言走英文兜底（与既有约定一致），上线前须确认翻译流程已排期，不要带着英文兜底当作完成。

---

## 8. 附录：核查过的文件清单（供实现 lane 复核）

- 详情页：`app/[locale]/platform/[slug]/page.tsx`（约 1080 行；平台事实 section 在评测文章区后；`revalidate = 60`）
- 事实区逻辑：`lib/detail-sections.ts`（`buildPlatformFacts` 约 1673 行起；空字段判定约 1589–1670 行；`getPlatformFactsMeta` 约 1847 行起；`buildOfficialLinks / checkExternalLink` 仍保留但页面已无引用）
- 动态数据层：`lib/evaluation-updates.ts`（`listPublishedUpdates`、`MAX_PINNED = 3`、游标三段式）、`lib/evaluation-updates-import.ts`（`SLUG_TO_MODULE` 43 家、`validateUpdatesBatch / validateAccountsDoc`、`isHttpUrlString`）
- 动态迁移与 API：`database/migration-066-evaluation-updates-20261201.sql`、`app/api/evaluation/updates/route.ts`、`app/api/admin/evaluation/updates/route.ts`、`app/api/admin/evaluation/updates/import/route.ts`、`app/api/admin/evaluation/updates/[id]/route.ts` 及 `publish / unpublish / pin`
- 动态组件：`components/evaluation/BrandUpdatesFeed.tsx`（BRAND_FEED_LIMIT = 5）、`UpdateCard.tsx`、`updates-labels.ts`（`formatUpdateTime`）、`EvaluationArticle.tsx`（`updatesFeed` 插槽约 341–342 行）
- 后台模式：`app/admin/roles/page.tsx`、`lib/role-permissions.ts`、`app/api/admin/role-permissions/route.ts`、`app/api/admin/_lib.ts`（`guard / guardSuperAdmin / revalidatePlatformDetail / revalidateEvaluationHub`）、`app/admin/evaluation/_components/UpdatesPanel.tsx`
- 迁移参考：`database/migration-067-*`、`migration-068-*`、`migration-069-*`、`migration-070-explorer-risk-addresses-20261201.sql`
- SSE 先例：`app/api/blockchain/probe/route.ts`（`text/event-stream`、`runtime = "nodejs"`、每 IP 每分钟 30 次）
- 方案原文：`~/workspace/data-files/six-dim-impl-20261201/UPDATES_PLAN.md`（421 行）、登记册 `~/workspace/data-files/six-dim-impl-20261201/accounts.json`（419 账号）
- 部署配置：`wrangler.toml`（D1 绑定 `DB`、DO 仅 `DOQueueHandler`、migrations tag `v1`；**无 `[triggers]` cron、无自定义 DO 类**）
