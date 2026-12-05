-- 075 Gamdom 奖励卡 body 8 语种（2026-12-02）
-- 背景：首页文案翻译补缺（CTO 2026-12-02 批复，译文两批全批）。Gamdom 奖励卡 body
--   10 语种原为空；中文版（zh-CN/zh-TW）已由迁移 073 写入，本迁移不重复，只写其余 8 语。
-- 内容：7 行 UPDATE（en/ja/ko/th/es/fr/ar，body 从空写新值，带 body='' 条件）+ 1 行
--   INSERT OR IGNORE（ru，platform_rewards 中原无行；title/terms/cta/disclaimer 按其余 9 行
--   口径补译，status published）。译文见
--   data-files/six-dim-impl-20261201/homepage-i18n-translations-20261202.json。
-- 注意：生产 D1 已由直接写先行写入（2026-12-02 00:35，10 语种读回核实全对）；本迁移为
--   可复现记录，部署时在生产库上重跑为 0 行（UPDATE 条件 body='' 不命中、ru 行已存在被
--   OR IGNORE 跳过），在新库/测试库上正常写入。幂等：UPDATE 带旧值条件 + INSERT OR IGNORE，
--   重跑改 0 行。
-- 部署顺序：067 → 068 → 069 → 070 → 071 → 072 → 073 → 074 → 075。
-- 可逆：ROLLBACK 文件把 7 行 body 恢复为空串、删除 ru 行（各语句带新值条件，只回滚本次
--   迁移写过的值；生产库上本次迁移为 0 行时 ROLLBACK 亦为 0 行，不动已有的 D1 直写值——
--   如需回滚 D1 直写值，另用 jb8-ai-backups/gamdom-body-backup-20261202-prod.sql）。


UPDATE platform_rewards SET body = 'A crypto casino platform. New users can join games and platform activities after signing up; reward details and terms are as published on the official website.', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'en' AND body = '';
UPDATE platform_rewards SET body = '暗号資産カジノプラットフォーム。新規ユーザーは登録後、ゲームやプラットフォームのアクティビティに参加できます。特典の内容と条件は公式サイトに準じます。', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'ja' AND body = '';
UPDATE platform_rewards SET body = '암호화폐 카지노 플랫폼입니다. 신규 사용자는 가입 후 게임 및 플랫폼 활동에 참여할 수 있으며, 보상 내용과 조건은 공식 웹사이트를 기준으로 합니다.', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'ko' AND body = '';
UPDATE platform_rewards SET body = 'แพลตฟอร์มคาสิโนคริปโต ผู้ใช้ใหม่สามารถเข้าร่วมเกมและกิจกรรมของแพลตฟอร์มได้หลังลงทะเบียน รายละเอียดและเงื่อนไขของรางวัลเป็นไปตามที่ระบุไว้บนเว็บไซต์ทางการ', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'th' AND body = '';
UPDATE platform_rewards SET body = 'Plataforma de casino cripto. Los nuevos usuarios pueden participar en juegos y actividades de la plataforma tras registrarse; el contenido y las condiciones de las recompensas son los publicados en el sitio web oficial.', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'es' AND body = '';
UPDATE platform_rewards SET body = 'Plateforme de casino crypto. Les nouveaux utilisateurs peuvent participer aux jeux et aux activités de la plateforme après inscription ; le contenu et les conditions des récompenses sont ceux publiés sur le site officiel.', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'fr' AND body = '';
UPDATE platform_rewards SET body = 'منصة كازينو للعملات الرقمية. يمكن للمستخدمين الجدد المشاركة في الألعاب وأنشطة المنصة بعد التسجيل؛ وتفاصيل المكافآت وشروطها وفقاً لما هو منشور على الموقع الرسمي.', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'ar' AND body = '';
INSERT OR IGNORE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, updated_by) VALUES ('rw-gamdom-ru', 'cand_gamdom', 'ru', 'Бонус для новых игроков Gamdom', 'Платформа криптоказино. Новые пользователи после регистрации могут участвовать в играх и активностях платформы; содержание и условия наград — согласно официальному сайту.', 'Подробные условия — на официальном сайте.', 'Получить бонус', '', 'Конкретная информация о предложениях — согласно официальному сайту.', 'published', 'cto-batch-20261202', 'cto-batch-20261202');
