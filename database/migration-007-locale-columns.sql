-- JB8.ai — D1 migration 007（C 组，2026-11-26，翻译修复）
-- 新增：popup_ad.locale、community_posts.locale（按语言发布/取数的基础）。
--
-- 用法（只执行一次，由总协调人集成部署时执行）：
--   python3 scripts/apply-d1.py database/migration-007-locale-columns.sql
-- 注意：scripts/apply-d1.py 调的是 Cloudflare 远端 D1 API（见该脚本内
--   api.cloudflare.com 调用），不是本地库；本地验证不要用它，改用：
--   npx wrangler d1 execute jb8-ai --local --file database/migration-007-locale-columns.sql
--   或在本地 sqlite 副本上执行（见下方“本地验证”）。
-- 前置：本地库须先有 migration-003 的表（popup_ad、community_posts 由
--   migration-003 创建）；如本地还缺 migration-006 的三张表，先应用 006 再应用 007。
--
-- 不可重复执行的部分（只执行一次）：
--   * `ALTER TABLE community_posts ADD COLUMN locale` —— 列已存在时
--     SQLite 报 duplicate column name，整个文件会中途失败。
--   * popup_ad 的重建（建 popup_ad_new → 拷数据 → DROP 旧表 → 改名）——
--     第二次执行时，INSERT … SELECT 会把已分语言的行的 locale 全部写回
--     'zh-CN'，且 DROP 后重建会丢失已写入的多语言行。只执行一次。
-- 其余语句（CREATE INDEX IF NOT EXISTS）可重复执行。
--
-- 语义：
--   * popup_ad：主键由 id 改为 (id, locale)，即每种语言一条弹窗记录
--    （id 固定为 'popup'）。旧的唯一中文行迁移为 locale='zh-CN'。
--     前台按语言取行（lib/popup.ts）：当前语言 → en → 不弹，绝不把中文
--     文案弹给非中文用户。后台目前仍是单条编辑界面（无语言选择器），
--     PUT 不带 locale 时默认写 'zh-CN' 行；多语言行需后台加语言选择器
--     后才能创建（缺口，见 C 组汇报）。
--   * community_posts：新增 locale 列，默认 'zh-CN'（存量帖均为中文发布）。
--     仅官方帖（official=1）按语言过滤取数（lib/community.ts /
--     lib/content.ts）：当前语言 → en → 隐藏；普通用户帖（UGC）不按语言
--     过滤、不翻译（D-08 预期行为）。发帖接口暂不写 locale（新帖默认
--     'zh-CN'），后续发帖接口可按页面语言写入（缺口，见 C 组汇报）。

-- 1) popup_ad：主键改为 (id, locale)，保留旧行内容，locale='zh-CN'。
CREATE TABLE IF NOT EXISTS popup_ad_new (
  id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  target_url TEXT NOT NULL DEFAULT '',
  utm TEXT NOT NULL DEFAULT '',
  position TEXT NOT NULL DEFAULT 'bottom-right' CHECK (position IN ('center','bottom-right')),
  delay_seconds INTEGER NOT NULL DEFAULT 5,
  frequency TEXT NOT NULL DEFAULT 'day' CHECK (frequency IN ('day','week')),
  pages TEXT NOT NULL DEFAULT 'home' CHECK (pages IN ('home','all')),
  devices TEXT NOT NULL DEFAULT 'all' CHECK (devices IN ('pc','h5','all')),
  trigger TEXT NOT NULL DEFAULT 'delay' CHECK (trigger IN ('delay','scroll','immediate')),
  starts_at TEXT,
  ends_at TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  locale TEXT NOT NULL DEFAULT 'zh-CN',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (id, locale)
);
INSERT OR IGNORE INTO popup_ad_new
  (id, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled, locale, created_at, updated_at)
  SELECT id, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled, 'zh-CN', created_at, updated_at FROM popup_ad;
DROP TABLE popup_ad;
ALTER TABLE popup_ad_new RENAME TO popup_ad;
CREATE INDEX IF NOT EXISTS idx_popup_ad_locale ON popup_ad(locale, enabled);

-- 2) community_posts：加 locale 列（默认 'zh-CN'，即存量中文帖）。
ALTER TABLE community_posts ADD COLUMN locale TEXT NOT NULL DEFAULT 'zh-CN';
CREATE INDEX IF NOT EXISTS idx_community_posts_locale ON community_posts(locale, official, status, created_at);

-- 本地验证（在 sqlite 副本或 wrangler 本地库上，成功后应看到）：
--   SELECT sql FROM sqlite_master WHERE type='table' AND name='popup_ad';
--     -- 含 PRIMARY KEY (id, locale) 与 locale 列
--   PRAGMA table_info(community_posts); -- 含 locale 列
--   SELECT id, locale FROM popup_ad;    -- 旧行 locale='zh-CN'
--   SELECT COUNT(*) FROM community_posts WHERE locale='zh-CN'; -- 存量行数
