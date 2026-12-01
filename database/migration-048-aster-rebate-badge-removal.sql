-- migration-048-aster-rebate-badge-removal.sql — 第一阶段：去掉 Aster 返佣 badge（含全站同类排查）
--
-- 用户规则（2026-11-30 09:17 重申）：交易所与赌场的奖励一律不展示返佣/佣金/分成，
-- 只展示用户向新人福利；返佣不展示给用户，badge 也算展示。
--
-- 线上实查（2026-11-30，platform_rewards 全表 414 行，九语言）：
--   * qualifier 列 distinct 只有 NULL/limited_time/percent_up_to/points/token_reward/up_to，
--     无 rebate_up_to / referral 行（migration-045 注释称 aster 30% 返佣 -> rebate_up_to，
--     实际未匹配任何行）；所有命中行 amount/qualifier 均为 NULL，故清 badge 后无结构化
--     金额可渲染，前台 RewardAmount 回退为空 -> 返回 null（隐藏），无残留数字。
--   * 命中 badge 的平台共 6 家 × 9 语言 = 54 行（本迁移全部处理）：
--       aster   9 行：badge 为 5% 手续费返还/fee rebate，title 同含返佣词 -> badge 与 title 均清空
--       okx     9 行：badge 为首笔交易全额返还/First trade fully rebated，title 干净 -> 只清 badge
--       gamdom  9 行：badge 为 15% rakeback/返水，title 干净 -> 只清 badge
--       rollbit 9 行：badge 为 15% rakeback/返水，title 同含 rakeback -> badge 与 title 均清空
--       bc-game 9 行：badge 为首存礼包 + 360% BCD rakeback/返水 -> 按 2026-11-28 改写口径只删
--                  返水从句，保留原文本已有的首存礼包部分（非新编文案），title 干净不动
--       jupiter 9 行：badge 为 2% cashback/返现，title 同含 cashback -> badge 与 title 均清空
--   * 未命中/不处理：nordvpn/surfshark 各 9 行 badge 与 body/terms 的 30 天退款保证
--     （money-back guarantee，退款政策非返佣，属误报）；GMX 5%–10% fee discount、
--     Lighter 0% fees、Binance Up to $100 等无返佣词 badge；其余结构化行
--     （bybit 5100 USDT up_to 等）均为迎新奖金，非返佣。
--   * body/terms 正文里的返佣表述（158 行 body + 63 行 terms，26 家）不在本阶段改写
--     范围，只清点（见汇报），由主理人定夺；本迁移不动 body/terms。
--   * 纵深防御在代码层（lib/rewards.ts 删 rebate_up_to/referral 分支与模板、
--     locales 九语言删 rewardRebateUpTo/rewardReferral key），本迁移只改数据。
--
-- 幂等说明：每条 UPDATE 均按 slug + locale + 旧 badge（清 title 的行另加旧 title）
-- 精确匹配，可重复执行（第二次匹配 0 行）。只改本阶段命中的 54 行。
-- 回滚：用部署前 D1 完整备份恢复（见 ~/workspace/jb8-ai-backups/README.md 顶部）；
-- 单行回滚可用本文件头注的旧值反向 UPDATE（旧值即各行 WHERE 守卫中的 badge/title）。
-- 应用：python3 scripts/d1-exec.py --file database/migration-048-aster-rebate-badge-removal.sql
-- （绝不能用已禁用的 apply-d1.py）。

UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND locale = 'zh-CN' AND badge = '5% 手续费返还' AND title = 'Aster 手续费返还';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND locale = 'zh-TW' AND badge = '5% 手續費返還' AND title = 'Aster 手續費返還';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND locale = 'en' AND badge = '5% fee rebate' AND title = 'Aster Fee Rebate';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND locale = 'ko' AND badge = '수수료 환급 5%' AND title = 'Aster 수수료 환급';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND locale = 'ja' AND badge = '手数料還元5%' AND title = 'Aster 手数料還元';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND locale = 'ar' AND badge = 'استرداد رسوم 5%' AND title = 'استرداد رسوم Aster';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND locale = 'th' AND badge = 'เงินคืนค่าธรรมเนียม 5%' AND title = 'เงินคืนค่าธรรมเนียม Aster';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND locale = 'es' AND badge = 'Reembolso del 5% en comisiones' AND title = 'Reembolso de comisiones de Aster';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'aster') AND locale = 'fr' AND badge = 'Remboursement de 5 % sur les frais' AND title = 'Remboursement de frais Aster';

UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'okx') AND locale = 'zh-CN' AND badge = '首笔交易全额返还';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'okx') AND locale = 'zh-TW' AND badge = '首筆交易全額返還';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'okx') AND locale = 'en' AND badge = 'First trade fully rebated';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'okx') AND locale = 'ko' AND badge = '첫 거래 전액 환급';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'okx') AND locale = 'ja' AND badge = '初回取引全額還元';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'okx') AND locale = 'ar' AND badge = 'استرداد كامل للصفقة الأولى';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'okx') AND locale = 'th' AND badge = 'คืนเงินเต็มจำนวนการเทรดแรก';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'okx') AND locale = 'es' AND badge = 'Primera operación reembolsada íntegra';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'okx') AND locale = 'fr' AND badge = 'Première transaction intégralement remboursée';

UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'zh-CN' AND badge = '注册 7 天 15% 返水';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'zh-TW' AND badge = '註冊 7 天 15% 返水';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'en' AND badge = '15% rakeback for 7 days';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'ko' AND badge = '가입 후 7일 15% 레이크백';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'ja' AND badge = '登録後7日間15%レーキバック';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'ar' AND badge = 'استرداد 15% لمدة 7 أيام بعد التسجيل';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'th' AND badge = 'เรคแบ็ก 15% ใน 7 วันแรก';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'es' AND badge = '15% de rakeback 7 días';
UPDATE platform_rewards SET badge = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'gamdom') AND locale = 'fr' AND badge = '15 % de rakeback pendant 7 jours';

UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'zh-CN' AND badge = '首 24 小时 15% 返水' AND title = 'Rollbit 返水奖励';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'zh-TW' AND badge = '首 24 小時 15% 返水' AND title = 'Rollbit 返水獎勵';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'en' AND badge = '15% rakeback for the first 24 hours' AND title = 'Rollbit Rakeback Rewards';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'ko' AND badge = '가입 후 24시간 15% 레이크백' AND title = 'Rollbit 레이크백 리워드';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'ja' AND badge = '登録後24時間15%レーキバック' AND title = 'Rollbit レーキバック特典';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'ar' AND badge = 'استرداد 15% خلال أول 24 ساعة' AND title = 'مكافآت الاسترداد من Rollbit';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'th' AND badge = 'เรคแบ็ก 15% ใน 24 ชั่วโมงแรก' AND title = 'รางวัลเรคแบ็ก Rollbit';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'es' AND badge = '15% de rakeback las primeras 24 horas' AND title = 'Recompensas de rakeback de Rollbit';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'fr' AND badge = '15 % de rakeback les 24 premières heures' AND title = 'Récompenses de rakeback Rollbit';

UPDATE platform_rewards SET badge = '首存礼包'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'zh-CN' AND badge = '首存礼包 · BCD返水最高360%';
UPDATE platform_rewards SET badge = '首存禮包'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'zh-TW' AND badge = '首存禮包 · BCD返水最高360%';
UPDATE platform_rewards SET badge = 'First-deposit pack'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'en' AND badge = 'First-deposit pack · up to 360% BCD rakeback';
UPDATE platform_rewards SET badge = '첫 입금 패키지'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'ko' AND badge = '첫 입금 패키지 · 최대 360% BCD 레이크백';
UPDATE platform_rewards SET badge = '初回入金パック'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'ja' AND badge = '初回入金パック · BCDレーキバック最大360%';
UPDATE platform_rewards SET badge = 'حزمة الإيداع الأول'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'ar' AND badge = 'حزمة الإيداع الأول · استرداد BCD حتى 360%';
UPDATE platform_rewards SET badge = 'แพ็กฝากแรก'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'th' AND badge = 'แพ็กฝากแรก · รับ BCD คืนสูงสุด 360%';
UPDATE platform_rewards SET badge = 'Pack de primer depósito'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'es' AND badge = 'Pack de primer depósito · rakeback en BCD hasta el 360%';
UPDATE platform_rewards SET badge = 'Pack de premier dépôt'
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'bc-game') AND locale = 'fr' AND badge = 'Pack de premier dépôt · rakeback en BCD jusqu''à 360%';

UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'zh-CN' AND badge = '消费返现 2%' AND title = 'Jupiter 持卡消费返现';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'zh-TW' AND badge = '消費返現 2%' AND title = 'Jupiter 持卡消費返現';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'en' AND badge = '2% cashback' AND title = 'Jupiter Card Cashback';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'ko' AND badge = '캐시백 2%' AND title = 'Jupiter 카드 캐시백';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'ja' AND badge = 'キャッシュバック2%' AND title = 'Jupiter カードキャッシュバック';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'ar' AND badge = 'استرداد نقدي 2%' AND title = 'استرداد نقدي من بطاقة Jupiter';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'th' AND badge = 'เงินคืน 2%' AND title = 'เงินคืนบัตร Jupiter';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'es' AND badge = '2% de reembolso' AND title = 'Reembolso con la tarjeta Jupiter';
UPDATE platform_rewards SET badge = '', title = ''
 WHERE platform_id IN (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'fr' AND badge = 'Cashback de 2 %' AND title = 'Cashback carte Jupiter';
