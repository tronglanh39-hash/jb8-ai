-- JB8.ai — D1 migration 093（撤掉 091 索引 2，2026-12-05）
--
-- 撤掉迁移 091 创建的 idx_tag_translations_cover。
-- 只读核查（协调人 6943f314，2026-12-05，生产库远程实测，未动 D1/树），
-- 检查点 ~/workspace/data-files/d1-read-reduction-20261205/index2-verification-20261205.md：
-- 生产 tag_translations 与 migration-016 一字不差，主键 (tag_id, locale)
-- 自带 autoindex；两处译文 JOIN 走主键不走索引 2；49-slug JOIN 实测
-- 826 行/次，与 insights 第 4 名完全一致；强制走覆盖索引反涨到
-- 1098 行（+33%，两次重跑稳定）。根因：091 前提错了，主键 autoindex
-- 自 016 起就做点查；826 行里 67% 是查询固有扇出，译文点查已是最优。
-- 留着索引 2 零收益，还有远期风险（将来 ANALYZE 后规划器若改选它，
-- 第 4 名查询无声涨到 1098 行/次）。
--
-- 索引 1（idx_eval_translations_cover）保留，它在生效（EXPLAIN 已证实）。
-- 单条语句。DROP INDEX IF EXISTS 幂等，重跑改 0 行。
-- 不要手工改生产库，随下一批部署（#17，连同迁移 088）一起应用。
-- 应用前请备份 D1。
-- 回滚：database/migration-093-drop-tag-translations-cover-index-20261205-ROLLBACK.sql

DROP INDEX IF EXISTS idx_tag_translations_cover;
