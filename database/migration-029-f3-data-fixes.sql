-- ============================================================================
-- JB8.ai — D1 migration 029：F3 数据与遗留项修复（2026-11-28）
--
-- 覆盖项（见 docs/FRONTEND_AUDIT_20261128.md / BACKEND_AUDIT_20261128.md /
-- docs/LEFTOVERS_AUDIT_20261128.md；F3 只做以下，其余项别碰）：
--   G1  迁移完整性：本文件即补齐手段；线上 D1 已实测含有
--       display_overrides 表（migration-005）与 communities.note 列
--       （migration-024），故 005/024 无需重补；部署前自检见
--       scripts/check-migrations.py（缺失即报错中断部署）。
--   C5  Gate.io 指引到期：platform_detail_sections / platform_rewards
--       新增 expires_at（YYYY-MM-DD）；到期后前台不展示（lib 层过滤，
--       后台仍可见可改）。Gate.io guide 九语言正文自 lib/detail-sections.ts
--       的代码覆盖逐字转录入 D1（本文件由 scripts/gen-migration-029-f3.py
--       生成，转录无手工改写），到期日 2026-12-04。
--   C7  FortuneJack：保留 14 天；文案区分迎新任务 14 天 / 到账免费旋转
--       3 天内用完 / 每周 Reload 7 天；source_url 由联盟站
--       fortunejackpartners.com 改为官方站 https://fortunejack.com
--       （官方站为 JS 渲染、爬虫拿不到稳定的条款深链，故用已核实的
--       官网首页作来源；拿到深链后可在后台直接替换）。
--   C3  清理 GMGN 软删除行残留的 UTM 占位 affiliate_url；并清理全部
--       软删除行中同类 utm_source=jb8 占位链接（线上实测仅 GMGN 一行）。
--   C9  标签补齐（逐家核实产品真实性后打标，标签均已在 16 标签体系内）：
--       Jupiter += 合约、质押；Phemex += 质押；CoinEx += 质押、兑换、跟单。
--   C6  品牌色：Rollbit #FFD100 / FortuneJack #D9A441 仍为未核实暂用值，
--       本文件不改色值；新增 platforms.brand_color_verified 列（默认 0 =
--       未核实），两家显式标 0，后台可勾选“已核实”。
--   N14 备份记录表 backup_records（备份导出 API 写行；全自动定时备份
--       未实现，见 docs/BACKUP_RECOVERY.md）。
--
-- *** 不要直接应用到线上 D1：由集成组统一应用 ***
-- 用法（集成组执行一次）：
--   python3 scripts/apply-d1.py database/migration-029-f3-data-fixes.sql
-- 本地验证不要用它，改用：
--   npx wrangler d1 execute jb8-ai --local --file database/migration-029-f3-data-fixes.sql
--
-- 幂等说明：
--   * 三条 ALTER TABLE ... ADD COLUMN 不可重复执行：列已存在时 SQLite
--     报 duplicate column name。本文件只执行一次（与 migration-024 同款
--     约定；部署前自检 scripts/check-migrations.py 会先报缺失、应用后
--     报齐全）。
--   * 其余语句均可重复执行：Gate.io 用 INSERT OR IGNORE（已存在行不
--     覆盖管理员改动）+ 按 id 精确 UPDATE；FortuneJack / GMGN / 奖励
--     expires_at 均为按主键或精确条件 UPDATE；标签用 INSERT OR IGNORE。
-- 不碰：FAQ Q2 披露句（去留由用户定，F3 不动）；平台上下线状态；
-- 任何 affiliate_url（除 C3 清理的软删除行占位链接外）。
-- ============================================================================

-- §1 结构：到期字段 + 品牌色核实标记 + 备份记录表。
ALTER TABLE platform_detail_sections ADD COLUMN expires_at TEXT;
ALTER TABLE platform_rewards ADD COLUMN expires_at TEXT;
ALTER TABLE platforms ADD COLUMN brand_color_verified INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS backup_records (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT NOT NULL DEFAULT '',
  created_by_email TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL CHECK (format IN ('sql', 'json')),
  table_count INTEGER NOT NULL DEFAULT 0,
  row_count INTEGER NOT NULL DEFAULT 0,
  byte_size INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_backup_records_created_at ON backup_records (created_at);

-- §2 C5：Gate.io guide 九语言落库 + 到期日 2026-12-04。
-- 已有 en / zh-CN 两行：只补 expires_at，不动正文（管理员如已改过正文，
-- 绝不覆盖）。
UPDATE platform_detail_sections SET expires_at = '2026-12-04', updated_at = datetime('now')
  WHERE platform_id = 'seed_gate-io' AND section = 'guide' AND locale IN ('en', 'zh-CN');
-- 其余 7 语言：自 lib/detail-sections.ts 代码覆盖逐字转录（title 留 NULL =
-- 沿用类别模板标题；sort_order 与已有行一致为 1）。
INSERT OR IGNORE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES ('ds-gate-io-guide-zh-TW', 'seed_gate-io', 'zh-TW', 'guide', NULL, '1. 通過活動頁報名（Join Now），並先完成身份驗證。
2. 下載 Gate App 並首次登入。
3. 首存不少於 50 USDT 並持有 24 小時。
4. 按活動頁完成任務：首筆期貨交易量不少於 200 USDT、首筆 CFD 交易量不少於 500 USDT、首筆 Convert 交易不少於 10 USDT。
5. 50 USDT 持倉券須交易至少 5,000 USDT 方可解鎖使用；獎勵先到先得，發完即止。活動期限與全部條件以官方公告為準（本次核實活動：2026-11-20 至 2026-12-04 UTC）。', 1, 'published', '2026-12-04', datetime('now'), datetime('now'));
INSERT OR IGNORE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES ('ds-gate-io-guide-ko', 'seed_gate-io', 'ko', 'guide', NULL, '1. 프로모션 페이지에서 신청(Join Now)하고 먼저 신원 인증을 완료하세요.
2. Gate 앱을 다운로드하고 처음 로그인하세요.
3. 첫 입금 50 USDT 이상을 하고 24시간 보유하세요.
4. 프로모션 페이지의 과제를 완료하세요. 첫 선물 거래량 200 USDT 이상, 첫 CFD 거래량 500 USDT 이상, 첫 Convert 거래 10 USDT 이상.
5. 50 USDT 포지션 바우처는 5,000 USDT 이상 거래해야 잠금 해제되어 사용할 수 있습니다. 보상은 선착순으로 소진 시까지 제공됩니다. 프로모션 기간과 전체 조건은 공식 공지를 기준으로 합니다(확인된 프로모션: 2026-11-20~2026-12-04 UTC).', 1, 'published', '2026-12-04', datetime('now'), datetime('now'));
INSERT OR IGNORE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES ('ds-gate-io-guide-ja', 'seed_gate-io', 'ja', 'guide', NULL, '1. キャンペーンページで申し込み（Join Now）し、まず本人確認を完了します。
2. Gateアプリをダウンロードして初めてログインします。
3. 初回入金50 USDT以上を行い、24時間保有します。
4. キャンペーンページのタスクを完了します。初の先物取引量200 USDT以上、初のCFD取引量500 USDT以上、初のConvert取引10 USDT以上。
5. 50 USDTポジションバウチャーは、5,000 USDT以上の取引で解除して使用できます。特典は先着順で、なくなり次第終了です。キャンペーン期間とすべての条件は公式発表に準じます（確認済みキャンペーン：2026-11-20〜2026-12-04 UTC）。', 1, 'published', '2026-12-04', datetime('now'), datetime('now'));
INSERT OR IGNORE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES ('ds-gate-io-guide-ar', 'seed_gate-io', 'ar', 'guide', NULL, '1. سجّل في صفحة العرض (Join Now) وأكمل التحقق من الهوية أولًا.
2. نزّل تطبيق Gate وسجّل الدخول لأول مرة.
3. قم بإيداع أول لا يقل عن 50 USDT واحتفظ به لمدة 24 ساعة.
4. أكمل المهام الواردة في صفحة العرض: أول حجم تداول للعقود الآجلة لا يقل عن 200 USDT، وأول حجم تداول للعقود مقابل الفروقات (CFD) لا يقل عن 500 USDT، وأول عملية تحويل (Convert) لا تقل عن 10 USDT.
5. لا يمكن فك قفل قسيمة المركز بقيمة 50 USDT واستخدامها إلا بعد تداول ما لا يقل عن 5,000 USDT؛ والمكافآت بأسبقية الحضور حتى نفاد الكمية. فترة العرض وجميع الشروط وفق الإعلان الرسمي (العرض الذي تم التحقق منه: 2026-11-20 إلى 2026-12-04 UTC).', 1, 'published', '2026-12-04', datetime('now'), datetime('now'));
INSERT OR IGNORE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES ('ds-gate-io-guide-th', 'seed_gate-io', 'th', 'guide', NULL, '1. สมัครผ่านหน้ากิจกรรม (Join Now) และยืนยันตัวตนให้เรียบร้อยก่อน
2. ดาวน์โหลดแอป Gate และเข้าสู่ระบบครั้งแรก
3. ฝากครั้งแรกไม่น้อยกว่า 50 USDT และถือไว้ 24 ชั่วโมง
4. ทำภารกิจตามหน้ากิจกรรมให้ครบ: ปริมาณเทรดฟิวเจอร์สครั้งแรกไม่น้อยกว่า 200 USDT ปริมาณเทรด CFD ครั้งแรกไม่น้อยกว่า 500 USDT และเทรด Convert ครั้งแรกไม่น้อยกว่า 10 USDT
5. คูปองโพซิชัน 50 USDT จะปลดล็อกใช้ได้หลังเทรดไม่น้อยกว่า 5,000 USDT รางวัลมีจำนวนจำกัด มาก่อนได้ก่อน ระยะเวลากิจกรรมและเงื่อนไขทั้งหมดเป็นไปตามประกาศทางการ (กิจกรรมที่ยืนยันแล้ว: 2026-11-20 ถึง 2026-12-04 UTC)', 1, 'published', '2026-12-04', datetime('now'), datetime('now'));
INSERT OR IGNORE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES ('ds-gate-io-guide-es', 'seed_gate-io', 'es', 'guide', NULL, '1. Inscríbete en la página de la promoción (Join Now) y completa primero la verificación de identidad.
2. Descarga la app de Gate e inicia sesión por primera vez.
3. Haz un primer depósito de al menos 50 USDT y mantenlo durante 24 horas.
4. Completa las tareas de la página de la promoción: primer volumen de futuros de al menos 200 USDT, primer volumen de CFD de al menos 500 USDT y primera operación Convert de al menos 10 USDT.
5. El cupón de posición de 50 USDT solo se puede desbloquear tras operar al menos 5 000 USDT; las recompensas son por orden de llegada hasta agotar existencias. El periodo de la promoción y todas las condiciones son los del anuncio oficial (promoción verificada: del 2026-11-20 al 2026-12-04 UTC).', 1, 'published', '2026-12-04', datetime('now'), datetime('now'));
INSERT OR IGNORE INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES ('ds-gate-io-guide-fr', 'seed_gate-io', 'fr', 'guide', NULL, '1. Inscrivez-vous sur la page de l''offre (Join Now) et effectuez d''abord la vérification d''identité.
2. Téléchargez l''application Gate et connectez-vous pour la première fois.
3. Effectuez un premier dépôt d''au moins 50 USDT et conservez-le pendant 24 heures.
4. Accomplissez les tâches de la page de l''offre : premier volume de trading de contrats à terme d''au moins 200 USDT, premier volume de CFD d''au moins 500 USDT et première opération Convert d''au moins 10 USDT.
5. Le bon de position de 50 USDT ne peut être débloqué qu''après avoir tradé au moins 5 000 USDT ; les récompenses sont attribuées par ordre d''arrivée jusqu''à épuisement. La période de l''offre et l''ensemble des conditions sont ceux de l''annonce officielle (offre vérifiée : du 2026-11-20 au 2026-12-04 UTC).', 1, 'published', '2026-12-04', datetime('now'), datetime('now'));

-- §2b C5：Gate.io 奖励行同样于 2026-12-04 到期（同一活动；到期后前台
-- 不再展示该奖励卡，后台仍可见）。
UPDATE platform_rewards SET expires_at = '2026-12-04', updated_at = datetime('now')
  WHERE platform_id = 'seed_gate-io';

-- §3 C7：FortuneJack 奖励九语言：保留 14 天，区分三种期限，来源换官方站。
UPDATE platform_rewards SET body = '娱乐场 500% 分 4 项任务免费旋转共最高 5,000 次（100%/150%/100%/150%，10 倍流水，最低 20 美元）；4 项任务须在选择奖励后 14 天内完成，到账的免费旋转须在 3 天内用完；体育 100% 免费投注最高 200 美元（3 倍流水）。', terms = '每周 Reload 奖励有效期为 7 天，与迎新 4 项任务的 14 天期限不同。具体条款以官方网站为准。', source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') WHERE platform_id = 'cand_fortunejack' AND locale = 'zh-CN';
UPDATE platform_rewards SET body = '娛樂場 500% 分 4 項任務免費旋轉共最高 5,000 次（100%/150%/100%/150%，10 倍流水，最低 20 美元）；4 項任務須在選擇獎勵後 14 天內完成，到帳的免費旋轉須在 3 天內用完；體育 100% 免費投注最高 200 美元（3 倍流水）。', terms = '每週 Reload 獎勵有效期為 7 天，與迎新 4 項任務的 14 天期限不同。具體條款以官方網站為準。', source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') WHERE platform_id = 'cand_fortunejack' AND locale = 'zh-TW';
UPDATE platform_rewards SET body = 'Casino: 500% across 4 missions as free spins, up to 5,000 total (100%/150%/100%/150%, 10x wagering, $20 minimum); all 4 missions must be completed within 14 days of choosing the bonus, and credited free spins must be used within 3 days; sports: 100% free bet up to $200 (3x wagering).', terms = 'The weekly Reload bonus has a separate 7-day validity, different from the 14-day limit for the 4 welcome missions. See the official website for full terms.', source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') WHERE platform_id = 'cand_fortunejack' AND locale = 'en';
UPDATE platform_rewards SET body = '카지노: 4개 미션에 걸쳐 500% 무료 스핀, 총 최대 5,000회(100%/150%/100%/150%, 10배 베팅, 최소 20달러). 4개 미션은 보너스 선택 후 14일 이내에 완료해야 하며, 지급된 무료 스핀은 3일 이내에 사용해야 합니다. 스포츠: 100% 무료 베팅 최대 200달러(3배 베팅).', terms = '주간 리로드 보너스의 유효 기간은 7일로, 웰컴 4개 미션의 14일 기한과 다릅니다. 자세한 약관은 공식 웹사이트를 참조하세요.', source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') WHERE platform_id = 'cand_fortunejack' AND locale = 'ko';
UPDATE platform_rewards SET body = 'カジノ：4つのミッションで500%分のフリースピン、合計最大5,000回（100%/150%/100%/150%、賭け条件10倍、最低20ドル）。4つのミッションは特典選択後14日以内に完了し、付与されたフリースピンは3日以内に使用する必要があります。スポーツ：100%フリーベット最大200ドル（賭け条件3倍）。', terms = '毎週のリロードボーナスの有効期限は7日間で、ウェルカム4ミッションの14日間とは別です。詳細は公式サイトをご確認ください。', source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') WHERE platform_id = 'cand_fortunejack' AND locale = 'ja';
UPDATE platform_rewards SET body = 'الكازينو: 500% عبر 4 مهام على شكل لفات مجانية، بإجمالي يصل إلى 5,000 لفة (100%/150%/100%/150%، رهان 10 أضعاف، حد أدنى 20 دولارًا)؛ ويجب إكمال المهام الأربع خلال 14 يومًا من اختيار المكافأة، واستخدام اللفات المجانية المضافة خلال 3 أيام؛ والرياضة: رهان مجاني بنسبة 100% حتى 200 دولار (رهان 3 أضعاف).', terms = 'مكافأة إعادة الشحن الأسبوعية لها صلاحية منفصلة مدتها 7 أيام، تختلف عن مهلة 14 يومًا لمهام الترحيب الأربع. راجع الموقع الرسمي للاطلاع على الشروط الكاملة.', source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') WHERE platform_id = 'cand_fortunejack' AND locale = 'ar';
UPDATE platform_rewards SET body = 'คาสิโน ฟรีสปิน 500% แบ่ง 4 ภารกิจ รวมสูงสุด 5,000 ครั้ง (100%/150%/100%/150% เทิร์น 10 เท่า ฝากขั้นต่ำ $20) ต้องทำ 4 ภารกิจให้ครบภายใน 14 วันหลังเลือกรับโบนัส และฟรีสปินที่ได้รับต้องใช้ภายใน 3 วัน กีฬา เดิมพันฟรี 100% สูงสุด $200 (เทิร์น 3 เท่า)', terms = 'โบนัสรีโหลดรายสัปดาห์มีอายุ 7 วัน แยกจากกำหนด 14 วันของ 4 ภารกิจต้อนรับ โปรดดูข้อกำหนดฉบับเต็มบนเว็บไซต์ทางการ', source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') WHERE platform_id = 'cand_fortunejack' AND locale = 'th';
UPDATE platform_rewards SET body = 'Casino: 500% en 4 misiones como giros gratis, hasta 5.000 en total (100%/150%/100%/150%, apuesta 10x, mínimo $20); las 4 misiones deben completarse dentro de los 14 días posteriores a elegir el bono, y los giros gratis acreditados deben usarse en un plazo de 3 días; deportes: apuesta gratis del 100% hasta $200 (apuesta 3x).', terms = 'El bono de recarga semanal tiene una validez aparte de 7 días, distinta del plazo de 14 días de las 4 misiones de bienvenida. Consulta los términos completos en el sitio web oficial.', source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') WHERE platform_id = 'cand_fortunejack' AND locale = 'es';
UPDATE platform_rewards SET body = 'Casino : 500 % en 4 missions sous forme de tours gratuits, jusqu''à 5 000 au total (100 %/150 %/100 %/150 %, mise 10x, minimum 20 $) ; les 4 missions doivent être terminées dans les 14 jours suivant le choix du bonus, et les tours gratuits crédités doivent être utilisés dans un délai de 3 jours ; sports : pari gratuit de 100 % jusqu''à 200 $ (mise 3x).', terms = 'Le bonus de recharge hebdomadaire a une validité distincte de 7 jours, différente du délai de 14 jours des 4 missions de bienvenue. Consultez les conditions complètes sur le site officiel.', source_url = 'https://fortunejack.com', verified_at = '2026-11-28', updated_at = datetime('now') WHERE platform_id = 'cand_fortunejack' AND locale = 'fr';

-- §4 C3：清空软删除行残留的 UTM 占位推广链接（线上实测仅 GMGN 一行；
-- 条件覆盖全部软删除行，防止将来恢复时上线假推广链接）。
UPDATE platforms SET affiliate_url = '', updated_at = datetime('now')
  WHERE deleted_at IS NOT NULL AND affiliate_url LIKE '%utm_source=jb8%';

-- §5 C9：标签补齐（Jupiter 合约/质押；Phemex 质押；CoinEx 质押/兑换/跟单）。
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_jupiter', 'tag_futures', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_jupiter', 'tag_staking', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_phemex', 'tag_staking', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_coinex', 'tag_staking', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_coinex', 'tag_swap', 'migration-029-f3');
INSERT OR IGNORE INTO platform_tags (platform_id, tag_id, created_by) VALUES ('cand_coinex', 'tag_copy_trading', 'migration-029-f3');

-- §6 C6：品牌色核实标记——Rollbit / FortuneJack 显式标未核实（0），
-- 色值本身不改（未核实，绝不编造）；其余平台默认 0，核实后由后台勾选。
UPDATE platforms SET brand_color_verified = 0 WHERE slug IN ('rollbit', 'fortunejack');

-- 核查（应用后）：
--   SELECT COUNT(*) FROM platform_detail_sections WHERE platform_id = 'seed_gate-io' AND section = 'guide' AND expires_at = '2026-12-04'; -- 应为 9
--   SELECT locale, source_url FROM platform_rewards WHERE platform_id = 'cand_fortunejack'; -- 9 行，source_url 均为 https://fortunejack.com
--   SELECT slug, affiliate_url FROM platforms WHERE deleted_at IS NOT NULL AND affiliate_url <> ''; -- 应为 0 行
--   SELECT COUNT(*) FROM platform_tags WHERE platform_id IN ('cand_jupiter','cand_phemex','cand_coinex'); -- jupiter 4 / phemex 4 / coinex 5
