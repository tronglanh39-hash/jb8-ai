-- ROLLBACK 075：把 7 行 body 恢复为空串、删除 ru 行。
-- 各语句带新值条件，只回滚本次迁移写过的值；未改过的行不受影响。
-- 注意：生产库上本次迁移部署时为 0 行（D1 直写已先行），ROLLBACK 亦为 0 行。


UPDATE platform_rewards SET body = '', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'en' AND body = 'A crypto casino platform. New users can join games and platform activities after signing up; reward details and terms are as published on the official website.';
UPDATE platform_rewards SET body = '', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'ja' AND body = '暗号資産カジノプラットフォーム。新規ユーザーは登録後、ゲームやプラットフォームのアクティビティに参加できます。特典の内容と条件は公式サイトに準じます。';
UPDATE platform_rewards SET body = '', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'ko' AND body = '암호화폐 카지노 플랫폼입니다. 신규 사용자는 가입 후 게임 및 플랫폼 활동에 참여할 수 있으며, 보상 내용과 조건은 공식 웹사이트를 기준으로 합니다.';
UPDATE platform_rewards SET body = '', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'th' AND body = 'แพลตฟอร์มคาสิโนคริปโต ผู้ใช้ใหม่สามารถเข้าร่วมเกมและกิจกรรมของแพลตฟอร์มได้หลังลงทะเบียน รายละเอียดและเงื่อนไขของรางวัลเป็นไปตามที่ระบุไว้บนเว็บไซต์ทางการ';
UPDATE platform_rewards SET body = '', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'es' AND body = 'Plataforma de casino cripto. Los nuevos usuarios pueden participar en juegos y actividades de la plataforma tras registrarse; el contenido y las condiciones de las recompensas son los publicados en el sitio web oficial.';
UPDATE platform_rewards SET body = '', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'fr' AND body = 'Plateforme de casino crypto. Les nouveaux utilisateurs peuvent participer aux jeux et aux activités de la plateforme après inscription ; le contenu et les conditions des récompenses sont ceux publiés sur le site officiel.';
UPDATE platform_rewards SET body = '', updated_at = datetime('now') WHERE platform_id = 'cand_gamdom' AND locale = 'ar' AND body = 'منصة كازينو للعملات الرقمية. يمكن للمستخدمين الجدد المشاركة في الألعاب وأنشطة المنصة بعد التسجيل؛ وتفاصيل المكافآت وشروطها وفقاً لما هو منشور على الموقع الرسمي.';
DELETE FROM platform_rewards WHERE platform_id = 'cand_gamdom' AND locale = 'ru' AND body = 'Платформа криптоказино. Новые пользователи после регистрации могут участвовать в играх и активностях платформы; содержание и условия наград — согласно официальному сайту.';
