-- JB8.ai — D1 migration 090 ROLLBACK（首页「最新文章」模块回滚）
-- 把已发布 home 排布里由 migration-090 插入的 articles 移除，
-- 恢复为插入前的排布。仅匹配含 articles 的行；不含 articles 的
-- 行（未应用 090 或管理员已自行移除）不动。
-- 两条语句分别覆盖 articles 在中间/首位（含后随逗号）与末位两种位置；
-- 090 只在 official 之后插 articles，两种位置之外不可能出现。

-- articles 在中间或首位（后随逗号）。
UPDATE page_layouts
   SET modules = REPLACE(modules, '"articles",', ''),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%"articles",%';

-- articles 在末位（前随逗号、无后随逗号）。
UPDATE page_layouts
   SET modules = REPLACE(modules, ',"articles"]', ']'),
       updated_at = datetime('now')
 WHERE page = 'home'
   AND status = 'published'
   AND modules LIKE '%,"articles"]%';
