-- JB8.ai 专题广告目标域名切换（2026-11-30）
-- 用户决定（2026-11-30 04:00）：广告目标改成 workers.dev 文章链接，不再用 jb8.ai
-- （jb8.ai 已确认打不开：真浏览器 DNS 解析失败两次，2026-11-28 13:08）。
-- 本文件只改 target_url 的域名部分（https://jb8.ai/ → https://jb8-ai.tronglanh39.workers.dev/），
-- 语言路径与文章 slug 不变；除 target_url 外不改任何字段（标题、图片、位置、频控、启用状态一律不动）。
-- 影响行：popup_ad 9 行（id='popup'，九语言专题弹窗）+ ad_creatives 9 行（id LIKE 'crea-top5-%'，
-- 九语言专题创意，45 条 camp-top5-* 活动通过 creative_id 引用创意，活动本身无 target_url 字段）。
-- 测试广告不动：测试创意（cr-test-*）与测试弹窗行目标链接已是 workers.dev，不在 LIKE 范围内。
-- 回滚：把本文件的 REPLACE 方向反过来执行即可，或用部署前备份恢复整库
-- （~/workspace/jb8-ai-backups/d1-jb8-ai-20261130-0405.sql）。
-- 执行：python3 scripts/d1-exec.py --file database/seed-top5-target-workersdev.sql

UPDATE popup_ad
SET target_url = REPLACE(target_url, 'https://jb8.ai/', 'https://jb8-ai.tronglanh39.workers.dev/')
WHERE id = 'popup' AND target_url LIKE 'https://jb8.ai/%';

UPDATE ad_creatives
SET target_url = REPLACE(target_url, 'https://jb8.ai/', 'https://jb8-ai.tronglanh39.workers.dev/')
WHERE id LIKE 'crea-top5-%' AND target_url LIKE 'https://jb8.ai/%';

-- ---------- 应用后核对（只读） ----------
SELECT 'popup_ad_jb8ai_left' AS t, COUNT(*) AS n FROM popup_ad WHERE target_url LIKE 'https://jb8.ai%';
SELECT 'creatives_jb8ai_left' AS t, COUNT(*) AS n FROM ad_creatives WHERE target_url LIKE 'https://jb8.ai%';
SELECT 'popup_ad_workersdev' AS t, COUNT(*) AS n FROM popup_ad WHERE target_url LIKE 'https://jb8-ai.tronglanh39.workers.dev/%';
SELECT 'creatives_workersdev' AS t, COUNT(*) AS n FROM ad_creatives WHERE id LIKE 'crea-top5-%' AND target_url LIKE 'https://jb8-ai.tronglanh39.workers.dev/%';
