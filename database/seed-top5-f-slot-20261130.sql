-- JB8.ai F 位（底部悬浮广告条）创意补种（2026-11-30）
-- 背景：浮条只认 slot F（lib/floating-ad.ts FLOATING_AD_SLOT = "F"），
-- 但现有创意只覆盖 A/C/D/E（v2 广告包 docs/drafts/top5-*-ads.json 只有 slot-a–e；
-- TEST 创意只覆盖 A/C/D/E/COMMUNITY_BANNER），F 位无可用创意，/admin/ads 建不了 F 活动。
-- 本文件补 9 条 F 位创意 + 9 条 F 位活动，内容复用亚洲 Top-5 专题（广告优先级 20，最高），
-- 与 crea-top5-*（slot-d）标题/文案/图片/链接逐字一致，只换 id 与 slot_id。
-- 为什么不用同一个创意 id：F 位定义（lib/ads.ts）要求“同一创意不得在同一页与 E 位卡片
-- 同时出现”；E 位活动用的就是 crea-top5-<lang>，F 位必须用新 id（crea-top5-f-<lang>），
-- 否则手机页浮条与 E 卡片会同时出现同一创意。
-- 应用方式（staging 回滚完成、/api 恢复后再执行；不得直接写线上 D1，须走既定部署流程）：
--   wrangler d1 execute jb8-ai-staging --remote --file=database/seed-top5-f-slot-20261130.sql
--   或在 /admin/ads 手工建：先建 9 条创意（下表值），再建 9 条活动（slot F + 对应创意）。
-- 注意：
--   1. 创意图片为本站自有封面 /articles/top5-casinos-2026/cover.svg（非品牌官方图片，无授权问题）。
--   2. 全部 INSERT OR IGNORE，重复执行安全。投放期 2026-11-28 至 2027-05-28，与其他 Top-5 活动一致；
--      专题活动 priority=20，高于测试活动的 10，serveAd 按 priority 降序取首条。
--   3. 新 id 前缀 crea-top5-f- 仍命中 seed-top5-target-workersdev.sql 的 LIKE 'crea-top5-%'，
--      且 target_url 已直接写 workers.dev，无需再改 LIKE 范围。
--   4. 广告主为 JB8.ai 自身（站内专题推广），非外部广告主。

-- ---------- 创意（9 条，每语言 1 条，slot-f） ----------
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status) VALUES ('crea-top5-f-zh-cn', 'slot-f', 'JB8.ai', '2026年亚洲五大在线赌场评测', 'M88、BK8、FUN88、平博与MK体育：品牌实力、体育赞助与市场评测。', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-asian-online-casinos-2026', 'zh-CN', 'approved');
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status) VALUES ('crea-top5-f-zh-tw', 'slot-f', 'JB8.ai', '2026年亞洲五大線上賭場評測', 'M88、BK8、FUN88、平博與MK體育：品牌實力、體育贊助與市場評測。', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/zh-TW/articles/top-5-asian-online-casinos-2026', 'zh-TW', 'approved');
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status) VALUES ('crea-top5-f-en', 'slot-f', 'JB8.ai', 'Top 5 Asian Online Casinos 2026', 'M88, BK8, FUN88, Pinnacle & MK Sports: brand strength, sponsorships and market review.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-asian-online-casinos-2026', 'en', 'approved');
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status) VALUES ('crea-top5-f-ja', 'slot-f', 'JB8.ai', '2026年アジアのオンラインカジノTOP5', 'M88・BK8・FUN88・Pinnacle・MK体育のブランド力とスポンサーシップを徹底レビュー。', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/ja/articles/top-5-asian-online-casinos-2026', 'ja', 'approved');
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status) VALUES ('crea-top5-f-ko', 'slot-f', 'JB8.ai', '2026년 아시아 5대 온라인 카지노', 'M88, BK8, FUN88, 피나클, MK스포츠의 브랜드와 스폰서십을 심층 리뷰합니다.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/ko/articles/top-5-asian-online-casinos-2026', 'ko', 'approved');
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status) VALUES ('crea-top5-f-th', 'slot-f', 'JB8.ai', '5 คาสิโนออนไลน์ชั้นนำของเอเชีย 2026', 'M88, BK8, FUN88, Pinnacle และ MK Sports: รีวิวแบรนด์และสปอนเซอร์', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/th/articles/top-5-asian-online-casinos-2026', 'th', 'approved');
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status) VALUES ('crea-top5-f-es', 'slot-f', 'JB8.ai', 'Top 5 de casinos en línea de Asia 2026', 'M88, BK8, FUN88, Pinnacle y MK Sports: marcas, patrocinios y mercado.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/es/articles/top-5-asian-online-casinos-2026', 'es', 'approved');
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status) VALUES ('crea-top5-f-fr', 'slot-f', 'JB8.ai', 'Top 5 des casinos en ligne asiatiques 2026', 'M88, BK8, FUN88, Pinnacle et MK Sports : marques, parrainages et marché.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/fr/articles/top-5-asian-online-casinos-2026', 'fr', 'approved');
INSERT OR IGNORE INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, target_url, locale, status) VALUES ('crea-top5-f-ar', 'slot-f', 'JB8.ai', 'أفضل 5 كازينوهات على الإنترنت في آسيا 2026', 'M88 وBK8 وFUN88 وPinnacle وMK Sports: مراجعة العلامات والرعايات والسوق.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/ar/articles/top-5-asian-online-casinos-2026', 'ar', 'approved');

-- ---------- 活动（9 条：F 位 × 9 语言） ----------
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country) VALUES ('camp-top5-f-zh-cn', 'TOP5 专题 F zh-CN', 'slot-f', 'crea-top5-f-zh-cn', 'active', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 20, 1, 'all', 'zh-CN', '');
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country) VALUES ('camp-top5-f-zh-tw', 'TOP5 专题 F zh-TW', 'slot-f', 'crea-top5-f-zh-tw', 'active', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 20, 1, 'all', 'zh-TW', '');
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country) VALUES ('camp-top5-f-en', 'TOP5 专题 F en', 'slot-f', 'crea-top5-f-en', 'active', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 20, 1, 'all', 'en', '');
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country) VALUES ('camp-top5-f-ja', 'TOP5 专题 F ja', 'slot-f', 'crea-top5-f-ja', 'active', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 20, 1, 'all', 'ja', '');
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country) VALUES ('camp-top5-f-ko', 'TOP5 专题 F ko', 'slot-f', 'crea-top5-f-ko', 'active', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 20, 1, 'all', 'ko', '');
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country) VALUES ('camp-top5-f-th', 'TOP5 专题 F th', 'slot-f', 'crea-top5-f-th', 'active', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 20, 1, 'all', 'th', '');
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country) VALUES ('camp-top5-f-es', 'TOP5 专题 F es', 'slot-f', 'crea-top5-f-es', 'active', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 20, 1, 'all', 'es', '');
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country) VALUES ('camp-top5-f-fr', 'TOP5 专题 F fr', 'slot-f', 'crea-top5-f-fr', 'active', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 20, 1, 'all', 'fr', '');
INSERT OR IGNORE INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country) VALUES ('camp-top5-f-ar', 'TOP5 专题 F ar', 'slot-f', 'crea-top5-f-ar', 'active', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 20, 1, 'all', 'ar', '');

-- ---------- 核验 ----------
SELECT 'creatives_f' AS t, COUNT(*) AS n FROM ad_creatives WHERE id LIKE 'crea-top5-f-%';
SELECT 'campaigns_f' AS t, COUNT(*) AS n FROM ad_campaigns WHERE id LIKE 'camp-top5-f-%';
