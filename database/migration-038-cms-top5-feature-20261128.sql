-- JB8.ai 文章 CMS 专题扩展 — migration-038（2026-11-28）
--
-- 背景：专题文章《2026年亚洲五大在线赌场顶级品牌测评》（slug
-- top-5-asian-online-casinos-2026，分类 casino-review）须在后台独立编辑管理，
-- 不得把文章内容硬编码在前端。见 lib/cms-articles.ts（字段约定与前端组一致）。
--
-- 应用顺序：核查轮先部署 → 备份 D1 与代码 → 应用 migration-030 后的所有迁移
-- （031–037）→ 应用本文件：
--   wrangler d1 execute jb8-ai --remote --file=database/migration-038-cms-top5-feature-20261128.sql
-- → 部署本轮代码。本地验证：wrangler d1 execute jb8-ai --local（先依次应用
--   database/cms/migration-001-articles.sql、database/migration-030-articles-merge.sql、
--   再应用本文件），不碰线上 D1。
-- 本文件只做 ADD COLUMN（纯加法，幂等：SQLite 的 ADD COLUMN 重复执行会报错，
-- 故应用前须确认未应用过；列均带 NOT NULL + 默认值，旧行自动填充）。
-- 时间字段一律 ISO 8601 UTC 文本；JSON 字段存 JSON 文本。
--
-- 新增字段：
--   cms_articles.editor               TEXT    编辑署名（与 author 作者署名并列）
--   cms_articles.brand_links_json     TEXT    五家官网公开链接 {m88, bk8, fun88, pinnacle, mk}
--                                         （后台可编辑；用户后续自行换成推广链接）
--   cms_articles.related_articles_json TEXT   相关文章 [slug]
--   cms_articles.update_log_json      TEXT    内容更新记录 [{date, note}]
--   cms_article_translations.subtitle TEXT    副标题（按语言本地化）
--   cms_article_translations.sponsor_images_json TEXT  赞助图片 5 项
--                                         [{brand, image_url, caption, source_url, license_status}]
--                                         （caption 按语言本地化；license_status 见
--                                         lib/cms-articles.ts validateSponsorImages）
-- 九语言：翻译表本身不限语言（PRIMARY KEY 为 article_id + locale）；本轮仅把
-- lib/cms-articles.ts 的 CMS_LOCALES 从 7 组扩展为 9 组（+ th、fr），与
-- lib/i18n.ts LOCALES 对齐；ar 翻译行照常存，RTL 由前端承载。

ALTER TABLE cms_articles ADD COLUMN editor TEXT NOT NULL DEFAULT '';
ALTER TABLE cms_articles ADD COLUMN brand_links_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE cms_articles ADD COLUMN related_articles_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE cms_articles ADD COLUMN update_log_json TEXT NOT NULL DEFAULT '[]';

ALTER TABLE cms_article_translations ADD COLUMN subtitle TEXT NOT NULL DEFAULT '';
ALTER TABLE cms_article_translations ADD COLUMN sponsor_images_json TEXT NOT NULL DEFAULT '[]';

-- ============ 应用后核对（只读执行，全部通过才算迁移成功） ============
--   SELECT name FROM pragma_table_info('cms_articles') WHERE name IN
--     ('editor', 'brand_links_json', 'related_articles_json', 'update_log_json');
--     -- 须为 4 行
--   SELECT name FROM pragma_table_info('cms_article_translations') WHERE name IN
--     ('subtitle', 'sponsor_images_json');  -- 须为 2 行
--   SELECT COUNT(*) FROM cms_articles WHERE brand_links_json IS NULL
--     OR related_articles_json IS NULL OR update_log_json IS NULL;  -- 须为 0
--   SELECT COUNT(*) FROM cms_article_translations WHERE subtitle IS NULL
--     OR sponsor_images_json IS NULL;  -- 须为 0
--   -- 旧行默认值抽查：
--   SELECT editor, brand_links_json, related_articles_json, update_log_json
--     FROM cms_articles LIMIT 1;  -- 须为 '', '{}', '[]', '[]'
