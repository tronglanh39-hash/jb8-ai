-- JB8.ai 流量统计 — migration-039（2026-11-28）
--
-- 背景：新增轻量流量统计（PV / UV / 会话数 + Top 页面 / 来源 / 设备 /
-- 浏览器 / 国家 / 语言分布）。只记真实上报事件，不编造、不回填历史。
--
-- 应用顺序：核查轮先部署 → 备份 D1 与代码 → 应用 migration-030 后的所有迁移
-- （031–038）→ 应用本文件：
--   wrangler d1 execute jb8-ai --remote --file=database/migration-039-traffic-analytics-20261128.sql
-- → 部署本轮代码。本地验证：wrangler d1 execute jb8-ai --local（先依次应用
--   database/d1-schema.sql 与 031–038，再应用本文件），不碰线上 D1。
-- 本文件幂等：CREATE TABLE IF NOT EXISTS + CREATE INDEX IF NOT EXISTS，
-- 重复执行安全。
--
-- 隐私说明：不存原始 IP / UA。visitor_hash = SHA-256(ip + '|' + user_agent
-- + '|' + event_date)（按日加盐，跨日不可追踪）；session_id 为浏览器端
-- sessionStorage 生成的随机值，关闭标签页即丢；DNT=1 的请求不写库。
-- 去重语义（见 lib/traffic.ts）：dedupe_key = session_id + '|' + event_date
-- + '|' + path，同一会话同一页一天只计一次 PV；同一 session 当日事件数
-- 上限 500（防刷，服务端计数）。
--
-- 新增表：
--   traffic_events.id            TEXT    主键（tev_ 前缀，见 lib/d1.ts newId）
--   traffic_events.event_date    TEXT    UTC YYYY-MM-DD（非 created_at 派生，
--                                         避免 datetime('now') 空格格式陷阱）
--   traffic_events.path          TEXT    归一化后的 path（去 utm_* 参数，≤500）
--   traffic_events.locale        TEXT    path 第一段，9 语言之一，否则 ''
--   traffic_events.referrer_host TEXT    来源 host（document.referrer 的 host，
--                                         空则 ''，不存完整 referrer URL）
--   traffic_events.device        TEXT    desktop / mobile / tablet
--   traffic_events.browser       TEXT    chrome / safari / firefox / edge / other
--   traffic_events.country       TEXT    cf-ipcountry，大写 2 字母，否则 ''
--   traffic_events.session_id    TEXT    会话随机 id
--   traffic_events.visitor_hash  TEXT    按日加盐的访客哈希
--   traffic_events.dedupe_key    TEXT    UNIQUE（session|date|path）
--   traffic_events.created_at    TEXT    DEFAULT (datetime('now'))
--
-- 时间字段一律 UTC 文本；聚合口径：PV = 去重事件数，UV = COUNT DISTINCT
-- visitor_hash，sessions = COUNT DISTINCT session_id。

CREATE TABLE IF NOT EXISTS traffic_events (
  id TEXT PRIMARY KEY,
  event_date TEXT NOT NULL,
  path TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT '',
  referrer_host TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  browser TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  session_id TEXT NOT NULL DEFAULT '',
  visitor_hash TEXT NOT NULL DEFAULT '',
  dedupe_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_traffic_events_date_path ON traffic_events(event_date, path);
CREATE INDEX IF NOT EXISTS idx_traffic_events_date_referrer ON traffic_events(event_date, referrer_host);
CREATE INDEX IF NOT EXISTS idx_traffic_events_date_country ON traffic_events(event_date, country);
CREATE INDEX IF NOT EXISTS idx_traffic_events_date_device ON traffic_events(event_date, device);
CREATE INDEX IF NOT EXISTS idx_traffic_events_date_session ON traffic_events(event_date, session_id);

-- ============ 应用后核对（只读执行，全部通过才算迁移成功） ============
--   SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'traffic_events';
--     -- 须为 1 行
--   SELECT name FROM pragma_table_info('traffic_events');
--     -- 须含 id, event_date, path, locale, referrer_host, device, browser,
--     --    country, session_id, visitor_hash, dedupe_key, created_at（12 列）
--   SELECT name, sql FROM sqlite_master WHERE type = 'index'
--     AND tbl_name = 'traffic_events';
--     -- 须含 idx_traffic_events_date_path / _referrer / _country / _device /
--     --    _session 5 个索引（含 sqlite_autoindex 唯一索引，共 6 行）
--   SELECT COUNT(*) FROM traffic_events;  -- 须为 0（新表无回填）
