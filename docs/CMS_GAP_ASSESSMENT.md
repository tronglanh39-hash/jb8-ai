# JB8.ai 后台内容管理能力评估（CMS 缺口评估）

> 评估人：CMS 建设工程师（内容运营第一阶段）
> 日期：2026-11-28
> 基线：线上版本 8a1091bf；代码核查范围 `database/d1-schema.sql`、`database/migration-*.sql`、`app/admin/**`、`app/api/admin/**`、`lib/d1.ts`、`lib/content.ts`、`lib/completeness.ts`、`docs/FRONTEND_BACKEND_MAP.md`（E 组审计表 A1–A62、G1–G14）
> 结论先行：**现有后台是一套“平台/社区/广告运营后台”，不是“文章内容 CMS”**。平台、奖励、FAQ、社区、广告、文案/导航/排布、用户、权限审计等运营能力基本齐全；但 AI 内容运营要的选题—关键词—草稿—审核—多语言—定时—发布—统计全链路，现有系统只有零散的单点（资讯公告 CRUD + 翻译 upsert），其余全部缺失。本轮在 `database/cms/`、`/api/admin/cms-*`、`/api/cms-articles`、`/admin/articles`、 `/[locale]/articles` 新建一套文章 CMS（`cms_*` 表），**只做加法，不改现有表/路由/页面**。
>
> **2026-11-28 合并更新（用户定夺：合并成一套）：** 旧 `articles`/`article_translations`（站内公告）与新 CMS 已合并为统一的一套文章系统，见 `docs/ARTICLE_MERGE_PLAN.md` 与迁移 `database/migration-030-articles-merge.sql`（本地已验证，未部署、未写线上 D1）。合并后唯一管理 API 为 `/api/admin/cms-articles/*`、唯一公开 API 为 `/api/cms-articles/*`、唯一后台页为 `/admin/articles`、唯一前台为 `/[locale]/articles/*`；旧路由 `app/api/admin/articles/*`（5 个文件）已删除、`/admin/sites` 的“资讯公告”标签页已删除；旧公告内容与 8 条静态种子全部并入统一表（草稿），一条不丢；导航已接入 AdminShell 顶层菜单“文章 CMS”。旧表在 `database/d1-schema.sql` 中保留定义作 legacy 备份，DROP 须满足 6 项前置条件且经用户书面确认后才执行（见合并方案 §6）。

## 0. 命名冲突说明（影响本轮方案的关键事实）

- 库里已有 `articles` / `article_translations` 两张表（`database/d1-schema.sql` L222–247）：站内公告用，字段只有 `slug/title/body/category/cover_color/status/published_at`，状态 CHECK 约束限定为 `draft/published/archived` 三态；翻译表只有 `title/body/status/reviewed`。
- 已有后台 API `app/api/admin/articles/*`（列表/新建/编辑/软删除/恢复/批量发布·归档·下线/翻译 upsert）与后台页 `/admin/sites?tab=articles`（资讯公告）都只服务这张旧表。
- 因此任务书要求的富文章表**不能**直接叫 `articles`（会撞表、撞 CHECK 约束、撞路由），也不能 ALTER 旧表（硬约束：不得改动现有表结构）。本轮新建表一律用 `cms_` 前缀：`cms_articles`、`cms_article_translations`、`cms_article_keywords`、`cms_article_topics`、`cms_article_reviews`、`cms_article_stats`；新 API 用 `/api/admin/cms-articles/*`、`/api/admin/cms-topics/*`、`/api/admin/cms-keywords/*`，公开读接口用 `/api/cms-articles/*`，前台用 `/[locale]/articles/*`（与已下线的 `/news/**` 不同路由，无冲突）。
- 旧 `articles`（资讯公告）原由现有接口与 `/admin/sites?tab=articles` 管理；**2026-11-28 用户定夺合并成一套后已并入统一表**（迁移 `database/migration-030-articles-merge.sql`，旧路由与旧标签页已删除，见本文顶部的合并更新）。

## 1. 现有后台能做什么（已核查）

| 领域 | 现状（已核查的代码/接口） | 程度 |
|---|---|---|
| 社区发帖/审核 | `/admin/community`：帖子审核（通过/隐藏/恢复/删除须填原因、记审计并通知作者）、置顶/设为官方、分类管理、举报处理、审核模式（先发后审/先审后发）切换、屏蔽词、CSE；`community_posts`/`community_categories`/`community_reports` | ✅ 已有 |
| 平台内容 | `/admin/platforms`：平台 CRUD、分类/排序/上下线、链接、Logo 替换与回滚（migration-013/015）、简介九语言翻译、详情三区（migration-012）、评分调整、标签、Fun Web 子类目；`/admin/platforms/rewards`：奖励卡 + FAQ + 公告 | ✅ 已有 |
| 奖励 | `platform_rewards` 含来源 URL / 核验日期 / 核验人 / 五态（migration-011）；CEX/DEX 只展示用户向欢迎奖励的口径提示已补 | ✅ 已有 |
| 广告 | `/admin/ads`：广告位/素材/活动/排期/报表；`/admin/popup`：弹窗广告 1 条 × 9 语言；广告主表 `advertisers`（migration-031，F4 组） | ✅ 已有 |
| 文案/导航/排布 | `/admin/content`：全站文案（`site_texts` 草稿-发布-历史回滚-CSV 导入导出）、导航编辑（`nav_items`）、排布编辑（`page_layouts` 草稿/发布/丢弃/回滚）、品牌主题、语言自适应、首页范围（轮播/奖励精选分类） | ✅ 已有 |
| 用户 | `/admin/users`：管理员增删改查/角色/启停/密码重置（页面内表单）、注册用户启停、封禁记录；`/admin/community`：社区用户、积分、等级 V1–V10、用户/IP 封禁（`user_bans`/`ip_bans`，IP 只存哈希） | ✅ 已有 |
| 权限审计 | `lib/role-permissions.ts` 角色矩阵（super_admin/operator/editor/viewer）与服务端 `requireAdmin(permission)` 同一份数据；`lib/auth.ts` 会话 + `lib/audit.ts writeAudit`；`/admin/audit`：角色矩阵展示 + 审计日志筛选/分页/前后值；全部后台写接口走 `app/api/admin/_lib.ts` 的 `guard()` + `audit()` | ✅ 已有 |
| 资讯公告（旧文章） | `articles` + `article_translations` + `/api/admin/articles/*` + `/admin/sites?tab=articles`：新建/编辑/软删除/恢复/批量发布·归档·下线、翻译 upsert（九语言、完整性提示 `lib/completeness.ts articleCompleteness`）；前台 `lib/content.ts d1Articles/d1Article` 读已发布行（翻译行须 `status='published'` 才覆盖） | ⚠️ 部分（见 §2） |
| 语言 SEO | `/admin/seo`：翻译任务（`translation_jobs` 失败重试、已校对不被覆盖）、术语表（`glossary` 可增删改）、九语言 hreflang/sitemap 链接展示；`app/sitemap.ts` | ⚠️ 部分（站级 SEO 有，文章级 SEO 无） |
| 统计 | `/admin` 总览 KPI（D1 真实计数）、广告报表、弹窗统计（`popup_events` 只读）、点击榜单（`platform_clicks` 真实点击）、Affiliate 事件/结算（`affiliate_events`，结算流转须填原因并记审计） | ⚠️ 部分（平台/广告有，文章无） |

## 2. 用户要的后台能力 × 现状 × 本轮方案

| # | 用户要的能力 | 现状 | 本轮实际搭建的对应方案 |
|---|---|---|---|
| 1 | AI 选题管理 | ❌ 缺失。无选题表、无选题接口、无选题页；最接近的是 `translation_jobs`（翻译任务，非选题）和社区官方置顶帖（人工置顶） | ✅ 新建。`cms_article_topics`（title/category/angle/target_platform/keywords/intent/sources/status/assigned_to/due_date）+ `GET/POST /api/admin/cms-topics`、`PATCH/DELETE /api/admin/cms-topics/[id]` + 后台 `/admin/articles/topics`（状态：idea/researching/drafting/review/published/dropped） |
| 2 | 关键词管理 | ❌ 缺失。`glossary` 只是“翻译时不得改动的受保护术语”（主键 term + protected + note），无搜索量/难度/分类/状态，无关键词库页 | ✅ 新建。`cms_article_keywords`（keyword/locale/category/search_volume_note/difficulty_note/status）+ `GET/POST /api/admin/cms-keywords`、`PATCH/DELETE /api/admin/cms-keywords/[id]` + 后台 `/admin/articles/keywords` |
| 3 | 文章草稿 | ⚠️ 部分。旧 `articles` 只有单语言 `title/body` 草稿，无 SEO 字段、无 FAQ、无内外链、无图片 ALT、无披露字段；翻译草稿只在 `article_translations` 有 `title/body` | ✅ 新建。`cms_articles`（slug 唯一、category、author、featured_image/image_alt、affiliate_disclosure、risk_disclosure、view/click 计数）+ `cms_article_translations`（seo_title/meta_description/h1/body_markdown/faq_json/keywords_json/longtail_json/search_intent/status/reviewed_by/reviewed_at）+ 后台新建/编辑页 `/admin/articles/new`、`/admin/articles/[id]` |
| 4 | 人工审核 | ⚠️ 部分。平台评价有审核（通过/驳回须填原因、官方回复、举报处理，`/admin/reviews`）；社区帖子有审核；但**文章无审核流程**——旧文章发布无需审核，翻译 `reviewed` 只是一个布尔位，无审核人、无理由、无记录 | ✅ 新建。状态机 `draft → in_review → scheduled → published → withdrawn`，`rejected` 可回 `draft`（`lib/cms-articles.ts canTransition`）；`cms_article_reviews`（article_id/reviewer/verdict/comment/created_at）+ `POST /api/admin/cms-articles/[id]/review`（approve/reject，reject 须填理由）+ 后台审核页 `/admin/articles/[id]/review`；全部写审计 |
| 5 | 多语言版本管理 | ⚠️ 部分。旧翻译 upsert 只管 `title/body`，无 SEO/FAQ/关键词/搜索意图等字段；无“每语言独立审核状态”之外的版本管理；语言完整性提示已有（`articleCompleteness`） | ✅ 新建。`cms_article_translations` 以 `(article_id, locale)` 为主键，九语言全支持（内容生产以 zh-CN、zh-TW、en、ja、ko、es、ar 七组为主，th/fr 可选）；每语言独立 `status`（draft/reviewed/published）+ `reviewed_by/reviewed_at`；`GET/PUT /api/admin/cms-articles/[id]/translations`；后台编辑页按语言切换 |
| 6 | 定时发布 | ❌ 缺失。旧文章发布是即时 `published_at=now`，无 `scheduled_at`、无定时检查、无 cron；全站无任何定时发布机制 | ✅ 新建。`cms_articles.scheduled_at` + 状态 `scheduled`；`GET/POST /api/admin/cms-articles/publish-due`（列出/发布所有到期排期，`scheduled_at <= now` 且状态为 scheduled，发布时写 `publish_at` 并记审计；**本地只验证逻辑，不设 cron**——cron 须由部署轮次在确认 D1 迁移已应用后另行接入） |
| 7 | 修改及撤回 | ⚠️ 部分。旧文章可编辑、可软删除、可恢复、可批量改状态；但无“已发布 → 撤回”的正式状态（只有归档 `archived`），无修改留痕（除审计日志前后值外） | ✅ 新建。状态机含 `withdrawn`（已撤回，可回 `draft` 再走审核）；每次状态变更与编辑都经 `audit()` 写 `audit_logs`（before/after）；后台列表页可按状态筛选 |
| 8 | SEO 数据管理 | ❌ 缺失。站级 SEO 只有 hreflang/sitemap 展示与 `generateMetadata` 读 `site_texts`；**文章级 SEO（seo_title/meta_description/H1/FAQ/关键词/长尾词/搜索意图）无任何表、接口与页面** | ✅ 新建。翻译表内全部 SEO 字段 + 服务端校验 `validateSeo()`（seo_title 必填 ≤70 字、meta_description 必填 ≤160 字、h1 必填、关键词 1–10 个、FAQ 每条 q/a 必填、图片有图则 ALT 必填）；前台详情页 `generateMetadata` 输出 title/description/keywords/alternates（九语言） |
| 9 | 发布记录 | ⚠️ 部分。审计日志（`/admin/audit`）能按实体查到文章的每次写操作前后值，但无“发布记录”视图（何时发布/排期/撤回、谁操作、哪个语言版本发布） | ✅ 新建（复用审计 + 专用视图）。发布/排期/撤回/审核全部写 `audit_logs`（action `cms_article.*`）；后台 `/admin/articles/stats` 的“发布记录”区按文章聚合最近状态变更；`cms_article_reviews` 另存审核记录 |
| 10 | 文章表现统计 | ❌ 缺失。平台点击、广告、弹窗均有统计，**文章浏览/点击/CTR 无任何统计表与接口** | ✅ 新建。`cms_article_stats`（article_id/date/views/clicks/ctr_note，按日汇总）+ `POST/GET /api/admin/cms-articles/[id]/stats`（管理员写入/读取，须鉴权+审计）+ 公开计数 `POST /api/cms-articles/[slug]/view`（仅累加 `view_count` 与当日统计行，沿用现有 `/api/track/click` 的无鉴权计数口径：只计数、不审计、不存原始 IP）+ 后台 `/admin/articles/stats` 统计页 |
| 11 | 自动更新及失效内容提醒 | ❌ 缺失。全站无内容过期/失效提醒机制；最接近的是奖励行的 `verified_at`（人工核验日期）与 Gate.io 指南过期日（人工记录在 MEMORY，未进系统） | ⚠️ 部分（本轮只建地基，未做提醒通道）。新建字段 `cms_articles.expires_at`（失效日）+ `last_verified_at`（最后核验日）；后台列表页对“已发布且已过 expires_at”与“已发布超 90 天未核验”标红提示；**自动提醒（站内通知/定时扫描）未建**——需等定时发布 cron 落地后复用同一触发器，见 §4 待办 |

## 3. 本轮交付清单（只做加法）

- 迁移：`database/cms/migration-001-articles.sql`（6 张 `cms_*` 表 + 索引；自编号，不占用 `migration-033` 后的主编号；**待并行“全盘前后台对应核查”轮次部署完成后按顺序应用**，见 `database/cms/README.md`）。
- 样稿：`database/cms/sample-drafts.json`（2 篇：BC.GAME 赌场评测 zh-CN + en 翻译行；Binance CEX 评测 zh-CN），按任务书导入格式；导入接口 `POST /api/admin/cms-articles/import` 已用该文件本地验证通过（见测试）。
- 纯逻辑：`lib/cms-articles.ts`（状态机、定时判断、SEO/FAQ 校验、导入解析、Markdown 安全渲染、RTL 判定）。
- D1 存取：`lib/cms-store.ts`（前台/公开接口读已发布文章与平台卡片数据；表不存在时返回空，不抛错——与 `lib/tags.ts` 旧库回退同一口径）。
- 后台 API：`/api/admin/cms-articles`（列表/新建）、`[id]`（详情/编辑）、`[id]/review`（审核）、`[id]/translations`（翻译版本）、`[id]/stats`（统计写入/读取）、`publish-due`（定时发布检查）、`import`（样稿导入）；`/api/admin/cms-topics`、`/api/admin/cms-keywords`（各含 `[id]`）。写操作全部 `guard("articles")`（复用现有 `articles` 权限：editor/operator/super_admin）+ `audit()`。
- 公开 API：`/api/cms-articles`（已发布列表，分类筛选+分页）、`/api/cms-articles/[slug]`（已发布详情，含翻译回退）、`/api/cms-articles/[slug]/view`（浏览计数）。
- 后台页：`/admin/articles`（列表：分类/状态/语言/作者筛选）、`/admin/articles/new`、`/admin/articles/[id]`（编辑：SEO 字段、FAQ 编辑、内外链、图片+ALT、披露、定时发布）、`/admin/articles/[id]/review`（审核）、`/admin/articles/topics`、`/admin/articles/keywords`、`/admin/articles/stats`（发布记录与统计）。复用 `app/admin/client.tsx` 与 `app/admin/ui.tsx` 的共用组件；**未改动任何现有 admin 页面、未改 AdminShell 导航**——新页目前用直接 URL 进入，导航入口待集成轮次补一行（见 §4）。
- 前台：`/app/[locale]/articles/page.tsx`（列表：分类筛选、分页）、`/app/[locale]/articles/[slug]/page.tsx`（详情：SEO meta、H1/H2/H3 渲染、FAQ、相关内链、平台收录卡片位——复用 `app/[locale]/apps/PlatformCard.tsx`，如 BC.GAME 卡片链到 `/zh-CN/platform/bc-game`——作者与日期、风险与 Affiliate 披露；ar 时 RTL 由 `[locale]/layout.tsx` 的 `dir="rtl"` 承接，详情页另加 `dir` 标记断言于测试）。
- 测试：`tests/cms-articles.test.ts`（状态机流转、定时发布判断、FAQ/SEO 字段校验、未登录写操作 401、导入解析与导入接口、ar RTL 标记、审核通过/退回、定时发布端到端）。
- **合并（2026-11-28，本地完成、未部署）：** 迁移 `database/migration-030-articles-merge.sql`（重建 `cms_articles`：分类 CHECK 扩为 9 值 + `deleted_at` 列；旧表逐行复制 + 静态种子 8 条并入草稿；本地内存库验证：15 行、翻译 16 行、状态映射与已发布集合全部正确）；管理 API 新增 `DELETE /[id]`（软删除）、`POST /[id]/restore`、`POST /batch`（新语义：publish 仅 in_review→published 且须有已发布翻译行；archive 仅 published→withdrawn；draft 仅 withdrawn/rejected/scheduled/in_review 可转），列表新增 `?deleted=1` 与标题搜索（JOIN 翻译行查 h1/seo_title），翻译 GET/PUT 返回 `completeness`；导入接口保留 `publish_at`、解析修复顶层 `image_alt` 丢失；`lib/content.ts`/`lib/legal-content.ts`/`lib/completeness.ts`/`app/api/content`/`/news/[slug]` 301 改读统一表，静态 NEWS/ANNOUNCEMENTS 回退已删除；后台 `/admin/articles` 增加“仅看已删除”筛选与删除/恢复操作、分类下拉含站内公告与法律页；AdminShell 增加顶层菜单“文章 CMS”，`/admin/sites` 的资讯公告标签页删除；样稿 `sample-drafts.json` 的 BC.GAME en 翻译由 stub（292 字）换为完整 en 稿（7151 字、5 条 FAQ），并修正其 seo_title（76→64 字）与 meta_description（193→157 字）以符合 CMS 自身校验上限；`docs/drafts/` 两篇分类修正（binance `exchange-review`→`cex-review`、趣社区指南 `community`→`community-feature`）。测试新增合并断言（`tests/cms-articles.test.ts`“文章合并 migration-030”：旧数据零丢失、状态映射、软删除/恢复、批量新语义、翻译完整性），并同步改 `tests/admin-api.test.ts`、`tests/platform-rewards.test.ts`、`tests/f2-backend-gaps.test.ts`（N13）、`tests/i18n-b-account-legal.test.ts` 的旧表/旧路由引用。

## 4. 仍需开发 / 需人工审核 / 部署前置条件

**仍需开发（不在本轮）：**
1. 导航入口：~~AdminShell 侧栏补“文章 CMS”入口（1 行改动，须由集成轮次做，本轮禁改现有页面故未做）~~**已完成（2026-11-28 合并）：** AdminShell 增加顶层菜单“文章 CMS”（`/admin/articles`），`lib/admin.ts` 的 ADMIN_MENU 同步增加该项；`/admin/sites` 的“资讯公告”子链接已删除。
2. 定时发布 cron：~~`publish-due` 只是接口，需在部署后配 Cloudflare Cron Trigger（或外部 cron 调 `POST /api/admin/cms-articles/publish-due`，须带管理员会话——生产上建议改为带签名的内部触发或 Workers Cron 直调逻辑；未定方案前不要把该接口公开无鉴权调用）。~~**已定论（2026-12-05，决策包第 2 项，鉴权方案 C：站内定时任务内部直调）：** 发布逻辑抽为 `lib/cms-publish-due.ts`（`publishDueArticles`），`lib/worker-scheduled.ts` 的 `*/30 * * * *` 触发器内直调（与 originality-scan 同触发器、独立 try/catch），不走 HTTP、不拼 Bearer；`POST /api/admin/cms-articles/publish-due` 保留管理员会话手动补发（`guard("articles")`）。auto-post webhook 不存在（全树 grep `auto-post|auto_post|AUTO_POST|autopost|webhook` 零命中，仓库内无占位符密钥），永不引入；`/api/cron/*` 的 Bearer CRON_SECRET 不变，Phase B 定时发布任务保持停用，不新建 cron。
3. 失效提醒通道：`expires_at`/`last_verified_at` 已有字段与列表标红，但“到期自动站内通知管理员”未建，需复用 cron + `notifyUser`（见 §2 #11）。
4. ~~旧 `articles`（资讯公告）与新 `cms_articles` 并存：是否迁移旧公告进新 CMS、是否下线旧接口，由总协调人定夺；本轮不迁移、不下线。~~**已定夺并实施（2026-11-28 合并）：** 用户点选“合并成一套”；迁移 `database/migration-030-articles-merge.sql` 已本地验证，旧路由与旧标签页已删除。旧表 DROP 须满足合并方案 §6 的 6 项前置条件且经用户书面确认后才执行（部署顺序：核查轮先部署 → 备份 → 冻结后台文章写入 → 应用 migration-030 并计数核对 → 部署合并代码 → 回归 F1–F12 → 观察期后处置旧表）。
5. 前台文章列表/详情页未进 sitemap（`app/sitemap.ts` 未改——改动现有文件，留待集成轮次）；未接首页模块（首页不展示文章流，如需展示走 `page_layouts` 另议）。
6. 富文本编辑器：后台编辑页正文目前是 Markdown 文本域（`body_markdown`），无可视化编辑器、无图片上传（本站无 R2/上传接口，图片目前只填 URL，与平台 Logo 现有方式一致）。

**需要人工审核：**
- 样稿内容本身（`database/cms/sample-drafts.json` 两篇样稿为格式验证用，奖励数字与描述须内容组按“奖励信息以 Affiliate 站版本为准、单行官方免责”口径复核后才能发布；本轮样稿状态均为 `draft`，未发布）。
- 审核流程的权限：目前复用 `articles` 权限（editor 即可新建/编辑/审核）；~~是否要求“审核人不得是作者本人”、是否仅 super_admin/operator 可审核，由运营定夺后再收紧（代码里 `review` 接口已留 `reviewer` 字段，规则可加）。~~**已定论（2026-12-05，决策包第 5 项，分级审核）：** 常规类（news/tutorial/community-feature，DB 频道 community 为 community-feature 后继）提交审核时服务端同步自动批准（与手动审核同门禁，抽查 10% 确定性取模）；评测类、公告仍人工审；法律页审核人不得为作者本人（`[id]/review` 校验 `created_by` 与会话 `user.id`，违规 400 并记审计）。是否仅 super_admin/operator 可审核，仍由运营定夺后再收紧。
- 九语言翻译质量：导入与接口只做格式校验，不做翻译质量校验；`th`/`fr` 两组目前无内容生产计划，翻译行缺失时前台回退 zh-CN（与现有 `article_translations` 回退口径一致）。

**部署前置条件：**
1. 并行“全盘前后台对应核查”轮次先部署完成；再按顺序应用 `database/cms/migration-001-articles.sql`（`wrangler d1 execute jb8-ai --remote --file=database/cms/migration-001-articles.sql`；本轮**未部署、未写线上 D1**，仅本地 `--local` 验证建表与导入），**然后应用合并迁移 `database/migration-030-articles-merge.sql`（同上 --file 方式；应用后逐表计数核对，见 `docs/ARTICLE_MERGE_PLAN.md` §6 与 `tests/cms-articles.test.ts`“文章合并 migration-030”）**。
2. 应用迁移后，本地 `npm run build`（或 `cf:build`）已通过的前提下再部署 Workers；部署后验证：`/api/cms-articles` 返回空列表 200、后台 `/admin/articles` 可打开、导入 1 篇样稿为草稿、审核→排期→`publish-due` 发布全流程走通。
3. ~~`publish-due` 的 cron 接入与调用鉴权方案确定前，不要对外暴露该接口的调用方式。~~**已定论（2026-12-05）：** `publish-due` 的 cron 接入为站内定时任务内部直调（鉴权方案 C，见上第 2 条）；该接口不对外公开调用方式，手动补发只走管理员会话。
