-- ============================================================================
-- JB8.ai — migration 083：Betting 平台 FAQ Q1 模板句残留清理（2026-12-03）
-- 背景：部署 #7 复验指出 BC.GAME zh-CN 描述去重后，旧模板句仍残留 2 处，
-- 均在 FAQ“BC.GAME 是什么？”答案里（正文 FAQ + JSON-LD 同一答案出现两次，
-- 根源是 1 行种子）。核查发现 7 家 Betting 平台（bc-game、betfury、betpanda、
-- rainbet、roobet、shuffle、thrill）× 9 语种 = 63 行 Q1 答案全部是模板句，
-- 本迁移一并清理。
--
-- 范围（只改这些，多一处都不动）：
--   7 家 Betting 平台 × 9 语言（zh-CN、zh-TW、en、ko、ja、ar、th、es、fr）
--   = 63 行 Q1 答案（platform_faqs，sort_order = 1，id = 'faq-<slug>-<locale>-1'），
--   改成对应语种的专属描述全文（含合规结尾句）。Q2/Q3 行一字不动。
--
-- 文本来源（逐字取用，未重新翻译、未编新卖点）：
--   zh-CN：~/workspace/data-files/seo-betting-zhcn-fallback-20261203/update-descriptions-zhcn.sql
--     （7 行 UPDATE，13:56 lane en 原文的中文定稿，70–76 字）；
--     zh-TW 与 zh-CN 共用同一文本（种子行本身即简体中文照抄 zh-CN 模板句，
--     回退表头注释亦写明 zh-TW 与 zh-CN 共用原文）。
--   en：同目录 PROGRESS.md“en 原文”一节（13:56 lane 定稿）。
--   ko/ja/ar/th/es/fr：~/workspace/data-files/seo-betting-descriptions-20261203/update-descriptions-6lang.sql
--     （42 行 UPDATE 逐条解析；fr 的 '' 已还原为 '）。
--   以上 63 条新文本与 lib/platform-i18n.ts 回退表 7 家 × 7 语种逐字一致
--   （回退表已由 seo-betting-zhcn-fallback lane 验证 49/49）。
--   同步改动（同批，不由本迁移执行）：database/seed-platform-faqs.sql
--   同 63 行 Q1 答案（种子改的是新库建库文案；本迁移覆盖线上 D1 已落库的 63 行旧答案）。
--
-- 写法：每行一条 UPDATE，按 id 精确定位，且仅当答案仍为旧模板句时改写
--   （AND answer = '<旧模板句>' 旧值守卫）——已干净的行、后台人工改过的
--   非模板答案均不受影响。
-- 幂等：可重复执行；第二遍匹配 0 行，答案不变。
-- 应用：python3 scripts/apply-d1.py database/migration-083-faq-template-cleanup-20261203.sql
-- （由主会话统一应用到线上 D1；应用前请备份 D1）。
-- 验证：tests/i18n-a-platform.test.ts（63 行 Q1 答案均等于对应语种专属描述；
--   bc-game ja FAQ 断言恢复为与回退表 ja 描述一致）。
-- ============================================================================

-- bc-game：9 语种 Q1 答案改专属描述
UPDATE platform_faqs SET answer = 'BC.GAME 是一家集加密资产娱乐场与体育竞猜于一体的平台，拥有多种自研原创游戏以及完整的 $BC 代币生态系统。请遵守当地法律与年龄要求。' WHERE id = 'faq-bc-game-zh-CN-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'BC.GAME 是一家集加密资产娱乐场与体育竞猜于一体的平台，拥有多种自研原创游戏以及完整的 $BC 代币生态系统。请遵守当地法律与年龄要求。' WHERE id = 'faq-bc-game-zh-TW-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'BC.GAME is a crypto casino and sportsbook with its own original games and the $BC token ecosystem. Please follow local laws and age requirements.' WHERE id = 'faq-bc-game-en-1' AND answer = 'An online entertainment platform supporting crypto assets, offering a variety of games and sports betting. Please follow local laws and age requirements.';
UPDATE platform_faqs SET answer = 'BC.GAME은 자체 오리지널 게임과 $BC 토큰 생태계를 갖춘 암호화폐 카지노이자 스포츠북입니다. 현지 법률과 연령 제한을 준수해 주세요.' WHERE id = 'faq-bc-game-ko-1' AND answer = '암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임과 스포츠 베팅 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.';
UPDATE platform_faqs SET answer = 'BC.GAMEは独自のオリジナルゲームと$BCトークンのエコシステムを備えた暗号資産カジノ兼スポーツブックです。現地の法律と年齢制限を遵守してください。' WHERE id = 'faq-bc-game-ja-1' AND answer = '暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームやスポーツベッティングを提供しています。現地の法律と年齢制限を遵守してください。';
UPDATE platform_faqs SET answer = 'BC.GAME هو كازينو عملات رقمية ووكيل مراهنات رياضية يقدّم ألعابه الأصلية الخاصة ومنظومة عملة $BC. يرجى الامتثال للقوانين المحلية ومتطلبات العمر.' WHERE id = 'faq-bc-game-ar-1' AND answer = 'منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة ومراهنات رياضية. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.';
UPDATE platform_faqs SET answer = 'BC.GAME คือคาสิโนคริปโตและสปอร์ตบุ๊กที่มีเกมต้นฉบับของตัวเองและระบบนิเวศของโทเค็น $BC โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ' WHERE id = 'faq-bc-game-th-1' AND answer = 'แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลายและการเดิมพันกีฬา โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ';
UPDATE platform_faqs SET answer = 'BC.GAME es un casino cripto y sportsbook con juegos originales y el ecosistema $BC. Respeta las leyes locales y los requisitos de edad.' WHERE id = 'faq-bc-game-es-1' AND answer = 'Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos y apuestas deportivas. Respeta las leyes locales y los requisitos de edad.';
UPDATE platform_faqs SET answer = 'BC.GAME est un casino crypto et bookmaker avec jeux originaux et l''écosystème $BC. Respectez les lois locales et les conditions d''âge.' WHERE id = 'faq-bc-game-fr-1' AND answer = 'Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux et paris sportifs. Respectez les lois locales et les conditions d''âge.';

-- betfury：9 语种 Q1 答案改专属描述
UPDATE platform_faqs SET answer = 'BetFury 是一家围绕 BFG 代币打造的加密资产娱乐场，提供质押、原创游戏、老虎机与真人娱乐场等多种游戏选择。请遵守当地法律与年龄要求。' WHERE id = 'faq-betfury-zh-CN-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'BetFury 是一家围绕 BFG 代币打造的加密资产娱乐场，提供质押、原创游戏、老虎机与真人娱乐场等多种游戏选择。请遵守当地法律与年龄要求。' WHERE id = 'faq-betfury-zh-TW-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'BetFury is a crypto casino built around its BFG token, with staking, original games, slots and live casino. Please follow local laws and age requirements.' WHERE id = 'faq-betfury-en-1' AND answer = 'An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.';
UPDATE platform_faqs SET answer = 'BetFury는 BFG 토큰을 중심으로 스테이킹, 오리지널 게임, 슬롯, 라이브 카지노를 제공하는 암호화폐 카지노입니다. 현지 법률과 연령 제한을 준수해 주세요.' WHERE id = 'faq-betfury-ko-1' AND answer = '암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.';
UPDATE platform_faqs SET answer = 'BetFuryはBFGトークンを中心に、ステーキングやオリジナルゲーム、スロット、ライブカジノを楽しめる暗号資産カジノです。現地の法律と年齢制限を遵守してください。' WHERE id = 'faq-betfury-ja-1' AND answer = '暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。';
UPDATE platform_faqs SET answer = 'BetFury هو كازينو عملات رقمية مبني حول عملة BFG، مع الستيكينغ والألعاب الأصلية وماكينات القمار والكازينو المباشر. يرجى الامتثال للقوانين المحلية ومتطلبات العمر.' WHERE id = 'faq-betfury-ar-1' AND answer = 'منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.';
UPDATE platform_faqs SET answer = 'BetFury คือคาสิโนคริปโตที่สร้างขึ้นรอบโทเค็น BFG พร้อมการสเตก เกมต้นฉบับ สล็อต และคาสิโนสด โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ' WHERE id = 'faq-betfury-th-1' AND answer = 'แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ';
UPDATE platform_faqs SET answer = 'BetFury es un casino cripto con el token BFG, staking, juegos originales, tragaperras y casino en vivo. Respeta las leyes locales y los requisitos de edad.' WHERE id = 'faq-betfury-es-1' AND answer = 'Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.';
UPDATE platform_faqs SET answer = 'BetFury est un casino crypto autour du token BFG: staking, jeux originaux, machines à sous et casino live. Respectez les lois locales et les conditions d''âge.' WHERE id = 'faq-betfury-fr-1' AND answer = 'Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d''âge.';

-- betpanda：9 语种 Q1 答案改专属描述
UPDATE platform_faqs SET answer = 'Betpanda 是一家集加密资产娱乐场与体育竞猜于一体的平台，提供老虎机、真人娱乐场游戏以及快速的加密资产提款服务。请遵守当地法律与年龄要求。' WHERE id = 'faq-betpanda-zh-CN-1' AND answer = '支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Betpanda 是一家集加密资产娱乐场与体育竞猜于一体的平台，提供老虎机、真人娱乐场游戏以及快速的加密资产提款服务。请遵守当地法律与年龄要求。' WHERE id = 'faq-betpanda-zh-TW-1' AND answer = '支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Betpanda is a crypto casino and sportsbook offering slots, live casino games and fast crypto payouts. Please follow local laws and age requirements.' WHERE id = 'faq-betpanda-en-1' AND answer = 'An online entertainment platform supporting crypto assets, offering a variety of games and sports betting. Please follow local laws and age requirements.';
UPDATE platform_faqs SET answer = 'Betpanda는 슬롯, 라이브 카지노 게임, 빠른 암호화폐 출금을 제공하는 암호화폐 카지노이자 스포츠북입니다. 현지 법률과 연령 제한을 준수해 주세요.' WHERE id = 'faq-betpanda-ko-1' AND answer = '암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임과 스포츠 베팅 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.';
UPDATE platform_faqs SET answer = 'Betpandaはスロットやライブカジノゲーム、迅速な暗号資産出金を提供する暗号資産カジノ兼スポーツブックです。現地の法律と年齢制限を遵守してください。' WHERE id = 'faq-betpanda-ja-1' AND answer = '暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームやスポーツベッティングを提供しています。現地の法律と年齢制限を遵守してください。';
UPDATE platform_faqs SET answer = 'Betpanda هو كازينو عملات رقمية ومراهنات رياضية يقدّم ماكينات القمار وألعاب الكازينو المباشر ومدفوعات رقمية سريعة. يرجى الامتثال للقوانين المحلية ومتطلبات العمر.' WHERE id = 'faq-betpanda-ar-1' AND answer = 'منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة ومراهنات رياضية. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.';
UPDATE platform_faqs SET answer = 'Betpanda คือคาสิโนคริปโตและสปอร์ตบุ๊กที่มีสล็อต เกมคาสิโนสด และการจ่ายเงินคริปโตที่รวดเร็ว โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ' WHERE id = 'faq-betpanda-th-1' AND answer = 'แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลายและการเดิมพันกีฬา โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ';
UPDATE platform_faqs SET answer = 'Betpanda es un casino cripto y sportsbook con tragaperras, casino en vivo y pagos cripto rápidos. Respeta las leyes locales y los requisitos de edad.' WHERE id = 'faq-betpanda-es-1' AND answer = 'Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos y apuestas deportivas. Respeta las leyes locales y los requisitos de edad.';
UPDATE platform_faqs SET answer = 'Betpanda est un casino crypto et bookmaker avec machines à sous, casino live et retraits crypto rapides. Respectez les lois locales et les conditions d''âge.' WHERE id = 'faq-betpanda-fr-1' AND answer = 'Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux et paris sportifs. Respectez les lois locales et les conditions d''âge.';

-- rainbet：9 语种 Q1 答案改专属描述
UPDATE platform_faqs SET answer = 'Rainbet 是一家加密资产娱乐场，提供老虎机、真人游戏与原创游戏，还有面向社区的 rain drops 免费加密资产掉落。请遵守当地法律与年龄要求。' WHERE id = 'faq-rainbet-zh-CN-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Rainbet 是一家加密资产娱乐场，提供老虎机、真人游戏与原创游戏，还有面向社区的 rain drops 免费加密资产掉落。请遵守当地法律与年龄要求。' WHERE id = 'faq-rainbet-zh-TW-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Rainbet is a crypto casino with slots, live games and originals, plus community rain drops of free crypto. Please follow local laws and age requirements.' WHERE id = 'faq-rainbet-en-1' AND answer = 'An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.';
UPDATE platform_faqs SET answer = 'Rainbet은 슬롯, 라이브 게임, 오리지널 게임과 커뮤니티 rain drops 무료 암호화폐를 제공하는 암호화폐 카지노입니다. 현지 법률과 연령 제한을 준수해 주세요.' WHERE id = 'faq-rainbet-ko-1' AND answer = '암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.';
UPDATE platform_faqs SET answer = 'Rainbetはスロットやライブゲーム、オリジナルゲームに加え、コミュニティのrain dropsで無料の暗号資産がもらえる暗号資産カジノです。現地の法律と年齢制限を遵守してください。' WHERE id = 'faq-rainbet-ja-1' AND answer = '暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。';
UPDATE platform_faqs SET answer = 'Rainbet هو كازينو رقمي فيه ماكينات القمار والألعاب المباشرة والأصلية، مع قطرات Rain من العملات الرقمية المجانية. يرجى الامتثال للقوانين المحلية ومتطلبات العمر.' WHERE id = 'faq-rainbet-ar-1' AND answer = 'منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.';
UPDATE platform_faqs SET answer = 'Rainbet คือคาสิโนคริปโตที่มีสล็อต เกมสด และเกมต้นฉบับ พร้อมเรนดรอปจากชุมชนที่แจกคริปโตฟรี โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ' WHERE id = 'faq-rainbet-th-1' AND answer = 'แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ';
UPDATE platform_faqs SET answer = 'Rainbet es un casino cripto con tragaperras, juegos en vivo y originales, y rain drops de cripto gratis. Respeta las leyes locales y los requisitos de edad.' WHERE id = 'faq-rainbet-es-1' AND answer = 'Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.';
UPDATE platform_faqs SET answer = 'Rainbet est un casino crypto: machines à sous, jeux live et originaux, et des rain drops gratuits. Respectez les lois locales et les conditions d''âge.' WHERE id = 'faq-rainbet-fr-1' AND answer = 'Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d''âge.';

-- roobet：9 语种 Q1 答案改专属描述
UPDATE platform_faqs SET answer = 'Roobet 是一家以原创 Crash 游戏闻名的加密资产娱乐场，除 Crash 之外还提供老虎机与真人娱乐场游戏。请遵守当地法律与年龄要求。' WHERE id = 'faq-roobet-zh-CN-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Roobet 是一家以原创 Crash 游戏闻名的加密资产娱乐场，除 Crash 之外还提供老虎机与真人娱乐场游戏。请遵守当地法律与年龄要求。' WHERE id = 'faq-roobet-zh-TW-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Roobet is a crypto casino famous for its original Crash game, slots and live casino. Please follow local laws and age requirements.' WHERE id = 'faq-roobet-en-1' AND answer = 'An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.';
UPDATE platform_faqs SET answer = 'Roobet은 오리지널 Crash 게임으로 유명한 암호화폐 카지노로, 슬롯과 라이브 카지노도 즐길 수 있습니다. 현지 법률과 연령 제한을 준수해 주세요.' WHERE id = 'faq-roobet-ko-1' AND answer = '암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.';
UPDATE platform_faqs SET answer = 'RoobetはオリジナルのCrashゲームで知られる暗号資産カジノで、人気のスロットやライブカジノも楽しめます。現地の法律と年齢制限を遵守してください。' WHERE id = 'faq-roobet-ja-1' AND answer = '暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。';
UPDATE platform_faqs SET answer = 'Roobet هو كازينو عملات رقمية مشهور بلعبة Crash الأصلية، إضافة إلى ماكينات القمار والكازينو المباشر. يرجى الامتثال للقوانين المحلية ومتطلبات العمر.' WHERE id = 'faq-roobet-ar-1' AND answer = 'منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.';
UPDATE platform_faqs SET answer = 'Roobet คือคาสิโนคริปโตยอดนิยมที่มีชื่อเสียงจากเกม Crash ต้นฉบับ พร้อมสล็อตและคาสิโนสด โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ' WHERE id = 'faq-roobet-th-1' AND answer = 'แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ';
UPDATE platform_faqs SET answer = 'Roobet es un casino cripto famoso por su Crash original, tragaperras y casino en vivo. Respeta las leyes locales y los requisitos de edad.' WHERE id = 'faq-roobet-es-1' AND answer = 'Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.';
UPDATE platform_faqs SET answer = 'Roobet est un casino crypto célèbre pour son Crash original, ses machines à sous et son casino live. Respectez les lois locales et les conditions d''âge.' WHERE id = 'faq-roobet-fr-1' AND answer = 'Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d''âge.';

-- shuffle：9 语种 Q1 答案改专属描述
UPDATE platform_faqs SET answer = 'Shuffle 是一家以加密资产为先的娱乐场，主打原创游戏、真人娱乐场牌桌游戏以及体育竞猜，玩法覆盖娱乐场与体育两大板块。请遵守当地法律与年龄要求。' WHERE id = 'faq-shuffle-zh-CN-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Shuffle 是一家以加密资产为先的娱乐场，主打原创游戏、真人娱乐场牌桌游戏以及体育竞猜，玩法覆盖娱乐场与体育两大板块。请遵守当地法律与年龄要求。' WHERE id = 'faq-shuffle-zh-TW-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Shuffle is a crypto-first casino known for its original games, live casino tables and sports betting. Please follow local laws and age requirements.' WHERE id = 'faq-shuffle-en-1' AND answer = 'An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.';
UPDATE platform_faqs SET answer = 'Shuffle은 오리지널 게임, 라이브 카지노 테이블, 스포츠 베팅으로 알려진 암호화폐 우선 카지노입니다. 현지 법률과 연령 제한을 준수해 주세요.' WHERE id = 'faq-shuffle-ko-1' AND answer = '암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.';
UPDATE platform_faqs SET answer = 'Shuffleはオリジナルゲームやライブカジノテーブル、スポーツベッティングで知られる暗号資産優先のカジノです。現地の法律と年齢制限を遵守してください。' WHERE id = 'faq-shuffle-ja-1' AND answer = '暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。';
UPDATE platform_faqs SET answer = 'Shuffle هو كازينو العملات الرقمية أولاً، معروف بألعابه الأصلية وطاولات الكازينو المباشر والمراهنات الرياضية. يرجى الامتثال للقوانين المحلية ومتطلبات العمر.' WHERE id = 'faq-shuffle-ar-1' AND answer = 'منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.';
UPDATE platform_faqs SET answer = 'Shuffle คือคาสิโนที่เน้นคริปโตเป็นหลัก โดดเด่นด้วยเกมต้นฉบับ โต๊ะคาสิโนสด และการเดิมพันกีฬา โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ' WHERE id = 'faq-shuffle-th-1' AND answer = 'แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ';
UPDATE platform_faqs SET answer = 'Shuffle es un casino cripto-first con juegos originales, casino en vivo y apuestas deportivas. Respeta las leyes locales y los requisitos de edad.' WHERE id = 'faq-shuffle-es-1' AND answer = 'Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.';
UPDATE platform_faqs SET answer = 'Shuffle est un casino crypto-first avec jeux originaux, casino live et paris sportifs. Respectez les lois locales et les conditions d''âge.' WHERE id = 'faq-shuffle-fr-1' AND answer = 'Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d''âge.';

-- thrill：9 语种 Q1 答案改专属描述
UPDATE platform_faqs SET answer = 'Thrill 是一家集加密资产娱乐场与体育竞猜于一体的平台，提供多种老虎机、真人荷官游戏，以及快速现代的大厅界面。请遵守当地法律与年龄要求。' WHERE id = 'faq-thrill-zh-CN-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Thrill 是一家集加密资产娱乐场与体育竞猜于一体的平台，提供多种老虎机、真人荷官游戏，以及快速现代的大厅界面。请遵守当地法律与年龄要求。' WHERE id = 'faq-thrill-zh-TW-1' AND answer = '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。';
UPDATE platform_faqs SET answer = 'Thrill is a crypto casino and sportsbook with slots, live dealer games and a fast, modern lobby. Please follow local laws and age requirements.' WHERE id = 'faq-thrill-en-1' AND answer = 'An online entertainment platform supporting crypto assets, offering a variety of games. Please follow local laws and age requirements.';
UPDATE platform_faqs SET answer = 'Thrill은 슬롯, 라이브 딜러 게임, 빠르고 현대적인 로비를 갖춘 암호화폐 카지노이자 스포츠북입니다. 현지 법률과 연령 제한을 준수해 주세요.' WHERE id = 'faq-thrill-ko-1' AND answer = '암호화폐를 지원하는 온라인 엔터테인먼트 플랫폼으로, 다양한 게임 서비스를 제공합니다. 현지 법률과 연령 제한을 준수해 주세요.';
UPDATE platform_faqs SET answer = 'Thrillはスロットやライブディーラーゲーム、高速でモダンなロビーを備えた暗号資産カジノ兼スポーツブックです。現地の法律と年齢制限を遵守してください。' WHERE id = 'faq-thrill-ja-1' AND answer = '暗号資産に対応したオンラインエンターテインメントプラットフォームで、様々なゲームを提供しています。現地の法律と年齢制限を遵守してください。';
UPDATE platform_faqs SET answer = 'Thrill هو كازينو عملات رقمية ووكيل مراهنات رياضية يقدّم ماكينات القمار وألعاب الموزع المباشر وردهة سريعة وعصرية. يرجى الامتثال للقوانين المحلية ومتطلبات العمر.' WHERE id = 'faq-thrill-ar-1' AND answer = 'منصة ترفيه إلكترونية تدعم العملات الرقمية، تقدم ألعابًا متنوعة. يُرجى الالتزام بالقوانين المحلية ومتطلبات السن.';
UPDATE platform_faqs SET answer = 'Thrill คือคาสิโนคริปโตและสปอร์ตบุ๊กที่มีสล็อต เกมดีลเลอร์สด และล็อบบี้ที่รวดเร็วทันสมัย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ' WHERE id = 'faq-thrill-th-1' AND answer = 'แพลตฟอร์มความบันเทิงออนไลน์ที่รองรับคริปโต ให้บริการเกมหลากหลาย โปรดปฏิบัติตามกฎหมายท้องถิ่นและข้อกำหนดด้านอายุ';
UPDATE platform_faqs SET answer = 'Thrill es un casino cripto y sportsbook con tragaperras, crupieres en vivo y un lobby rápido y moderno. Respeta las leyes locales y los requisitos de edad.' WHERE id = 'faq-thrill-es-1' AND answer = 'Plataforma de entretenimiento en línea con criptomonedas, con una variedad de juegos. Respeta las leyes locales y los requisitos de edad.';
UPDATE platform_faqs SET answer = 'Thrill est un casino crypto et bookmaker: machines à sous, croupiers en direct et lobby rapide et moderne. Respectez les lois locales et les conditions d''âge.' WHERE id = 'faq-thrill-fr-1' AND answer = 'Plateforme de divertissement en ligne prenant en charge les crypto-actifs, avec divers jeux. Respectez les lois locales et les conditions d''âge.';
