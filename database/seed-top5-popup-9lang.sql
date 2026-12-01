-- JB8.ai 专题《2026年亚洲五大在线赌场》弹窗九语言补种（2026-11-29）
-- 用途：把专题弹窗从仅 zh-CN 扩展到全部 9 语言。弹窗投放只认 id='popup'
-- （lib/popup.ts POPUP_ID），主键 (id, locale)，取行逻辑：请求语言行 → en 行
-- 回退 → 无行不弹；zh-CN 行绝不服务非中文用户。
-- 本文件只含新增的 8 行（en、zh-TW、ko、ja、ar、th、es、fr），不含已有的
-- zh-CN 行，不含其他广告、文章与平台数据。en 行会覆盖 ('popup','en') 测试
-- 弹窗行，覆盖后 en 用户看到专题弹窗（en 行同时是所有非中文语言的回退源）。
--
-- 各行设置与 zh-CN 专题弹窗行完全相同：position='center'、delay_seconds=5、
-- frequency='day'、pages='all'、devices='all'、trigger='delay'、
-- starts_at='2026-11-28T00:00:00Z'、ends_at='2027-05-28T00:00:00Z'、enabled=1。
-- title/body/image_url/target_url 取自 database/seed-top5-casinos-ads.sql
-- 第 20–28 行的各语言 ad_creatives；image_url 全部为本站自有封面
-- '/articles/top5-casinos-2026/cover.svg'。
-- 注意：target_url 已按用户 2026-11-30 决定改用 https://jb8-ai.tronglanh39.workers.dev/{locale}/...；
-- jb8.ai 已确认打不开（DNS 失败），2026-11-30 用户决定全部广告目标改用 workers.dev 文章链接
-- （见 database/seed-top5-target-workersdev.sql）。
--
-- 执行方式（线上应用，须走既定部署流程，不得直接写线上 D1 之外的旁路）：
--   npx wrangler d1 execute jb8-ai --file=database/seed-top5-popup-9lang.sql
-- 重复执行安全（INSERT OR REPLACE，按 (id, locale) 覆盖）。
--
-- 回滚办法：测试弹窗的原始字段值未在本文件内复原——回滚不是恢复测试弹窗，
-- 而是在后台把这 8 行的 enabled 改为 0（停用），或直接删除这 8 行
-- （DELETE FROM popup_ad WHERE id='popup' AND locale IN
-- ('en','zh-TW','ko','ja','ar','th','es','fr')）。删除后对应语言无行，
-- 按取行逻辑回退 en 行（en 行也被删则不弹）；如需恢复 en 测试弹窗，
-- 须按 database/migration-026-test-ads.sql 重新写入测试行。

INSERT OR REPLACE INTO popup_ad (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled) VALUES ('popup', 'en', 'Top 5 Asian Online Casinos 2026', 'M88, BK8, FUN88, Pinnacle & MK Sports: brand strength, sponsorships and market review.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/en/articles/top-5-asian-online-casinos-2026', '', 'center', 5, 'day', 'all', 'all', 'delay', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 1);
INSERT OR REPLACE INTO popup_ad (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled) VALUES ('popup', 'zh-TW', '2026年亞洲五大線上賭場評測', 'M88、BK8、FUN88、平博與MK體育：品牌實力、體育贊助與市場評測。', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/zh-TW/articles/top-5-asian-online-casinos-2026', '', 'center', 5, 'day', 'all', 'all', 'delay', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 1);
INSERT OR REPLACE INTO popup_ad (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled) VALUES ('popup', 'ko', '2026년 아시아 5대 온라인 카지노', 'M88, BK8, FUN88, 피나클, MK스포츠의 브랜드와 스폰서십을 심층 리뷰합니다.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/ko/articles/top-5-asian-online-casinos-2026', '', 'center', 5, 'day', 'all', 'all', 'delay', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 1);
INSERT OR REPLACE INTO popup_ad (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled) VALUES ('popup', 'ja', '2026年アジアのオンラインカジノTOP5', 'M88・BK8・FUN88・Pinnacle・MK体育のブランド力とスポンサーシップを徹底レビュー。', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/ja/articles/top-5-asian-online-casinos-2026', '', 'center', 5, 'day', 'all', 'all', 'delay', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 1);
INSERT OR REPLACE INTO popup_ad (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled) VALUES ('popup', 'ar', 'أفضل 5 كازينوهات على الإنترنت في آسيا 2026', 'M88 وBK8 وFUN88 وPinnacle وMK Sports: مراجعة العلامات والرعايات والسوق.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/ar/articles/top-5-asian-online-casinos-2026', '', 'center', 5, 'day', 'all', 'all', 'delay', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 1);
INSERT OR REPLACE INTO popup_ad (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled) VALUES ('popup', 'th', '5 คาสิโนออนไลน์ชั้นนำของเอเชีย 2026', 'M88, BK8, FUN88, Pinnacle และ MK Sports: รีวิวแบรนด์และสปอนเซอร์', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/th/articles/top-5-asian-online-casinos-2026', '', 'center', 5, 'day', 'all', 'all', 'delay', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 1);
INSERT OR REPLACE INTO popup_ad (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled) VALUES ('popup', 'es', 'Top 5 de casinos en línea de Asia 2026', 'M88, BK8, FUN88, Pinnacle y MK Sports: marcas, patrocinios y mercado.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/es/articles/top-5-asian-online-casinos-2026', '', 'center', 5, 'day', 'all', 'all', 'delay', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 1);
INSERT OR REPLACE INTO popup_ad (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled) VALUES ('popup', 'fr', 'Top 5 des casinos en ligne asiatiques 2026', 'M88, BK8, FUN88, Pinnacle et MK Sports : marques, parrainages et marché.', '/articles/top5-casinos-2026/cover.svg', 'https://jb8-ai.tronglanh39.workers.dev/fr/articles/top-5-asian-online-casinos-2026', '', 'center', 5, 'day', 'all', 'all', 'delay', '2026-11-28T00:00:00Z', '2027-05-28T00:00:00Z', 1);

-- ---------- 应用后核对（只读） ----------
-- SELECT COUNT(*) FROM popup_ad WHERE id='popup' AND enabled=1;  -- 须为 9
-- SELECT locale, title, target_url FROM popup_ad WHERE id='popup' ORDER BY locale;
--   -- 9 行均为专题弹窗；不得出现 'Test Popup Ad' / '测试弹窗' 字样
