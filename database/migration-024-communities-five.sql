-- ============================================================================
-- JB8.ai — D1 migration 024：社区生态五家落地（2026-11-28，社区生态组）
--
-- 用户决定（2026-11-28 02:01）：社区生态只显示 Telegram、YouTube、X、
-- WhatsApp、Threads 五家，图标全部重做（Simple Icons 官方品牌路径）。
-- 链接（本次用户明确授权，以本次为准，覆盖此前“不得编造社区链接”的旧口径）：
--   * Telegram 保留真实链接 https://t.me/wwnn；
--   * 其余四家用各平台官方首页做占位链接，待用户后期自己替换为官方账号链接：
--     YouTube https://www.youtube.com、X https://x.com、
--     WhatsApp https://www.whatsapp.com、Threads https://www.threads.net；
--   * 占位状态记在新增的 communities.note 字段，后台 /admin/communities
--     以“占位链接”徽标 + 备注文本明示，绝不在前台向用户展示为官方账号。
--   * TikTok 不在五家之列，保持禁用（enabled=0），并清空其行里残留的
--     错误后台管理页地址（migration-013 只禁用未清值，本次彻底清掉，
--     url 置 NULL、note 清空，数据库不再留错值）。
--   * Facebook / Instagram 未配置、保持禁用，确保前台只渲染五家。
--   * 排序：Telegram 1、YouTube 2、X 3、WhatsApp 4、Threads 5。
--   * 图标路径：/communities/<slug>.svg（新版 Simple Icons 官方路径，
--     见 public/communities/{telegram,youtube,x,whatsapp,threads}.svg）。
--
-- *** 不要直接应用到线上 D1：由集成组统一应用 ***
-- 用法（集成组执行一次）：
--   python3 scripts/apply-d1.py database/migration-024-communities-five.sql
-- 本地验证不要用它，改用：
--   npx wrangler d1 execute jb8-ai --local --file database/migration-024-communities-five.sql
--   或在本地 sqlite 副本上执行（tests/communities-five.test.ts 即如此验证）。
--
-- 幂等说明：
--   * `ALTER TABLE communities ADD COLUMN note` 不可重复执行：列已存在时
--     SQLite 报 duplicate column name。本文件只执行一次。
--   * 其余语句均可重复执行：五家用 UPSERT（INSERT … ON CONFLICT DO UPDATE），
--     TikTok / Facebook / Instagram 的 UPDATE 用精确条件匹配。
-- 不碰：platforms / fun_sites / ESLive official_url / 广告 / Affiliate 链接。
-- ============================================================================

ALTER TABLE communities ADD COLUMN note TEXT NOT NULL DEFAULT '';

-- 五家：启用 + 链接 + 排序 + 图标路径 + 备注（占位标注）。
INSERT INTO communities (slug, name, url, enabled, sort_order, icon, note) VALUES
  ('telegram', 'Telegram', 'https://t.me/wwnn', 1, 1, '/communities/telegram.svg', '真实官方链接（用户提供）'),
  ('youtube', 'YouTube', 'https://www.youtube.com', 1, 2, '/communities/youtube.svg', '占位链接：平台官方首页，待替换为 JB8.ai 官方账号链接（2026-11-28 用户授权占位）'),
  ('x', 'X', 'https://x.com', 1, 3, '/communities/x.svg', '占位链接：平台官方首页，待替换为 JB8.ai 官方账号链接（2026-11-28 用户授权占位）'),
  ('whatsapp', 'WhatsApp', 'https://www.whatsapp.com', 1, 4, '/communities/whatsapp.svg', '占位链接：平台官方首页，待替换为 JB8.ai 官方账号链接（2026-11-28 用户授权占位）'),
  ('threads', 'Threads', 'https://www.threads.net', 1, 5, '/communities/threads.svg', '占位链接：平台官方首页，待替换为 JB8.ai 官方账号链接（2026-11-28 用户授权占位）')
ON CONFLICT(slug) DO UPDATE SET
  name = excluded.name,
  url = excluded.url,
  enabled = excluded.enabled,
  sort_order = excluded.sort_order,
  icon = excluded.icon,
  note = excluded.note,
  updated_at = datetime('now');

-- TikTok：保持禁用，并清空残留的错误后台管理页地址（url 置 NULL、note 清空）；
-- 排序顺延到 6，与静态种子 lib/data/communities.ts 的顺序一致。
UPDATE communities
  SET enabled = 0, url = NULL, note = '', sort_order = 6, updated_at = datetime('now')
  WHERE slug = 'tiktok';

-- Facebook / Instagram：未配置、保持禁用（只渲染五家）；排序顺延到 7、8。
UPDATE communities
  SET enabled = 0,
      sort_order = CASE slug WHEN 'facebook' THEN 7 WHEN 'instagram' THEN 8 END,
      updated_at = datetime('now')
  WHERE slug IN ('facebook', 'instagram');

-- 核查（应用后应返回 5 行 enabled=1，且无其它 enabled=1 的行；TikTok url 为 NULL）：
--   SELECT slug, name, url, enabled, sort_order, icon, note FROM communities ORDER BY sort_order;
