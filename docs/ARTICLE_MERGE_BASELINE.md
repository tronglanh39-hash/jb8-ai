# JB8.ai 文章系统合并 — 基线与冲突清点

> 只读基线文档。未修改任何源代码，未 git commit，未部署，未写线上 D1。
> 基线时间：**2026-11-28 03:51–03:57 CST**（UTC 2026-11-27 19:51–19:57）。
> 项目：`~/workspace/jb8-ai`（Next.js 16.4.6 + React 19 + TypeScript strict + Tailwind 4）。
> HEAD：`e0f951d`（main，`Docs: rectification test report, unfinished list, API, admin guide, backup manual, deploy notes`）。
>
> ⚠️ **基线在移动**：并行运行的"全盘前后台对应核查"轮次在本次清点期间仍在实时改文件。
> 同一条命令在数分钟内跑出不同结果（见 §4）：`tsc` 首次 4 错 → 重跑 2 错；`npm run build`
> 失败时的错误集合与前后两次 `tsc` 均不相同；`app/api/admin/backup/export/route.ts` 的错误导入
> 在清点中途被审计轮修好。本文件标注每次测量的大约时间，实施组动手前必须重跑 §4 全部命令，
> 以动手时刻的实测为准，不要以本文件为准。

## 1. 工作树基线（`git status --porcelain`）

- 总计 **455 条**：已修改 **140**、已删除 **6**、重命名 **1**（`app/[locale]/page.tsx` → `app/[locale]/(home)/page.tsx`）、未追踪 **308**。
- `git diff --shortstat`（仅已追踪文件的修改）：**147 files changed, 9943 insertions(+), 3440 deletions(-)**。
- 未追踪文件不计入 diff 行数，实际新增规模更大（仅 `docs/` 未追踪就有约 40 项，`tests/` 约 50 项）。

### 1.1 直接相关（文章合并必须动 / 必须决策的文件）

**已修改（tracked）：**

| 文件 | diff 规模 | 当前未提交改动摘要 |
|---|---|---|
| `app/api/admin/articles/route.ts` | +2/−1（4 行） | 审计轮（F 组）：import 增加 `revalidateHome`，POST 成功后调 `revalidateHome()`。其余逻辑未动。 |
| `app/api/admin/articles/[id]/route.ts` | +2/−1（4 行） | 同上：import + `revalidateHome()`。 |
| `app/api/admin/articles/batch/route.ts` | +2/−1（3 行） | 同上：import + `revalidateHome()`。 |
| `app/api/admin/articles/[id]/restore/route.ts` | +2/−1（3 行） | 同上：import + `revalidateHome()`。 |
| `app/admin/sites/page.tsx` | 298 行（+~200/−~90） | 审计轮大改：文章 tab 增加多语言翻译管理（`ArticleTranslationRow`、`ArticleCompleteness` 类型；`loadArticleTranslations` / `saveArticleTranslation` 接 `PUT /api/admin/articles/[id]/translations`；`?tab=fun\|articles` 深链；注释标注 "F 组 2026-11-26，B 组 G-2"）。这是旧文章体系后台 UI 的最新版本。 |
| `lib/content.ts` | 340 行 | 审计轮/多组累积改动：平台 `hasAffiliate` / `logoKind` / `isAdult` / `tags`、链接兜底、本地化描述；文章部分新增 `getOfficialPosts` / `d1OfficialPosts`（读 `community_posts` 官方置顶帖，+123 行），`getArticles`/`getArticle` 本体逻辑未变（D1 为空时回退静态 NEWS/公告）。 |
| `app/api/admin/_lib.ts` | +73 行 | 审计轮新增：`ADMIN_LOCALES`、`revalidateHome()`、`revalidatePlatformDetail()`、`PLATFORM_ADMIN_SELECT*` 五档回退常量、`getPlatformAdminRow()`。旧文章 4 路由的 `revalidateHome` 即取自此处。 |
| `app/sitemap.ts` | 67 行（净 −30） | 审计轮改动：删 `getArticles`/`getSites` 导入与 `/news/**`、`/sites/**`、`/category/**` 收录，改收 `/apps` + 4 类目（`cex/dex/casino/fun-web`）+ `/community`。**新 `/[locale]/articles/**` 尚未进入 sitemap**（合并实施须补）。 |

**新增（untracked，CMS 第一阶段 Phase A 的全部产出）：**

| 组 | 文件 |
|---|---|
| 新 CMS lib | `lib/cms-articles.ts`（362 行）、`lib/cms-store.ts`（221 行） |
| 新 CMS 管理 API | `app/api/admin/cms-articles/route.ts`、`[id]/route.ts`、`[id]/review/route.ts`、`[id]/stats/route.ts`、`[id]/translations/route.ts`、`import/route.ts`、`publish-due/route.ts`；另 `app/api/admin/cms-keywords/`、`app/api/admin/cms-topics/`（目录级未追踪） |
| 新 CMS 公开 API | `app/api/cms-articles/route.ts`、`[slug]/route.ts`、`[slug]/view/route.ts` |
| 新 CMS 后台页 | `app/admin/articles/page.tsx`、`new/page.tsx`、`[id]/page.tsx`、`[id]/review/page.tsx`、`topics/page.tsx`、`keywords/page.tsx`、`stats/page.tsx`、`ArticleForm.tsx` |
| 新 CMS 前台页 | `app/[locale]/articles/page.tsx`、`[slug]/page.tsx` |
| 新 CMS 组件 | `components/CmsArticleView.tsx` |
| 新 CMS 迁移/数据 | `database/cms/migration-001-articles.sql`（130 行，6 张 `cms_*` 表）、`database/cms/README.md`、`database/cms/sample-drafts.json` |
| 新 CMS 测试 | `tests/cms-articles.test.ts`（330 行，15 测试） |
| 新旧共用（审计轮新增、旧体系用） | `lib/completeness.ts`（`articleCompleteness()` 读旧 `article_translations`，供新翻译路由用）；`app/api/admin/articles/[id]/translations/route.ts`（untracked，旧体系翻译端点） |

**已删除（tracked，审计轮 V3.8 P0-3：资讯并入趣社区）：**

| 文件 | 现状 |
|---|---|
| `app/[locale]/news/page.tsx`、`app/[locale]/news/[slug]/page.tsx` | 已删，改为同名 `route.ts`（untracked）做真实 301：列表 → `/[locale]/community`；详情按 slug 查旧 `articles` 表（published 且未软删）→ 对应官方帖，查不到 → 社区首页。 |
| `app/[locale]/sites/page.tsx`、`app/[locale]/sites/[slug]/page.tsx`、`app/[locale]/sites/submit/page.tsx`、`app/[locale]/category/[type]/page.tsx` | 已删（路由迁移至 `/apps`、`/community` 等）；与文章合并无直接关系，仅 sitemap/导航层面有关。 |

**未动（基线确认）：**

- `database/d1-schema.sql` 中 `articles`（L222）与 `article_translations`（L238）建表语句**无任何改动**（diff 中与 article 相关的只有新增的 `news_comments` / `news_comment_replies` 表，与旧文章表无关）。
- `database/` 下 **没有任何** `INSERT INTO articles` 的种子文件（`grep -rn "INSERT INTO articles" database/` 零命中）。
- 新 CMS 代码**不引用旧表**：`grep` `lib/cms-articles.ts`、`lib/cms-store.ts`、`app/api/cms-articles/**`、`app/api/admin/cms-articles/**`、`app/[locale]/articles/**`、`app/admin/articles/**`，无 `FROM articles` / `FROM article_translations` / `getArticles` 引用（仅 `cms_*` 表）。两套体系目前在代码层完全平行、零交叉。
- `lib/completeness.ts` 是新文件（untracked），不是修改；其 `articleCompleteness()` 是唯一同时服务旧翻译路由的新工具函数。

### 1.2 间接相关（合并实施会碰到、但不专属文章的文件）

- `app/admin/client.tsx`（M，238 行）、`app/admin/AdminShell.tsx`（??，新文件）：后台导航壳。**注意：新 CMS 后台 `/admin/articles` 未进入导航**——`FULL_MENU` 与抽屉菜单里只有旧入口 `href="/admin/sites?tab=articles"`（`AdminShell.tsx:164`），`app/admin/page.tsx:118` 的"新增资讯"卡片也指向旧 tab。新后台页目前只能直输 URL 访问，合并时须把导航切到新入口。
- `app/admin/layout.tsx`（M）、`app/admin/ui.tsx`（M）、`app/admin/page.tsx`（M）：后台壳/首页卡片（审计轮在改）。
- `app/[locale]/layout.tsx`（M，84 行）：语言/导航，审计轮在改；新 `/articles` 路由的导航入口若要进主站导航须动此处。
- `app/api/content/route.ts`（M，27 行）、`app/api/health/route.ts`（M）：内容聚合/健康检查。
- `app/page.tsx`（M）、`app/[locale]/(home)/page.tsx`（R，由 `page.tsx` 重命名而来）：首页，含"资讯精选"（现为官方置顶帖）区域；合并后文章模块是否上首页待用户定夺（Phase A 待决策项）。
- `database/seed.sql`（M）、`database/d1-schema.sql`（M）：种子与 schema，审计轮在改；合并迁移（`cms_*` 表进主 schema 还是独立 `database/cms/`）须与审计轮协调，避免两边各写一份建表。
- `lib/d1.ts`（M）、`lib/i18n.ts`（M）、`lib/translate.ts`（M）：D1/语言基础设施。

### 1.3 无关（合并实施不应碰）

其余全部：平台/CEX/DEX/Casino、广告（`app/api/admin/ads/*`、`lib/ads.ts` 等）、Affiliate、区块链浏览器（`app/api/blockchain/*`、`lib/blockchain/*`）、社区（`lib/community.ts`、`app/api/community/*`）、用户/认证、积分、排行榜、弹窗、标签、评分、市场行情、9 语言词典（`locales/*.json` 均有修改）、31+ 平台 SVG（`public/platforms/*.svg` 大量修改）、`docs/` 规划文档与截图、`tests/` 其余约 50 个测试文件、`scripts/*`。**规模提示**：未追踪 `app/api` 46 项、`public/platforms` 25 项、`docs/screenshots` 19 项、`app/[locale]` 16 项、`app/admin` 11 项——工作树极脏，合并实施前强烈建议先等审计轮部署并提交一次干净基线（见 §2）。

## 2. 冲突清单（审计轮正在改动 × 合并实施必须改动）

| # | 重叠文件 | 审计轮在改什么 | 合并实施要改什么 | 避让建议 |
|---|---|---|---|---|
| 1 | `app/api/admin/articles/route.ts` | 仅加 `revalidateHome()`（已改完） | 删除或改造成统一路由（新 `cms_articles` 为主表） | **以审计轮版本为准**：保留其 `revalidateHome()` 调用习惯，合并时把该调用原样搬到新路由；不要用旧版覆盖。 |
| 2 | `app/api/admin/articles/[id]/route.ts` | 同上 | 同上 | 同上。 |
| 3 | `app/api/admin/articles/batch/route.ts` | 同上 | 同上 | 同上。 |
| 4 | `app/api/admin/articles/[id]/restore/route.ts` | 同上 | 同上 | 同上。 |
| 5 | `app/api/admin/articles/[id]/translations/route.ts` | **新建（untracked）**：旧体系翻译端点，依赖 `lib/completeness.ts` | 统一翻译模型（`cms_article_translations` vs `article_translations` 二选一） | **最危险的重叠点**：审计轮刚给旧体系补了翻译能力，合并若直接删旧路由会丢掉该能力。须等审计轮部署后，以部署版为准再迁移翻译逻辑；或合并方案明确声明翻译端点以新表重写并复刻其 `completeness` 语义。 |
| 6 | `app/admin/sites/page.tsx` | 大改（298 行）：文章 tab + 翻译管理 UI | 删文章 tab（管理入口迁至 `/admin/articles`）或改为跳转 | **须等审计轮部署后再动**。该文件是审计轮本轮改动最大的旧文章相关文件，直接在现工作树上删 tab 极易与审计轮的后续修改冲突。部署后以部署版为底再删。 |
| 7 | `lib/content.ts` | 大改（340 行）：`getOfficialPosts`、平台字段、链接兜底 | `getArticles`/`getArticle` 切到统一表；静态 NEWS 回退的去留 | 以审计轮版本为准：`getOfficialPosts`（首页"资讯精选"）与文章合并无关，**必须原样保留**；只改 `getArticles`/`getArticle`/`staticArticles` 部分。 |
| 8 | `lib/completeness.ts` | 新建（untracked）：`articleCompleteness()` 读旧 `article_translations` | 统一后完整性函数要读新表 | 保留文件，改实现为读统一表；调用方（旧翻译路由/新 CMS 审核）随统一方案一起切。 |
| 9 | `app/api/admin/_lib.ts` | 新增 `revalidateHome` 等（+73 行） | 新 CMS 路由同样要复用 `guard`/`revalidateHome` | 以审计轮版本为准；新 CMS 代码已用同一 `_lib`，合并时不要自造第二套 guard。 |
| 10 | `app/sitemap.ts` | 删 `/news/**` 收录 | 补 `/[locale]/articles/**` 收录 | 等审计轮部署后，在其版本上加文章条目；不要在现工作树版本上改（审计轮可能继续改 sitemap）。 |
| 11 | `app/admin/AdminShell.tsx` + `app/admin/client.tsx` | 新建导航壳 / 大改 | 导航：旧 `?tab=articles` → 新 `/admin/articles` | 以审计轮版本为准；导航切换是合并的最后一步，放在路由统一完成后再做，避免中途出现死链。 |
| 12 | `database/d1-schema.sql` + `database/seed.sql` | 审计轮在改（含 `news_comments` 新表） | `cms_*` 6 表进主 schema 还是保留 `database/cms/migration-001-articles.sql` 独立 | **二选一、只留一份**：建议 `cms_*` 表并入主 `d1-schema.sql`（与旧 `articles` 表同处），`database/cms/` 仅留 Phase A 历史记录；或反之。须与审计轮确认谁先合入，避免两份建表漂移。 |
| 13 | `app/[locale]/news/[slug]/route.ts`（untracked，301） | 新建：按 slug 查旧 `articles` 表做 301 | 统一后 301 目标 slug 应查统一表 | 合并时把该查询改为统一表；旧 `/news/**` 301 本身保留（外链兼容）。 |

**总原则**：审计轮先部署 → 部署后 `git status` 干净（或至少审计轮文件已提交）→ 合并实施再以部署版为底动手。实施组不要在现工作树上直接改 §2 表中文件，尤其不要改 `app/admin/sites/page.tsx`、`lib/content.ts`、`app/sitemap.ts`、`database/d1-schema.sql`；只读清点期间已观测到审计轮在数分钟内多次改动同一批文件（§4），边改边合必然冲突。

## 3. 本地测试基线

> 全部为只读运行，未修任何失败。时间均为 CST 2026-11-28。

### 3.1 `npx tsc --noEmit`

- **首次运行（约 03:52）：失败，4 个错误**
  - `app/api/admin/backup/export/route.ts(16,61)`：`error TS2307: Cannot find module '../_lib'`（应为 `../../_lib`）
  - `tests/f3-data-leftover-fixes.test.ts(99,97)` / `(160,27)`：`TS2532: Object is possibly 'undefined'`
  - `tests/f3-data-leftover-fixes.test.ts(286,13)`：`TS2339: Property 'BRANDS' does not exist on type 'typeof import("…/lib/data/brands")'`
- **重跑（约 03:57）：失败，2 个错误**（审计轮在两次运行之间修了上面 3 个中的 2 类：`backup/export` 导入已改为正确的 `../../_lib`；f3 的 `BRANDS` 改为 `PLATFORM_BRANDS` 导入）
  - `tests/f3-data-leftover-fixes.test.ts(100,97)` / `(161,27)`：`TS2532: Object is possibly 'undefined'`（行号 +1，系审计轮同期编辑导致）
  - **结论：当前 tsc 仅剩 f3 测试文件 2 处 `TS2532`，与文章 CMS 代码本身无关**（`lib/cms-*.ts`、新旧文章路由均无类型错误）。

### 3.2 `npx eslint`（文章相关文件，03:53）

- 范围（显式文件列表，共 28 个文件）：`lib/cms-articles.ts`、`lib/cms-store.ts`、`lib/content.ts`、`lib/completeness.ts`、`app/api/admin/cms-articles/**`、`app/api/cms-articles/**`、`app/admin/articles/**`、`app/[locale]/articles/**`、`app/api/admin/articles/**`。
- **通过，0 错误 0 警告**（exit 0，无输出）。
- 附注：任务给出的 glob 写法 `"app/[locale]/articles/**/*.tsx"` 在本机 shell 下 ESLint 报 `No files matching the pattern`（方括号被当作 glob 字符类），改用 `find` 枚举显式文件列表后通过；不是代码问题。

### 3.3 `npx vitest run tests/cms-articles.test.ts`（约 03:52）

- **通过：15/15**（`Test Files 1 passed (1)`，耗时约 4.26s）。覆盖：审核流（翻译未发布时通过被拦、翻译发布后通过即发布、退回须填理由）、统计写入与读取、公开接口只返回已发布文章、ar 请求回退 zh-CN。测试用内存 D1 实测，非 mock。

### 3.4 `npm run build`（`next build`，约 03:53–03:55）

- **失败，exit 1**。编译本身成功（`✓ Compiled successfully in 59s`），失败在随后的 TypeScript 检查阶段（`Failed to type check.`）：
  - `tests/f1-frontend-wiring.test.ts(88,26)`：`error TS2552: Cannot find name 'LOCALES'`
  - `tests/f3-data-leftover-fixes.test.ts(100,97)` / `(161,27)`：`TS2532: Object is possibly 'undefined'`
- 注意：构建时的错误集合与前后两次 `tsc` 均不同（构建时 f1 的 `LOCALES` 错误在之后 `tsc` 重跑时已消失，审计轮同期将其改为 `LOCALES_9`；反之构建时已无 `backup/export` 错误）。**构建失败的根因全部在测试文件，不在应用代码**；但只要 `tsc` 不过，`next build` 就过不了。
- `cf:build`（`opennextjs-cloudflare build`）未单独跑：其内部同样先跑 `next build`，在同样的类型检查处会失败；且审计轮部署前跑完整 Cloudflare 构建无额外信息。实施组动手前重跑 `npm run build` 即可。

## 4. 本地 D1 旧数据现状（`wrangler d1 execute jb8-ai --local`，只读 SELECT）

- 仅用 `--local`，未碰线上库（`--remote` 未使用）；仅 SELECT 计数，无任何写操作。
- **旧表存在但全空**：
  - `articles`：**0 行**；按 `status` 分组 0 行；按 `category` 分组 0 行；`deleted_at IS NOT NULL` 软删除 **0 行**。
  - `article_translations`：**0 行**；按 `locale` 分组 0 行。
- **`cms_*` 六张表全部存在（本地库已应用 `database/cms/migration-001-articles.sql`），也全部是 0 行**：
  - `cms_articles` 0、`cms_article_translations` 0、`cms_article_topics` 0、`cms_article_keywords` 0、`cms_article_reviews` 0、`cms_article_stats` 0。
- **含义**：本地库里没有任何旧文章数据需要迁移——合并的数据迁移工作量在本地为零（线上 D1 数据量未知，本基线不覆盖线上，实施前须另查线上库）。前台 `getArticles` 在本地永远走静态 NEWS 回退分支（`rows.length > 0 ? rows : staticArticles()`）。

## 5. 旧文章种子（静态回退）

### 5.1 `lib/content.ts` → `lib/data/sites.ts` 的 `NEWS`

> ⚠️ **纠正任务前提**：静态 `NEWS` 不是 4 条，是 **6 条**（另有 `ANNOUNCEMENTS` 2 条并入同一回退列表，合计 8 条静态文章）。`staticArticles()` 将 NEWS（`category: "news"`）与 ANNOUNCEMENTS（`category: "announcements"`）合并后按 `publishedAt` 倒序。

| # | slug | 标题 | 分类 | 发布 |
|---|---|---|---|---|
| 1 | `multi-chain-explorer-launch` | 多链浏览器上线 | news | 2026-11-24T10:00:00+07:00 |
| 2 | `platform-navigation-update` | 平台导航分类更新 | news | 2026-11-23T10:00:00+07:00 |
| 3 | `community-channels-open` | 社区入口陆续开通 | news | 2026-11-22T10:00:00+07:00 |
| 4 | `sites-submission-open` | 趣站投稿功能开放 | news | 2026-11-21T10:00:00+07:00 |
| 5 | `nine-languages-support` | 九种语言切换上线（含阿拉伯语） | news | 2026-11-20T10:00:00+07:00 |
| 6 | `security-reminder` | 账户安全提醒 | news | 2026-11-19T10:00:00+07:00 |

附：`ANNOUNCEMENTS` 2 条（`category: "announcements"`，同为静态回退）：`welcome-to-jb8`「欢迎来到 JB8.ai」（pinned，2026-11-24T09:00:00+07:00）、`risk-disclosure`「风险提示」（2026-11-24T09:00:00+07:00）。摘要内容见 `lib/data/sites.ts:167-248`；`body` 在回退时即 `summary` 本身，无正文。

注意其中两条内容已过期/与现行决策冲突（`sites-submission-open` 宣称"趣站分享投稿功能开放"，而趣站分享已取消；`community-channels-open` 称"八大社区入口"，现为 5 个），合并时须决策：静态回退是删除、改写还是由新 CMS 首批文章替代——**不要原样并入新 CMS**。

### 5.2 `database/` 种子文件

- `grep -rn "INSERT INTO articles" database/`：**零命中**。没有任何 SQL 种子向旧 `articles` 表写数据。
- 与文章相关的种子只有：`database/cms/sample-drafts.json`（新 CMS 样稿，Phase A 产物）与 `docs/drafts/`（7 篇样稿 JSON+Markdown）。旧体系无种子、无初始文章——与 §4 本地 0 行一致。

## 6. 合并实施前必须复核的待定项（本基线发现、非本文任务范围）

1. 旧 `articles` 表的 `category`/`status` 枚举与新 `cms_articles` 的是否一致（本地 0 行无法验证，须读建表语句逐字段对）。
2. 新前台 `/[locale]/articles/**` 与旧 `/news/**` 301 并存：`/news` 301 到社区，`/articles` 是新文章列表，两者关系须在合并方案中写明（是否保留 `/news` 301）。
3. 新 CMS 后台 `/admin/articles` 未进导航（§1.2），合并完成前不要提前切导航。
4. 76 篇月度选题/关键词库（`docs/TOPIC_BANK_202612.md`、`docs/KEYWORD_BANK_202612.md`）与 `cms_article_topics` / `cms_article_keywords` 的导入口径（`import/route.ts`）是否已对齐。
5. 线上 D1 的 `articles` / `article_translations` 行数未知——本地为 0 不代表线上为 0，迁移方案须以线上实测为准。
