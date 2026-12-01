-- JB8.ai — D1 migration 012（D 组，2026-11-27）
-- 新增：平台详情页三区内容（platform_detail_sections），补盘点
-- docs/INVENTORY_GAP_31PLATFORMS.md §4.2 缺失的三个区：
-- 参与条件（eligibility）、操作指引（guide）、风险披露（risk）。
-- 新需求文档 §3.3 详情页七区模板中，条款说明（区 4）保留在
-- platform_rewards.terms（奖励卡条款），不在此表另建区。
--
-- 结构固定（F 组后台接线依赖此结构，不要改字段名）：
--   id / platform_id / locale / section（CHECK 'eligibility'|'guide'|'risk'）
--   / title / body / sort_order / status / created_at / updated_at，
--   UNIQUE(platform_id, locale, section)。
-- 只追加新表，不改旧表；语句可重复执行（幂等）。
-- 应用（本地）：对本地 miniflare D1 执行本文件；线上由总协调人随部署一起应用。
--   python3 scripts/apply-d1.py database/migration-012-detail-sections.sql
--
-- 内容来源：类别共享模板在 lib/detail-sections.ts（九语言，代码层兜底，
-- 不逐平台逐语言种 810 行种子）；个别平台的已核实覆盖行见
-- database/seed-detail-sections.sql（仅 zh-CN + en，其余七语言译文在
-- docs/i18n-patch-d.json 的 detail_section_overrides 块，待总协调人合并）。
-- 后台写入的行优先于代码模板；无行、无模板时前台不渲染空区、不编造。

CREATE TABLE IF NOT EXISTS platform_detail_sections (
  id TEXT PRIMARY KEY,
  platform_id TEXT NOT NULL REFERENCES platforms(id),
  locale TEXT NOT NULL,
  section TEXT NOT NULL CHECK (section IN ('eligibility', 'guide', 'risk')),
  title TEXT,
  body TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (platform_id, locale, section)
);
CREATE INDEX IF NOT EXISTS idx_platform_detail_sections_platform
  ON platform_detail_sections(platform_id, locale, status, sort_order);
