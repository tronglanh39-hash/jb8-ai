-- JB8.ai 文章系统合并 — migration-030（2026-11-28）
--
-- 用户定夺：旧文章体系（articles / article_translations，站内公告）与新文章
-- CMS（cms_*）合并成一套。统一表继续用 cms_ 前缀（见 docs/ARTICLE_MERGE_PLAN.md §2）。
--
-- 应用顺序：核查轮先部署修好构建 → 备份 D1 与代码 → 冻结后台文章写操作
-- → 应用本文件（wrangler d1 execute jb8-ai --remote --file=database/migration-030-articles-merge.sql）
-- → 部署合并后的代码 → 回归（docs/ARTICLE_MERGE_PLAN.md §6.3 F1–F12）。
-- 本文件只做加法与数据复制，不 DROP 旧表（旧表处置见 §2.2 三段式）。
-- 前置：database/cms/migration-001-articles.sql 必须已应用。
-- 时间字段一律 ISO 8601 UTC 文本；单步失败即停，不继续执行后续步骤。
--
-- M1 快照（应用前只读执行并记录数值，逐表计数核对的对照源）：
--   SELECT status, COUNT(*) FROM articles GROUP BY status;
--   SELECT COUNT(*) FROM articles WHERE deleted_at IS NOT NULL;
--   SELECT category, COUNT(*) FROM articles GROUP BY category;
--   SELECT slug FROM articles ORDER BY slug;
--   SELECT COUNT(*) FROM article_translations;
--   SELECT locale, status, COUNT(*) FROM article_translations GROUP BY locale, status;
--   SELECT COUNT(*) FROM article_translations WHERE LENGTH(title) > 70;
--   SELECT slug, status FROM articles WHERE category = 'legal';
--   SELECT a.slug FROM articles a JOIN cms_articles c ON c.slug = a.slug;  -- 冲突须为 0 行，否则先人工裁定
--   SELECT COUNT(*) FROM cms_articles;
--   SELECT COUNT(*) FROM cms_article_translations;

-- ============ M2：统一表结构变更 ============
-- SQLite / D1 的 ALTER 不能改 CHECK 约束，故重建 cms_articles：
--  ① category CHECK 扩为 9 值（原 7 值 + announcements + legal）；
--  ② 新增 deleted_at TEXT 列（软删除，旧值照搬）。
-- 其余 5 张 cms_* 表不重建（无 CHECK 要改）。

ALTER TABLE cms_articles ADD COLUMN deleted_at TEXT;

CREATE TABLE cms_articles_new (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'news'
    CHECK (category IN ('news', 'cex-review', 'dex-review', 'casino-review', 'platform-review', 'tutorial', 'community-feature', 'announcements', 'legal')),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_review', 'scheduled', 'published', 'withdrawn', 'rejected')),
  author TEXT NOT NULL DEFAULT '',
  featured_image TEXT NOT NULL DEFAULT '',
  image_alt TEXT NOT NULL DEFAULT '',
  affiliate_disclosure TEXT NOT NULL DEFAULT '',
  risk_disclosure TEXT NOT NULL DEFAULT '',
  platform_card_slug TEXT NOT NULL DEFAULT '',
  publish_at TEXT,
  scheduled_at TEXT,
  expires_at TEXT,
  last_verified_at TEXT,
  view_count INTEGER NOT NULL DEFAULT 0,
  click_count INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_by TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO cms_articles_new
  (id, slug, category, status, author, featured_image, image_alt,
   affiliate_disclosure, risk_disclosure, platform_card_slug,
   publish_at, scheduled_at, expires_at, last_verified_at,
   view_count, click_count, deleted_at,
   created_by, updated_by, created_at, updated_at)
SELECT
  id, slug, category, status, author, featured_image, image_alt,
  affiliate_disclosure, risk_disclosure, platform_card_slug,
  publish_at, scheduled_at, expires_at, last_verified_at,
  view_count, click_count, deleted_at,
  created_by, updated_by, created_at, updated_at
FROM cms_articles;

DROP TABLE cms_articles;

ALTER TABLE cms_articles_new RENAME TO cms_articles;

CREATE INDEX IF NOT EXISTS idx_cms_articles_status ON cms_articles(status);
CREATE INDEX IF NOT EXISTS idx_cms_articles_category ON cms_articles(category);
CREATE INDEX IF NOT EXISTS idx_cms_articles_scheduled ON cms_articles(scheduled_at) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_cms_articles_publish ON cms_articles(publish_at);

-- ============ M3：主表复制 articles → cms_articles ============
-- 映射（docs/ARTICLE_MERGE_PLAN.md §1.1/§1.2/§3.4）：
--   id/slug/created_by/updated_by/created_at/updated_at 照搬；
--   published_at → publish_at；status archived → withdrawn，其余同值；
--   category：announcements / legal 原值保留，其余自由文本值默认 'news'
--     （以 M1 快照的旧 category 全量清单为准；未知值默认 'news'，并记入迁移报告）；
--   author='JB8.ai 编辑部'（与旧前台硬编码作者一致）；头图/披露/平台卡片为空；
--   scheduled_at/expires_at/last_verified_at=NULL；view_count/click_count=0；
--   deleted_at 照搬；cover_color 丢弃（备份可追溯，见方案 §1.1）。
-- slug 冲突：执行前 M1 冲突查询须为 0 行；若有冲突行，本步不得执行，须先人工裁定。

INSERT INTO cms_articles
  (id, slug, category, status, author, featured_image, image_alt,
   affiliate_disclosure, risk_disclosure, platform_card_slug,
   publish_at, scheduled_at, expires_at, last_verified_at,
   view_count, click_count, deleted_at,
   created_by, updated_by, created_at, updated_at)
SELECT
  id, slug,
  CASE WHEN category IN ('announcements', 'legal') THEN category ELSE 'news' END,
  CASE WHEN status = 'archived' THEN 'withdrawn' ELSE status END,
  'JB8.ai 编辑部', '', '', '', '', '',
  published_at, NULL, NULL, NULL,
  0, 0, deleted_at,
  created_by, updated_by, created_at, updated_at
FROM articles;

-- ============ M4-1：旧翻译行复制 article_translations → cms_article_translations ============
-- 映射：title → seo_title 与 h1；body → body_markdown；meta_description 取正文前 160 字；
-- FAQ/关键词/长尾词/内外链填 '[]'；search_intent 为空；status 同值直拷；
-- reviewed 布尔位丢弃（reviewed_by/reviewed_at 置 NULL——旧模型无审核人、无审核时间，不伪造）。

-- 注意：SQLite 不接受 INSERT...SELECT...ON CONFLICT 写法（实测系统 sqlite3 与
-- node:sqlite 均报 near "DO" 语法错误），故此处用 INSERT OR IGNORE（冲突行跳过，
-- 语义与 ON CONFLICT DO NOTHING 相同）。方案文档附录 A 的草案原文照抄会失败，
-- 以本文件为准。
INSERT OR IGNORE INTO cms_article_translations
  (article_id, locale, seo_title, meta_description, h1, body_markdown,
   faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json,
   search_intent, status, reviewed_by, reviewed_at, updated_at)
SELECT
  article_id, locale,
  title, substr(body, 1, 160), title, body,
  '[]', '[]', '[]', '[]', '[]',
  '', status, NULL, NULL, updated_at
FROM article_translations;

-- ============ M4-2：原文提升——无任何翻译行的旧文章，生成 zh-CN 行 ============
-- 已发布文章生成 published 行（否则新前台只剩 slug 标题），其余生成 draft 行。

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

-- ============ M4-3：已发布但无已发布翻译行的旧文章，把 zh-CN 行提升为 published ============
-- （M4-2 已覆盖“零翻译行”的情形；本步覆盖“有翻译行、但无 published 行”的情形。
--  原文就是已发布的公开内容，提升状态不改变公开范围，只是换表述。）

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

-- ============ M4b：静态种子 8 条并入统一表（草稿） ============
-- 来源 lib/data/sites.ts：NEWS 6 条（→ news）+ ANNOUNCEMENTS 2 条（→ announcements）。
-- 状态一律 draft（未经新审核流，由编辑在后台审核后发布）；publish_at 取原 publishedAt，
-- 发布后前台按原时间排序。id 取 'art-seed-<slug>'（与旧 'art-' 前缀一致、与新
-- 'cmsart-' 前缀区分，便于追溯）。并入后 lib/data/sites.ts 的 NEWS / ANNOUNCEMENTS
-- 数组与 lib/content.ts 的静态回退随代码合并一并删除（不再有双源）。
-- 注意：其中 'sites-submission-open'（趣站投稿功能开放）与 'community-channels-open'
-- （八大社区入口）两条内容与现状不符（趣分享前台入口已下线、社区入口现为 5 家），
-- 并入为草稿后由编辑决定是否发布/改写，迁移时不改写内容。

INSERT INTO cms_articles
  (id, slug, category, status, author, featured_image, image_alt,
   affiliate_disclosure, risk_disclosure, platform_card_slug,
   publish_at, scheduled_at, expires_at, last_verified_at,
   view_count, click_count, deleted_at,
   created_by, updated_by, created_at, updated_at)
VALUES
  ('art-seed-multi-chain-explorer-launch', 'multi-chain-explorer-launch', 'news', 'draft', 'JB8.ai 编辑部', '', '', '', '', '', '2026-11-24T10:00:00+07:00', NULL, NULL, NULL, 0, 0, NULL, NULL, NULL, '2026-11-24T10:00:00+07:00', '2026-11-24T10:00:00+07:00'),
  ('art-seed-platform-navigation-update', 'platform-navigation-update', 'news', 'draft', 'JB8.ai 编辑部', '', '', '', '', '', '2026-11-23T10:00:00+07:00', NULL, NULL, NULL, 0, 0, NULL, NULL, NULL, '2026-11-23T10:00:00+07:00', '2026-11-23T10:00:00+07:00'),
  ('art-seed-community-channels-open', 'community-channels-open', 'news', 'draft', 'JB8.ai 编辑部', '', '', '', '', '', '2026-11-22T10:00:00+07:00', NULL, NULL, NULL, 0, 0, NULL, NULL, NULL, '2026-11-22T10:00:00+07:00', '2026-11-22T10:00:00+07:00'),
  ('art-seed-sites-submission-open', 'sites-submission-open', 'news', 'draft', 'JB8.ai 编辑部', '', '', '', '', '', '2026-11-21T10:00:00+07:00', NULL, NULL, NULL, 0, 0, NULL, NULL, NULL, '2026-11-21T10:00:00+07:00', '2026-11-21T10:00:00+07:00'),
  ('art-seed-nine-languages-support', 'nine-languages-support', 'news', 'draft', 'JB8.ai 编辑部', '', '', '', '', '', '2026-11-20T10:00:00+07:00', NULL, NULL, NULL, 0, 0, NULL, NULL, NULL, '2026-11-20T10:00:00+07:00', '2026-11-20T10:00:00+07:00'),
  ('art-seed-security-reminder', 'security-reminder', 'news', 'draft', 'JB8.ai 编辑部', '', '', '', '', '', '2026-11-19T10:00:00+07:00', NULL, NULL, NULL, 0, 0, NULL, NULL, NULL, '2026-11-19T10:00:00+07:00', '2026-11-19T10:00:00+07:00'),
  ('art-seed-welcome-to-jb8', 'welcome-to-jb8', 'announcements', 'draft', 'JB8.ai 编辑部', '', '', '', '', '', '2026-11-24T09:00:00+07:00', NULL, NULL, NULL, 0, 0, NULL, NULL, NULL, '2026-11-24T09:00:00+07:00', '2026-11-24T09:00:00+07:00'),
  ('art-seed-risk-disclosure', 'risk-disclosure', 'announcements', 'draft', 'JB8.ai 编辑部', '', '', '', '', '', '2026-11-24T09:00:00+07:00', NULL, NULL, NULL, 0, 0, NULL, NULL, NULL, '2026-11-24T09:00:00+07:00', '2026-11-24T09:00:00+07:00');

INSERT INTO cms_article_translations
  (article_id, locale, seo_title, meta_description, h1, body_markdown,
   faq_json, keywords_json, longtail_json, internal_links_json, external_sources_json,
   search_intent, status, reviewed_by, reviewed_at, updated_at)
VALUES
  ('art-seed-multi-chain-explorer-launch', 'zh-CN', '多链浏览器上线', 'JB8.ai 多链浏览器正式上线，支持比特币、以太坊、波场、BNB Chain 与 Solana 的地址与交易查询。', '多链浏览器上线', 'JB8.ai 多链浏览器正式上线，支持比特币、以太坊、波场、BNB Chain 与 Solana 的地址与交易查询。', '[]', '[]', '[]', '[]', '[]', '', 'draft', NULL, NULL, '2026-11-24T10:00:00+07:00'),
  ('art-seed-platform-navigation-update', 'zh-CN', '平台导航分类更新', '平台导航按 CEX、Chain DEX 与 Crypto Casino 三大分类整理，新增排序与筛选展示方式。', '平台导航分类更新', '平台导航按 CEX、Chain DEX 与 Crypto Casino 三大分类整理，新增排序与筛选展示方式。', '[]', '[]', '[]', '[]', '[]', '', 'draft', NULL, NULL, '2026-11-23T10:00:00+07:00'),
  ('art-seed-community-channels-open', 'zh-CN', '社区入口陆续开通', '八大社区入口正在陆续开通，已开通的社区链接将在首页社区生态区展示，未开通的不显示。', '社区入口陆续开通', '八大社区入口正在陆续开通，已开通的社区链接将在首页社区生态区展示，未开通的不显示。', '[]', '[]', '[]', '[]', '[]', '', 'draft', NULL, NULL, '2026-11-22T10:00:00+07:00'),
  ('art-seed-sites-submission-open', 'zh-CN', '趣站投稿功能开放', '趣站分享投稿功能正式开放，用户提交的趣站经后台审核通过后将在趣站区展示。', '趣站投稿功能开放', '趣站分享投稿功能正式开放，用户提交的趣站经后台审核通过后将在趣站区展示。', '[]', '[]', '[]', '[]', '[]', '', 'draft', NULL, NULL, '2026-11-21T10:00:00+07:00'),
  ('art-seed-nine-languages-support', 'zh-CN', '九种语言切换上线（含阿拉伯语）', 'JB8.ai 支持简体中文、英语、日语、韩语、繁体中文、泰语、西班牙语、法语与阿拉伯语共九种语言切换，其中阿拉伯语为完整 RTL 排版。', '九种语言切换上线（含阿拉伯语）', 'JB8.ai 支持简体中文、英语、日语、韩语、繁体中文、泰语、西班牙语、法语与阿拉伯语共九种语言切换，其中阿拉伯语为完整 RTL 排版。', '[]', '[]', '[]', '[]', '[]', '', 'draft', NULL, NULL, '2026-11-20T10:00:00+07:00'),
  ('art-seed-security-reminder', 'zh-CN', '账户安全提醒', '请通过官方渠道访问 JB8.ai，妥善保管钱包私钥与助记词，切勿向他人透露验证码与私钥信息。', '账户安全提醒', '请通过官方渠道访问 JB8.ai，妥善保管钱包私钥与助记词，切勿向他人透露验证码与私钥信息。', '[]', '[]', '[]', '[]', '[]', '', 'draft', NULL, NULL, '2026-11-19T10:00:00+07:00'),
  ('art-seed-welcome-to-jb8', 'zh-CN', '欢迎来到 JB8.ai', 'JB8.ai 全球 Web3 综合门户正式上线，提供平台导航、多链浏览器、趣站分享与资讯服务。', '欢迎来到 JB8.ai', 'JB8.ai 全球 Web3 综合门户正式上线，提供平台导航、多链浏览器、趣站分享与资讯服务。', '[]', '[]', '[]', '[]', '[]', '', 'draft', NULL, NULL, '2026-11-24T09:00:00+07:00'),
  ('art-seed-risk-disclosure', 'zh-CN', '风险提示', '加密资产价格波动较大，博彩类内容须遵守当地法律与年龄要求，请理性参与并注意风险。', '风险提示', '加密资产价格波动较大，博彩类内容须遵守当地法律与年龄要求，请理性参与并注意风险。', '[]', '[]', '[]', '[]', '[]', '', 'draft', NULL, NULL, '2026-11-24T09:00:00+07:00');

-- ============ M5：计数核对（应用后执行，全部通过才算迁移成功） ============
--   主表总数：cms_articles 新增行数 = articles 总行数 + 8（静态种子）
--   状态分布：新表 draft/published/withdrawn 计数 = 旧表 draft/published/archived 计数
--     （另加静态 8 行 draft；withdrawn 只来自 archived）
--   软删除行数：新表 deleted_at IS NOT NULL 计数 = 旧表同口径计数
--   分类分布：新表 announcements/legal 计数 = 旧表同口径计数 + 静态种子（news 6 / announcements 2）
--   翻译总行数：新表新增翻译行数 = 旧翻译行数 + 原文提升新增行数 + 8（静态种子 zh-CN 行）
--   翻译状态分布：新表 draft/reviewed/published 计数 = 旧表同口径计数 + 提升行数（计入 published）+ 8 行 draft
--   法律页：新表 category='legal' AND status='published' 的 slug 集合 = 旧表同口径集合
--   slug 唯一：SELECT slug, COUNT(*) FROM cms_articles GROUP BY slug HAVING COUNT(*) > 1; 须为 0 行
--   结构核对：SELECT sql FROM sqlite_master WHERE name = 'cms_articles';（CHECK 须含 9 值）
--             SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'cms_articles';
--             （须含 idx_cms_articles_status / _category / _scheduled / _publish）
--   抽查比对：随机抽 5–10 条（含 1 条 legal、1 条已删除、1 条 archived、1 条多语言）
--     逐字段比对 title/body/status/category/published_at/deleted_at 与翻译行 h1/body_markdown/status。
--
-- M6 待办（SQL 不拦、人工跟进，见方案 §3.6）：
--   seo_title 超 70 字行：M1 已列清单；迁移后仍可展示，但 PUT 为 reviewed/published 时会被 validateSeo 拦截，编辑须先缩短标题。
--   reviewed=1 但 reviewed_by/reviewed_at 为空的行：审核人不可考，清单备查。
--   未知旧 category 值被默认进 news 的行：清单备查，编辑可在后台改回正确分类。
--   cover_color 非默认值行：值已随备份保留，清单备查（不恢复）。
