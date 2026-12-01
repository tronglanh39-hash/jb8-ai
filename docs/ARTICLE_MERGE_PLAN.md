# JB8.ai 文章系统合并方案（ARTICLE_MERGE_PLAN）

> 设计文档，仅调研与设计；不改代码、不部署、不写线上 D1。
> 制定日期：2026-11-28。用户已定夺：**旧公告体系（`articles` / `article_translations`）与新文章 CMS（`cms_*`）合并成一套**。
> 依据文件（本次实查原文）：`database/d1-schema.sql` L222–247、`database/cms/migration-001-articles.sql`、
> `database/cms/sample-drafts.json`、`docs/drafts/*.json`（7 篇）、`lib/cms-articles.ts`、`lib/cms-store.ts`、
> `lib/content.ts`、`lib/completeness.ts`、`lib/legal-content.ts`、`app/api/admin/articles/*`（5 个路由文件）、
> `app/api/admin/cms-articles/**`、`app/api/admin/cms-topics/*`、`app/api/admin/cms-keywords/*`、`app/api/cms-articles/**`、
> `app/admin/sites/page.tsx`、`app/admin/articles/**`、`app/[locale]/articles/*`、`app/api/content/route.ts`、
> `app/sitemap.ts`、`lib/data/sites.ts`（NEWS / ANNOUNCEMENTS）、`tests/cms-articles.test.ts`、
> `docs/CMS_GAP_ASSESSMENT.md`、`docs/SITE_RESEARCH_20261128.md`（如有引用以实查文件为准）。
> 工作区现状（`git status`，2026-11-28 实测）：并行“全盘前后台对应核查”轮次未提交，大量文件处于已修改未提交状态，HEAD 为 `e0f951d`。

---

## 0. 引用清点（合并下线 / 改读的全部依据）

逐条 grep 全仓库所得。凡标“零外部调用”均指除定义文件自身外无其他文件引用。

### 0.1 旧管理 API `api/admin/articles` 的调用点

| 位置 | 用途 |
|---|---|
| `app/admin/sites/page.tsx:63`（注释） | 说明翻译接 `PUT /api/admin/articles/[id]/translations` |
| `app/admin/sites/page.tsx:107` | `loadArticles()`：`GET /api/admin/articles?…` 列表（q / status / deleted / 分页） |
| `app/admin/sites/page.tsx:151–152` | `submitArt()`：有 `artEdit` 则 `PATCH /api/admin/articles/{id}`，否则 `POST /api/admin/articles` |
| `app/admin/sites/page.tsx:162` | `batchArt()`：`POST /api/admin/articles/batch`（publish / archive / draft） |
| `app/admin/sites/page.tsx:171` | `loadArticleTranslations()`：`GET /api/admin/articles/{id}/translations` |
| `app/admin/sites/page.tsx:200` | `saveArticleTranslation()`：`PUT /api/admin/articles/{id}/translations` |
| `app/admin/sites/page.tsx:221` | `doConfirm()`：`DELETE /api/admin/articles/{id}`（软删除） |
| `app/admin/sites/page.tsx:235` | `PageHead` source 文案 `D1 · /api/admin/fun-sites · /api/admin/articles` |
| `app/admin/sites/page.tsx:393` | 已删除文章“恢复”按钮：`POST /api/admin/articles/{id}/restore` |
| `app/api/admin/articles/route.ts` 等 5 个路由文件自身 | 定义（见 §4） |
| `tests/platform-rewards.test.ts:181,185` | 测试 import 旧 `route` 与 `translations/route`，POST 新建公告 + PUT 英文翻译，断言 `article_translations` 行 |
| `tests/admin-api.test.ts:207–208` | 测试 import 旧 `route` 与 `batch/route`，断言新建 201、批量归档 `succeeded=1` |
| `lib/legal-content.ts:8,15` | 注释：`PUT /api/admin/articles/[id]/translations` 发布对应语言行时法律页即刻生效（详见 §0.4） |

结论：旧管理 API 的**唯一生产调用方是 `app/admin/sites/page.tsx` 的 articles 标签页**；其余为测试。无其他页面、组件或前台调用。

### 0.2 旧前台读路径 `d1Articles` / `d1Article` / `getArticles` / `getArticle` / `getContent("articles")`

| 标识 | 位置 | 用途 |
|---|---|---|
| `d1Articles` | `lib/content.ts:587` 定义；`:777`（`getArticles` 内）、`:796`（`getArticle` 内）调用 | 读 `articles` + `article_translations` 已发布行（`status='published'`，`deleted_at IS NULL`，`published_at DESC`） |
| `d1Article` | `lib/content.ts:619` 定义；`:794`（`getArticle` 内）调用 | 同上，按 slug 单篇 |
| `getArticles` / `getArticle` | `lib/content.ts:773,786` 定义 | 对外出口；D1 无文章时回退静态 NEWS/公告（见 §5） |
| `getContent("articles")` | `lib/content.ts:984` case 分支 | 通用入口；**全仓库零外部调用**（`getContent(` 的调用方 grep 为空） |
| `getArticles` / `getArticle` | — | **全仓库零外部调用**（`app/`、`components/` 均无引用；首页“资讯精选”已改为官方置顶帖 `getOfficialPosts`，不走文章） |

结论：旧前台读路径实质上已无生产调用方，仅剩公开接口 `/api/content?type=articles`（见 §0.3）还在提供它。

### 0.3 公开接口 `/api/content?type=articles`

- 定义：`app/api/content/route.ts:85`，直接 SQL 读 `articles LEFT JOIN article_translations`（已发布行覆盖标题/正文），无 D1 时 `fallback()` 对 `articles` 返回 `{ items: [] }`（注意：无 D1 时**不**回退静态 NEWS，与 `lib/content.ts` 的回退口径不一致）。
- 调用方：**全仓库零前端调用**（grep `api/content` 仅命中 `app/admin/platforms/page.tsx:394` 的提示文案文字与 `lib/content.ts` 的约定注释）。即它是事实上的公开兼容接口，无已知内部消费方，但不能排除外部调用。
- 合并处理：**保留路由与 `?type=articles` 参数，改读统一表**（见 §4.4）；响应字段保持 `a.* + t_title/t_body` 覆盖形态。

### 0.4 `lib/legal-content.ts` 对旧文章体系的引用（单独说明）

这是合并中最关键的外部依赖——法律页不是“文章列表”的附属功能，而是**直接读旧表**的独立功能：

| 位置 | 内容 | 合并影响 |
|---|---|---|
| `lib/legal-content.ts:5,600`（注释 + 函数头） | 取文优先级：`article_translations` 已发布行优先，无行回退本文件九语言全文 | 注释与 SQL 必须同步改读统一表，否则注释与实现脱节 |
| `lib/legal-content.ts:619–626`（`getLegalContent`） | `SELECT … FROM articles a LEFT JOIN article_translations t … WHERE a.slug=? AND a.status='published' AND a.deleted_at IS NULL` | 改读 `cms_articles` + `cms_article_translations`；注意新表无 `title/body` 主字段，标题/正文取翻译行的 `h1`/`body_markdown`（见 §4.5）；内置 slug 仅已发布翻译行才覆盖、无行回退内置全文的口径保持 |
| `lib/legal-content.ts:641–656`（`getLegalContent` 动态 slug 分支） | 无当前语言翻译时回退 en 翻译，再回退文章原文（`a_title/a_body`） | 新模型下“文章原文”不存在，第三级回退改为：当前语言 → en 翻译 → **zh-CN 翻译行**（迁移时旧原文已提升为 zh-CN 行，见 §3）；内置 slug 仍不取原文 |
| `lib/legal-content.ts:675`（`getLegalSlugs`） | `SELECT DISTINCT slug FROM articles WHERE category='legal' AND status='published' AND deleted_at IS NULL` | 改读统一表；**前提是新 category CHECK 必须包含 `legal`**（见 §1.4），否则动态法律页功能直接丢失 |
| `lib/legal-content.ts:709–712`（`getLegalTitles`） | 两表 JOIN 取 `t_title/te_title/a_title`，内置页仅已发布翻译覆盖标题，动态页三级回退 | 同上改读；`a_title` 回退级改为 zh-CN 翻译标题 |
| `lib/legal-content.ts:8,15`（注释） | 称后台入口为「资讯管理 → 资讯文章」与 `PUT /api/admin/articles/[id]/translations` | 注释随后台入口迁移改写为 `/admin/articles` 与新翻译接口 |
| 调用方 | `app/[locale]/legal/[page]/page.tsx:8,28–29,44,47`（`getLegalContent/getLegalSlugs/getLegalTitles`）、`app/[locale]/layout.tsx:18,118,122`（页脚 `getLegalTitles`） | 调用方只依赖 `lib/legal-content.ts` 的函数签名，改表不改签名即可零改动 |
| 测试 | `tests/i18n-b-account-legal.test.ts:10,268–300`（直接 `INSERT INTO articles/article_translations` 验证已发布行优先、草稿不生效、无行回退内置全文）、`tests/f2-backend-gaps.test.ts:108,325`（N13：`legal` 分类新文章可渲染并收录进标题表与 slug 表，`afterAll` 清理旧表行） | 两文件必须同步改写为新表插入，否则合并后测试即失败；这是回归门禁的一部分（见 §6.3） |

### 0.5 其余 `article_translations` / `articles` 表引用

| 位置 | 用途 |
|---|---|
| `database/d1-schema.sql:222–247` | 旧两表定义（见 §1） |
| `app/api/admin/articles/[id]/translations/route.ts:24,46,57,66,69` | 旧翻译读写 + 审计（`article.translation.upsert`） |
| `lib/completeness.ts:129–132` | `articleCompleteness` 读旧翻译表（见 §4.6） |
| `lib/content.ts:596,629` | `d1Articles/d1Article` 的 JOIN |
| `app/api/content/route.ts:85` | 见 §0.3 |
| `tests/platform-rewards.test.ts:188` | 断言旧翻译行标题 |
| `docs/CMS_GAP_ASSESSMENT.md:10–12` | 命名冲突说明（旧表存在是新表用 `cms_` 前缀的原因） |
| `database/cms/migration-001-articles.sql:3–5` | 注释：旧表不动、新表用 `cms_` 前缀 |

### 0.6 与文章相关、但**不**依赖旧表的引用（合并时不动）

| 位置 | 说明 |
|---|---|
| `app/sitemap.ts` | **不收录文章**（只含首页、`/apps`、4 类目、`/community`、平台详情；引用 `getPlatforms`）；合并后是否收录文章见 §4.7（建议项，非阻塞） |
| `app/api/news-comments/*` | 按文章 slug 挂接评论，只校验 slug 非空与格式，**不读文章表**；slug 保持不变则评论不丢（见 §3.5） |
| `app/[locale]/news/*` | 工作区已删除（`git status` 显示 `D app/[locale]/news/page.tsx`、`D app/[locale]/news/[slug]/page.tsx`）；旧 `/news/**` 301 到 `/community`，与合并无关 |
| `lib/completeness.ts: platformCompleteness` 的 `announcements` 组 | 读 `platform_announcements` 表（平台公告），与 `articles` 无关，不受合并影响 |
| `app/admin/AdminShell.tsx:157,164` | 导航子链接 `/admin/sites?tab=fun`（趣分享）与 `/admin/sites?tab=articles`（资讯公告）；**无 `/admin/articles` 菜单项**（新页目前只能直链进入，见 §4.7） |

---

## 1. 模型对照

### 1.1 旧表字段 × 新表字段逐行对照

#### `articles` → `cms_articles`

| 旧字段（`articles`） | 类型 / 约束 / 默认 | 新表对应 | 合并去向 |
|---|---|---|---|
| `id` TEXT PK | 主键 | `cms_articles.id` TEXT PK | **保留**：迁移时原值照搬，不重新编号。理由：`audit_logs.entity_id` 与旧翻译表外键都指向该 id；新 id 前缀为 `cmsart`、旧为 `art`，均为 TEXT，无冲突。 |
| `slug` TEXT NOT NULL UNIQUE | 唯一 | `cms_articles.slug` TEXT NOT NULL UNIQUE | **保留**：原值照搬。冲突处理见 §3.5。 |
| `title` TEXT NOT NULL | 主字段标题 | 新主表**无此列** | **映射**：拆入翻译行。旧原文提升为 `zh-CN` 翻译行：`h1 = title`、`seo_title = title`（≤70 字；超长清单见 §3.6）、`meta_description` = 正文前 160 字（见 `body` 行）。理由：旧模型以主表标题为正文，`lib/content.ts` 与 `lib/legal-content.ts` 均以“无翻译行时用原文”为准，原文是事实上的 zh-CN 源文本；后台 `app/admin/sites/page.tsx` 在 zh-CN 无翻译行时也是用原文预填。 |
| `body` TEXT NOT NULL DEFAULT `''` | 主字段正文 | 新主表**无此列** | **映射**：旧原文 → 同上 `zh-CN` 行 `body_markdown = body`；旧翻译行各语言 `body` → 对应语言行 `body_markdown`。 |
| `category` TEXT NOT NULL DEFAULT `'announcements'` | **无 CHECK，自由文本** | `cms_articles.category` TEXT NOT NULL DEFAULT `'news'`，CHECK 限定 7 值 | **映射 + 扩 CHECK**：见 §1.4。`announcements` 与 `legal` 必须进入新 CHECK；其他自由文本值先 `SELECT DISTINCT category` 列出逐值裁定（未知值默认进 `news` 并记入迁移报告）。 |
| `cover_color` TEXT NOT NULL DEFAULT `'#7C5CFF'` | 封面色 | 新表**无此列** | **丢弃**。理由：新模型以 `featured_image` 头图为准，前台文章列表/详情均不渲染封面色；后台新表单无此字段。迁移前 D1 全量备份已含该列值，可追溯；迁移报告列出非默认值行数备查。不建议为它加列（每加一列都是永久 schema 负担）。 |
| `status` TEXT NOT NULL DEFAULT `'draft'` CHECK `('draft','published','archived')` | 三态 | `cms_articles.status` CHECK 六态 | **映射**：见 §1.2。 |
| `published_at` TEXT NULL | 发布时间 | `cms_articles.publish_at` TEXT NULL | **保留**：原值照搬（列名 `published_at` → `publish_at`）。注意新 `publish_at` 只在发布流转时写，迁移直接复制，不重算。 |
| `deleted_at` TEXT NULL | 软删除 | 新表**无此列** | **保留（加列）**：统一表新增 `deleted_at TEXT` 列（见 §3 M2），旧值照搬。理由：软删除+恢复是旧功能（§6.3 回归项），且 `platforms` / `fun_sites` 均有 `deleted_at` 惯例；新 CMS 现状**无** DELETE/restore 接口（缺口，见 §4.2），合并时一并补齐。加列后前台 `getPublishedCmsArticles` 与 `getPublishedCmsArticleBySlug` 必须补 `deleted_at IS NULL` 条件，否则已删除文章会复活。 |
| `created_by` TEXT NULL | — | 同名列 | **保留**：照搬。 |
| `updated_by` TEXT NULL | — | 同名列 | **保留**：照搬。 |
| `created_at` / `updated_at` TEXT NOT NULL DEFAULT `datetime('now')` | — | 同名列 | **保留**：照搬。 |
| — | — | `author` TEXT NOT NULL DEFAULT `''` | 新字段：旧表无作者。迁移填 `'JB8.ai 编辑部'`（与旧前台 `lib/content.ts` 硬编码作者、`ArticleForm.EMPTY_ARTICLE` 默认作者一致；新表默认 `''`，前台已有 `article.author \|\| "JB8.ai 编辑部"` 回退）。 |
| — | — | `featured_image` / `image_alt` TEXT NOT NULL DEFAULT `''` | 新字段：旧公告无头图，填 `''`。 |
| — | — | `affiliate_disclosure` / `risk_disclosure` TEXT NOT NULL DEFAULT `''` | 新字段：旧公告无披露，填 `''`。法律页文章不展示披露区（`getLegalContent` 只取标题/正文），无影响。 |
| — | — | `platform_card_slug` TEXT NOT NULL DEFAULT `''` | 新字段：填 `''`。 |
| — | — | `scheduled_at` / `expires_at` / `last_verified_at` TEXT NULL | 新字段：填 `NULL`。旧发布是即时发布，无排期概念。 |
| — | — | `view_count` / `click_count` INTEGER NOT NULL DEFAULT 0 | 新字段：填 `0`。旧文章无浏览统计，无数据可迁，不是“丢失”。 |

#### `article_translations` → `cms_article_translations`

| 旧字段 | 类型 / 约束 / 默认 | 新表对应 | 合并去向 |
|---|---|---|---|
| `article_id` TEXT NOT NULL REFERENCES `articles(id)` | 外键 | `cms_article_translations.article_id` REFERENCES `cms_articles(id)` | **保留**：随文章 id 照搬。 |
| `locale` TEXT NOT NULL | — | 同名 | **保留**：照搬。主键仍为 `(article_id, locale)`。 |
| `title` TEXT NOT NULL DEFAULT `''` | 译文标题 | 新表**无 `title` 列** | **映射**：`h1 = title`，`seo_title = title`（超 70 字者见 §3.6 清单）。 |
| `body` TEXT NOT NULL DEFAULT `''` | 译文正文 | 新表**无 `body` 列** | **映射**：`body_markdown = body`。旧正文为纯文本分段，新渲染 `renderMarkdownToHtml` 只处理 H1–H3/列表/粗体/链接并转义 HTML，纯文本可安全渲染（段落化）。 |
| `status` TEXT NOT NULL DEFAULT `'draft'` CHECK `('draft','reviewed','published')` | 三态 | 同名同 CHECK | **保留**：同名同值，直接复制。映射见 §1.3。 |
| `reviewed` INTEGER NOT NULL DEFAULT 0 | 布尔位 | 新表**无此列**，改为 `reviewed_by` TEXT NULL / `reviewed_at` TEXT NULL | **映射（有损，需注明）**：`reviewed=1` 只能证明“曾被审阅/发布”，旧表无审核人、无审核时间，无法还原。迁移置 `reviewed_by=NULL, reviewed_at=NULL`，并在迁移报告注明“审核人不可考（旧模型未记录）”。注意旧 PUT 的语义是 `reviewed = (status='published' ? 1 : 0)`，即该位与发布耦合，不是独立审核动作；新模型 `reviewed_by` 仅在 PUT `status='published'` 时写 `user.email`。 |
| `updated_at` TEXT NOT NULL DEFAULT `datetime('now')` | — | 同名 | **保留**：照搬。 |
| — | — | `seo_title` / `meta_description` / `h1`（见上） | 由旧 `title` 派生；`meta_description` 旧翻译行无对应字段，填正文前 160 字（纯文本截取，去首尾空白；Markdown 标记极少，旧正文基本是纯文本）。 |
| — | — | `faq_json` / `keywords_json` / `longtail_json` / `internal_links_json` / `external_sources_json` TEXT NOT NULL DEFAULT `'[]'` | 新字段：填 `'[]'`。 |
| — | — | `search_intent` TEXT NOT NULL DEFAULT `''` | 新字段：填 `''`。 |

### 1.2 文章状态机映射：旧三态 → 新六态

新状态机（`lib/cms-articles.ts` `TRANSITIONS`）：

```
draft → in_review → scheduled → published → withdrawn → draft
                ↘ published ↗        ↘ rejected → draft
in_review → draft / rejected / scheduled / published
scheduled → published / withdrawn / draft
```

| 旧状态 | 新状态 | 依据 |
|---|---|---|
| `draft` | `draft` | 同名同义。 |
| `published` | `published` | 同名同义。`publish_at` 保留。但须满足新模型“发布须至少一个语言版本已发布”的不变式：迁移时对无已发布翻译行的已发布旧文章，把原文提升为 `zh-CN` 已发布行（见 §3.4），否则它在新前台只剩 slug 标题。 |
| `archived` | `withdrawn` | 语义最接近：下线/撤回。旧 `archived` 由批量“归档”与 PATCH 置位，含义是“曾发布、现不公开”；新模型中与之对应的唯一公开下线态就是 `withdrawn`（`published → withdrawn` 是唯一撤回路径）。`publish_at` 保留，可追溯曾发布时间。备选 `archived → draft` 被否决：会把已归档文章变回可提交审核的草稿，语义错误且会在后台列表里重新出现为待办。 |

行为变化（须写入回归清单与用户可见说明）：

- 旧 PATCH 可在三态间任意跳转；新 PATCH 强制 `canTransition`，`published → draft` 不再允许（须先 `withdrawn` 再回 `draft`）；旧批量“转草稿”对已发布文章将逐条失败并注明原因（见 §4.2 新 batch 语义）。
- 旧 POST 可直接建 `published` 文章；新 POST 恒为 `draft`，须走 `draft → in_review → published/scheduled`。迁移的已发布行由 SQL 直接写状态，不走 API，不受此限。
- 新模型 `published` 文章的撤回、退回均写 `cms_article_reviews` 审核记录；旧 `archived` 行迁移时**不**补审核记录（无审核人可写），迁移报告注明。

### 1.3 翻译状态映射：旧三态 → 新三态

| 旧 `article_translations.status` | 新 `cms_article_translations.status` | 说明 |
|---|---|---|
| `draft` | `draft` | 同值直拷。 |
| `reviewed` | `reviewed` | 同值直拷。 |
| `published` | `published` | 同值直拷。前台覆盖口径不变：仅 `status='published'` 的翻译行覆盖正文（`lib/content.ts` 与 `lib/cms-store.ts` 的 `getPublishedTranslation` 均要求已发布行；回退链均为 请求语言 → zh-CN → en）。 |

### 1.4 旧分类 `announcements` 的去向

问题：旧 `category` 无 CHECK、默认 `'announcements'`；新 `cms_articles.category` CHECK 限定 7 值（`news / cex-review / dex-review / casino-review / platform-review / tutorial / community-feature`），无 `announcements`，也无 `legal`。

**方案（推荐）：扩 CHECK，不映射丢弃。**

- 合并迁移建统一表时，category CHECK 直接写 9 值：7 个新分类 + `announcements`（站内公告）+ `legal`（法律页）。
- 同步改 `lib/cms-articles.ts` 的 `CMS_CATEGORIES` 与 `CMS_CATEGORY_LABELS`（加 `announcements: "站内公告"`、`legal: "法律页"`），以及 `app/admin/articles/ArticleForm.tsx` 的 `CMS_CATEGORIES` 选项。`cms_article_keywords` / `cms_article_topics` 的 `category` 列无 CHECK，不受影响。
- 前台 `/[locale]/articles` 列表的分类筛选 chips 遍历 `CMS_CATEGORIES`：`announcements` 正常出现；`legal` **不**应出现在文章列表——法律页由 `/legal/<slug>` 承载，建议公开列表/详情查询加 `a.category != 'legal'` 排除（见 §4.4），后台列表保留 `legal` 筛选（法律页的新建/编辑入口就在后台文章库）。
- `lib/content.ts` 的 `source` 规则保留：`category='announcements'` → `"官方公告"`，其余 → `"JB8.ai 编辑部"`。

被否决的备选：

- B. `announcements → news` 映射：丢信息。前台无法再区分官方公告与资讯；`getLegalContent` 的动态页依赖 `category='legal'`，该映射救不了 `legal`，仍须扩 CHECK，等于两头不讨好。
- C. 另建 `is_announcement` 布尔列：多一列永久负担，且 `legal` 仍须进 CHECK，不如直接扩 CHECK。

### 1.5 其余旧字段去向小结

- `cover_color`：**丢弃**（见 §1.1；新模型以头图为准；备份可追溯）。
- `deleted_at`：**保留**，统一表新增 `deleted_at TEXT` 列并补 DELETE/restore 接口（见 §1.1、§3 M2、§4.2）。
- `reviewed` 布尔位：**有损映射**为 `reviewed_by/reviewed_at = NULL`（见 §1.1；旧位与发布耦合、无审核人可考）。

---

## 2. 统一表命名决策

### 2.1 建议：继续用 `cms_` 前缀（`cms_articles` 等 6 张表），不改回 `articles`

| 维度 | 保留 `cms_` 前缀（建议） | 改回 `articles` 命名 |
|---|---|---|
| 代码改动量 | 只改 SQL 层与读路径指向：路由、lib、页面、测试里已有的 `cms_articles` / `cms_article_translations` 引用**全部不用动**；新增的是迁移 SQL 与少量字段（`deleted_at`、扩 CHECK） | 6 张表名 + 全部 SQL 字符串 + `lib/cms-store.ts`、`lib/cms-articles.ts`、全部 cms 路由、后台页、测试、文档中 `cms_*` 字样全部重命名（粗估 30+ 文件、上百处引用）；`audit_logs` 历史记录的 `entity='cms_articles'` 与新名不一致，审计按实体过滤会断代 |
| D1 / SQLite 改名风险 | 无改名操作。唯一的结构变更是 `cms_articles` 重建（为扩 CHECK 与加 `deleted_at`，见 §3 M2），表名不变，外键 `REFERENCES cms_articles(id)` 不受影响 | 需 `ALTER TABLE cms_articles RENAME TO articles`，但目标名已被旧表占用，须先处理旧表（改名备份或 DROP）；SQLite 的 `RENAME` 会自动更新外键/触发器/视图中的表名（`legacy_alter_table=OFF` 时），但 D1 上的实际行为须实测验证，且 6 张表环环相扣（`cms_article_translations` → `article_translations` 同样撞名），一步错即全库引用错乱 |
| 旧表处置 | 旧表改名备份 `articles_legacy_20261128` 后观察，DROP 条件见 §2.2；回滚只需改回读路径指向旧表 | 旧表必须先让位（改名或 DROP），回滚路径更复杂 |
| 语义清晰度 | `cms_` 前缀明确表示“内容 CMS 统一表”，与 `platforms` / `fun_sites` / `communities` 的业务表区分开；旧 `articles` 之名已与“站内公告”强绑定，改回反而混淆 | 名字更短，但与已删除的 `/news`、旧公告心智重叠，且 `cms_article_topics` / `cms_article_keywords` 等配套表若不同步改名会更乱 |
| 未来扩展 | 选题/关键词/审核/统计 4 张配套表本就无旧表可撞，保留前缀全套一致 | 若只改主表不改配套表，命名体系分裂；全改则改动量再翻倍 |

### 2.2 旧表的处置：保留作遗产 → 改名备份 → DROP（三段式）

- **第一阶段（合并部署时）：保留。** 旧 `articles` / `article_translations` 不动，不 DROP、不改结构。作用：回滚锚点（读路径可一键指回）、计数核对的对照源。
- **第二阶段（回归通过后）：改名备份。** `ALTER TABLE articles RENAME TO articles_legacy_20261128;` 同理 `article_translations_legacy_20261128`。改名前确认：无任何代码引用旧表名（grep 零命中，测试除外且测试已改写）；D1 导出备份已存档。改名后观察至少一个发布周期，期间只读。
- **第三阶段（DROP）：前置验证条件（全部满足方可执行，缺一不可）**
  1. §3 M5 计数核对全部通过，且有书面核对记录（旧表行数 = 新表迁移行数 + 冲突跳过数 + 软删除行数，逐项对得上）；
  2. §6.3 回归清单全部通过，含法律页 7 内置 slug + 动态 `legal` 页、`articleCompleteness` 提示、批量操作；
  3. D1 全量导出备份已存档（含旧表数据），且备份文件可恢复验证（至少做过一次恢复演练或导出行数核对）；
  4. 线上观察期内（建议 ≥7 天）无与文章相关的 500/404 异常、无用户报障；
  5. `audit_logs` 中 `entity='articles'` 的历史记录已确认无需随表迁移（审计表独立，不随旧表 DROP 而删除）；
  6. 用户（或总协调人）书面确认 DROP。
- DROP 语句（仅在满足上述条件后、单独一次部署中执行，**不在合并迁移文件里**写 DROP 旧表）：
  `DROP TABLE IF EXISTS articles_legacy_20261128; DROP TABLE IF EXISTS article_translations_legacy_20261128;`

---

## 3. 迁移步骤

### 3.1 总原则

- 迁移文件编号：主编号已用到 `migration-029`（`database/migration-029-f3-data-fixes.sql`），故合并迁移用 **`database/migration-030-articles-merge.sql`**（推荐，与 `wrangler d1 execute --remote --file=` 的主应用顺序一致；不沿用 `database/cms/` 自编号，避免两套编号并行）。文件内分步注释编号 M0–M8，每步可独立执行、独立核对。
- 只做加法与数据复制，不在合并迁移里 DROP 旧表（DROP 见 §2.2 第三阶段）。
- 时间字段一律 ISO 8601 UTC 文本；`INSERT … SELECT` 逐表执行，每步立即计数核对；D1 `execute --file` 按批执行，单步失败不继续。
- 实施前冻结后台文章写操作窗口（公告新建/编辑/翻译发布暂停），或至少在 M1 快照后禁止写入直至 M5 核对通过；冻结期由总协调人通知用户。

### 3.2 迁移前快照（M1，只读 SQL，执行后记录数值）

```sql
-- 文章主表
SELECT status, COUNT(*) FROM articles GROUP BY status;
SELECT COUNT(*) FROM articles WHERE deleted_at IS NOT NULL;          -- 软删除行数
SELECT COUNT(*) FROM articles WHERE deleted_at IS NULL;
SELECT category, COUNT(*) FROM articles GROUP BY category;           -- 自由文本值全量清单
SELECT slug FROM articles ORDER BY slug;                             -- slug 清单导出存档
-- 翻译表
SELECT COUNT(*) FROM article_translations;
SELECT locale, status, COUNT(*) FROM article_translations GROUP BY locale, status;
SELECT COUNT(*) FROM article_translations WHERE LENGTH(title) > 70;  -- 超长 seo_title 清单
-- 法律页
SELECT slug, status FROM articles WHERE category = 'legal';
SELECT slug FROM articles WHERE slug IN ('about','terms','privacy','risk','cookies','affiliate-disclosure','disclaimer');
-- 已发布但无已发布翻译（须提升原文，见 §3.4）
SELECT a.id, a.slug FROM articles a WHERE a.status='published' AND a.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM article_translations t WHERE t.article_id=a.id AND t.status='published');
-- slug 冲突：旧 slug 与新 slug 命名空间是否冲突
SELECT a.slug FROM articles a JOIN cms_articles c ON c.slug = a.slug;
SELECT COUNT(*) FROM cms_articles;                                   -- 新表现有行数（样稿/测试导入）
SELECT COUNT(*) FROM cms_article_translations;
```

### 3.3 统一表结构变更（M2）

SQLite / D1 的 ALTER 限制（决定本节做法）：`ALTER TABLE` 只能改名、加列（须带 DEFAULT 或可空）、删列；**不能修改 CHECK 约束、不能改列类型**。因此：

1. `ALTER TABLE cms_articles ADD COLUMN deleted_at TEXT;`（可空，无 DEFAULT 要求，可直接加）。
2. 重建 `cms_articles` 以扩 category CHECK（9 值）——新表结构与现 `cms_articles` 完全一致，仅 `category` CHECK 改为
   `CHECK (category IN ('news','cex-review','dex-review','casino-review','platform-review','tutorial','community-feature','announcements','legal'))`，并含新增的 `deleted_at TEXT` 列；同步重建 4 个索引（`idx_cms_articles_status`、`idx_cms_articles_category`、`idx_cms_articles_scheduled`、`idx_cms_articles_publish`）。步骤（SQLite 标准重建流程，表小、无锁表风险）：
   ```sql
   CREATE TABLE cms_articles_new ( ... );            -- 新 CHECK + deleted_at 列
   INSERT INTO cms_articles_new SELECT ... FROM cms_articles;  -- 含 deleted_at（新表该列为空时用 NULL）
   DROP TABLE cms_articles;
   ALTER TABLE cms_articles_new RENAME TO cms_articles;
   CREATE INDEX ...;                                  -- 4 个索引重建
   ```
   注意：`cms_article_translations` / `cms_article_reviews` / `cms_article_stats` 的 `REFERENCES cms_articles(id)` 指向表名不变，RENAME 后引用关系保持（实施前先在本地 `node:sqlite` 内存库实测重建流程，断言外键声明与索引完整；D1 默认不强制外键执行，但声明须正确）。
3. `cms_article_translations` 等 5 张表**不**重建（无 CHECK 要改；`category` 无 CHECK 的两张表不受影响）。

### 3.4 数据复制（M3–M4，SQL 草案见附录 A）

- **M3 主表复制**：`INSERT INTO cms_articles (…) SELECT … FROM articles`，逐行映射：
  - `id/slug/created_by/updated_by/created_at/updated_at` 照搬；`published_at → publish_at`；
  - `status`：`CASE WHEN status='archived' THEN 'withdrawn' ELSE status END`；
  - `category`：`announcements` / `legal` 原值保留；其余自由文本值按 M1 清单逐值裁定（未知值 → `'news'`，并记入迁移报告）；
  - `author='JB8.ai 编辑部'`，`featured_image/image_alt/affiliate_disclosure/risk_disclosure/platform_card_slug=''`，`scheduled_at/expires_at/last_verified_at=NULL`，`view_count/click_count=0`，`deleted_at` 照搬。
  - **slug 冲突处理**：M1 的冲突查询若返回行，**不自动改名、不跳过、不覆盖**。冲突行先输出清单由人工裁定（旧公告 slug 与新文章 slug 同属 `/[locale]/articles/<slug>` 命名空间——新前台只有这一条详情路由，slug 必须全局唯一）。人工裁定选项：(a) 新文章改 slug（须同步改其翻译行无关、改样稿/外链）；(b) 旧公告改 slug（须同步改 `news-comments` 的评论挂接——评论按 slug 存，无级联，改 slug 即丢评论关联，须评估）；(c) 冲突旧公告为已删除/已归档行，裁定废弃。裁定结果写入迁移报告附表后，再对无冲突行执行 M3，冲突行按裁定逐行处理。预期冲突概率低（旧公告 slug 多为 `welcome-to-jb8`、`risk-disclosure` 等站内词，新文章 slug 多为 `<平台>-review-2026` 形态），但必须先查后迁。
- **M4 翻译复制**（两步）：
  1. 旧翻译行复制：`INSERT INTO cms_article_translations (…) SELECT article_id, locale, title AS seo_title, title AS h1, substr(body,1,160) AS meta_description, body AS body_markdown, '[]' × 5, '' AS search_intent, status, NULL AS reviewed_by, NULL AS reviewed_at, updated_at FROM article_translations`（`reviewed` 位丢弃，见 §1.1）。
     - 冲突：同一 `(article_id, locale)` 在新表已存在时（仅当 M3 的 slug 冲突导致文章 id 复用时才可能；正常路径下新表无旧文章 id，不冲突）——用 `ON CONFLICT DO NOTHING` 并记入报告，人工核对。
  2. 原文提升：对**无任何翻译行**的旧文章，生成一行 `zh-CN` 翻译行（`seo_title=h1=title`，`meta_description=substr(body,1,160)`，`body_markdown=body`，`status` = 文章已发布则 `'published'` 否则 `'draft'`）。这是 §1.2“已发布文章须有已发布翻译行”不变式的关键：旧模型下已发布文章即使零翻译行也能靠原文展示，新模型下无已发布翻译行则详情页只剩 slug 标题、列表页标题回退 slug。
     - 同理：已有翻译行但**无已发布翻译行**的已发布旧文章，把其 `zh-CN` 行（有则改状态、无则新建）置为 `'published'`——原文就是已发布的公开内容，提升状态不改变公开范围，只是换表述。

### 3.5 计数核对方法（M5，迁移后逐表执行，全部通过才算迁移成功）

| 核对项 | 预期关系 | SQL 要点 |
|---|---|---|
| 主表总数 | `cms_articles` 新增行数 = `articles` 总行数 − 冲突跳过数（M3 清单） | `SELECT COUNT(*) FROM articles` vs 迁移前后 `cms_articles` 差值 |
| 状态分布 | 新表 `draft/published/withdrawn` 计数 = 旧表 `draft/published/archived` 计数（同序映射） | 两表 `GROUP BY status` 对照 |
| 软删除行数 | 新表 `deleted_at IS NOT NULL` 计数 = 旧表同口径计数 | `SELECT COUNT(*) … WHERE deleted_at IS NOT NULL` |
| 分类分布 | 新表 `announcements/legal` 计数 = 旧表同口径计数；其余分类按 M3 裁定表对照 | `GROUP BY category` 两表对照 |
| 翻译总行数 | 新表新增翻译行数 = 旧翻译行数 + 原文提升新增行数（M4 第二步清单） | 迁移前后 `cms_article_translations` 差值 |
| 翻译状态分布 | 新表 `draft/reviewed/published` 计数 = 旧表同口径计数 + 提升行数（提升行计入 `published`） | `GROUP BY status` 对照 |
| 法律页 | 新表 `category='legal' AND status='published'` 的 slug 集合 = 旧表同口径集合 | 集合比对（`EXCEPT` 或应用层比对） |
| slug 唯一 | 新表无重复 slug；旧 slug 全集 ⊆ 新 slug 全集（除冲突裁定行外） | `GROUP BY slug HAVING COUNT(*)>1` 为空 |
| 抽查比对 | 随机抽 5–10 条（含 1 条 `legal`、1 条已删除、1 条 `archived`、1 条多语言）逐字段比对 `title/body/status/category/published_at/deleted_at` 与翻译行 `h1/body_markdown/status` | 人工抽查记录写入迁移报告 |
| 静态种子 | 8 条静态种子（§5）并入后，`category='announcements'` 增加 8 行（状态 `draft`），逐 slug 核对 | slug 清单比对 |

### 3.6 迁移后待办清单（SQL 不拦、人工跟进）

- `seo_title` 超 70 字行：M1 已列出清单；这些行在迁移后仍可展示（前台不校验长度），但后续在新翻译接口 PUT 为 `reviewed/published` 时 `validateSeo` 会报 70 字错——编辑须先缩短标题。清单附在迁移报告后。
- `reviewed=1` 但 `reviewed_by/reviewed_at` 为空的行：审核人不可考（见 §1.1），清单备查。
- 未知旧 `category` 值被默认进 `news` 的行：清单备查，编辑可在后台改回正确分类。
- `cover_color` 非默认值行：值已随备份保留，清单备查（不恢复）。

---

## 4. API 与路由合并清单

### 4.1 统一后保留的一套管理 API（`/api/admin/cms-articles/*`，全部 `guard("articles")` 不变）

| 路由 | 方法 | 现状 | 合并改动 |
|---|---|---|---|
| `/api/admin/cms-articles` | GET | 列表（q / category / status / locale / author / 分页） | **补参数**：`?deleted=1`（看已删除）、`?q` 扩展为 slug / 作者 / 标题（标题须 JOIN 翻译行查 `h1`，或查 `seo_title`；旧 `q` 查 `title/slug`，功能不可丢）；其余不变 |
| `/api/admin/cms-articles` | POST | 新建恒为 `draft` | 不变（旧 POST 可直接建 `published` 的能力不再提供，见 §1.2） |
| `/api/admin/cms-articles/[id]` | GET | 详情 + 翻译行 + 最近 10 条审核记录 | 不变；返回体增加 `deleted_at` 字段（SELECT 已含该列后） |
| `/api/admin/cms-articles/[id]` | PATCH | 字段编辑 + 状态机流转（`canTransition`；发布须有已发布翻译行） | 不变；`category` 校验改用扩后的 9 值 `CMS_CATEGORIES`；`status` 流转覆盖 `archived → withdrawn` 的迁移行（`withdrawn → draft` 合法） |
| `/api/admin/cms-articles/[id]` | DELETE | **缺失（新 CMS 无删除）** | **新增**：软删除（`deleted_at=now`，记审计 `cms_article.delete`，`revalidateHome` 行为与旧一致）；已删除者 404 |
| `/api/admin/cms-articles/[id]/restore` | POST | **缺失** | **新增**：`deleted_at=NULL`，记审计 `cms_article.restore`；仅已删除行可恢复 |
| `/api/admin/cms-articles/[id]/translations` | GET | 全部语言翻译行 + `locales` | **补完整性**：返回 `completeness`（改写后的 `articleCompleteness`，见 §4.6），否则旧后台“缺语言警告清单”功能丢失 |
| `/api/admin/cms-articles/[id]/translations` | PUT | upsert 一语言，SEO 校验（非 draft 时） | 不变；注意迁移行的 `seo_title` 超长者在 PUT 为 `reviewed/published` 时会被拦（见 §3.6） |
| `/api/admin/cms-articles/[id]/review` | GET/POST | 审核记录 / 通过·退回 | 不变 |
| `/api/admin/cms-articles/[id]/stats` | GET/POST | 按日统计读写 | 不变 |
| `/api/admin/cms-articles/import` | POST | 样稿导入（`parseImportBody`） | 不变；导入查重仍按 `cms_articles.slug`（合并后含旧公告 slug，冲突即整篇失败不影响其余，符合现有语义） |
| `/api/admin/cms-articles/publish-due` | GET/POST | 定时发布检查/发布 | 不变；生产 cron 鉴权方案仍待定（沿用 `docs/CMS_GAP_ASSESSMENT.md` §4 待办，不在本轮定） |
| `/api/admin/cms-articles/batch` | POST | **缺失（新 CMS 无批量）** | **新增**：动作 `publish / archive / draft`，语义映射见 §4.2；响应沿用旧格式 `{ action, results: [{id, ok, error?}], succeeded, failed }`，逐条记审计 |
| `/api/admin/cms-topics`、`[id]` | GET/POST/PATCH/DELETE | 选题库 | 不变（无旧表可撞） |
| `/api/admin/cms-keywords`、`[id]` | GET/POST/PATCH/DELETE | 关键词库 | 不变 |

### 4.2 旧路由逐条处理（全部下线，无兼容转发）

下线前提：§0 引用清点已确认旧管理 API 的唯一生产调用方是 `app/admin/sites/page.tsx` 的 articles 标签页，且该标签页随合并一并删除（§4.7）；测试改写同步进行（§6.3）。无外部消费者（`/api/content?type=articles` 另见 §4.4，不走旧管理路由）。因此**直接删除文件，不留转发 shim**——留转发只会延长双轨期，与“合并成一套”的定夺相悖。

| 旧路由 | 方法 | 处理 | 承接方 / 备注 |
|---|---|---|---|
| `/api/admin/articles` | GET | 下线（删文件） | 新列表 GET；须先补 `?deleted` 与标题搜索（§4.1），否则列表能力倒退 |
| `/api/admin/articles` | POST | 下线 | 新 POST；直接建 `published` 的能力取消（走审核流） |
| `/api/admin/articles/[id]` | GET | 下线 | 新 `[id]` GET |
| `/api/admin/articles/[id]` | PATCH | 下线 | 新 `[id]` PATCH + 翻译 PUT；注意旧 PATCH 可改 `title/body`（主表字段），新模型标题/正文在翻译行，编辑页须走翻译接口（新编辑页已如此）；`cover_color` 字段随字段丢弃（§1.1） |
| `/api/admin/articles/[id]` | DELETE | 下线 | 新增的新 `[id]` DELETE（§4.1） |
| `/api/admin/articles/[id]/restore` | POST | 下线 | 新增的新 `[id]/restore` |
| `/api/admin/articles/[id]/translations` | GET/PUT | 下线 | 新 `[id]/translations` GET/PUT；GET 须补 `completeness`（§4.1）；PUT 的 SEO 校验为新增门槛（旧 PUT 无校验，见 §3.6） |
| `/api/admin/articles/batch` | POST | 下线 | 新增的新 `batch`，动作语义重定义如下 |

**新 `batch` 动作语义（守新状态机，逐条校验，失败逐条注明原因）：**

| 动作 | 旧语义 | 新语义 |
|---|---|---|
| `publish` | 任意行直接置 `published`（首次写 `published_at`） | 仅 `in_review` 行可转 `published`，且须有已发布翻译行（否则该条失败，`error="无已发布翻译行"`）；`draft` 行失败（`error="须先提交审核"`）；成功时写 `publish_at`（首次）并记审计 |
| `archive` | 置 `archived` | 仅 `published` 行可转 `withdrawn`（`canTransition` 校验）；其余状态失败 |
| `draft` | 置 `draft` | 仅 `withdrawn / rejected / scheduled / in_review` 行可转 `draft`（`canTransition` 校验）；`published` 行失败（须先撤回） |

### 4.3 `lib/content.ts` 旧读路径去向

- `d1Articles` / `d1Article`：**改读统一表，不删除函数**（签名与 `ContentArticle` 返回形态不变）：
  - SQL 改为 `FROM cms_articles a LEFT JOIN cms_article_translations t ON t.article_id=a.id AND t.locale=? AND t.status='published' WHERE a.status='published' AND a.deleted_at IS NULL`；
  - 字段映射：`title = t.h1 || t.seo_title || a.slug`（旧逻辑是 `t_title || title`，新主表无标题，改由翻译行提供；无翻译行时回退 slug——与新前台详情页 `translation?.h1 || translation?.seo_title || article.slug` 同口径）；
  - `body = t.body_markdown`，`summary = t.meta_description || body_markdown 纯文本前 200 字`（旧 `summary=body.slice(0,200)`；新 `body_markdown` 含 Markdown 标记，`summary` 优先用 `meta_description`，避免把 `##` 截进摘要）；
  - `category` 照搬（含 `announcements` / `legal`；`source` 规则不变：`announcements → "官方公告"`，其余 → `"JB8.ai 编辑部"`；`author = a.author || "JB8.ai 编辑部"`；`publishedAt = a.publish_at ?? ""`；
  - `legal` 分类行：`getArticles` 列表应排除（法律页不在资讯列表出现），与 §1.4 的前台排除口径一致；`getArticle(slug)` 对 `legal` 行同样不返回（法律页走 `getLegalContent`）。
- `staticArticles` / `staticArticle`：**删除**（见 §5；并入后无静态回退）。
- `getArticles` / `getArticle` / `getContent("articles")`：签名不变；`getArticles` 的“库内无文章回退静态”分支删除，改为无文章返回 `[]`；`getArticle` 的“库内有文章则不回退静态”分支随静态回退一并删除。
- `ArticleRow` 接口：`title/body` 字段改为翻译行字段（`t_h1/t_seo_title/t_body_markdown/t_meta_description`），随 SQL 改写。
- 注意：`lib/content.ts` 当前工作区已被核查轮修改（`git status` 显示 `M lib/content.ts`），合并实施时以核查轮部署后的版本为基线 rebase，不得直接覆盖。

### 4.4 `/api/content?type=articles` 去向

保留路由与参数，SQL 改读统一表（与 §4.3 同口径：已发布、未删除、排除 `legal`、翻译行已发布才覆盖标题/正文）；`fallback()` 的 `articles → { items: [] }` 不变（无 D1 时仍返回空，不回退静态）。

### 4.5 `lib/legal-content.ts` 去向

- 三处 SQL（`getLegalContent` L619/641、`getLegalSlugs` L675、`getLegalTitles` L709）改读 `cms_articles` + `cms_article_translations`，函数签名不变；
- 标题/正文取翻译行 `h1` / `body_markdown`（`meta_description` 不参与法律页）；
- 动态 slug 的三级回退改为：当前语言 → en 翻译 → **zh-CN 翻译行**（迁移时旧原文已提升为 zh-CN 行，见 §3.4）；内置 slug 仍不取原文（无行回退内置全文的口径不变）；
- 文件头注释（L1–15）改写后台入口为 `/admin/articles` 与新翻译接口；`category='legal'` 须在新 CHECK 中存在（§1.4 的前置条件）。

### 4.6 `lib/completeness.ts` 去向

- `articleCompleteness`：**改读 `cms_article_translations`，函数签名与返回形态不变**。
  - 齐全口径：`status='published'` 且 `h1` 与 `body_markdown` 非空（与旧口径 `title/body` 对齐）。
  - `incomplete` 提示在原有 `title/body/status=published` 三项之外，**增加** `seo_title` / `meta_description` 缺失提示（新翻译 PUT 在 `reviewed/published` 时才校验 SEO，完整性提示提前暴露缺口）；但 `complete` 判定不纳入 SEO 字段（避免与 PUT 校验重复计算、口径打架）。
  - 调用方：新翻译 GET 返回 `completeness`（§4.1），旧调用方（旧翻译路由）随旧路由删除而消失，无其他调用方（grep 仅命中旧翻译路由与定义处）。
- `platformCompleteness` 及其 `announcements` 组：不动（读 `platform_announcements`，与本文合并无关）。

### 4.7 后台页合并

- **`/admin/articles` 为唯一入口**（列表 / new / `[id]` / `[id]/review` / topics / keywords / stats 共 7 页 + `ArticleForm.tsx`，现状已完整，无需新建页）。
- **`/admin/sites?tab=articles` 标签页删除**：`app/admin/sites/page.tsx` 删除 `articles` 分支全部代码——`Tab` 类型收窄为 `"fun" | "reports"`；删除 `Article` / `ArticleTranslationRow` / `ArticleCompleteness` 接口、`ART_EMPTY`、`artForm/artEdit/showArtForm/artSelected/reviewNote`（reviewNote 为趣站审核共用，保留趣站部分）、`loadArticles/submitArt/batchArt/loadArticleTranslations/switchTrLocale/saveArticleTranslation`、删除分支的 `doConfirm` article 部分、`LEGAL_SLUGS` 常量与法律页提示文案（迁移到新页，见下）、`PageHead` source 文案去掉 `/api/admin/articles`、`Tabs` 去掉“资讯公告”项。
- **法律页新建入口说明迁移**：旧页的 F2 N13 文案（“新建分类为 `legal` 的文章并发布翻译，即新增法律页，无需改代码”）须在 `/admin/articles/new` 或列表页以同等显著程度保留，否则该数据驱动能力会随旧页删除而“失传”。`ArticleForm` 的分类下拉须含 `legal` 与 `announcements`（§1.4）。
- **`app/admin/AdminShell.tsx` 导航**：删除 sites 菜单下“资讯公告”子链接（L164），在主菜单增加“文章 CMS”顶层项指向 `/admin/articles`（现状：新页只能直链进入，`docs/CMS_GAP_ASSESSMENT.md` §4 已记为待集成项；合并是补入口的时机）。保留“趣分享”子链接（趣站管理仍在 `/admin/sites?tab=fun`）。
- **`/admin/articles/page.tsx` 文案更新**：`PageHead` intro 中“旧站内公告仍在‘趣站资讯 → 资讯公告’管理，本页只管新文章 CMS”改为统一表述（旧公告已并入本页）；列表筛选增加 `announcements` / `legal` 分类选项与“仅看已删除”筛选（与新列表 API 的 `?deleted` 参数对应）。

---

## 5. 种子与样稿

### 5.1 `database/cms/sample-drafts.json`（2 篇）

- 内容：`bc-game-casino-review-2026`（casino-review，zh-CN 主行 + en 翻译行）与 `binance-cex-review-2026`（cex-review，zh-CN 单行）。
- 导入路径**不变**：`POST /api/admin/cms-articles/import` + `lib/cms-articles.ts parseImportBody`，导入恒为 `draft`、逐篇校验、slug 重复单篇失败不影响其余。合并后唯一变化：查重命名空间扩大（旧公告 slug 已并入同一表），导入前若命中旧公告 slug 会报“slug 已存在”——按 §3.5 的冲突裁定处理，不改导入逻辑。
- 测试 `tests/cms-articles.test.ts:173`（“样稿导入：sample-drafts.json 两篇建草稿”）不受合并影响（内存库先执行 `d1-schema.sql` 再执行 `migration-001`，合并后测试基线改为 `d1-schema.sql` + `migration-030`，见 §6.3）。

### 5.2 `docs/drafts/` 7 篇样稿 JSON（只读结构，内容不动）

| 样稿文件 | slug / 分类 / 语言 | 导入状态 | 处理 |
|---|---|---|---|
| `bc-game-review-2026.json` | `bc-game-review-2026` / casino-review / zh-CN | 可直接导入 | — |
| `bc-game-review-2026-en.json` | `bc-game-review-2026-en` / casino-review / en | 可直接导入，但注意：**它是独立 slug 的独立文章，不是 zh 篇的翻译行**（两文件无 `translations[]` 互链，作者也不同：zh 为“JB8.ai 内容运营组”，en 为“JB8.ai Content Team”）。若直接导入会得到两篇 BC.GAME 评测。建议人工裁定：改为同一 slug 的 en 翻译行并入 zh 篇（须统一作者），或接受两篇并存（前台列表出现两篇同主题评测）。合并文档不替用户裁定，列为待确认项。 | 待确认 |
| `binance-review-2026.json` | `binance-review-2026` / **`exchange-review`** / zh-CN | **不可导入** | `parseImportDraft` 会以 `category 须为 …` 拒绝（`exchange-review` 不在 7 值 CHECK 内）。改为 `cex-review`（内容确为 Binance CEX 评测）后可导入。 |
| `bitcoin-november-2026-correction-etf-outflows.json` | news / zh-CN | 可直接导入 | — |
| `how-to-use-jb8-blockchain-explorer.json` | tutorial / zh-CN | 可直接导入 | — |
| `jb8-fun-community-guide.json` | **`community`** / zh-CN | **不可导入** | `community` 不在 CHECK 内。改为 `community-feature` 后可导入。 |
| `metamask-review-2026.json` | platform-review / zh-CN | 可直接导入 | — |

共性注意事项（7 篇皆然）：

- `publish_at` 字段（如 `2026-11-28T13:00:00+08:00`）在导入时**被丢弃**：`parseImportDraft` 虽解析 `publish_at`，但 `import/route.ts` 的 `insertDraft` 并不写入 `publish_at` / `scheduled_at`，导入恒为 `draft`，须走审核流程、由 `review` 或 `publish-due` 写 `publish_at`。样稿的 `publish_at` 目前只是元信息；如需“按样稿时间排期”，须在导入后人工在编辑页填 `scheduled_at` 再提交审核。
- 顶层 `image_alt` 键（如 `bc-game-review-2026.json` 有）会被丢弃：`parseImportDraft` 只读 `image.src` / `image.alt`，不读顶层 `image_alt`。导入前须把值并入 `image.alt`，否则头图 ALT 丢失。
- 7 篇均无 `translations[]`，导入后均为单语言草稿，多语言须在编辑页逐语言补。

### 5.3 静态种子内容去向

**先纠正任务书数字：实查为 8 条，不是 4 条。** `lib/data/sites.ts`：`NEWS` 6 条（L167 起）+ `ANNOUNCEMENTS` 2 条（L232 起），合计 8 条。逐条原文如下（`summary` 即全文，旧 `staticArticles` 以 `summary` 作 `body`）：

| # | 来源 | slug | 标题 | publishedAt |
|---|---|---|---|---|
| 1 | NEWS | `multi-chain-explorer-launch` | 多链浏览器上线 | 2026-11-24T10:00:00+07:00 |
| 2 | NEWS | `platform-navigation-update` | 平台导航分类更新 | 2026-11-23T10:00:00+07:00 |
| 3 | NEWS | `community-channels-open` | 社区入口陆续开通 | 2026-11-22T10:00:00+07:00 |
| 4 | NEWS | `sites-submission-open` | 趣站投稿功能开放 | 2026-11-21T10:00:00+07:00 |
| 5 | NEWS | `nine-languages-support` | 九种语言切换上线（含阿拉伯语） | 2026-11-20T10:00:00+07:00 |
| 6 | NEWS | `security-reminder` | 账户安全提醒 | 2026-11-19T10:00:00+07:00 |
| 7 | ANNOUNCEMENTS | `welcome-to-jb8` | 欢迎来到 JB8.ai | 2026-11-24T09:00:00+07:00 |
| 8 | ANNOUNCEMENTS | `risk-disclosure` | 风险提示 | 2026-11-24T09:00:00+07:00 |

**去向（推荐）：并入统一表为公告草稿，同时删除静态回退。**

- 做法：合并迁移 M3/M4 之后追加一步（或同一迁移文件的 M4b）：8 条按 `category` 写入 `cms_articles`（NEWS → `news`，ANNOUNCEMENTS → `announcements`），`status='draft'`，`publish_at` 取原 `publishedAt`（保留原始发布时间戳，不重算），`author='JB8.ai 编辑部'`，并各生成一行 `zh-CN` 翻译行（`h1/seo_title=标题`，`body_markdown/meta_description=summary`，`status='draft'`）。
- 状态定为 `draft` 而非直接 `published`：8 条内容真实（站内公告/资讯，非编造），但未经新审核流；由编辑在后台审核后发布，符合“发布须走审核”的新模型。`publish_at` 保留原值，发布后前台按原时间排序。
- 同步删除：`lib/data/sites.ts` 的 `NEWS` / `ANNOUNCEMENTS` 数组（确认无其他引用：grep 仅命中 `lib/content.ts` 的 `staticArticles` 与类型导入），`lib/content.ts` 的 `staticArticles` / `staticArticle` 与 `getArticles/getArticle` 的静态回退分支。
- 删除回退的依据：`lib/content.ts` 头注释自述“articles 在 D1 种子流程中没有种子行（`seedIfEmpty` 只种子平台/趣站/广告/社区）”，即静态 NEWS 从未进过 D1 种子；并入统一表后，前台的事实来源只剩一张表，`getArticles` 无文章时返回 `[]`、前台显示空状态，不再“无文章时显示 2026-11-19~24 的旧资讯”。
- **不**把 8 条写进 `seedIfEmpty`：一次性迁移导入即可；进种子流程会在每次建库时与迁移重复，且 `seedIfEmpty` 的职责是平台/趣站/广告/社区种子，不扩围。
- 冲突检查：8 个 slug 均不在新文章 slug 命名空间内（新 slug 多为 `<平台>-review-2026` 形态），但仍须跑 §3.2 的 slug 冲突查询确认；其中 `risk-disclosure` 与法律页 slug `risk` 不同名，无冲突；`sites-submission-open` 所称“趣站分享投稿功能正式开放”与现状（趣分享前台入口已下线，见 `app/admin/sites/page.tsx` 提示）存在事实出入，并入为草稿后由编辑决定是否发布/改写，**不**在迁移时改写内容。
- 被否决的备选：保留静态回退——双源并存，前台“库内无文章时显示静态”与“合并成一套”直接冲突，且静态内容会永久绕过审核流。

---

## 6. 风险与冲突清单

### 6.1 与并行“全盘前后台对应核查”轮次的冲突文件

核查轮正在改动（`git status` 2026-11-28 实测，未提交，HEAD `e0f951d`），合并实施必须避让：

| 文件 | 核查轮状态 | 合并的避让建议 |
|---|---|---|
| `app/api/admin/articles/route.ts` | 已修改（M） | 合并删除该文件前，先与核查轮对齐 diff：若核查轮在其中修了 bug，先确认该 bug 的语义是否已在新路由中存在/已修复；删除以核查轮部署后的版本为准，不直接删工作区版本 |
| `app/api/admin/articles/[id]/route.ts` | 已修改（M） | 同上 |
| `app/api/admin/articles/[id]/restore/route.ts` | 已修改（M） | 同上 |
| `app/api/admin/articles/batch/route.ts` | 已修改（M） | 同上；新 `batch` 语义（§4.2）须覆盖核查轮在旧 batch 上做的任何修正 |
| `app/admin/sites/page.tsx` | 已修改（M） | 合并删除 articles 标签页时，以核查轮部署后的版本为基线 rebase，不得用本次调研时的版本直接覆盖；fun/reports 两 tab 的核查改动须完整保留 |
| `lib/content.ts` | 已修改（M） | 同上；`d1Articles/d1Article` 的改读以核查轮部署后版本为准 |
| `app/sitemap.ts` | 已修改（M） | 合并本身不改 sitemap（§4.7 建议项另行排期）；不要顺手合入核查轮的 sitemap 改动 |
| `app/api/admin/_lib.ts`、`app/admin/client.tsx`、`app/admin/ui.tsx` 等 | 已修改（M） | 合并只动 §4 清单内的文件；`guard("articles")` 权限键新旧共用，无需改 `_lib.ts` |
| `app/api/admin/backup/route.ts` | 未追踪新文件（??），L7 实际导入为 `../_lib`（正确） | CMS 阶段曾报告该文件导入不存在的 `../../_lib` 导致构建失败，但本次实查导入已正确，推测已被核查轮修复。**合并实施时以实施日 `npm run build` 结果为准复核，不预设该问题仍存在**，也不在合并迁移里动它 |

通用避让规则：合并分支从核查轮**部署后**的 HEAD 拉出；合并迁移 SQL 不依赖核查轮改动后的旧路由行为（迁移是纯 SQL 层）；删除旧路由文件前重新 grep 确认零引用（核查轮可能新增引用）；合并部署与核查轮部署不安排在同一天。

### 6.2 其他风险

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R1 | `cms_articles` 重建（扩 CHECK）时 D1 `RENAME` / 外键声明行为与本地 SQLite 不一致 | 索引丢失或外键声明错乱 | 先在本地 `node:sqlite` 内存库完整演练重建流程并断言索引与 FK 声明；线上应用后立即查 `sqlite_master` 核对表结构与索引 |
| R2 | slug 冲突（旧公告 slug 撞新文章 slug） | 详情路由 `/[locale]/articles/<slug>` 全局唯一被打破；误覆盖或误跳过 | §3.2 先查后迁，冲突行人工裁定，绝不自动改名（`news-comments` 按 slug 挂接，改 slug 即丢评论关联） |
| R3 | 法律页回归遗漏 | `/legal/*` 7 内置页 + 动态页 + 页脚标题表同时依赖旧表（§0.4），一处漏改即前台法律页回退内置全文或 404 | §6.3 回归清单单列法律页三项；`tests/i18n-b-account-legal.test.ts` 与 `tests/f2-backend-gaps.test.ts` N13 必须同步改写并通过 |
| R4 | `seo_title` 超 70 字行在新翻译 PUT 时被拦 | 编辑无法把旧公告翻译行置为 `reviewed/published`，误以为合并损坏数据 | §3.6 清单先行；后台翻译保存失败文案已明确（`validateSeo` 报错），编辑缩短标题即可 |
| R5 | 旧批量“转草稿”对已发布文章不再可用 | 用户习惯的操作逐条失败 | 新 batch 失败原因逐条写明（§4.2）；后台批量操作栏文案注明“已发布文章须先撤回再转草稿” |
| R6 | `reviewed_by/reviewed_at` 审核人不可考 | 旧翻译行的审核责任链断代 | 迁移报告注明；不伪造审核人（绝不编造 `reviewed_by`） |
| R7 | 静态种子并入时 `sites-submission-open` 内容与现状不符（趣分享已下线） | 以草稿并入后若被误发布，前台出现过时信息 | 并入状态为 `draft`（§5.3），发布前编辑复核；迁移不改写内容 |
| R8 | 审计实体名断代 | `audit_logs` 历史 `entity='articles'` 与新 `cms_articles'` 并存，按实体过滤时新旧分开 | 接受并存（审计表独立，不迁移）；后台审计页如需跨实体查文章历史，须同时选两个实体——列为审计页待办，不阻塞合并 |
| R9 | `publish-due` 生产 cron 未定 | 定时发布仍须人工点“检查并发布到期排期” | 沿用 `docs/CMS_GAP_ASSESSMENT.md` §4 待办，不在本轮定鉴权方案；合并后 `scheduled` 文章的到期发布仍走现有手动入口 |

### 6.3 合并后须回归的旧功能清单

| # | 功能 | 旧入口 | 新入口 / 验证方法 |
|---|---|---|---|
| F1 | 公告新建 | `POST /api/admin/articles`（`app/admin/sites` 表单） | `/admin/articles/new` 新建草稿；断言 201 且状态恒 `draft` |
| F2 | 公告编辑 | `PATCH /api/admin/articles/[id]` | `/admin/articles/[id]` 保存文章字段 + 翻译；断言标题/正文更新且 `updated_at` 推进 |
| F3 | 软删除 | `DELETE /api/admin/articles/[id]` | 新增的新 `[id]` DELETE；断言 `deleted_at` 置位、列表默认不可见、`?deleted=1` 可见 |
| F4 | 恢复 | `POST /api/admin/articles/[id]/restore` | 新增的新 `[id]/restore`；断言 `deleted_at` 清空 |
| F5 | 批量发布·归档·下线 | `POST /api/admin/articles/batch` | 新增的新 `batch`；按 §4.2 语义逐动作验证，含非法流转逐条失败 |
| F6 | 翻译 upsert | `PUT /api/admin/articles/[id]/translations` | 新翻译 PUT；断言九语言逐行 upsert、状态切换、SEO 校验拦截 |
| F7 | 完整性提示 | 旧翻译 GET 返回 `completeness` | 新翻译 GET 返回 `completeness`（§4.6）；断言缺语言清单与旧口径一致 |
| F8 | 法律页覆盖 | 旧表已发布翻译行覆盖 7 内置页 | `getLegalContent` 改读后：已发布行优先、草稿不生效、无行回退内置全文（`tests/i18n-b-account-legal.test.ts` 改写后通过） |
| F9 | 动态法律页 | `category='legal'` 新文章即新法律页 | `tests/f2-backend-gaps.test.ts` N13 改写后通过；`getLegalSlugs` / `getLegalTitles` 含新 slug |
| F10 | 前台已发布列表/详情 | `d1Articles/d1Article` + 静态回退 | 统一表已发布行正常展示；无文章时空状态（静态回退已删）；`legal` 行不在 `/articles` 出现 |
| F11 | 公开接口 | `/api/content?type=articles` | 改读后响应字段形态不变（`t_title/t_body` 覆盖） |
| F12 | 测试基线 | `tests/cms-articles.test.ts`（内存库执行 `d1-schema.sql` + `migration-001`） | 基线改为 `d1-schema.sql` + `migration-030`；`tests/admin-api.test.ts:207`、`tests/platform-rewards.test.ts:181` 的旧路由 import 改为新路由；`tests/f2-backend-gaps.test.ts` 与 `tests/i18n-b-account-legal.test.ts` 的旧表 INSERT 改为新表 |

---

## 7. 部署前置条件与顺序

1. **核查轮先部署**：并行“全盘前后台对应核查”轮次完成部署，构建通过（`tsc` 0 错、`ESLint` 0 错、`vitest` 全过、生产构建 92/92 页、线上冒烟通过）。合并分支从该部署后的 HEAD 拉出（见 §6.1）。
2. **备份**：D1 全量导出 + 代码快照存档，记录版本号与导出字节数/行数（沿用既往部署轮次的备份口径：D1 导出 + 代码快照双备份）。
3. **冻结窗口**：通知用户暂停后台文章写操作（公告新建/编辑/翻译发布），从 M1 快照起至 M5 核对通过止。
4. **应用合并迁移**：`wrangler d1 execute jb8-ai --remote --file=database/migration-030-articles-merge.sql`（M2–M4，含静态 8 条并入 M4b），随后执行 M5 计数核对并写入迁移报告；核对不通过则回滚（旧表未动，读路径未切，回滚 = 不执行下一步）。
5. **部署内容 CMS 合并代码**：新 DELETE/restore/batch、翻译 GET 的 `completeness`、列表 `?deleted`/标题搜索、`lib/content.ts` 改读、`lib/legal-content.ts` 改读、`lib/completeness.ts` 改读、`/admin/sites?tab=articles` 删除、AdminShell 加“文章 CMS”入口、删除旧路由文件与静态回退、7 篇样稿分类修正（`exchange-review → cex-review`、`community → community-feature`，`bc-game-review-2026-en` 待确认项单独裁定后）再走 import 导入。
6. **回归**：按 §6.3 逐项验证 + 线上冒烟（前台 `/[locale]/articles`、详情页、`/legal/*`、后台 CRUD 全流程）；`tests/cms-articles.test.ts` 全过。
7. **观察期与旧表处置**：按 §2.2 第二、三阶段执行（改名备份 → 观察 ≥7 天 → 满足 6 项前置条件且用户书面确认后 DROP）。

---

## 附录 A：数据复制 SQL 草案（不直接建迁移文件，实施时编入 `database/migration-030-articles-merge.sql`）

> **⚠️ 实施纠正（2026-11-28，本地实测）：** 本附录 M4-1 的 `INSERT...SELECT...ON CONFLICT(article_id, locale) DO NOTHING`
> 写法在 SQLite 下不成立——系统 sqlite3 与 node:sqlite 3.53.4 实测均报 `near "DO": syntax error`（SQLite 不接受
> `INSERT...SELECT...ON CONFLICT` 的 UPSERT 子句）。**迁移文件 `database/migration-030-articles-merge.sql` 已改为
> `INSERT OR IGNORE`（语义与 `ON CONFLICT DO NOTHING` 相同），并经内存库验证通过；实施与部署一律以迁移文件为准，
> 本附录原文照抄会失败。** 其余 M3/M4-2/M4-3/M4b 草案与迁移文件一致。

```sql
-- M3：主表复制（执行前须先跑 §3.2 的 slug 冲突查询并完成人工裁定）
INSERT INTO cms_articles
  (id, slug, category, status, author, featured_image, image_alt,
   affiliate_disclosure, risk_disclosure, platform_card_slug,
   publish_at, scheduled_at, expires_at, last_verified_at,
   view_count, click_count, deleted_at,
   created_by, updated_by, created_at, updated_at)
SELECT
  id, slug,
  CASE WHEN category IN ('announcements','legal') THEN category
       -- 其余自由文本值：按 M1 清单逐值裁定后在此补 WHEN 分支；未知值默认 'news'
       ELSE 'news' END,
  CASE WHEN status = 'archived' THEN 'withdrawn' ELSE status END,
  'JB8.ai 编辑部', '', '', '', '', '',
  published_at, NULL, NULL, NULL,
  0, 0, deleted_at,
  created_by, updated_by, created_at, updated_at
FROM articles;

-- M4-1：旧翻译行复制
INSERT INTO cms_article_translations
  (article_id, locale, seo_title, meta_description, h1, body_markdown,
   faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json,
   search_intent, status, reviewed_by, reviewed_at, updated_at)
SELECT
  article_id, locale,
  title, substr(body, 1, 160), title, body,
  '[]', '[]', '[]', '[]', '[]',
  '', status, NULL, NULL, updated_at
FROM article_translations
ON CONFLICT(article_id, locale) DO NOTHING;

-- M4-2：原文提升——无任何翻译行的旧文章，生成 zh-CN 行
--（已发布文章生成 published 行，其余生成 draft 行；与 M4-1 的 ON CONFLICT 互不干扰）
INSERT INTO cms_article_translations
  (article_id, locale, seo_title, meta_description, h1, body_markdown,
   faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json,
   search_intent, status, reviewed_by, reviewed_at, updated_at)
SELECT
  a.id, 'zh-CN',
  a.title, substr(a.body, 1, 160), a.title, a.body,
  '[]', '[]', '[]', '[]', '[]',
  '', CASE WHEN a.status = 'published' THEN 'published' ELSE 'draft' END,
  NULL, NULL, a.updated_at
FROM articles a
WHERE NOT EXISTS (
  SELECT 1 FROM article_translations t WHERE t.article_id = a.id
);

-- M4-3：已发布但无已发布翻译行的旧文章，把 zh-CN 行提升为 published
--（M4-2 已覆盖“零翻译行”的情形；本步覆盖“有翻译行、但无 published 行”的情形）
UPDATE cms_article_translations
SET status = 'published', updated_at = datetime('now')
WHERE locale = 'zh-CN' AND status != 'published'
  AND article_id IN (
    SELECT a.id FROM articles a
    WHERE a.status = 'published' AND a.deleted_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM article_translations t
        WHERE t.article_id = a.id AND t.status = 'published'
      )
  );

-- M4b：静态种子 8 条并入（NEWS → news，ANNOUNCEMENTS → announcements；状态 draft）
-- 以下为模板：每条按 slug/title/summary/publishedAt 逐行写 VALUES（8 行主表 + 8 行 zh-CN 翻译行），
-- id 取 'art-seed-<slug>'（与旧 'art-' 前缀一致、与新 'cmsart-' 前缀区分，便于追溯）；
-- 执行前跑 slug 冲突查询确认 8 个 slug 无冲突。示例 1 条：
-- INSERT INTO cms_articles (id, slug, category, status, author, ..., publish_at, ..., created_at, updated_at)
-- VALUES ('art-seed-welcome-to-jb8','welcome-to-jb8','announcements','draft','JB8.ai 编辑部','', '', '', '', '',
--         '2026-11-24T09:00:00+07:00', NULL, NULL, NULL, 0, 0, NULL, NULL, NULL, '2026-11-24T09:00:00+07:00', '2026-11-24T09:00:00+07:00');
-- INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, body_markdown,
--   faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json, search_intent,
--   status, reviewed_by, reviewed_at, updated_at)
-- VALUES ('art-seed-welcome-to-jb8','zh-CN','欢迎来到 JB8.ai','JB8.ai 全球 Web3 综合门户正式上线，提供平台导航、多链浏览器、趣站分享与资讯服务。',
--   '欢迎来到 JB8.ai','JB8.ai 全球 Web3 综合门户正式上线，提供平台导航、多链浏览器、趣站分享与资讯服务。',
--   '[]','[]','[]','[]','[]','', 'draft', NULL, NULL, '2026-11-24T09:00:00+07:00');
-- 其余 7 条同模板（slug/title/summary/publishedAt 见 §5.3 表格）。
```

## 附录 B：待用户 / 总协调人确认的事项

1. `bc-game-review-2026-en.json` 是并入 zh 篇作 en 翻译行，还是作为独立文章导入（§5.2）。
2. 旧 `archived → withdrawn` 的映射（§1.2）与新 `batch` 语义（§4.2）是否接受（特别是“已发布文章批量转草稿须先撤回”的行为变化）。
3. `cover_color` 丢弃（§1.1）与 `reviewed` 审核人不可考（§1.1）是否接受。
4. 静态种子 8 条并入为草稿（§5.3），其中 `sites-submission-open` 内容与趣分享已下线的现状出入，由编辑复核发布与否。
5. 旧表 DROP 的时间点与书面确认（§2.2 第三阶段，6 项前置条件）。
6. `publish-due` 生产 cron 鉴权方案（沿用 CMS GAP §4 待办，本轮不定）。
