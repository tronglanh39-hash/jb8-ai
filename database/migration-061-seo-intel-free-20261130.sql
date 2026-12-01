-- migration-061-seo-intel-free-20261130.sql
-- SEO 竞品情报（免费部分）— 10 张 seo_* 表 + 种子行（G1–G8 决议已闭环）
--
-- 依据：docs/SEO_COMPETITOR_INTEL_DESIGN_20261130.md §6（表定义原文照录）、
-- ~/workspace/data-files/remaining-work-20261130/seo/SEO_G1_G8_RESOLUTIONS_20261130.md、
-- ~/workspace/data-files/seo-impl-20261201/SEO_IMPL_SPEC_20261201.md §2。
-- 修正点（G1–G8）：表数 10 张（设计 §12.2 的“7 张”作废）；cost_usd 口径见注释；
-- 种子行初始状态一律 not_connected（只有真实调用成功后才可翻为 connected）；
-- check_type 枚举五项一次建全；不存竞品整页正文（只有结构化字段）。
--
-- 幂等：全部 CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS，
-- 种子行 INSERT OR IGNORE；第二遍执行 0 行变更。
-- 回滚：database/migration-061-seo-intel-free-20261130-ROLLBACK.sql
-- （10 张表倒序 DROP；仅在表内无业务数据时执行，已产生快照/检测记录后
-- 回滚即丢数据，须先备份）。
-- 应用：python3 scripts/cf-run.py d1 execute jb8-ai-staging --remote --file database/migration-061-seo-intel-free-20261130.sql
-- （staging D1 afb2bf95-25b1-4820-a561-6387b6ce2c1c；写前核对库 id；
-- 绝对不要用 scripts/d1-exec.py / scripts/apply-d1.py，它们硬编码生产库）

-- 6.1 搜索引擎字典（7 家 + 状态；一期只启用矩阵内的组合）
CREATE TABLE IF NOT EXISTS seo_engines (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  official_status TEXT NOT NULL DEFAULT 'not_connected'
    CHECK (official_status IN ('connected','not_connected','retired','not_applicable')),
  phase INTEGER NOT NULL DEFAULT 1,
  priority_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 第三方/官方服务商（适配器可换的 provider）
CREATE TABLE IF NOT EXISTS seo_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('serp_api','official','keyword_planner')),
  api_base_url TEXT NOT NULL DEFAULT '',
  auth_type TEXT NOT NULL DEFAULT 'api_key',
  cost_per_1k_usd REAL NOT NULL DEFAULT 0,
  monthly_free_quota INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'not_connected'
    CHECK (status IN ('connected','not_connected','degraded','failed','pending_phase2')),
  last_success_at TEXT,
  last_error TEXT NOT NULL DEFAULT '',
  fail_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_providers_status ON seo_providers(status);

-- 6.2 监控目标：一个关键词 × 一个（引擎，国家，语言，设备）组合 = 一行
CREATE TABLE IF NOT EXISTS seo_keyword_targets (
  id TEXT PRIMARY KEY,
  keyword_id TEXT NOT NULL,
  keyword_text TEXT NOT NULL,
  engine TEXT NOT NULL,
  country TEXT NOT NULL,
  locale TEXT NOT NULL,
  device TEXT NOT NULL DEFAULT 'desktop' CHECK (device IN ('desktop','mobile')),
  depth INTEGER NOT NULL DEFAULT 10 CHECK (depth IN (10,20,50)),
  frequency TEXT NOT NULL DEFAULT 'weekly' CHECK (frequency IN ('daily','weekly','manual')),
  provider_id TEXT NOT NULL,
  fallback_provider_id TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  engine_support_note TEXT NOT NULL DEFAULT '',
  last_checked_at TEXT,
  last_position INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_targets_kw ON seo_keyword_targets(keyword_id);
CREATE INDEX IF NOT EXISTS idx_seo_targets_engine ON seo_keyword_targets(engine, locale, enabled);

-- 6.3 一次 SERP 调用 = 一条快照头（记成本与状态，便于验收“真实接入”）
CREATE TABLE IF NOT EXISTS seo_snapshots (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  engine TEXT NOT NULL,
  captured_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','partial','failed')),
  result_count INTEGER NOT NULL DEFAULT 0,
  -- cost_usd 口径（G4-4）：单位美元（USD），REAL；单次快照调用记 6 位小数
  -- （DataForSEO Standard 单价 $0.60/千次即每次 $0.0006，2 位小数会记成 0），
  -- seo_provider_usage 日汇总记 2 位小数。
  cost_usd REAL NOT NULL DEFAULT 0,
  provider_ref TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_snapshots_target ON seo_snapshots(target_id, captured_at);

-- 快照明细：TOP depth 的每条结果
CREATE TABLE IF NOT EXISTS seo_snapshot_items (
  id TEXT PRIMARY KEY,
  snapshot_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  domain TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  result_type TEXT NOT NULL DEFAULT 'organic',
  serp_features TEXT NOT NULL DEFAULT '[]',
  is_jb8 INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_items_snapshot ON seo_snapshot_items(snapshot_id, position);
CREATE INDEX IF NOT EXISTS idx_seo_items_domain ON seo_snapshot_items(domain);

-- 6.4 竞品域名库（自动从快照 TOP50 提取 + 手动添加）
CREATE TABLE IF NOT EXISTS seo_competitor_domains (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL UNIQUE,
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  appearances INTEGER NOT NULL DEFAULT 0,
  avg_position REAL,
  label TEXT NOT NULL DEFAULT 'competitor' CHECK (label IN ('competitor','official','content_farm','excluded')),
  notes TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 竞品文章：只存分析所需的结构化字段，不存整页正文（G3）
CREATE TABLE IF NOT EXISTS seo_competitor_articles (
  id TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  headings_json TEXT NOT NULL DEFAULT '[]',
  word_count INTEGER,
  topics_json TEXT NOT NULL DEFAULT '[]',
  images_json TEXT NOT NULL DEFAULT '[]',
  internal_links_json TEXT NOT NULL DEFAULT '[]',
  external_links_json TEXT NOT NULL DEFAULT '[]',
  first_seen_keyword TEXT NOT NULL DEFAULT '',
  fetched_at TEXT,
  content_hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_comp_articles_domain ON seo_competitor_articles(domain_id);

-- 6.5 原创性检测记录（每篇待发布文章 × 每语言一次检测）
CREATE TABLE IF NOT EXISTS seo_originality_checks (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  locale TEXT NOT NULL,
  check_type TEXT NOT NULL CHECK (check_type IN ('competitor_text','self_duplication','structure','source','image')),
  score REAL NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low','medium','high','block')),
  details_json TEXT NOT NULL DEFAULT '{}',
  checked_at TEXT NOT NULL DEFAULT (datetime('now')),
  checked_by TEXT NOT NULL DEFAULT 'system',
  passed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_seo_orig_article ON seo_originality_checks(article_id, locale, checked_at);

-- 机会选题（缺口分析产出；采纳后进 cms_article_topics）
CREATE TABLE IF NOT EXISTS seo_opportunities (
  id TEXT PRIMARY KEY,
  keyword_target_id TEXT,
  gap_type TEXT NOT NULL CHECK (gap_type IN ('unanswered_question','missing_data','missing_regional_guide','incomplete_review')),
  title TEXT NOT NULL,
  outline_json TEXT NOT NULL DEFAULT '[]',
  score REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','adopted','dropped')),
  topic_id TEXT,
  created_from TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seo_opp_status ON seo_opportunities(status, score);

-- 服务商用量日报（成本报表来源；快照头已记单次成本，本表为汇总）
CREATE TABLE IF NOT EXISTS seo_provider_usage (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  date TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  -- cost_usd 口径（G4-4）：单位美元（USD），REAL；日汇总记 2 位小数。
  cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (provider_id, date)
);

-- 种子行：引擎 7 行（official_status 一律 not_connected）
INSERT OR IGNORE INTO seo_engines (id, code, name, official_status, phase, priority_note) VALUES
  ('google', 'google', 'Google', 'not_connected', 1, ''),
  ('bing', 'bing', 'Bing', 'not_connected', 1, ''),
  ('naver', 'naver', 'Naver', 'not_connected', 1, 'ko 第一优先级'),
  ('yahoo', 'yahoo', 'Yahoo', 'not_connected', 1, ''),
  ('yahoo_jp', 'yahoo_jp', 'Yahoo! JAPAN', 'not_connected', 1, 'ja 第一优先级但无官方路径；一期未接入'),
  ('duckduckgo', 'duckduckgo', 'DuckDuckGo', 'not_connected', 1, ''),
  ('yandex', 'yandex', 'Yandex', 'not_connected', 2, '二期待接入；一期不接');

-- 种子行：服务商 6 行（status 一律 not_connected；api_base_url 一律留空；
-- dataforseo / serpapi 为付费源占位，一期不接线）
INSERT OR IGNORE INTO seo_providers (id, name, kind, api_base_url, auth_type, cost_per_1k_usd, monthly_free_quota, status, notes) VALUES
  ('brightdata', 'Bright Data', 'serp_api', '', 'api_key', 0, 5000, 'not_connected', '免费额度内主力 SERP 源；超额度即停，不自动转付费'),
  ('naver_api_hub', 'NAVER API HUB', 'official', '', 'api_key', 0, 0, 'not_connected', '当前临时免费；开户条件待 G6 复核'),
  ('gsc', 'Google Search Console', 'official', '', 'service_account', 0, 0, 'not_connected', ''),
  ('bing_webmaster', 'Bing Webmaster Tools', 'official', '', 'api_key', 0, 0, 'not_connected', ''),
  ('dataforseo', 'DataForSEO', 'serp_api', '', 'api_key', 0, 0, 'not_connected', '付费源，一期不接；签约前须法务复核'),
  ('serpapi', 'SerpApi', 'serp_api', '', 'api_key', 0, 0, 'not_connected', '付费源，一期不接；Google 2025-12 起诉案须法务复核');
