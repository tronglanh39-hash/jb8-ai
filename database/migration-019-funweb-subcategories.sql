-- JB8.ai — D1 migration 019（H 组，2026-11-27，用户 2026-11-27 23:30 追加决定）
-- Fun Web 内部分类：成人视频 / 影视 / VPN / 体育直播。
--
-- 本迁移只含子类目结构与归属，不动其他三类的 category 字段，不碰
-- C 组的 migration-016 / 标签表，不碰 B 组的 migration-015 与 Fun Web 成员文件。
--
-- 表：
--   fun_web_subcategories（id、slug 唯一、name 英文标准名、sort_order、active）
--   fun_web_subcategory_translations（子类目名称九语言；惯例取
--     platform_translations：独立翻译表、(subcategory_id, locale) 联合主键、
--     status/reviewed 字段；不用 site_texts——site_texts 是全站文案键值，
--     不适合按实体挂九语言名称。缺译时前台回退英文名，见 lib/fun-web-subcategories.ts）
--   platform_subcategory（platform_id + subcategory_id 唯一；Fun Web 站点专用，
--     其它三类平台不得挂子类目，由后台 assign 接口校验 category='fun-web'）
--
-- 归属（只按下述清单落盘；影视子类目只建结构、内容为空，前台 Coming Soon，
-- 用户后续再补站点，本迁移绝不擅自塞站）：
--   adult-video 成人视频：missav、pornhub、xvideos、xnxx、xhamster（5 家，B 组已落盘）
--   sports-live 体育直播：eslive（B 组已落盘，seed-fun-web.sql 有 seed_eslive 行）
--   vpn：nordvpn、surfshark（G 组已落盘，migration-018，slug 与该文件核对一致）
--   movies-tv 影视：无归属行。
--
-- 幂等：建表 IF NOT EXISTS、种子 INSERT OR IGNORE、归属 INSERT OR IGNORE
-- （SELECT … WHERE slug …）；重复执行结果不变，已有后台改名/翻译不被覆盖。
-- 应用（本地）：python3 scripts/apply-d1.py database/migration-019-funweb-subcategories.sql
-- 线上由总协调人随部署一起应用；应用前请备份 D1。

CREATE TABLE IF NOT EXISTS fun_web_subcategories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fun_web_subcategory_translations (
  subcategory_id TEXT NOT NULL REFERENCES fun_web_subcategories(id),
  locale TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'reviewed', 'published')),
  reviewed INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (subcategory_id, locale)
);

CREATE TABLE IF NOT EXISTS platform_subcategory (
  platform_id TEXT NOT NULL REFERENCES platforms(id),
  subcategory_id TEXT NOT NULL REFERENCES fun_web_subcategories(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (platform_id, subcategory_id)
);
CREATE INDEX IF NOT EXISTS idx_platform_subcategory_sub ON platform_subcategory(subcategory_id);
CREATE INDEX IF NOT EXISTS idx_platform_subcategory_platform ON platform_subcategory(platform_id);

-- 四个子类目（英文名即九语言缺译时的回退名）。
INSERT OR IGNORE INTO fun_web_subcategories (id, slug, name, sort_order, active) VALUES
  ('sub_adult_video', 'adult-video', 'Adult Videos', 10, 1),
  ('sub_movies_tv', 'movies-tv', 'Movies & TV', 20, 1),
  ('sub_vpn', 'vpn', 'VPN', 30, 1),
  ('sub_sports_live', 'sports-live', 'Live Sports', 40, 1);

-- 子类目名称九语言（4 × 9 = 36 行；INSERT OR IGNORE：后台改过的译名不被覆盖）。
INSERT OR IGNORE INTO fun_web_subcategory_translations (subcategory_id, locale, name, status, reviewed) VALUES
  ('sub_adult_video', 'zh-CN', '成人视频', 'published', 1),
  ('sub_adult_video', 'zh-TW', '成人影片', 'published', 1),
  ('sub_adult_video', 'en', 'Adult Videos', 'published', 1),
  ('sub_adult_video', 'ko', '성인 비디오', 'published', 1),
  ('sub_adult_video', 'ja', 'アダルト動画', 'published', 1),
  ('sub_adult_video', 'ar', 'فيديوهات للبالغين', 'published', 1),
  ('sub_adult_video', 'th', 'วิดีโอผู้ใหญ่', 'published', 1),
  ('sub_adult_video', 'es', 'Videos para adultos', 'published', 1),
  ('sub_adult_video', 'fr', 'Vidéos pour adultes', 'published', 1),
  ('sub_movies_tv', 'zh-CN', '影视', 'published', 1),
  ('sub_movies_tv', 'zh-TW', '影視', 'published', 1),
  ('sub_movies_tv', 'en', 'Movies & TV', 'published', 1),
  ('sub_movies_tv', 'ko', '영화 & TV', 'published', 1),
  ('sub_movies_tv', 'ja', '映画・TV', 'published', 1),
  ('sub_movies_tv', 'ar', 'أفلام وتلفزيون', 'published', 1),
  ('sub_movies_tv', 'th', 'ภาพยนตร์และทีวี', 'published', 1),
  ('sub_movies_tv', 'es', 'Cine y TV', 'published', 1),
  ('sub_movies_tv', 'fr', 'Films et TV', 'published', 1),
  ('sub_vpn', 'zh-CN', 'VPN', 'published', 1),
  ('sub_vpn', 'zh-TW', 'VPN', 'published', 1),
  ('sub_vpn', 'en', 'VPN', 'published', 1),
  ('sub_vpn', 'ko', 'VPN', 'published', 1),
  ('sub_vpn', 'ja', 'VPN', 'published', 1),
  ('sub_vpn', 'ar', 'VPN', 'published', 1),
  ('sub_vpn', 'th', 'VPN', 'published', 1),
  ('sub_vpn', 'es', 'VPN', 'published', 1),
  ('sub_vpn', 'fr', 'VPN', 'published', 1),
  ('sub_sports_live', 'zh-CN', '体育直播', 'published', 1),
  ('sub_sports_live', 'zh-TW', '體育直播', 'published', 1),
  ('sub_sports_live', 'en', 'Live Sports', 'published', 1),
  ('sub_sports_live', 'ko', '스포츠 생중계', 'published', 1),
  ('sub_sports_live', 'ja', 'スポーツライブ', 'published', 1),
  ('sub_sports_live', 'ar', 'بث رياضي مباشر', 'published', 1),
  ('sub_sports_live', 'th', 'ถ่ายทอดสดกีฬา', 'published', 1),
  ('sub_sports_live', 'es', 'Deportes en vivo', 'published', 1),
  ('sub_sports_live', 'fr', 'Sports en direct', 'published', 1);

-- 归属：成人视频 5 家（仅当平台行存在且 category='fun-web' 且未软删除时关联）。
INSERT OR IGNORE INTO platform_subcategory (platform_id, subcategory_id)
SELECT p.id, 'sub_adult_video' FROM platforms p
 WHERE p.slug IN ('missav', 'pornhub', 'xvideos', 'xnxx', 'xhamster')
   AND p.category = 'fun-web' AND p.deleted_at IS NULL;

-- 归属：体育直播 ESLive（B 组已落盘；若库里尚无该行，本句选不到行，
-- 属预期空操作，重跑本迁移即关联）。
INSERT OR IGNORE INTO platform_subcategory (platform_id, subcategory_id)
SELECT p.id, 'sub_sports_live' FROM platforms p
 WHERE p.slug = 'eslive'
   AND p.category = 'fun-web' AND p.deleted_at IS NULL;

-- 归属：VPN 两家 NordVPN / Surfshark（G 组已落盘，migration-018；
-- 若库里尚无该行，本句选不到行，重跑本迁移即关联）。
INSERT OR IGNORE INTO platform_subcategory (platform_id, subcategory_id)
SELECT p.id, 'sub_vpn' FROM platforms p
 WHERE p.slug IN ('nordvpn', 'surfshark')
   AND p.category = 'fun-web' AND p.deleted_at IS NULL;

-- 影视（movies-tv）刻意无归属行：只建结构、内容为空，前台 Coming Soon。
