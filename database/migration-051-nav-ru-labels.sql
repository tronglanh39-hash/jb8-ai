-- JB8.ai 俄语 ru 第十语言：nav_items 其余 3 行补 ru 标签 — migration-051（2026-11-30）
--
-- 背景：migration-003 种 nav_items 3 行（home / community / apps）时只有九语言
-- 标签；migration-047 补 explorer 行时同样只有九语言；migration-049 已把
-- explorer 行的 ru 标签 "Обозреватель блокчейна" 补进。本迁移补齐剩余 3 行，
-- 4 行至此全部十语言，导航 AD-6 单语化在 /ru 下不再回退英文。
-- ru 标签值（与 lib/site-config.ts DEFAULT_NAV_LABELS.ru 及 locales/ru.json
-- nav 组同值；apps 在各语言下均显示为 "Web3 App"，ru 亦然）：
--   home      "Главная"
--   community "Fun-сообщество"
--   apps      "Web3 App"
-- 其余 9 语言标签与 migration-003 完全一致，不动 href / sort_order / visible。
-- UPDATE（非 INSERT OR IGNORE）：三行均已存在，INSERT OR IGNORE 会 no-op。
-- 幂等：重复执行结果相同（labels 写死为同一 10 语言 JSON）。
-- 执行前回退：migration 执行前 /ru 下这 3 行按 lib/site-config.ts
-- getNavItems 回退链（ru 缺 label → en）显示英文，不出现双语混排、不漏中文。
-- 只写文件、不执行；执行走主会话部署流程。
UPDATE nav_items SET labels = '{"zh-CN":"首页","zh-TW":"首頁","en":"Home","ko":"홈","ja":"ホーム","ar":"الرئيسية","th":"หน้าแรก","es":"Inicio","fr":"Accueil","ru":"Главная"}' WHERE id = 'home';
UPDATE nav_items SET labels = '{"zh-CN":"趣社区","zh-TW":"趣社區","en":"Fun Community","ko":"펀 커뮤니티","ja":"ファンコミュニティ","ar":"المجتمع","th":"ชุมชน","es":"Comunidad","fr":"Communauté","ru":"Fun-сообщество"}' WHERE id = 'community';
UPDATE nav_items SET labels = '{"zh-CN":"Web3 App","zh-TW":"Web3 App","en":"Web3 App","ko":"Web3 App","ja":"Web3 App","ar":"Web3 App","th":"Web3 App","es":"Web3 App","fr":"Web3 App","ru":"Web3 App"}' WHERE id = 'apps';
