-- ============================================================================
-- JB8.ai — migration 033：交易所 FAQ Q2 披露句移除（2026-11-28）
-- 用户决定（2026-11-28 03:07）：FAQ Q2 答案里的“本页包含联盟佣金链接…”
-- 一句也去掉（仅交易所 CEX/DEX）。
--
-- 范围（只改这些，多一处都不动）：
--   28 家在营交易所（CEX 15 家 + DEX 13 家）× 9 语言 = 252 行 Q2 答案
--   （platform_faqs，sort_order = 2），删掉各语言的披露句译句；答案其余
--   部分（18+ 合规地区、遵守当地法律法规）一字不动。
--   赌场 16 家的 Q2 披露句不动；Fun Web 8 站的 Q2 本来就没有披露句，不动。
--
-- 同步改动（同批，不由本迁移执行）：
--   database/seed-platform-faqs.sql（19 家 × 9 语言 = 171 行）
--   database/migration-022-content-enrichment.sql（9 家 × 9 语言 = 81 行）
--   database/seed-expansion-candidates-20261127.sql（9 家 × zh-CN/en = 18 行，
--     与 migration-022 同 faq id 的副本，保持一致）
--   种子改的是新库建库文案；本迁移覆盖线上 D1 已落库的 252 行旧答案。
--
-- 写法：每语言一条 UPDATE，按 category IN ('cex','dex') 定位交易所行，
--   且仅当答案仍含该语言披露句片段时改写（LIKE 守卫）——已干净的行、
--   赌场行、Fun Web 行、后台人工改过的非模板答案均不受影响。
-- 幂等：可重复执行；第二遍匹配 0 行，答案不变。
-- 应用：python3 scripts/apply-d1.py database/migration-033-faq-q2-disclosure-removal-20261128.sql
-- （由集成组统一应用到线上 D1；应用前请备份 D1）。
-- 线上应用实录（G2，2026-11-28）：wrangler d1 execute --remote --file 整批应用
-- 被 D1 拒绝（SQLITE_ERROR "LIKE or GLOB pattern too complex"，D1 的 SQLite 对
-- ja/th 等多字节 LIKE 模式有限制；单条 --command 复现：ja 模式必 fail，
-- zh-CN/en/ko 模式可过）。改按 9 条 UPDATE 逐条 --command 应用，其中
-- zh-CN/zh-TW/en/ko 用原文 LIKE 守卫，ja/ar/th/es/fr 用等价 instr(answer, 片段) > 0
-- 守卫（语义相同：仅当答案仍含该语言披露句片段时改写），逐条退出码 0；事后核验
-- 交易所 Q2 九语言披露句残留 0 行、赌场 Q2 zh-CN 16 行保留。迁移文件本身不动
-- （tests/faq-q2-disclosure-20261128.test.ts 断言 9 条 UPDATE 均带 LIKE 守卫）。
-- 验证：tests/faq-q2-disclosure-20261128.test.ts（内存 D1：先恢复旧答案
--   再应用本迁移两遍，断言 252 行干净、144 行赌场 Q2 披露句仍在）。
-- ============================================================================

-- zh-CN：仅限18+合规地区用户。本页包含联盟佣金链接，但不影响平台的独立客观排名。请遵守当地法律法规。
--   → 仅限18+合规地区用户。请遵守当地法律法规。
UPDATE platform_faqs SET answer = '仅限18+合规地区用户。请遵守当地法律法规。'
WHERE locale = 'zh-CN' AND sort_order = 2 AND answer LIKE '%本页包含联盟佣金链接%'
  AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex', 'dex'));

-- zh-TW：僅限18+合規地區用戶。本頁包含聯盟佣金連結，但不影響平台的獨立客觀排名。請遵守當地法律法規。
--   → 僅限18+合規地區用戶。請遵守當地法律法規。
UPDATE platform_faqs SET answer = '僅限18+合規地區用戶。請遵守當地法律法規。'
WHERE locale = 'zh-TW' AND sort_order = 2 AND answer LIKE '%本頁包含聯盟佣金連結%'
  AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex', 'dex'));

-- en：Only for users aged 18+ in compliant regions. This page contains affiliate commission links, which do not affect the platform's independent, objective ranking. Please follow your local laws and regulations.
--   → Only for users aged 18+ in compliant regions. Please follow your local laws and regulations.
UPDATE platform_faqs SET answer = 'Only for users aged 18+ in compliant regions. Please follow your local laws and regulations.'
WHERE locale = 'en' AND sort_order = 2 AND answer LIKE '%affiliate commission links%'
  AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex', 'dex'));

-- ko：18세 이상이며 규정을 준수하는 지역의 사용자만 이용할 수 있습니다. 이 페이지에는 제휴 수수료 링크가 포함되어 있지만, 플랫폼의 독립적이고 객관적인 순위에는 영향을 주지 않습니다. 현지 법규를 준수해 주세요.
--   → 18세 이상이며 규정을 준수하는 지역의 사용자만 이용할 수 있습니다. 현지 법규를 준수해 주세요.
UPDATE platform_faqs SET answer = '18세 이상이며 규정을 준수하는 지역의 사용자만 이용할 수 있습니다. 현지 법규를 준수해 주세요.'
WHERE locale = 'ko' AND sort_order = 2 AND answer LIKE '%제휴 수수료 링크%'
  AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex', 'dex'));

-- ja：18歳以上で、法令に適合する地域のユーザーのみご利用いただけます。本ページにはアフィリエイトリンクが含まれていますが、プラットフォームの独立した客観的なランキングには影響しません。現地の法令を遵守してください。
--   → 18歳以上で、法令に適合する地域のユーザーのみご利用いただけます。現地の法令を遵守してください。
UPDATE platform_faqs SET answer = '18歳以上で、法令に適合する地域のユーザーのみご利用いただけます。現地の法令を遵守してください。'
WHERE locale = 'ja' AND sort_order = 2 AND answer LIKE '%アフィリエイトリンクが含まれています%'
  AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex', 'dex'));

-- ar：للمستخدمين البالغين 18 عامًا فأكثر في المناطق المتوافقة مع القوانين فقط. تحتوي هذه الصفحة على روابط عمولة تابعة، لكنها لا تؤثر على التصنيف المستقل والموضوعي للمنصة. يُرجى الالتزام بالقوانين واللوائح المحلية.
--   → للمستخدمين البالغين 18 عامًا فأكثر في المناطق المتوافقة مع القوانين فقط. يُرجى الالتزام بالقوانين واللوائح المحلية.
UPDATE platform_faqs SET answer = 'للمستخدمين البالغين 18 عامًا فأكثر في المناطق المتوافقة مع القوانين فقط. يُرجى الالتزام بالقوانين واللوائح المحلية.'
WHERE locale = 'ar' AND sort_order = 2 AND answer LIKE '%روابط عمولة تابعة%'
  AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex', 'dex'));

-- th：สำหรับผู้ใช้ที่มีอายุ 18 ปีขึ้นไปในพื้นที่ที่ถูกต้องตามกฎหมายเท่านั้น หน้านี้มีลิงก์ค่าคอมมิชชันพันธมิตร แต่ไม่มีผลต่อการจัดอันดับที่เป็นอิสระและเป็นกลางของแพลตฟอร์ม โปรดปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น
--   → สำหรับผู้ใช้ที่มีอายุ 18 ปีขึ้นไปในพื้นที่ที่ถูกต้องตามกฎหมายเท่านั้น โปรดปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น
UPDATE platform_faqs SET answer = 'สำหรับผู้ใช้ที่มีอายุ 18 ปีขึ้นไปในพื้นที่ที่ถูกต้องตามกฎหมายเท่านั้น โปรดปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น'
WHERE locale = 'th' AND sort_order = 2 AND answer LIKE '%ค่าคอมมิชชันพันธมิตร%'
  AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex', 'dex'));

-- es：Solo para usuarios mayores de 18 años en regiones donde su uso es legal. Esta página contiene enlaces de comisión de afiliados, que no afectan la clasificación independiente y objetiva de la plataforma. Respeta las leyes y normativas locales.
--   → Solo para usuarios mayores de 18 años en regiones donde su uso es legal. Respeta las leyes y normativas locales.
UPDATE platform_faqs SET answer = 'Solo para usuarios mayores de 18 años en regiones donde su uso es legal. Respeta las leyes y normativas locales.'
WHERE locale = 'es' AND sort_order = 2 AND answer LIKE '%comisión de afiliados%'
  AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex', 'dex'));

-- fr：Réservé aux utilisateurs de 18 ans et plus dans les régions conformes à la loi. Cette page contient des liens de commission d'affiliation, qui n'affectent pas le classement indépendant et objectif de la plateforme. Veuillez respecter les lois et réglementations locales.
--   → Réservé aux utilisateurs de 18 ans et plus dans les régions conformes à la loi. Veuillez respecter les lois et réglementations locales.
UPDATE platform_faqs SET answer = 'Réservé aux utilisateurs de 18 ans et plus dans les régions conformes à la loi. Veuillez respecter les lois et réglementations locales.'
WHERE locale = 'fr' AND sort_order = 2 AND answer LIKE '%commission d''affiliation%'
  AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex', 'dex'));
