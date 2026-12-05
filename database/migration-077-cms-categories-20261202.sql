-- 077 资讯主题频道（2026-12-02）
-- 分类定义迁后台可管：cms_categories 表（slug + 十语种标签 JSON +
-- 排序/启用/公开），前台只读配置、不写死（见 lib/cms-categories.ts）。
--
-- 注意 FK：生产 D1 的 foreign_keys 是开的，cms_article_translations
-- 引用 cms_articles(id)，重建要 DROP 父表，必须先关 FK（030/052 同款
-- 操作在生产应用时即如此；本文件首尾开关，批内生效，执行完恢复）。
PRAGMA foreign_keys = OFF;
--
-- 关键前置：cms_articles.category 现有 11 值 CHECK（migration-052），
-- 不去掉它，映射 UPDATE 与今后任何新频道都会被 CHECK 拦住。
-- SQLite / D1 的 ALTER 不能改 CHECK 约束，故按 migration-030/052 的做法
-- 重建 cms_articles：新表 category 不再设 CHECK——分类允许值改由 API 层
-- 对照 cms_categories 表校验（lib/cms-categories.ts），后台新增频道
-- 无需再改表结构（这正是“不改代码可扩展”的前提）。
-- 其余列与约束照搬生产现行定义（migration-052）；数据全量复制，索引重建。
-- 幂等：重建后重复执行仍可跑通（新表已无 CHECK，复制与映射均为 no-op）；
-- 种子 INSERT OR IGNORE、映射按旧值 UPDATE，重跑不报错。
-- 部署时由部署协调人应用；本地 cf:preview 须先对本地 D1 应用本文件。

CREATE TABLE cms_articles_new (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'news',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_review', 'scheduled', 'published', 'withdrawn', 'rejected')),
  author TEXT NOT NULL DEFAULT '',
  editor TEXT NOT NULL DEFAULT '',
  featured_image TEXT NOT NULL DEFAULT '',
  image_alt TEXT NOT NULL DEFAULT '',
  affiliate_disclosure TEXT NOT NULL DEFAULT '',
  risk_disclosure TEXT NOT NULL DEFAULT '',
  brand_links_json TEXT NOT NULL DEFAULT '{}',
  related_articles_json TEXT NOT NULL DEFAULT '[]',
  update_log_json TEXT NOT NULL DEFAULT '[]',
  platform_card_slug TEXT NOT NULL DEFAULT '',
  publish_at TEXT,
  scheduled_at TEXT,
  expires_at TEXT,
  last_verified_at TEXT,
  view_count INTEGER NOT NULL DEFAULT 0,
  click_count INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_by TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO cms_articles_new
  (id, slug, category, status, author, editor, featured_image, image_alt,
   affiliate_disclosure, risk_disclosure, brand_links_json,
   related_articles_json, update_log_json, platform_card_slug,
   publish_at, scheduled_at, expires_at, last_verified_at,
   view_count, click_count, deleted_at,
   created_by, updated_by, created_at, updated_at)
SELECT
  id, slug, category, status, author, editor, featured_image, image_alt,
  affiliate_disclosure, risk_disclosure, brand_links_json,
  related_articles_json, update_log_json, platform_card_slug,
  publish_at, scheduled_at, expires_at, last_verified_at,
  view_count, click_count, deleted_at,
  created_by, updated_by, created_at, updated_at
FROM cms_articles;

DROP TABLE cms_articles;

ALTER TABLE cms_articles_new RENAME TO cms_articles;

CREATE INDEX IF NOT EXISTS idx_cms_articles_status ON cms_articles(status);
CREATE INDEX IF NOT EXISTS idx_cms_articles_category ON cms_articles(category);
CREATE INDEX IF NOT EXISTS idx_cms_articles_scheduled ON cms_articles(scheduled_at) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_cms_articles_publish ON cms_articles(publish_at);

CREATE TABLE IF NOT EXISTS cms_categories (
  slug TEXT PRIMARY KEY,
  labels_json TEXT NOT NULL DEFAULT '{}',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  is_public INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT '2026-12-02T03:00:00Z',
  updated_at TEXT NOT NULL DEFAULT '2026-12-02T03:00:00Z'
);

INSERT OR IGNORE INTO cms_categories (slug, labels_json, sort_order, is_active, is_public) VALUES
('casino', '{"zh-CN":"加密赌场","zh-TW":"加密賭場","en":"Crypto Casino","ko":"암호화폐 카지노","ja":"暗号資産カジノ","ar":"كازينو العملات المشفرة","th":"คาสิโนคริปโต","es":"Casino cripto","fr":"Casino crypto","ru":"Криптоказино"}', 10, 1, 1),
('exchange', '{"zh-CN":"交易所","zh-TW":"交易所","en":"Exchange","ko":"거래소","ja":"取引所","ar":"منصة التداول","th":"เอ็กซ์เชนจ์","es":"Exchange","fr":"Exchange","ru":"Биржа"}', 20, 1, 1),
('dex', '{"zh-CN":"DEX","zh-TW":"DEX","en":"DEX","ko":"DEX","ja":"DEX","ar":"DEX","th":"DEX","es":"DEX","fr":"DEX","ru":"DEX"}', 30, 1, 1),
('web3', '{"zh-CN":"Web3","zh-TW":"Web3","en":"Web3","ko":"Web3","ja":"Web3","ar":"Web3","th":"Web3","es":"Web3","fr":"Web3","ru":"Web3"}', 40, 1, 1),
('news', '{"zh-CN":"资讯","zh-TW":"資訊","en":"News","ko":"뉴스","ja":"ニュース","ar":"أخبار","th":"ข่าวสาร","es":"Noticias","fr":"Actualités","ru":"Новости"}', 50, 1, 1),
('tutorial', '{"zh-CN":"教程","zh-TW":"教學","en":"Tutorials","ko":"튜토리얼","ja":"チュートリアル","ar":"دروس تعليمية","th":"บทเรียน","es":"Tutoriales","fr":"Tutoriels","ru":"Руководства"}', 60, 1, 1),
('security', '{"zh-CN":"防骗","zh-TW":"防騙","en":"Anti-Scam","ko":"사기 예방","ja":"詐欺防止","ar":"مكافحة الاحتيال","th":"ป้องกันการหลอกลวง","es":"Antiestafa","fr":"Anti-arnaque","ru":"Антимошенничество"}', 70, 1, 1),
('community', '{"zh-CN":"社区精选","zh-TW":"社區精選","en":"Community Picks","ko":"커뮤니티 추천","ja":"コミュニティ特集","ar":"مختارات المجتمع","th":"คัดสรรจากชุมชน","es":"Selección de la comunidad","fr":"Sélection communautaire","ru":"Выбор сообщества"}', 80, 1, 1),
('announcements', '{"zh-CN":"站内公告","zh-TW":"站內公告","en":"Announcements","ko":"공지사항","ja":"お知らせ","ar":"إعلانات الموقع","th":"ประกาศ","es":"Anuncios","fr":"Annonces","ru":"Объявления"}', 90, 1, 1),
('legal', '{"zh-CN":"法律页","zh-TW":"法律頁","en":"Legal","ko":"법률","ja":"法務情報","ar":"معلومات قانونية","th":"ข้อมูลทางกฎหมาย","es":"Legal","fr":"Mentions légales","ru":"Правовая информация"}', 100, 1, 0);

-- 旧分类（文章类型）→ 主题频道映射：
--   casino-review → casino；cex-review + exchange-review → exchange
--   （去重：两者疑似重复，exchange-review 仅 top-5-crypto-exchanges-2026 一篇）；
--   dex-review → dex；fun-web-review → web3；
--   platform-review 按篇拆：1inch/aster/dydx/jupiter/pancakeswap → dex，
--   imtoken/metamask/tokenpocket（钱包）→ web3；
--   news → news（资讯频道保留），其中防骗 2 篇 → security；
--   tutorial → tutorial，其中防骗 2 篇 → security；
--   community-feature → community；announcements / legal 不动。

-- 按篇例外先行（再跑整类映射时不再命中）：
-- 防骗 4 篇 → security（2 篇 news + 2 篇 tutorial）
UPDATE cms_articles SET category = 'security' WHERE slug IN ('security-reminder', 'seed-phrase-theft-paths-2026', 'web3-anti-scam-guide-2026', 'seed-phrase-backup-guide-2026');
-- platform-review 按篇拆：5 篇 DEX 产品 → dex，3 篇钱包 → web3
UPDATE cms_articles SET category = 'dex' WHERE slug IN ('1inch-review-2026', 'aster-review-2026', 'dydx-review-2026', 'jupiter-review-2026', 'pancakeswap-review-2026');
UPDATE cms_articles SET category = 'web3' WHERE slug IN ('imtoken-review-2026', 'metamask-review-2026', 'tokenpocket-review-2026');

-- 整类映射：
UPDATE cms_articles SET category = 'casino' WHERE category = 'casino-review';
UPDATE cms_articles SET category = 'exchange' WHERE category IN ('cex-review', 'exchange-review');
UPDATE cms_articles SET category = 'dex' WHERE category = 'dex-review';
UPDATE cms_articles SET category = 'web3' WHERE category = 'fun-web-review';
UPDATE cms_articles SET category = 'community' WHERE category = 'community-feature';
-- 兜底：审计时未见的 platform-review 残留行一律进 web3（8 篇已按篇拆完，正常应为 0 行）
UPDATE cms_articles SET category = 'web3' WHERE category = 'platform-review';
-- news / tutorial / announcements / legal 保持原 slug，不动。

PRAGMA foreign_keys = ON;
