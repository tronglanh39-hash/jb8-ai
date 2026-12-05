-- 076 重大事件多语种译文列（2026-12-02）
-- 给 platform_major_events 加 translations_json（JSON 文本）：
--   {"en": {"title": "...", "summary": "..."}, "ko": {...}, ...}
-- 供非中文语种详情页左列读取，缺译文回退中文原文（见 lib/platform-events.ts）。
-- 只执行一次：ALTER TABLE … ADD COLUMN 不可重复执行。本文件已于 2026-12-02
-- 由 major-events-en lane 直接应用到生产 D1（列 + 98 条 en 译文），部署时
-- 跳过本文件；仅用于 staging / 新库。check-migrations.py 按文件内容对照，
-- 列已存在即通过。
-- 部署顺序：076 在 075 之后；代码先读列、缺列回退中文（旧库兼容），故
-- 代码部署与迁移应用的先后不敏感，但译文生效须列已存在。

ALTER TABLE platform_major_events ADD COLUMN translations_json TEXT;
