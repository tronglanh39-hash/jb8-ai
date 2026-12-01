PRAGMA foreign_keys=OFF;
-- JB8.ai — D1 migration 059（2026-11-30，弹窗频次会话化，Top-5 第二阶段）
--
-- 拓宽 popup_ad.frequency 的 CHECK：('day','week') → ('day','week','session')，
-- 默认值 'day' → 'session'（用户 2026-11-30 15:53 全权委托：弹窗默认每会话 1 次）。
-- SQLite / D1 的 ALTER 不能改 CHECK 约束，故按 migration-007 的建表重建口径重建表。
-- 重建表定义 = migration-007 建成的 popup_ad（主键 (id, locale)，含 locale 列）
-- 仅 frequency 一处改动；数据全量复制，索引重建。
-- 外键包裹：migration-052 曾因 DROP TABLE 外键约束在 D1 上失败，故本文件全程
-- 以 PRAGMA foreign_keys=OFF 包裹（文件头 OFF、文件尾 ON，与
-- database/migration-052-apply-prod-wrapper-20261130.sql 同口径）。
-- 一次性迁移：重建后重复执行会因 popup_ad_new 已不存在而报错（与 007 同口径）。
-- 幂等注意：INSERT OR IGNORE … SELECT 复制数据时若重复执行，第二次会在 DROP 前
-- 失败，不会静默丢数据。

CREATE TABLE IF NOT EXISTS popup_ad_new (
  id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  target_url TEXT NOT NULL DEFAULT '',
  utm TEXT NOT NULL DEFAULT '',
  position TEXT NOT NULL DEFAULT 'bottom-right' CHECK (position IN ('center','bottom-right')),
  delay_seconds INTEGER NOT NULL DEFAULT 5,
  frequency TEXT NOT NULL DEFAULT 'session' CHECK (frequency IN ('day','week','session')),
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
  SELECT id, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled, locale, created_at, updated_at FROM popup_ad;
DROP TABLE popup_ad;
ALTER TABLE popup_ad_new RENAME TO popup_ad;
CREATE INDEX IF NOT EXISTS idx_popup_ad_locale ON popup_ad(locale, enabled);
PRAGMA foreign_keys=ON;
