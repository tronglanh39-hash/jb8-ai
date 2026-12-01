-- JB8.ai — BC.GAME 奖励信息种子（A 组，2026-11-26）
-- 内容来源：第三方评测的真实信息（首存礼包分阶段现金匹配、第四次存款 BCD 返水
-- 最高 360%、流水要求 40x–45x、BCD 解锁无有效期、最低存款约 10 美元），非编造。
-- 9 语言各一行，INSERT OR REPLACE 幂等，可重复执行。徽章为“首存礼包”
-- （migration-048 2026-11-30：已去掉原 badge 里的 360% BCD 返水从句，只留首存礼包部分，
-- 重跑本种子不再恢复旧 badge；P0-3 2026-11-30：旧占位“JB8.ai 最佳Web3 应用社区”已替换）；
-- 免责小字为设计稿 v2 文案“具体优惠信息以官方网站为准。”（九语言）。
-- 其余 30 家平台不种奖励行——无行即前台显示本地化空状态，等管理员在后台填写。
-- 前置：platforms 表须有 bc-game 行，migration-006 与 migration-011 已应用
-- （migration-011 补 source_url / verified_at / verified_by 三列；本文件须在
-- migration-011 之后执行）。来源：第三方评测页，核验日期 2026-11-27，
-- 核验人 rewards-research-20261127。
-- 应用（本地）：对本地 miniflare D1 执行本文件；线上由总协调人随 migration-006 一起应用。

INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES
('rw-bcgame-zh-CN', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'zh-CN', 'BC.GAME 新用户奖励', '新用户首存礼包为分阶段现金匹配；第四次存款可享 BCD 返水，最高 360%。流水要求为 40x–45x；已解锁的 BCD 没有有效期；最低存款约 10 美元。', '流水要求 40x–45x；BCD 解锁无有效期；最低存款约 10 美元。具体条款以官方网站为准。', '领取奖励', '首存礼包', '具体优惠信息以官方网站为准。', 'published', 'seed-a-group', 'https://www.bitcoin.com/zh/gambling/reviews/bc-game/', '2026-11-27', 'rewards-research-20261127');

INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES
('rw-bcgame-zh-TW', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'zh-TW', 'BC.GAME 新用戶獎勵', '新用戶首存禮包為分階段現金匹配；第四次存款可享 BCD 返水，最高 360%。流水要求為 40x–45x；已解鎖的 BCD 沒有有效期；最低存款約 10 美元。', '流水要求 40x–45x；BCD 解鎖無有效期；最低存款約 10 美元。具體條款以官方網站為準。', '領取獎勵', '首存禮包', '具體優惠資訊以官方網站為準。', 'published', 'seed-a-group', 'https://www.bitcoin.com/zh/gambling/reviews/bc-game/', '2026-11-27', 'rewards-research-20261127');

INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES
('rw-bcgame-en', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'en', 'BC.GAME New Player Bonus', 'New players get a staged cash match on their first deposits. The 4th deposit earns BCD rakeback of up to 360%. Wagering requirements are 40x–45x, unlocked BCD never expires, and the minimum deposit is around $10.', 'Wagering 40x–45x. Unlocked BCD never expires. Minimum deposit around $10. See the official website for full terms.', 'Claim reward', 'First-deposit pack', 'Specific offers are subject to the official website.', 'published', 'seed-a-group', 'https://www.bitcoin.com/zh/gambling/reviews/bc-game/', '2026-11-27', 'rewards-research-20261127');

INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES
('rw-bcgame-ko', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'ko', 'BC.GAME 신규 플레이어 보너스', '신규 플레이어는 첫 입금에 대해 단계별 현금 매치를 받습니다. 네 번째 입금에는 최대 360%의 BCD 레이크백이 적용됩니다. 베팅 요건은 40x–45x이며, 잠금 해제된 BCD에는 유효기간이 없고, 최소 입금액은 약 10달러입니다.', '베팅 요건 40x–45x. 잠금 해제된 BCD는 유효기간이 없습니다. 최소 입금액 약 10달러. 전체 약관은 공식 웹사이트를 참조하세요.', '보상 받기', '첫 입금 패키지', '구체적인 혜택 정보는 공식 웹사이트를 기준으로 합니다.', 'published', 'seed-a-group', 'https://www.bitcoin.com/zh/gambling/reviews/bc-game/', '2026-11-27', 'rewards-research-20261127');

INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES
('rw-bcgame-ja', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'ja', 'BC.GAME 新規プレイヤーボーナス', '新規プレイヤーは初回入金で段階的なキャッシュマッチを受けられます。4回目の入金では最大360%のBCDレーキバックが付与されます。賭け条件は40x〜45xで、解除済みのBCDに有効期限はなく、最低入金額は約10ドルです。', '賭け条件40x〜45x。解除済みBCDに有効期限はありません。最低入金額は約10ドルです。詳細な条件は公式サイトをご確認ください。', '特典を受け取る', '初回入金パック', '具体的な特典情報は公式サイトに準じます。', 'published', 'seed-a-group', 'https://www.bitcoin.com/zh/gambling/reviews/bc-game/', '2026-11-27', 'rewards-research-20261127');

INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES
('rw-bcgame-ar', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'ar', 'مكافأة BC.GAME للاعبين الجدد', 'يحصل اللاعبون الجدد على مطابقة نقدية على مراحل لإيداعاتهم الأولى. ويحصل الإيداع الرابع على استرداد BCD بنسبة تصل إلى 360%. وتتراوح متطلبات الرهان بين 40x و45x، ولا تنتهي صلاحية BCD المُحرَّرة، والحد الأدنى للإيداع نحو 10 دولارات.', 'متطلبات الرهان 40x–45x. BCD المُحرَّرة لا تنتهي صلاحيتها. الحد الأدنى للإيداع نحو 10 دولارات. راجع الموقع الرسمي للاطلاع على الشروط الكاملة.', 'احصل على المكافأة', 'حزمة الإيداع الأول', 'معلومات العروض المحددة تخضع للموقع الرسمي.', 'published', 'seed-a-group', 'https://www.bitcoin.com/zh/gambling/reviews/bc-game/', '2026-11-27', 'rewards-research-20261127');

INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES
('rw-bcgame-th', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'th', 'โบนัสผู้เล่นใหม่ BC.GAME', 'ผู้เล่นใหม่จะได้รับเงินคืนแบบแบ่งขั้นตามยอดฝากครั้งแรก การฝากครั้งที่ 4 จะได้รับ BCD คืนสูงสุด 360% ข้อกำหนดการเทิร์นอยู่ที่ 40x–45x BCD ที่ปลดล็อกแล้วไม่มีวันหมดอายุ และยอดฝากขั้นต่ำประมาณ 10 ดอลลาร์', 'ข้อกำหนดการเทิร์น 40x–45x BCD ที่ปลดล็อกแล้วไม่มีวันหมดอายุ ยอดฝากขั้นต่ำประมาณ 10 ดอลลาร์ ดูข้อกำหนดฉบับเต็มได้ที่เว็บไซต์ทางการ', 'รับรางวัล', 'แพ็กฝากแรก', 'ข้อมูลข้อเสนอเฉพาะเป็นไปตามเว็บไซต์ทางการ', 'published', 'seed-a-group', 'https://www.bitcoin.com/zh/gambling/reviews/bc-game/', '2026-11-27', 'rewards-research-20261127');

INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES
('rw-bcgame-es', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'es', 'Bono para nuevos jugadores de BC.GAME', 'Los nuevos jugadores reciben una bonificación en efectivo por etapas en sus primeros depósitos. El cuarto depósito otorga un rakeback en BCD de hasta el 360 %. Los requisitos de apuesta son de 40x a 45x, el BCD desbloqueado no caduca y el depósito mínimo es de unos 10 dólares.', 'Requisitos de apuesta de 40x a 45x. El BCD desbloqueado no caduca. Depósito mínimo de unos 10 dólares. Consulta las condiciones completas en el sitio web oficial.', 'Reclamar recompensa', 'Pack de primer depósito', 'La información concreta de las ofertas está sujeta al sitio web oficial.', 'published', 'seed-a-group', 'https://www.bitcoin.com/zh/gambling/reviews/bc-game/', '2026-11-27', 'rewards-research-20261127');

INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES
('rw-bcgame-fr', (SELECT id FROM platforms WHERE slug = 'bc-game'), 'fr', 'Bonus de bienvenue BC.GAME', 'Les nouveaux joueurs reçoivent un bonus en espèces par étapes sur leurs premiers dépôts. Le 4e dépôt donne droit à un rakeback en BCD pouvant atteindre 360 %. Les conditions de mise sont de 40x à 45x, le BCD débloqué n''expire jamais et le dépôt minimum est d''environ 10 dollars.', 'Conditions de mise de 40x à 45x. Le BCD débloqué n''expire jamais. Dépôt minimum d''environ 10 dollars. Voir les conditions complètes sur le site officiel.', 'Réclamer la récompense', 'Pack de premier dépôt', 'Les informations précises sur les offres sont celles du site officiel.', 'published', 'seed-a-group', 'https://www.bitcoin.com/zh/gambling/reviews/bc-game/', '2026-11-27', 'rewards-research-20261127');

-- 共 9 行。
