-- 069 OpenNext D1 标签缓存表（页面缓存 2026-12-01，page-cache lane）
-- 作用：revalidatePath / revalidateTag 的失效记录。open-next.config.ts
-- 启用 d1NextTagCache 后，Next 的标签失效读写本表（绑定 NEXT_TAG_CACHE_D1，
-- 复用运营库 jb8-ai；staging 用 jb8-ai-staging）。
-- 表结构照抄 @opennextjs/cloudflare 的 d1-next-tag-cache 适配器
-- （node_modules/@opennextjs/cloudflare/dist/cli/commands/populate-cache.js
-- 的建表 SQL；writeTags 按 (tag, revalidatedAt, stale, expire) 写，
-- tag 是适配器加前缀后的缓存键）。只建新表，不动现有表。
-- 幂等：CREATE TABLE IF NOT EXISTS；重跑 0 变更。
-- 部署时主会话应用到生产与 staging D1（067 链、068 角色、069 缓存顺序）。
CREATE TABLE IF NOT EXISTS revalidations (
  tag TEXT NOT NULL,
  revalidatedAt INTEGER NOT NULL,
  stale INTEGER,
  expire INTEGER default NULL,
  UNIQUE(tag) ON CONFLICT REPLACE
);
