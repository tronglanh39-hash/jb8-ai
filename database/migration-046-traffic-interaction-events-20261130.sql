-- JB8.ai 流量统计互动事件扩展 — migration-046（2026-11-30，P2-4）
--
-- 背景：在 migration-039 的 traffic_events（此前只有页面浏览）上加两列，
-- 承接四类前台互动事件：search（搜索提交）、filter（分类/筛选变更）、
-- reward_expand（优惠展开）、outbound_click（外链点击）。事件经
-- POST /api/track/event 写入（见 app/api/track/event/route.ts），
-- 前台由 components/TrafficBeacon.tsx 事件委托统一监听上报，
-- 后台 /admin/traffic 展示按类型统计与最近事件明细。
--
-- 新增列：
--   traffic_events.event_type   TEXT    事件类型：pageview（旧行默认值）/
--                                   search / filter / reward_expand /
--                                   outbound_click
--   traffic_events.event_detail TEXT    事件明细 JSON（≤500 字符，见
--                                   lib/traffic.ts sanitizeInteractionDetail）：
--     search：        { "q": "查询词（≤100 字符）", "results": 结果数 | null }
--     filter：        { "params": { sort|sub|tag|compare|q|chain|field|value: 值 } }
--     reward_expand： { "slug": "平台 slug", "reward": "奖励标识（徽章/标题，≤80 字符）" }
--     outbound_click：{ "host": "目标域名（小写，仅 host，不含路径与参数）" }
--
-- 隐私：不存密码、Token、完整 Affiliate 链接参数；外链只记 host；
-- 搜索词截断 100 字符；筛选参数只收白名单键（sort/sub/tag/compare/q/
-- chain/field），其余键丢弃。去重键沿用 dedupe_key 唯一约束，互动事件
-- 的去重键为 session|date|event_type|detail 哈希（见
-- lib/traffic.ts interactionDedupeKey），同一会话同一事件明细一天只计
-- 一次；同一 session 当日全部事件（含 PV）上限 500（沿用既有防刷口径）。
--
-- 幂等说明：SQLite 没有 ADD COLUMN IF NOT EXISTS，本文件的 2 条 ALTER
-- 只执行一次——列已存在时重跑会报 duplicate column；CREATE INDEX IF
-- NOT EXISTS 可重复执行。应用前请先备份（见
-- ~/workspace/jb8-ai-backups/README.md）。
-- 部署顺序：先应用本迁移，再部署含互动事件的代码；代码对未应用迁移的
-- 旧库有回退（写路径缺列时报 503 提示先应用迁移，不静默丢弃；
-- 读路径缺列时互动统计与明细为空，不 500）。
-- 应用（本地）：npx wrangler d1 execute jb8-ai --local --file database/migration-046-traffic-interaction-events-20261130.sql
-- 应用（线上）：python3 scripts/d1-exec.py --file database/migration-046-traffic-interaction-events-20261130.sql
--   （线上由总协调人随部署一起应用；不要直接对线上库做本文件以外的操作）

ALTER TABLE traffic_events ADD COLUMN event_type TEXT NOT NULL DEFAULT 'pageview';
ALTER TABLE traffic_events ADD COLUMN event_detail TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_traffic_events_date_type ON traffic_events(event_date, event_type);

-- ============ 应用后核对（只读执行，全部通过才算迁移成功） ============
--   SELECT name FROM pragma_table_info('traffic_events') WHERE name IN ('event_type', 'event_detail');
--     -- 须为 2 行
--   SELECT COUNT(*) FROM traffic_events WHERE event_type <> 'pageview';
--     -- 新迁移须为 0（无回填；旧行 event_type 均为 pageview）
--   SELECT name, sql FROM sqlite_master WHERE type = 'index'
--     AND tbl_name = 'traffic_events' AND name = 'idx_traffic_events_date_type';
--     -- 须为 1 行
