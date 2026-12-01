-- JB8.ai 点击榜单白名单 + 内容安全审核 — migration-053（2026-11-30，W-F，W-6）
--
-- 背景（docs/COMPETITOR_RESEARCH_RECTIFICATION_20261130.md §5 C-5 / W-6）：
-- 点击榜单此前无分类白名单、无内容安全审核；对标 CasinoGuru 榜单卡
-- 4 条要点混列优缺点、AskGamblers 投诉统计卡。本迁移只建机制表，不编数据。
--
-- 两张新表：
--   1) leaderboard_whitelist — 榜单准入分类白名单（category 主键）。
--      只有白名单内的分类可进点击榜单；表存在但为空时榜单为空（fail closed），
--      前台如实显示空态，不编榜单。
--   2) leaderboard_reviews — 平台上榜审核记录（platform_slug 主键）。
--      新上榜 / 改动后须重新送审：status='pending'（待审核）/ 'approved'
--      （审核通过）/ 'rejected'（驳回）；未审核通过（无记录、待审核、驳回）
--      一律不展示。highlights_json 存送审时提交的榜单卡 4 条要点
--      （JSON 数组，[{kind:'pro'|'con', text}...]，须正好 4 条且优缺点混列，
--      至少 1 条优点与至少 1 条缺点，校验在 lib/leaderboard.ts
--      validateCardHighlights；本迁移不做 CHECK 约束之外的语义校验）。
--
-- 无种子数据：白名单初始为空（由管理员在后台 /admin/leaderboard/review
-- 逐类加入，不预设“已放行”分类）；审核表初始为空（不编造任何“已审核通过”
-- 的假记录）。审计不另建表，全部白名单/审核写操作经 lib/audit.ts 写入
-- 现有 audit_logs（action 前缀 leaderboard.whitelist.* /
-- leaderboard.review.*）。
--
-- 部署后果（须知）：迁移应用后、管理员完成首轮审核通过之前，点击榜单
-- 为空（旧榜单不自动沿用——沿用即等于编造“已审核通过”记录）。上线前
-- 须在后台审核页把当前有真实点击的平台逐一送审并通过，见
-- docs/BATCH2_WF_20261130.md。迁移未应用时代码按旧行为放行全部
-- （lib/leaderboard.ts 区分“表不存在”与“表存在但为空”，见该文件注释），
-- 故先部署代码、后应用迁移不会立刻清空榜单；但迁移一经应用即按白名单
-- + 审核门控过滤。
--
-- 幂等：CREATE TABLE IF NOT EXISTS + CREATE INDEX IF NOT EXISTS，无 INSERT，
-- 重复执行结果相同。只写文件、不执行；执行走主会话部署流程。

CREATE TABLE IF NOT EXISTS leaderboard_whitelist (
  category TEXT PRIMARY KEY CHECK (category IN ('cex', 'dex', 'casino', 'fun-web')),
  added_by TEXT NOT NULL DEFAULT '',
  added_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS leaderboard_reviews (
  platform_slug TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reason TEXT NOT NULL DEFAULT '',
  highlights_json TEXT NOT NULL DEFAULT '[]',
  submitted_by TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_reviews_status ON leaderboard_reviews(status, updated_at);
