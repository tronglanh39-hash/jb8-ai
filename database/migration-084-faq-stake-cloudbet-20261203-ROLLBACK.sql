-- ============================================================================
-- JB8.ai — migration 084 ROLLBACK：Stake / Cloudbet FAQ Q1 恢复旧模板句（2026-12-03）
-- 背景：migration-083 清理了 7 家 Betting 平台 FAQ Q1 模板句；遗留 stake、
-- cloudbet 两家 Q1 仍用同款模板句（stake 与 bc-game 同句、cloudbet 与
-- betpanda 同句），其专属描述当时未定稿。本迁移补齐这两家。
-- 文本来源（2026-12-03 本 lane 定稿，以两家真实公开信息为准，不编新卖点）：
--   Stake：2017 年 8 月上线（Medium Rare N.V.，库拉索），自研原创游戏
--     Crash / Plinko 等 + 真人娱乐场 + 体育竞猜（公开评测多源交叉核对）。
--   Cloudbet：2013 年 10 月上线，首家主流比特币体育竞猜平台（官方博客
--     "Cloudbet at 5" / Bitcointalk 官帖），体育竞猜 + 娱乐场 + 真人娱乐场。
--   zh-CN：本 lane 定稿，70–76 字，合规结尾句“请遵守当地法律与年龄要求。”；
--     zh-TW 与 zh-CN 共用同一文本（沿用 migration-083 口径）。
--   en：本 lane 定稿，131–154 字（沿用 7 家 en 原文长度口径）；
--     ko/ja：75–95 字；ar/th/es/fr：130–160 字；各语种合规结尾句沿用
--     7 家已定稿版本（见 lib/platform-i18n.ts 回退表同语种结尾句）。
--   完整 18 条文本与字数核对见 ~/workspace/data-files/faq-stake-cloudbet-20261203/PROGRESS.md。
--   同步改动（同批，不由本迁移执行）：database/seed-platform-faqs.sql
--   同 18 行 Q1 答案；lib/data/platforms.ts 两家 description 改为同一 zh-CN
--   新文本（083 lane 同款处理：该文件是新库种子与静态回退的描述来源）。
--   注意：lib/platform-i18n.ts 回退表 stake/cloudbet 7 语种仍是旧模板句，
--   未在本 lane 改动范围（须另开 lane 同步，见检查点遗留问题）。
--
-- 范围（只改这些，多一处都不动）：
--   stake、cloudbet × 9 语言（zh-CN、zh-TW、en、ko、ja、ar、th、es、fr）
--   = 18 行 Q1 答案（platform_faqs，sort_order = 1，id = 'faq-<slug>-<locale>-1'），
--   改成对应语种的专属描述全文（含合规结尾句）。Q2/Q3 行一字不动。
--
-- 写法：每行一条 UPDATE，按 id 精确定位，且仅当答案仍为旧模板句时改写
--   （AND answer = '<旧模板句>' 旧值守卫）——已干净的行、后台人工改过的
--   非模板答案均不受影响。
-- 幂等：可重复执行；第二遍匹配 0 行，答案不变。
--
-- 回滚：同名 -ROLLBACK.sql：18 条 UPDATE 把答案恢复为旧模板句
--   （新值守卫，幂等）。本迁移不写生产 D1，骑下一版部署（部署 #8 已派，
--   本迁移 084 不并入 #8，骑 #8 之后的一版）。
-- ============================================================================

UPDATE platform_faqs SET answer = '知名的加密资产娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。' WHERE id = 'faq-stake-zh-CN-1' AND answer = 'Stake 是一家成立于 2017 年的加密资产娱乐场与体育竞猜平台，以 Crash 等自研原创游戏与真人娱乐场见长。请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = '知名的加密资产娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。' WHERE id = 'faq-stake-zh-TW-1' AND answer = 'Stake 是一家成立于 2017 年的加密资产娱乐场与体育竞猜平台，以 Crash 等自研原创游戏与真人娱乐场见长。请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'A well-known crypto entertainment platform offering a variety of games and sports betting. Please follow local laws and age requirements.' WHERE id = 'faq-stake-en-1' AND answer = 'Stake is a crypto casino and sportsbook founded in 2017, with original Crash games and live casino. Please follow local laws and age requirements.';
UPDATE platform_faqs SET answer = '잘 알려진 암호화폐 엔터테인먼트 플랫폼으로, 다양한 게임과 스포츠 베팅 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.' WHERE id = 'faq-stake-ko-1' AND answer = 'Stake은 2017년에 설립된 암호화폐 카지노이자 스포츠북으로, Crash 같은 오리지널 게임과 라이브 카지노를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.';
UPDATE platform_faqs SET answer = '有名な暗号資産エンターテインメントプラットフォームで、様々なゲームやスポーツベッティングを提供しています。現地の法律と年齢制限を遵守してください。' WHERE id = 'faq-stake-ja-1' AND answer = 'Stakeは2017年に設立された暗号資産カジノ兼スポーツブックで、Crashなどのオリジナルゲームやライブカジノを楽しめます。現地の法律と年齢制限を遵守してください。';
UPDATE platform_faqs SET answer = 'منصة ترفيه بالعملات الرقمية معروفة، تقدم ألعابًا متنوعة ومراهنات رياضية. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.' WHERE id = 'faq-stake-ar-1' AND answer = 'Stake هو كازينو عملات رقمية ووكيل مراهنات رياضية تأسس عام 2017، يقدّم ألعاب Crash الأصلية والكازينو المباشر. يرجى الامتثال للقوانين المحلية ومتطلبات العمر.';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มความบันเทิงคริปโตที่มีชื่อเสียง ให้บริการเกมหลากหลายและการเดิมพันกีฬา โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ' WHERE id = 'faq-stake-th-1' AND answer = 'Stake คือคาสิโนคริปโตและสปอร์ตบุ๊กที่ก่อตั้งในปี 2017 มีเกม Crash ต้นฉบับและคาสิโนสด โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ';
UPDATE platform_faqs SET answer = 'Conocida plataforma de entretenimiento cripto con una variedad de juegos y apuestas deportivas. Respeta las leyes locales y los requisitos de edad.' WHERE id = 'faq-stake-es-1' AND answer = 'Stake es un casino cripto y sportsbook fundado en 2017, con juegos originales como Crash y casino en vivo. Respeta las leyes locales y los requisitos de edad.';
UPDATE platform_faqs SET answer = 'Plateforme de divertissement crypto bien connue, avec divers jeux et paris sportifs. Respectez les lois locales et les conditions d''âge.' WHERE id = 'faq-stake-fr-1' AND answer = 'Stake est un casino crypto et bookmaker depuis 2017, avec des jeux originaux comme Crash et un casino live. Respectez les lois locales et les conditions d''âge.';
UPDATE platform_faqs SET answer = '较早支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。' WHERE id = 'faq-cloudbet-zh-CN-1' AND answer = 'Cloudbet 是一家成立于 2013 年的加密资产体育竞猜与娱乐场平台，是最早接受比特币投注的平台之一，提供滚球投注。请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = '较早支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。' WHERE id = 'faq-cloudbet-zh-TW-1' AND answer = 'Cloudbet 是一家成立于 2013 年的加密资产体育竞猜与娱乐场平台，是最早接受比特币投注的平台之一，提供滚球投注。请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'An early crypto-supporting online entertainment platform, offering games and sports betting. Please follow local laws and age requirements.' WHERE id = 'faq-cloudbet-en-1' AND answer = 'Cloudbet is a crypto sportsbook and casino from 2013, one of the first Bitcoin betting sites. Please follow local laws and age requirements.';
UPDATE platform_faqs SET answer = '암호화폐를 일찍부터 지원한 온라인 엔터테인먼트 플랫폼으로, 게임과 스포츠 베팅 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.' WHERE id = 'faq-cloudbet-ko-1' AND answer = 'Cloudbet은 2013년에 출범한 암호화폐 스포츠북이자 카지노로, 비트코인 베팅을 처음 시작한 사이트 중 하나입니다. 현지 법률과 연령 제한을 준수해 주세요.';
UPDATE platform_faqs SET answer = '暗号資産への対応が早かったオンラインエンターテインメントプラットフォームで、ゲームやスポーツベッティングを提供しています。現地の法律と年齢制限を遵守してください。' WHERE id = 'faq-cloudbet-ja-1' AND answer = 'Cloudbetは2013年に始まった暗号資産スポーツブック兼カジノで、ビットコインでのベッティングをいち早く始めたサイトの一つです。現地の法律と年齢制限を遵守してください。';
UPDATE platform_faqs SET answer = 'منصة ترفيه إلكترونية من أوائل الداعمين للعملات الرقمية، تقدم ألعابًا ومراهنات رياضية. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.' WHERE id = 'faq-cloudbet-ar-1' AND answer = 'Cloudbet هو وكيل مراهنات رياضية وكازينو للعملات الرقمية منذ عام 2013، ومن أوائل مواقع المراهنة بالبيتكوين. يرجى الامتثال للقوانين المحلية ومتطلبات العمر.';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโตมาตั้งแต่แรก ให้บริการเกมและการเดิมพันกีฬา โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ' WHERE id = 'faq-cloudbet-th-1' AND answer = 'Cloudbet คือสปอร์ตบุ๊กและคาสิโนคริปโตตั้งแต่ปี 2013 เป็นหนึ่งในเว็บไซต์แรก ๆ ที่รับเดิมพันด้วยบิตคอยน์ โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ';
UPDATE platform_faqs SET answer = 'Plataforma de entretenimiento en línea pionera en criptomonedas, con juegos y apuestas deportivas. Respeta las leyes locales y los requisitos de edad.' WHERE id = 'faq-cloudbet-es-1' AND answer = 'Cloudbet es un sportsbook y casino cripto desde 2013, uno de los primeros sitios de apuestas con Bitcoin. Respeta las leyes locales y los requisitos de edad.';
UPDATE platform_faqs SET answer = 'Plateforme de divertissement en ligne parmi les premières à accepter les crypto-actifs, avec des jeux et des paris sportifs. Respectez les lois locales et les conditions d''âge.' WHERE id = 'faq-cloudbet-fr-1' AND answer = 'Cloudbet est un bookmaker et casino crypto depuis 2013, l''un des premiers sites de paris en Bitcoin. Respectez les lois locales et les conditions d''âge.';
