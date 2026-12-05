-- 文章配图 404 修复（2026-12-02）：80 个 SVG 已从 docs/drafts/assets/ 复制到
-- public/article-images/（随部署对外提供，320K）；批量把 featured_image
-- 从 /docs/drafts/assets/ 改为 /article-images/。
-- 备份（改前值 82 行）：~/workspace/jb8-ai-backups/cms-featured-images-backup-20261202.json
-- 幂等：WHERE 只命中仍以 /docs/drafts/assets/ 开头的行，重跑 changes 为 0。
UPDATE cms_articles
SET featured_image = REPLACE(featured_image, '/docs/drafts/assets/', '/article-images/')
WHERE featured_image LIKE '/docs/drafts/assets/%';
