-- JB8.ai — D1 migration 015（B 组，2026-11-27，用户 2026-11-27 23:28 决定）
-- Fun Web 调整：保留 5 家成人视频站、软删除 Brazzers / JavDB / OnlyFans、
-- 新增 ESLive 体育赛事直播站。
--
-- 编号说明（F 组集成，2026-11-27）：本文件 B 组初版编号 020，与 A 组
-- migration-020-home-order-carousel-rewards.sql 撞号；按总协调人最终定号，
-- B 组为 015，A 组为 020。编号顺序为 015 → 016 → 017 → 018 → 019 → 020，
-- 但本迁移重建 platforms 时复制 default_review_count 列，前置要求
-- migration-017 已应用，故实际应用顺序为 017 → 015 → 016 → 018 → 019 →
-- 020（唯一偏离编号顺序处；若按编号顺序先应用本迁移，重建的 SELECT 会因
-- 旧表无 default_review_count 列而失败，且后续 DROP TABLE 会误删平台表，
-- 绝不可先跑本迁移）。
--
-- 1) platforms 重建（SQLite 不能直接改 CHECK 约束，沿用 migration-011 同款
--    重建做法：建新表 → 拷数据 → 删旧表 → 改名 → 重建索引）：
--    * logo_kind 增加 'user'（用户提供）：ESLive 的 Logo 是用户上传的品牌标志
--      文件，既非官方 Brand Kit 资源、亦非 JB8.ai 二次设计；原 CHECK 只有
--      ('jb8','official')，如实记录只能加值。管理后台与前台同步接受 'user'
--      （见 app/api/admin/platforms/*、app/admin/platforms/page.tsx、
--      lib/content.ts）；绝不把用户提供的图标标成 official 或 jb8。
--    * 新增 is_adult INTEGER NOT NULL DEFAULT 0：成人内容标记（前台 18+ 徽章
--      与成人合规区改以此列为准，不再以 category='fun-web' 一刀切——ESLive
--      同属 fun-web 分类但不是成人站）。5 家成人视频站置 1，ESLive 置 0，
--      其余三类平台默认 0。
--    * 重建完整复制截至 migration-017 的全部列（default_rating、logo_path_prev、
--      default_review_count）与两个索引；016/018/019 均未向 platforms 加列
--      （016 为 platform_tags 表、018 为 VPN 行、019 为子类目三张新表），
--      故重建不丢列。若未来有迁移向 platforms 加列，须同步更新本重建定义。
--    * 幂等：与 migration-011 同款——重跑时 platforms_new 不存在即重建，
--      INSERT OR IGNORE 拷贝、DROP/改名后结果相同；is_adult 已置 1 的行
--      拷贝时原值保留。
-- 2) Brazzers / JavDB / OnlyFans：平台行软删除（active=0 + deleted_at，
--    数据保留备查），FAQ/奖励/公告/详情区关联行删除（这几张表无 deleted_at
--    列，只能硬删除；内容可从 git 历史的旧种子恢复）。翻译行、评价、点击
--    历史保留（与 migration-010 GMGN 同款口径）。前台查询均带
--    active=1 AND deleted_at IS NULL，三家不再出现在列表、详情、搜索、
--    轮播（轮播分类范围本就只有 cex/dex/casino，见 migration-020-home-order-carousel-rewards.sql）。
--    品牌牌文件 public/platforms/{brazzers,javdb,onlyfans}.svg 保留在仓库备查，
--    前台不再引用。
-- 3) ESLive：平台行 + 9 语言翻译 + 每语言 3 条 FAQ（与 seed-fun-web.sql
--    同源同 id，INSERT OR REPLACE 幂等；种子重跑与迁移重跑结果一致）。
--    官网 URL：联网核实未找到可信的 ESLive 体育直播官网——唯一同名站
--    eslive.tv 是电竞赛程/直播站，与用户所述“全球体育赛事直播 + 邮箱/
--    Telegram 免费试用”不符，不能认定为同一站；故 official_url 留空，
--    affiliate_url 留空，绝不编造。合规提示按体育直播站写，不加 18+ 徽章。
-- 4) ESLive 奖励 9 行（platform_rewards）：用户提供的活动信息，来源记为
--    “用户提供”（verified_by），verified_at 写 2026-11-27；官网未核实，
--    status 标 pending_verification（待核实），绝不写成已核实；cta_label
--    留空（待核实不放强促销按钮）；source_url 留空（信息来自用户，非网页）。
--    奖励仍会显示在 ESLive 详情页；首页奖励精选只含 cex/dex/casino，
--    Fun Web 奖励不上精选（migration-020-home-order-carousel-rewards.sql）。
--
-- 前置：migration-017 已应用（重建复制 default_review_count 列）。
-- 应用（本地）：npx wrangler d1 execute jb8-ai --local --file database/migration-015-funweb-adjust.sql
-- 线上由总协调人随部署一起应用；不要直接对线上库做本文件以外的操作。
-- 部署顺序注意：本迁移编号 015，在 H 组 migration-019 之前应用，019 的
-- ESLive 子类目归属 INSERT 首次应用即关联，无须重跑。

-- 1) platforms 重建：logo_kind + 'user'；新增 is_adult 列。
--    外键开关：d1-schema.sql 置 PRAGMA foreign_keys=ON；外键开启时
--    DROP TABLE platforms 会因 FAQ/翻译/奖励等子表引用而失败，故重建
--    期间暂关外键、重建后恢复（重建全量拷贝行，完整性不受影响；D1
--    侧本身以 defer_foreign_keys 执行，此开关在 D1 上无害）。
PRAGMA foreign_keys=OFF;
CREATE TABLE IF NOT EXISTS platforms_new (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  brand_name TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL REFERENCES platform_categories(slug),
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  official_url TEXT NOT NULL,
  affiliate_url TEXT NOT NULL DEFAULT '',
  backup_url TEXT NOT NULL DEFAULT '',
  brand_color TEXT NOT NULL DEFAULT '#7C5CFF',
  logo_path TEXT NOT NULL DEFAULT '',
  logo_kind TEXT NOT NULL DEFAULT 'jb8' CHECK (logo_kind IN ('jb8','official','user')),
  logo_source TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  deleted_at TEXT,
  created_by TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  default_rating REAL NOT NULL DEFAULT 5.0,
  logo_path_prev TEXT NOT NULL DEFAULT '',
  default_review_count INTEGER NOT NULL DEFAULT 10,
  is_adult INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO platforms_new
  (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active, deleted_at, created_by, updated_by, created_at, updated_at, default_rating, logo_path_prev, default_review_count, is_adult)
SELECT id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active, deleted_at, created_by, updated_by, created_at, updated_at, default_rating, logo_path_prev, default_review_count, 0
  FROM platforms;
DROP TABLE platforms;
ALTER TABLE platforms_new RENAME TO platforms;
CREATE UNIQUE INDEX IF NOT EXISTS idx_platforms_category_sort ON platforms(category, sort_order) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_platforms_category ON platforms(category);
PRAGMA foreign_keys=ON; -- 恢复外键约束（见上）。

-- 2) 软删除 Brazzers / JavDB / OnlyFans（带 deleted_at IS NULL 守卫，重复执行为 no-op）。
UPDATE platforms
   SET active = 0,
       deleted_at = datetime('now'),
       updated_at = datetime('now')
 WHERE slug IN ('brazzers', 'javdb', 'onlyfans')
   AND deleted_at IS NULL;

-- 关联行清理（FAQ/奖励/公告/详情区均无 deleted_at 列，只能硬删除；翻译/评价/点击历史保留备查）。
DELETE FROM platform_faqs
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug IN ('brazzers', 'javdb', 'onlyfans'));
DELETE FROM platform_rewards
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug IN ('brazzers', 'javdb', 'onlyfans'));
DELETE FROM platform_announcements
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug IN ('brazzers', 'javdb', 'onlyfans'));
DELETE FROM platform_detail_sections
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug IN ('brazzers', 'javdb', 'onlyfans'));

-- 5 家保留的成人视频站标为成人内容（ESLive 与其余三类保持 is_adult=0）。
UPDATE platforms SET is_adult = 1, updated_at = datetime('now')
 WHERE slug IN ('missav', 'pornhub', 'xvideos', 'xnxx', 'xhamster')
   AND deleted_at IS NULL;

-- 3) ESLive：平台行 + 9 语言翻译 + 每语言 3 条 FAQ（与 seed-fun-web.sql 同源）。
INSERT OR REPLACE INTO platforms (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active, default_rating, is_adult, created_by) VALUES ('seed_eslive', 'eslive', 'ESLive', 'ESLive', 'fun-web', 'Live global sports in HD with no delay, no ads, and multilingual streams!', 'ESLive is a live streaming site for global sports events, offering HD streams with no delay, no ads, and multilingual sources. New users can try it free for 1 hour by verifying an email address, or for 12 hours by verifying Telegram.', '', '', '', '#E60F28', '/platforms/eslive.png', 'user', 'User-provided: ES LIVE logo image uploaded by the user (~/workspace/user/files/1000006690_0_sk10.png), black background with red ''ES'' + white ''LIVE''; converted JPEG pixels to PNG (public/platforms/eslive.png). Official site unverified; not an official Brand Kit asset, not a JB8.ai secondary design.', 0, 60, 1, 5.0, 0, 'seed-b-group');
INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-CN', 'ESLive', '高清无延迟，实时全球体育赛事直播，无广告，多语种直播源！', 'ESLive 是全球体育赛事直播站，提供高清无延迟的实时直播，无广告，并提供多语种直播源。新用户验证邮箱可免费试用 1 小时，验证 Telegram 可免费试用 12 小时。', 'published', 1);
INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-TW', 'ESLive', '高清無延遲，即時全球體育賽事直播，無廣告，多語種直播源！', 'ESLive 是全球體育賽事直播站，提供高清無延遲的即時直播，無廣告，並提供多語種直播源。新用戶驗證電子郵件可免費試用 1 小時，驗證 Telegram 可免費試用 12 小時。', 'published', 1);
INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'eslive'), 'en', 'ESLive', 'Live global sports in HD with no delay, no ads, and multilingual streams!', 'ESLive is a live streaming site for global sports events, offering HD streams with no delay, no ads, and multilingual sources. New users can try it free for 1 hour by verifying an email address, or for 12 hours by verifying Telegram.', 'published', 1);
INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'eslive'), 'ko', 'ESLive', '고화질 무지연, 실시간 글로벌 스포츠 생중계, 광고 없음, 다국어 중계!', 'ESLive는 전 세계 스포츠 경기를 실시간으로 중계하는 사이트로, 고화질 무지연 스트리밍을 광고 없이 제공하며 다국어 중계원을 지원합니다. 신규 사용자는 이메일을 인증하면 1시간, Telegram을 인증하면 12시간 무료로 체험할 수 있습니다.', 'published', 1);
INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'eslive'), 'ja', 'ESLive', '高画質・低遅延で世界のスポーツをライブ中継、広告なし、多言語配信！', 'ESLiveは世界のスポーツイベントをライブ配信するサイトで、高画質・低遅延のストリーミングを広告なしで提供し、多言語の配信源に対応しています。新規ユーザーはメールアドレス認証で1時間、Telegram認証で12時間無料で試用できます。', 'published', 1);
INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'eslive'), 'ar', 'ESLive', 'بث مباشر لأبرز الأحداث الرياضية العالمية بجودة عالية وبدون تأخير، بدون إعلانات، ومصادر بث متعددة اللغات!', 'ESLive هو موقع بث مباشر للأحداث الرياضية العالمية، يقدم بثًا عالي الجودة بدون تأخير وبدون إعلانات، مع مصادر بث متعددة اللغات. يمكن للمستخدمين الجدد تجربته مجانًا لمدة ساعة واحدة عبر التحقق من البريد الإلكتروني، أو لمدة 12 ساعة عبر التحقق من Telegram.', 'published', 1);
INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'eslive'), 'th', 'ESLive', 'ถ่ายทอดสดกีฬาทั่วโลกแบบเรียลไทม์ คมชัด ไม่ดีเลย์ ไม่มีโฆษณา มีแหล่งถ่ายทอดสดหลายภาษา!', 'ESLive คือเว็บไซต์ถ่ายทอดสดการแข่งขันกีฬาทั่วโลก ให้บริการสตรีมคุณภาพสูงแบบไม่ดีเลย์ ไม่มีโฆษณา และมีแหล่งถ่ายทอดสดหลายภาษา ผู้ใช้ใหม่ยืนยันอีเมลเพื่อทดลองใช้ฟรี 1 ชั่วโมง หรือยืนยัน Telegram เพื่อทดลองใช้ฟรี 12 ชั่วโมง', 'published', 1);
INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'eslive'), 'es', 'ESLive', 'Deportes globales en vivo en HD sin retraso, sin anuncios y con transmisiones en varios idiomas.', 'ESLive es un sitio de transmisión en vivo de eventos deportivos globales, con streams en HD sin retraso, sin anuncios y con fuentes en varios idiomas. Los usuarios nuevos pueden probarlo gratis 1 hora verificando su correo electrónico, o 12 horas verificando Telegram.', 'published', 1);
INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ((SELECT id FROM platforms WHERE slug = 'eslive'), 'fr', 'ESLive', 'Du sport mondial en direct en HD, sans délai ni publicité, avec des flux en plusieurs langues !', 'ESLive est un site de streaming en direct d''événements sportifs mondiaux, avec des flux HD sans délai, sans publicité et des sources en plusieurs langues. Les nouveaux utilisateurs peuvent l''essayer gratuitement 1 heure en vérifiant leur e-mail, ou 12 heures en vérifiant Telegram.', 'published', 1);
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-zh-CN-1', (SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-CN', 'ESLive 是什么？', 'ESLive 是全球体育赛事直播站，提供高清无延迟的实时直播，无广告，并提供多语种直播源。新用户验证邮箱可免费试用 1 小时，验证 Telegram 可免费试用 12 小时。', 1, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-zh-CN-2', (SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-CN', '使用 ESLive 需要注意什么？', '请遵守当地法律法规；部分赛事直播在部分地区可能因版权或当地规定而受限，使用前请确认当地规定。', 2, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-zh-CN-3', (SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-CN', '如何提交评价？', '在下方评价区选择 1–5 星并写下使用体验即可提交；评价须经审核通过后展示。', 3, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-zh-TW-1', (SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-TW', 'ESLive 是什麼？', 'ESLive 是全球體育賽事直播站，提供高清無延遲的即時直播，無廣告，並提供多語種直播源。新用戶驗證電子郵件可免費試用 1 小時，驗證 Telegram 可免費試用 12 小時。', 1, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-zh-TW-2', (SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-TW', '使用 ESLive 需要注意什麼？', '請遵守當地法律法規；部分賽事直播在部分地區可能因版權或當地規定而受限，使用前請確認當地規定。', 2, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-zh-TW-3', (SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-TW', '如何提交評價？', '在下方評價區選擇 1–5 星並寫下使用體驗即可提交；評價須經審核通過後展示。', 3, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-en-1', (SELECT id FROM platforms WHERE slug = 'eslive'), 'en', 'What is ESLive?', 'ESLive is a live streaming site for global sports events, offering HD streams with no delay, no ads, and multilingual sources. New users can try it free for 1 hour by verifying an email address, or for 12 hours by verifying Telegram.', 1, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-en-2', (SELECT id FROM platforms WHERE slug = 'eslive'), 'en', 'What should I keep in mind when using ESLive?', 'Please follow your local laws and regulations. Some event streams may be restricted in certain regions due to broadcasting rights or local rules — check the rules where you are before watching.', 2, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-en-3', (SELECT id FROM platforms WHERE slug = 'eslive'), 'en', 'How do I submit a review?', 'Choose 1–5 stars in the review section below and write about your experience to submit. Reviews are shown only after moderation.', 3, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-ko-1', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ko', 'ESLive란 무엇인가요?', 'ESLive는 전 세계 스포츠 경기를 실시간으로 중계하는 사이트로, 고화질 무지연 스트리밍을 광고 없이 제공하며 다국어 중계원을 지원합니다. 신규 사용자는 이메일을 인증하면 1시간, Telegram을 인증하면 12시간 무료로 체험할 수 있습니다.', 1, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-ko-2', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ko', 'ESLive을(를) 사용할 때 주의할 점은 무엇인가요?', '현지 법규를 준수해 주세요. 일부 경기 중계는 중계권이나 현지 규정으로 인해 특정 지역에서 제한될 수 있으니, 시청 전에 현지 규정을 확인해 주세요.', 2, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-ko-3', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ko', '리뷰는 어떻게 제출하나요?', '아래 리뷰란에서 1–5점을 선택하고 사용 경험을 작성하면 제출됩니다. 리뷰는 검토를 통과한 뒤 표시됩니다.', 3, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-ja-1', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ja', 'ESLiveとは何ですか？', 'ESLiveは世界のスポーツイベントをライブ配信するサイトで、高画質・低遅延のストリーミングを広告なしで提供し、多言語の配信源に対応しています。新規ユーザーはメールアドレス認証で1時間、Telegram認証で12時間無料で試用できます。', 1, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-ja-2', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ja', 'ESLiveを利用する際に注意すべきことは何ですか？', '現地の法令を遵守してください。一部の試合配信は放映権や現地の規定により地域によって制限される場合があります。視聴前に現地の規定をご確認ください。', 2, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-ja-3', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ja', 'レビューを投稿するにはどうすればよいですか？', '下のレビュー欄で1〜5つ星を選択し、使用感を書いて送信してください。レビューは審査を通過した後に表示されます。', 3, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-ar-1', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ar', 'ما هي ESLive؟', 'ESLive هو موقع بث مباشر للأحداث الرياضية العالمية، يقدم بثًا عالي الجودة بدون تأخير وبدون إعلانات، مع مصادر بث متعددة اللغات. يمكن للمستخدمين الجدد تجربته مجانًا لمدة ساعة واحدة عبر التحقق من البريد الإلكتروني، أو لمدة 12 ساعة عبر التحقق من Telegram.', 1, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-ar-2', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ar', 'ما الذي يجب مراعاته عند استخدام ESLive؟', 'يُرجى الالتزام بالقوانين واللوائح المحلية. قد تكون بعض بثوث المباريات مقيدة في مناطق معينة بسبب حقوق البث أو اللوائح المحلية، لذا تحقق من القواعد المعمول بها في منطقتك قبل المشاهدة.', 2, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-ar-3', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ar', 'كيف أرسل تقييمًا؟', 'اختر من نجمة إلى 5 نجوم في قسم التقييمات أدناه واكتب تجربتك لإرسالها. لا تُعرض التقييمات إلا بعد مراجعتها.', 3, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-th-1', (SELECT id FROM platforms WHERE slug = 'eslive'), 'th', 'ESLive คืออะไร?', 'ESLive คือเว็บไซต์ถ่ายทอดสดการแข่งขันกีฬาทั่วโลก ให้บริการสตรีมคุณภาพสูงแบบไม่ดีเลย์ ไม่มีโฆษณา และมีแหล่งถ่ายทอดสดหลายภาษา ผู้ใช้ใหม่ยืนยันอีเมลเพื่อทดลองใช้ฟรี 1 ชั่วโมง หรือยืนยัน Telegram เพื่อทดลองใช้ฟรี 12 ชั่วโมง', 1, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-th-2', (SELECT id FROM platforms WHERE slug = 'eslive'), 'th', 'ควรระวังอะไรบ้างเมื่อใช้ ESLive?', 'โปรดปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น การถ่ายทอดสดบางรายการอาจถูกจำกัดในบางพื้นที่เนื่องจากลิขสิทธิ์การถ่ายทอดหรือข้อกำหนดท้องถิ่น โปรดตรวจสอบข้อกำหนดในพื้นที่ของคุณก่อนรับชม', 2, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-th-3', (SELECT id FROM platforms WHERE slug = 'eslive'), 'th', 'จะส่งรีวิวได้อย่างไร?', 'เลือก 1–5 ดาวในส่วนรีวิวด้านล่างแล้วเขียนประสบการณ์การใช้งานเพื่อส่ง รีวิวจะแสดงหลังจากผ่านการตรวจสอบ', 3, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-es-1', (SELECT id FROM platforms WHERE slug = 'eslive'), 'es', '¿Qué es ESLive?', 'ESLive es un sitio de transmisión en vivo de eventos deportivos globales, con streams en HD sin retraso, sin anuncios y con fuentes en varios idiomas. Los usuarios nuevos pueden probarlo gratis 1 hora verificando su correo electrónico, o 12 horas verificando Telegram.', 1, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-es-2', (SELECT id FROM platforms WHERE slug = 'eslive'), 'es', '¿Qué debo tener en cuenta al usar ESLive?', 'Respeta las leyes y normativas locales. Algunas transmisiones pueden estar restringidas en ciertas regiones por derechos de emisión o normas locales; consulta las normas de tu zona antes de verlas.', 2, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-es-3', (SELECT id FROM platforms WHERE slug = 'eslive'), 'es', '¿Cómo envío una reseña?', 'Elige de 1 a 5 estrellas en la sección de reseñas y escribe tu experiencia para enviarla. Las reseñas se muestran solo después de la revisión.', 3, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-fr-1', (SELECT id FROM platforms WHERE slug = 'eslive'), 'fr', 'Qu''est-ce que ESLive ?', 'ESLive est un site de streaming en direct d''événements sportifs mondiaux, avec des flux HD sans délai, sans publicité et des sources en plusieurs langues. Les nouveaux utilisateurs peuvent l''essayer gratuitement 1 heure en vérifiant leur e-mail, ou 12 heures en vérifiant Telegram.', 1, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-fr-2', (SELECT id FROM platforms WHERE slug = 'eslive'), 'fr', 'Que faut-il savoir avant d''utiliser ESLive ?', 'Veuillez respecter les lois et réglementations locales. Certaines retransmissions peuvent être restreintes dans certaines régions pour des raisons de droits de diffusion ou de règles locales ; vérifiez les règles en vigueur chez vous avant de regarder.', 2, 'published', 'seed-b-group');
INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ('faq-eslive-fr-3', (SELECT id FROM platforms WHERE slug = 'eslive'), 'fr', 'Comment envoyer un avis ?', 'Choisissez de 1 à 5 étoiles dans la section des avis ci-dessous et décrivez votre expérience pour l''envoyer. Les avis ne s''affichent qu''après modération.', 3, 'published', 'seed-b-group');
-- 4) ESLive 奖励 9 行：用户提供的活动信息（verified_by='用户提供'），官网未核实，
--    status='pending_verification'，cta_label 留空（待核实不放强促销按钮）。
INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ('rw-eslive-zh-CN', (SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-CN', 'ESLive 新用户奖励', '实时全球体育蓝光直播，无广告；新用户验证邮箱免费试用 1 小时，验证 Telegram 免费试用 12 小时。', '免费试用须验证邮箱或 Telegram；试用时长与适用范围以官方说明为准。', '', '免费试用', '具体优惠信息以官方网站为准。', 'pending_verification', 'seed-b-group', '', '2026-11-27', '用户提供');
INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ('rw-eslive-zh-TW', (SELECT id FROM platforms WHERE slug = 'eslive'), 'zh-TW', 'ESLive 新用戶獎勵', '即時全球體育藍光直播，無廣告；新用戶驗證電子郵件免費試用 1 小時，驗證 Telegram 免費試用 12 小時。', '免費試用須驗證電子郵件或 Telegram；試用時長與適用範圍以官方說明為準。', '', '免費試用', '具體優惠資訊以官方網站為準。', 'pending_verification', 'seed-b-group', '', '2026-11-27', '用户提供');
INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ('rw-eslive-en', (SELECT id FROM platforms WHERE slug = 'eslive'), 'en', 'ESLive New User Free Trial', 'Live global sports in Blu-ray quality with no ads. New users get a free 1-hour trial by verifying an email address, or a free 12-hour trial by verifying Telegram.', 'The free trial requires email or Telegram verification; trial length and availability follow the official terms.', '', 'Free trial', 'Specific offers are subject to the official website.', 'pending_verification', 'seed-b-group', '', '2026-11-27', '用户提供');
INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ('rw-eslive-ko', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ko', 'ESLive 신규 사용자 무료 체험', '실시간 글로벌 스포츠 블루레이 생중계, 광고 없음. 신규 사용자는 이메일 인증 시 1시간, Telegram 인증 시 12시간 무료 체험이 가능합니다.', '무료 체험에는 이메일 또는 Telegram 인증이 필요합니다. 체험 시간과 적용 범위는 공식 안내를 따릅니다.', '', '무료 체험', '구체적인 혜택 정보는 공식 웹사이트를 기준으로 합니다。', 'pending_verification', 'seed-b-group', '', '2026-11-27', '用户提供');
INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ('rw-eslive-ja', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ja', 'ESLive 新規ユーザー無料トライアル', '世界のスポーツをブルーレイ画質でリアルタイム生中継、広告なし。新規ユーザーはメールアドレス認証で1時間、Telegram認証で12時間無料で試用できます。', '無料トライアルにはメールアドレスまたはTelegramの認証が必要です。試用時間と適用範囲は公式の案内に従います。', '', '無料トライアル', '具体的な特典情報は公式サイトに準じます。', 'pending_verification', 'seed-b-group', '', '2026-11-27', '用户提供');
INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ('rw-eslive-ar', (SELECT id FROM platforms WHERE slug = 'eslive'), 'ar', 'ESLive تجربة مجانية للمستخدمين الجدد', 'بث مباشر بجودة Blu-ray للأحداث الرياضية العالمية لحظة بلحظة، بدون إعلانات. يحصل المستخدمون الجدد على تجربة مجانية لمدة ساعة واحدة عبر التحقق من البريد الإلكتروني، أو لمدة 12 ساعة عبر التحقق من Telegram.', 'تتطلب التجربة المجانية التحقق من البريد الإلكتروني أو Telegram؛ وتخضع مدة التجربة ونطاقها للشروط الرسمية.', '', 'تجربة مجانية', 'معلومات العروض المحددة تخضع للموقع الرسمي.', 'pending_verification', 'seed-b-group', '', '2026-11-27', '用户提供');
INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ('rw-eslive-th', (SELECT id FROM platforms WHERE slug = 'eslive'), 'th', 'ESLive ทดลองใช้ฟรีสำหรับผู้ใช้ใหม่', 'ถ่ายทอดสดกีฬาทั่วโลกแบบเรียลไทม์คุณภาพระดับบลูเรย์ ไม่มีโฆษณา ผู้ใช้ใหม่ยืนยันอีเมลทดลองใช้ฟรี 1 ชั่วโมง หรือยืนยัน Telegram ทดลองใช้ฟรี 12 ชั่วโมง', 'การทดลองใช้ฟรีต้องยืนยันอีเมลหรือ Telegram ระยะเวลาและขอบเขตการทดลองใช้เป็นไปตามข้อกำหนดทางการ', '', 'ทดลองใช้ฟรี', 'ข้อมูลข้อเสนอเฉพาะเป็นไปตามเว็บไซต์ทางการ', 'pending_verification', 'seed-b-group', '', '2026-11-27', '用户提供');
INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ('rw-eslive-es', (SELECT id FROM platforms WHERE slug = 'eslive'), 'es', 'ESLive Prueba gratuita para usuarios nuevos', 'Deportes globales en vivo en calidad Blu-ray, sin anuncios. Los usuarios nuevos obtienen una prueba gratuita de 1 hora verificando su correo electrónico, o de 12 horas verificando Telegram.', 'La prueba gratuita requiere verificar el correo electrónico o Telegram; la duración y la disponibilidad siguen las condiciones oficiales.', '', 'Prueba gratuita', 'La información concreta de las ofertas está sujeta al sitio web oficial.', 'pending_verification', 'seed-b-group', '', '2026-11-27', '用户提供');
INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ('rw-eslive-fr', (SELECT id FROM platforms WHERE slug = 'eslive'), 'fr', 'ESLive Essai gratuit pour les nouveaux utilisateurs', 'Du sport mondial en direct en qualité Blu-ray, sans publicité. Les nouveaux utilisateurs obtiennent un essai gratuit d''1 heure en vérifiant leur e-mail, ou de 12 heures en vérifiant Telegram.', 'L''essai gratuit nécessite une vérification par e-mail ou Telegram ; la durée et la disponibilité suivent les conditions officielles.', '', 'Essai gratuit', 'Les informations précises sur les offres sont celles du site officiel.', 'pending_verification', 'seed-b-group', '', '2026-11-27', '用户提供');
-- 恢复（如用户日后改主意）：UPDATE platforms SET deleted_at = NULL, active = 1
-- WHERE slug IN ('brazzers','javdb','onlyfans')（已有 POST /api/admin/platforms/[id]/restore
-- 接口）；FAQ/奖励行需从 git 历史的旧种子恢复后重播。
