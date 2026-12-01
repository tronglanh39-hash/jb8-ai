-- ============================================================================
-- JB8.ai — migration 027：交易所介绍与 FAQ Q1 返佣文案清理（2026-11-28）
-- 用户决定（2026-11-28 01:54）：交易所（CEX/DEX）平台介绍与 FAQ Q1 里的
-- 返佣数字也去掉。依据：docs/REBATE_CLEANUP_HITS_20261128.md（定位组，
-- A 清单 251 行）与 docs/REBATE_CLEANUP_REWRITE_20261128.md（改写组逐行核销）。
--
-- 范围（只改 A 清单）：9 家交易所（bingx、coinex、htx、mexc、phemex、
-- dydx、jupiter、lighter、paradex）的介绍（platforms + platform_translations）
-- 与 FAQ Q1（platform_faqs，id 后缀 -1），九语言。FAQ Q1 答案与新介绍同文。
-- 其中 8 行 en tagline 原存中文原文，本次一并补译为英文。
--
-- 不动：FAQ Q2 模板披露句（252 行，本页联盟佣金链接合规披露）、奖励卡、
-- 赌场类全部内容、Affiliate 推广链接与任何 URL。
--
-- 幂等：全部为按主键/slug 定位的 UPDATE，可重复执行；无则 0 行，有则覆盖为
-- 同一新文案。平台 id 不写死，用 slug 子查询定位（线上 cand_* 与本地
-- seed_*/pl-* 均适用）。
-- 应用：python3 scripts/apply-d1.py database/migration-027-rebate-cleanup-20261128.sql
-- （由集成组统一应用到线上 D1；应用前请备份 D1）。
-- ============================================================================

-- §1 platforms：tagline + description（zh-CN；mexc tagline 本已干净，只改 description）
UPDATE platforms SET tagline = '全球加密资产交易平台，以跟单交易见长。', description = '2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长。' WHERE slug = 'bingx';
UPDATE platforms SET tagline = '全球加密资产交易平台，提供现货与衍生品交易服务。', description = '2017 年成立的全球加密资产交易平台，提供现货与衍生品交易服务。' WHERE slug = 'coinex';
UPDATE platforms SET tagline = '去中心化永续合约交易平台，交易在链上结算。', description = '去中心化永续合约交易平台，交易在链上结算；美国/加拿大等受限地区不可用。' WHERE slug = 'dydx';
UPDATE platforms SET tagline = '老牌全球加密资产交易平台（原火币），现货与合约交易。', description = '原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台，提供现货与合约交易服务。' WHERE slug = 'htx';
UPDATE platforms SET tagline = 'Solana 生态去中心化交易聚合器，聚合多家 DEX 流动性。', description = 'Solana 生态去中心化交易聚合器，聚合多个去中心化交易所的流动性，帮助用户获得更优兑换价格。' WHERE slug = 'jupiter';
UPDATE platforms SET tagline = '零知识证明二层永续与现货去中心化交易平台。', description = '基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线。' WHERE slug = 'lighter';
UPDATE platforms SET description = '成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面。' WHERE slug = 'mexc';
UPDATE platforms SET tagline = 'Starknet 生态永续合约去中心化交易平台。', description = 'Starknet 生态永续合约去中心化交易平台，2023 年上线。' WHERE slug = 'paradex';
UPDATE platforms SET tagline = '全球加密资产交易平台，2019 年成立，合约与现货交易。', description = '2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明，提供合约与现货交易服务。2025 年 1 月曾发生约 8,500 万美元安全事件。' WHERE slug = 'phemex';

-- §2 platform_translations：tagline + description（九语言；mexc 各语言 tagline 本已干净，只改 description）
UPDATE platform_translations SET tagline = '全球加密资产交易平台，以跟单交易见长。', description = '2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bingx') AND locale = 'zh-CN';
UPDATE platform_translations SET tagline = '全球加密資產交易平台，以跟單交易見長。', description = '2018 年成立的全球加密資產交易平台，以跟單交易與合約交易見長。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bingx') AND locale = 'zh-TW';
UPDATE platform_translations SET tagline = 'A global crypto exchange known for copy trading.', description = 'A global crypto exchange founded in 2018, known for copy trading and derivatives.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bingx') AND locale = 'en';
UPDATE platform_translations SET tagline = '카피 트레이딩으로 잘 알려진 글로벌 암호화폐 거래 플랫폼.', description = '2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 카피 트레이딩과 선물 거래로 잘 알려져 있습니다.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bingx') AND locale = 'ko';
UPDATE platform_translations SET tagline = 'コピートレードに強みを持つグローバルな暗号資産取引プラットフォーム。', description = '2018年に設立されたグローバルな暗号資産取引プラットフォームで、コピートレードと先物取引に強みがあります。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bingx') AND locale = 'ja';
UPDATE platform_translations SET tagline = 'منصة تداول عملات رقمية عالمية معروفة بنسخ التداول.', description = 'منصة تداول عملات رقمية عالمية تأسست في عام 2018، معروفة بنسخ التداول وتداول العقود.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bingx') AND locale = 'ar';
UPDATE platform_translations SET tagline = 'แพลตฟอร์มเทรดคริปโตระดับโลก โดดเด่นด้านคัดลอกการเทรด', description = 'แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 โดดเด่นด้านคัดลอกการเทรดและเทรดฟิวเจอร์ส' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bingx') AND locale = 'th';
UPDATE platform_translations SET tagline = 'Plataforma global de trading de criptomonedas destacada en copy trading.', description = 'Plataforma global de trading de criptomonedas fundada en 2018, destacada en copy trading y trading de futuros.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bingx') AND locale = 'es';
UPDATE platform_translations SET tagline = 'Plateforme mondiale de trading de crypto-actifs réputée pour le copy trading.', description = 'Plateforme mondiale de trading de crypto-actifs fondée en 2018, réputée pour le copy trading et le trading de contrats à terme.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'bingx') AND locale = 'fr';
UPDATE platform_translations SET tagline = '全球加密资产交易平台，提供现货与衍生品交易服务。', description = '2017 年成立的全球加密资产交易平台，提供现货与衍生品交易服务。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'coinex') AND locale = 'zh-CN';
UPDATE platform_translations SET tagline = '全球加密資產交易平台，提供現貨與衍生品交易服務。', description = '2017 年成立的全球加密資產交易平台，提供現貨與衍生品交易服務。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'coinex') AND locale = 'zh-TW';
UPDATE platform_translations SET tagline = 'A global crypto exchange offering spot and derivatives trading.', description = 'A global crypto exchange founded in 2017, offering spot and derivatives trading.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'coinex') AND locale = 'en';
UPDATE platform_translations SET tagline = '현물 및 파생상품 거래를 제공하는 글로벌 암호화폐 거래 플랫폼.', description = '2017년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 파생상품 거래를 제공합니다.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'coinex') AND locale = 'ko';
UPDATE platform_translations SET tagline = '現物取引とデリバティブ取引を提供するグローバルな暗号資産取引プラットフォーム。', description = '2017年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引とデリバティブ取引を提供しています。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'coinex') AND locale = 'ja';
UPDATE platform_translations SET tagline = 'منصة تداول عملات رقمية عالمية تقدم التداول الفوري وتداول المشتقات.', description = 'منصة تداول عملات رقمية عالمية تأسست في عام 2017، وتقدم التداول الفوري وتداول المشتقات.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'coinex') AND locale = 'ar';
UPDATE platform_translations SET tagline = 'แพลตฟอร์มเทรดคริปโตระดับโลก ให้บริการเทรดสปอตและอนุพันธ์', description = 'แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2017 ให้บริการเทรดสปอตและอนุพันธ์' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'coinex') AND locale = 'th';
UPDATE platform_translations SET tagline = 'Plataforma global de trading de criptomonedas con trading al contado y de derivados.', description = 'Plataforma global de trading de criptomonedas fundada en 2017, con trading al contado y de derivados.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'coinex') AND locale = 'es';
UPDATE platform_translations SET tagline = 'Plateforme mondiale de trading de crypto-actifs avec du trading au comptant et sur produits dérivés.', description = 'Plateforme mondiale de trading de crypto-actifs fondée en 2017, proposant du trading au comptant et sur produits dérivés.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'coinex') AND locale = 'fr';
UPDATE platform_translations SET tagline = '去中心化永续合约交易平台，交易在链上结算。', description = '去中心化永续合约交易平台，交易在链上结算；美国/加拿大等受限地区不可用。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dydx') AND locale = 'zh-CN';
UPDATE platform_translations SET tagline = '去中心化永續合約交易平台，交易在鏈上結算。', description = '去中心化永續合約交易平台，交易在鏈上結算；美國/加拿大等受限地區不可用。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dydx') AND locale = 'zh-TW';
UPDATE platform_translations SET tagline = 'A decentralized perpetuals exchange with on-chain settlement.', description = 'A decentralized perpetuals exchange with on-chain settlement. Unavailable in the US, Canada and other restricted jurisdictions.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dydx') AND locale = 'en';
UPDATE platform_translations SET tagline = '온체인 결제로 거래하는 탈중앙화 무기한 선물 거래 플랫폼.', description = '탈중앙화 무기한 선물 거래 플랫폼으로, 거래는 온체인으로 결제됩니다. 미국/캐나다 등 제한 지역에서는 이용할 수 없습니다.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dydx') AND locale = 'ko';
UPDATE platform_translations SET tagline = 'オンチェーン決済の分散型無期限先物取引プラットフォーム。', description = '分散型無期限先物取引プラットフォーム。取引はオンチェーンで決済されます。米国・カナダなどの制限地域では利用できません。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dydx') AND locale = 'ja';
UPDATE platform_translations SET tagline = 'منصة تداول عقود دائمة لامركزية تتم تسوية التداول فيها على السلسلة.', description = 'منصة تداول عقود دائمة لامركزية تتم تسوية التداول فيها على السلسلة. ولا يمكن استخدامها في المناطق المقيدة مثل الولايات المتحدة وكندا.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dydx') AND locale = 'ar';
UPDATE platform_translations SET tagline = 'แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ ชำระการเทรดบนเชน', description = 'แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ ชำระการเทรดบนเชน ภูมิภาคที่ถูกจำกัด เช่น สหรัฐอเมริกา/แคนาดา ใช้งานไม่ได้' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dydx') AND locale = 'th';
UPDATE platform_translations SET tagline = 'Plataforma descentralizada de trading de perpetuos con liquidación en cadena.', description = 'Plataforma descentralizada de trading de perpetuos con liquidación en cadena. Las regiones restringidas, como EE. UU. y Canadá, no pueden usarla.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dydx') AND locale = 'es';
UPDATE platform_translations SET tagline = 'Plateforme décentralisée de trading de contrats perpétuels avec règlement on-chain.', description = 'Plateforme décentralisée de trading de contrats perpétuels avec règlement on-chain. Les régions restreintes, comme les États-Unis et le Canada, ne peuvent pas l''utiliser.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dydx') AND locale = 'fr';
UPDATE platform_translations SET tagline = '老牌全球加密资产交易平台（原火币），现货与合约交易。', description = '原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台，提供现货与合约交易服务。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'htx') AND locale = 'zh-CN';
UPDATE platform_translations SET tagline = '老牌全球加密資產交易平台（原火幣），現貨與合約交易。', description = '原火幣（Huobi），2023 年 9 月更名為 HTX 的全球加密資產交易平台，提供現貨與合約交易服務。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'htx') AND locale = 'zh-TW';
UPDATE platform_translations SET tagline = 'A long-established global crypto exchange (formerly Huobi) offering spot and futures trading.', description = 'A global crypto exchange formerly known as Huobi, rebranded to HTX in September 2023, offering spot and futures trading.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'htx') AND locale = 'en';
UPDATE platform_translations SET tagline = '오래된 글로벌 암호화폐 거래 플랫폼(구 후오비), 현물 및 선물 거래.', description = '후오비(Huobi)에서 2023년 9월 HTX로 이름을 바꾼 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공합니다.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'htx') AND locale = 'ko';
UPDATE platform_translations SET tagline = '老舗のグローバル暗号資産取引プラットフォーム（旧Huobi）。現物取引と先物取引を提供。', description = '旧Huobiで、2023年9月にHTXへ名称変更したグローバルな暗号資産取引プラットフォーム。現物取引と先物取引を提供しています。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'htx') AND locale = 'ja';
UPDATE platform_translations SET tagline = 'منصة تداول عملات رقمية عالمية عريقة (هووبي سابقًا)، تقدم التداول الفوري وتداول العقود.', description = 'منصة تداول عملات رقمية عالمية كانت تُعرف باسم هووبي (Huobi)، وأعيدت تسميتها إلى HTX في سبتمبر 2023، وتقدم التداول الفوري وتداول العقود.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'htx') AND locale = 'ar';
UPDATE platform_translations SET tagline = 'แพลตฟอร์มเทรดคริปโตระดับโลกที่มีมายาวนาน (เดิมคือ Huobi) เทรดสปอตและฟิวเจอร์ส', description = 'แพลตฟอร์มเทรดคริปโตระดับโลก เดิมคือ Huobi (ฮั่วปี้) เปลี่ยนชื่อเป็น HTX ในเดือนกันยายน 2023 ให้บริการเทรดสปอตและฟิวเจอร์ส' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'htx') AND locale = 'th';
UPDATE platform_translations SET tagline = 'Plataforma global de trading de criptomonedas con larga trayectoria (antes Huobi), con trading al contado y de futuros.', description = 'Plataforma global de trading de criptomonedas antes conocida como Huobi, rebautizada como HTX en septiembre de 2023, con trading al contado y de futuros.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'htx') AND locale = 'es';
UPDATE platform_translations SET tagline = 'Plateforme mondiale de trading de crypto-actifs de longue date (anciennement Huobi), avec du trading au comptant et sur contrats à terme.', description = 'Plateforme mondiale de trading de crypto-actifs anciennement connue sous le nom de Huobi, rebaptisée HTX en septembre 2023, proposant du trading au comptant et sur contrats à terme.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'htx') AND locale = 'fr';
UPDATE platform_translations SET tagline = 'Solana 生态去中心化交易聚合器，聚合多家 DEX 流动性。', description = 'Solana 生态去中心化交易聚合器，聚合多个去中心化交易所的流动性，帮助用户获得更优兑换价格。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'zh-CN';
UPDATE platform_translations SET tagline = 'Solana 生態去中心化交易聚合器，聚合多家 DEX 流動性。', description = 'Solana 生態去中心化交易聚合器，聚合多個去中心化交易所的流動性，幫助用戶獲得更優兌換價格。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'zh-TW';
UPDATE platform_translations SET tagline = 'A decentralized exchange aggregator on Solana, pooling liquidity across DEXs.', description = 'A decentralized exchange aggregator on Solana that pools liquidity across DEXs for better swap prices.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'en';
UPDATE platform_translations SET tagline = 'Solana 생태계의 탈중앙화 거래 애그리게이터, 여러 DEX 유동성 통합.', description = 'Solana 생태계의 탈중앙화 거래 애그리게이터로, 여러 탈중앙화 거래소의 유동성을 모아 더 나은 교환 가격을 제공합니다.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'ko';
UPDATE platform_translations SET tagline = 'Solanaエコシステムの分散型取引所アグリゲーター。複数のDEXの流動性を統合。', description = 'Solanaエコシステムの分散型取引所アグリゲーター。複数の分散型取引所の流動性を集約し、より良い交換価格を提供します。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'ja';
UPDATE platform_translations SET tagline = 'مجمّع تداول لامركزي ضمن منظومة Solana، يجمع سيولة عدة منصات لامركزية.', description = 'مجمّع تداول لامركزي ضمن منظومة Solana يجمع سيولة عدة منصات تداول لامركزية للحصول على أسعار مبادلة أفضل.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'ar';
UPDATE platform_translations SET tagline = 'ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana รวมสภาพคล่องจากหลาย DEX', description = 'ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana รวบรวมสภาพคล่องจากหลายแพลตฟอร์มเทรดแบบกระจายศูนย์เพื่อให้ได้ราคาสวอปที่ดีกว่า' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'th';
UPDATE platform_translations SET tagline = 'Agregador de exchanges descentralizados del ecosistema de Solana, que reúne la liquidez de varios DEX.', description = 'Agregador de exchanges descentralizados del ecosistema de Solana que reúne la liquidez de varios DEX para lograr mejores precios de intercambio.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'es';
UPDATE platform_translations SET tagline = 'Agrégateur d''échanges décentralisés de l''écosystème Solana, qui regroupe la liquidité de plusieurs DEX.', description = 'Agrégateur d''échanges décentralisés de l''écosystème Solana qui regroupe la liquidité de plusieurs DEX pour obtenir de meilleurs prix d''échange.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'jupiter') AND locale = 'fr';
UPDATE platform_translations SET tagline = '零知识证明二层永续与现货去中心化交易平台。', description = '基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'lighter') AND locale = 'zh-CN';
UPDATE platform_translations SET tagline = '零知識證明二層永續與現貨去中心化交易平台。', description = '基於自研二層網絡的零知識證明永續與現貨去中心化交易平台，2025 年 10 月主網上線。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'lighter') AND locale = 'zh-TW';
UPDATE platform_translations SET tagline = 'A zero-knowledge Layer 2 DEX for perpetuals and spot trading.', description = 'A zero-knowledge perpetuals and spot DEX on its own Layer 2, live on mainnet since October 2025.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'lighter') AND locale = 'en';
UPDATE platform_translations SET tagline = '영지식 증명 레이어 2 무기한·현물 탈중앙화 거래 플랫폼.', description = '자체 개발한 레이어 2 네트워크 기반의 영지식 증명 무기한·현물 탈중앙화 거래 플랫폼으로, 2025년 10월 메인넷이 출시되었습니다.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'lighter') AND locale = 'ko';
UPDATE platform_translations SET tagline = 'ゼロ知識証明レイヤー2の無期限・現物分散型取引プラットフォーム。', description = '自社開発のレイヤー2ネットワーク上に構築されたゼロ知識証明の無期限・現物分散型取引プラットフォームで、メインネットは2025年10月にローンチしました。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'lighter') AND locale = 'ja';
UPDATE platform_translations SET tagline = 'منصة تداول لامركزية للعقود الدائمة والتداول الفوري على الطبقة الثانية بإثباتات المعرفة الصفرية.', description = 'منصة تداول لامركزية للعقود الدائمة والتداول الفوري مبنية على شبكة طبقة ثانية خاصة بها باستخدام إثباتات المعرفة الصفرية؛ وأُطلقت شبكتها الرئيسية في أكتوبر 2025.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'lighter') AND locale = 'ar';
UPDATE platform_translations SET tagline = 'แพลตฟอร์มเทรดแบบกระจายศูนย์สำหรับสัญญาไม่จำกัดอายุและสปอตบนเลเยอร์ 2 แบบ Zero-Knowledge', description = 'แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุและสปอตแบบกระจายศูนย์ที่สร้างบนเครือข่ายเลเยอร์ 2 ที่พัฒนาขึ้นเองโดยใช้ Zero-Knowledge Proof เมนเน็ตเปิดตัวในเดือนตุลาคม 2025' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'lighter') AND locale = 'th';
UPDATE platform_translations SET tagline = 'Plataforma descentralizada de trading de perpetuos y al contado en capa 2 de conocimiento cero.', description = 'Plataforma descentralizada de trading de perpetuos y al contado construida sobre su propia red de capa 2 con pruebas de conocimiento cero. Su red principal se lanzó en octubre de 2025.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'lighter') AND locale = 'es';
UPDATE platform_translations SET tagline = 'Plateforme décentralisée de trading de contrats perpétuels et au comptant en couche 2 à connaissance nulle.', description = 'Plateforme décentralisée de trading de contrats perpétuels et au comptant construite sur son propre réseau de couche 2 utilisant des preuves à divulgation nulle de connaissance. Son réseau principal a été lancé en octobre 2025.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'lighter') AND locale = 'fr';
UPDATE platform_translations SET description = '成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'zh-CN';
UPDATE platform_translations SET description = '成立於 2018 年的全球化加密資產交易平台，提供現貨、合約等交易服務，支援多語種介面。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'zh-TW';
UPDATE platform_translations SET tagline = 'Global crypto trading platform with a full range of spot and derivatives products, and a new-user gift of up to 10,000 USDT.', description = 'A global crypto exchange founded in 2018, offering spot and derivatives trading with a multilingual interface.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'en';
UPDATE platform_translations SET description = '2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공하고 다국어 인터페이스를 지원합니다.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'ko';
UPDATE platform_translations SET description = '2018年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引や先物取引を提供し、多言語インターフェースに対応しています。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'ja';
UPDATE platform_translations SET description = 'منصة تداول عملات رقمية عالمية تأسست في عام 2018، تقدم التداول الفوري والعقود الآجلة بواجهة متعددة اللغات.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'ar';
UPDATE platform_translations SET description = 'แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 ให้บริการเทรดสปอตและฟิวเจอร์สพร้อมอินเทอร์เฟซหลายภาษา' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'th';
UPDATE platform_translations SET description = 'Plataforma global de trading de criptomonedas fundada en 2018, con trading al contado y de futuros e interfaz multilingüe.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'es';
UPDATE platform_translations SET description = 'Plateforme mondiale de trading de crypto-actifs fondée en 2018, proposant du trading au comptant et sur contrats à terme avec une interface multilingue.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'mexc') AND locale = 'fr';
UPDATE platform_translations SET tagline = 'Starknet 生态永续合约去中心化交易平台。', description = 'Starknet 生态永续合约去中心化交易平台，2023 年上线。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'paradex') AND locale = 'zh-CN';
UPDATE platform_translations SET tagline = 'Starknet 生態永續合約去中心化交易平台。', description = 'Starknet 生態永續合約去中心化交易平台，2023 年上線。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'paradex') AND locale = 'zh-TW';
UPDATE platform_translations SET tagline = 'A perpetuals DEX in the Starknet ecosystem.', description = 'A perpetuals DEX in the Starknet ecosystem, live since 2023.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'paradex') AND locale = 'en';
UPDATE platform_translations SET tagline = 'Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼.', description = 'Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼으로, 2023년에 출시되었습니다.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'paradex') AND locale = 'ko';
UPDATE platform_translations SET tagline = 'Starknetエコシステムの無期限先物分散型取引プラットフォーム。', description = 'Starknetエコシステムの無期限先物分散型取引プラットフォームで、2023年にローンチしました。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'paradex') AND locale = 'ja';
UPDATE platform_translations SET tagline = 'منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet.', description = 'منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، أُطلقت في عام 2023.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'paradex') AND locale = 'ar';
UPDATE platform_translations SET tagline = 'แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet', description = 'แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet เปิดตัวในปี 2023' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'paradex') AND locale = 'th';
UPDATE platform_translations SET tagline = 'Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet.', description = 'Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, lanzada en 2023.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'paradex') AND locale = 'es';
UPDATE platform_translations SET tagline = 'Plateforme décentralisée de trading de contrats perpétuels de l''écosystème Starknet.', description = 'Plateforme décentralisée de trading de contrats perpétuels de l''écosystème Starknet, lancée en 2023.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'paradex') AND locale = 'fr';
UPDATE platform_translations SET tagline = '全球加密资产交易平台，2019 年成立，合约与现货交易。', description = '2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明，提供合约与现货交易服务。2025 年 1 月曾发生约 8,500 万美元安全事件。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'phemex') AND locale = 'zh-CN';
UPDATE platform_translations SET tagline = '全球加密資產交易平台，2019 年成立，合約與現貨交易。', description = '2019 年成立的全球加密資產交易平台，擁有 1,000 萬以上用戶與 100% 儲備證明，提供合約與現貨交易服務。2025 年 1 月曾發生約 8,500 萬美元安全事件。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'phemex') AND locale = 'zh-TW';
UPDATE platform_translations SET tagline = 'A global crypto exchange founded in 2019, offering futures and spot trading.', description = 'A global crypto exchange founded in 2019 with 10M+ users and 100% proof of reserves, offering futures and spot trading. It suffered a security incident in January 2025 with losses of about $85M.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'phemex') AND locale = 'en';
UPDATE platform_translations SET tagline = '2019년에 설립된 글로벌 암호화폐 거래 플랫폼, 선물 및 현물 거래.', description = '2019년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 사용자 1,000만 명 이상과 100% 준비금 증명을 보유하고 있으며, 선물 및 현물 거래를 제공합니다. 2025년 1월에는 약 8,500만 달러 규모의 보안 사고가 있었습니다.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'phemex') AND locale = 'ko';
UPDATE platform_translations SET tagline = '2019年に設立されたグローバルな暗号資産取引プラットフォーム。先物取引と現物取引を提供。', description = '2019年に設立されたグローバルな暗号資産取引プラットフォームで、ユーザー数は1,000万人以上、準備金証明は100%です。先物取引と現物取引を提供しています。2025年1月には約8,500万ドル規模のセキュリティインシデントが発生しました。' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'phemex') AND locale = 'ja';
UPDATE platform_translations SET tagline = 'منصة تداول عملات رقمية عالمية تأسست في عام 2019، تقدم تداول العقود والتداول الفوري.', description = 'منصة تداول عملات رقمية عالمية تأسست في عام 2019، تضم أكثر من 10 ملايين مستخدم وتقدم إثبات احتياطيات بنسبة 100%، وتقدم تداول العقود والتداول الفوري. وقد تعرضت لحادث أمني بقيمة نحو 85 مليون دولار في يناير 2025.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'phemex') AND locale = 'ar';
UPDATE platform_translations SET tagline = 'แพลตฟอร์มเทรดคริปโตระดับโลก ก่อตั้งในปี 2019 เทรดฟิวเจอร์สและสปอต', description = 'แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2019 มีผู้ใช้มากกว่า 10 ล้านคนและมีหลักฐานเงินสำรอง 100% ให้บริการเทรดฟิวเจอร์สและสปอต เคยเกิดเหตุการณ์ด้านความปลอดภัยมูลค่าประมาณ 85 ล้านดอลลาร์ในเดือนมกราคม 2025' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'phemex') AND locale = 'th';
UPDATE platform_translations SET tagline = 'Plataforma global de trading de criptomonedas fundada en 2019, con trading de futuros y al contado.', description = 'Plataforma global de trading de criptomonedas fundada en 2019, con más de 10 millones de usuarios y una prueba de reservas del 100 %, con trading de futuros y al contado. En enero de 2025 sufrió un incidente de seguridad de unos 85 millones de dólares.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'phemex') AND locale = 'es';
UPDATE platform_translations SET tagline = 'Plateforme mondiale de trading de crypto-actifs fondée en 2019, avec du trading de contrats à terme et au comptant.', description = 'Plateforme mondiale de trading de crypto-actifs fondée en 2019, comptant plus de 10 millions d''utilisateurs et une preuve de réserves de 100 %, avec du trading de contrats à terme et au comptant. Elle a subi un incident de sécurité d''environ 85 millions de dollars en janvier 2025.' WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'phemex') AND locale = 'fr';

-- §3 platform_faqs Q1：answer 与新介绍同文（id 后缀 -1；Q2/Q3 不动）
UPDATE platform_faqs SET answer = '2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长。' WHERE id = 'faq-bingx-zh-CN-1';
UPDATE platform_faqs SET answer = '2018 年成立的全球加密資產交易平台，以跟單交易與合約交易見長。' WHERE id = 'faq-bingx-zh-TW-1';
UPDATE platform_faqs SET answer = 'A global crypto exchange founded in 2018, known for copy trading and derivatives.' WHERE id = 'faq-bingx-en-1';
UPDATE platform_faqs SET answer = '2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 카피 트레이딩과 선물 거래로 잘 알려져 있습니다.' WHERE id = 'faq-bingx-ko-1';
UPDATE platform_faqs SET answer = '2018年に設立されたグローバルな暗号資産取引プラットフォームで、コピートレードと先物取引に強みがあります。' WHERE id = 'faq-bingx-ja-1';
UPDATE platform_faqs SET answer = 'منصة تداول عملات رقمية عالمية تأسست في عام 2018، معروفة بنسخ التداول وتداول العقود.' WHERE id = 'faq-bingx-ar-1';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 โดดเด่นด้านคัดลอกการเทรดและเทรดฟิวเจอร์ส' WHERE id = 'faq-bingx-th-1';
UPDATE platform_faqs SET answer = 'Plataforma global de trading de criptomonedas fundada en 2018, destacada en copy trading y trading de futuros.' WHERE id = 'faq-bingx-es-1';
UPDATE platform_faqs SET answer = 'Plateforme mondiale de trading de crypto-actifs fondée en 2018, réputée pour le copy trading et le trading de contrats à terme.' WHERE id = 'faq-bingx-fr-1';
UPDATE platform_faqs SET answer = '2017 年成立的全球加密资产交易平台，提供现货与衍生品交易服务。' WHERE id = 'faq-coinex-zh-CN-1';
UPDATE platform_faqs SET answer = '2017 年成立的全球加密資產交易平台，提供現貨與衍生品交易服務。' WHERE id = 'faq-coinex-zh-TW-1';
UPDATE platform_faqs SET answer = 'A global crypto exchange founded in 2017, offering spot and derivatives trading.' WHERE id = 'faq-coinex-en-1';
UPDATE platform_faqs SET answer = '2017년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 파생상품 거래를 제공합니다.' WHERE id = 'faq-coinex-ko-1';
UPDATE platform_faqs SET answer = '2017年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引とデリバティブ取引を提供しています。' WHERE id = 'faq-coinex-ja-1';
UPDATE platform_faqs SET answer = 'منصة تداول عملات رقمية عالمية تأسست في عام 2017، وتقدم التداول الفوري وتداول المشتقات.' WHERE id = 'faq-coinex-ar-1';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2017 ให้บริการเทรดสปอตและอนุพันธ์' WHERE id = 'faq-coinex-th-1';
UPDATE platform_faqs SET answer = 'Plataforma global de trading de criptomonedas fundada en 2017, con trading al contado y de derivados.' WHERE id = 'faq-coinex-es-1';
UPDATE platform_faqs SET answer = 'Plateforme mondiale de trading de crypto-actifs fondée en 2017, proposant du trading au comptant et sur produits dérivés.' WHERE id = 'faq-coinex-fr-1';
UPDATE platform_faqs SET answer = '去中心化永续合约交易平台，交易在链上结算；美国/加拿大等受限地区不可用。' WHERE id = 'faq-dydx-zh-CN-1';
UPDATE platform_faqs SET answer = '去中心化永續合約交易平台，交易在鏈上結算；美國/加拿大等受限地區不可用。' WHERE id = 'faq-dydx-zh-TW-1';
UPDATE platform_faqs SET answer = 'A decentralized perpetuals exchange with on-chain settlement. Unavailable in the US, Canada and other restricted jurisdictions.' WHERE id = 'faq-dydx-en-1';
UPDATE platform_faqs SET answer = '탈중앙화 무기한 선물 거래 플랫폼으로, 거래는 온체인으로 결제됩니다. 미국/캐나다 등 제한 지역에서는 이용할 수 없습니다.' WHERE id = 'faq-dydx-ko-1';
UPDATE platform_faqs SET answer = '分散型無期限先物取引プラットフォーム。取引はオンチェーンで決済されます。米国・カナダなどの制限地域では利用できません。' WHERE id = 'faq-dydx-ja-1';
UPDATE platform_faqs SET answer = 'منصة تداول عقود دائمة لامركزية تتم تسوية التداول فيها على السلسلة. ولا يمكن استخدامها في المناطق المقيدة مثل الولايات المتحدة وكندا.' WHERE id = 'faq-dydx-ar-1';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ ชำระการเทรดบนเชน ภูมิภาคที่ถูกจำกัด เช่น สหรัฐอเมริกา/แคนาดา ใช้งานไม่ได้' WHERE id = 'faq-dydx-th-1';
UPDATE platform_faqs SET answer = 'Plataforma descentralizada de trading de perpetuos con liquidación en cadena. Las regiones restringidas, como EE. UU. y Canadá, no pueden usarla.' WHERE id = 'faq-dydx-es-1';
UPDATE platform_faqs SET answer = 'Plateforme décentralisée de trading de contrats perpétuels avec règlement on-chain. Les régions restreintes, comme les États-Unis et le Canada, ne peuvent pas l''utiliser.' WHERE id = 'faq-dydx-fr-1';
UPDATE platform_faqs SET answer = '原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台，提供现货与合约交易服务。' WHERE id = 'faq-htx-zh-CN-1';
UPDATE platform_faqs SET answer = '原火幣（Huobi），2023 年 9 月更名為 HTX 的全球加密資產交易平台，提供現貨與合約交易服務。' WHERE id = 'faq-htx-zh-TW-1';
UPDATE platform_faqs SET answer = 'A global crypto exchange formerly known as Huobi, rebranded to HTX in September 2023, offering spot and futures trading.' WHERE id = 'faq-htx-en-1';
UPDATE platform_faqs SET answer = '후오비(Huobi)에서 2023년 9월 HTX로 이름을 바꾼 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공합니다.' WHERE id = 'faq-htx-ko-1';
UPDATE platform_faqs SET answer = '旧Huobiで、2023年9月にHTXへ名称変更したグローバルな暗号資産取引プラットフォーム。現物取引と先物取引を提供しています。' WHERE id = 'faq-htx-ja-1';
UPDATE platform_faqs SET answer = 'منصة تداول عملات رقمية عالمية كانت تُعرف باسم هووبي (Huobi)، وأعيدت تسميتها إلى HTX في سبتمبر 2023، وتقدم التداول الفوري وتداول العقود.' WHERE id = 'faq-htx-ar-1';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มเทรดคริปโตระดับโลก เดิมคือ Huobi (ฮั่วปี้) เปลี่ยนชื่อเป็น HTX ในเดือนกันยายน 2023 ให้บริการเทรดสปอตและฟิวเจอร์ส' WHERE id = 'faq-htx-th-1';
UPDATE platform_faqs SET answer = 'Plataforma global de trading de criptomonedas antes conocida como Huobi, rebautizada como HTX en septiembre de 2023, con trading al contado y de futuros.' WHERE id = 'faq-htx-es-1';
UPDATE platform_faqs SET answer = 'Plateforme mondiale de trading de crypto-actifs anciennement connue sous le nom de Huobi, rebaptisée HTX en septembre 2023, proposant du trading au comptant et sur contrats à terme.' WHERE id = 'faq-htx-fr-1';
UPDATE platform_faqs SET answer = 'Solana 生态去中心化交易聚合器，聚合多个去中心化交易所的流动性，帮助用户获得更优兑换价格。' WHERE id = 'faq-jupiter-zh-CN-1';
UPDATE platform_faqs SET answer = 'Solana 生態去中心化交易聚合器，聚合多個去中心化交易所的流動性，幫助用戶獲得更優兌換價格。' WHERE id = 'faq-jupiter-zh-TW-1';
UPDATE platform_faqs SET answer = 'A decentralized exchange aggregator on Solana that pools liquidity across DEXs for better swap prices.' WHERE id = 'faq-jupiter-en-1';
UPDATE platform_faqs SET answer = 'Solana 생태계의 탈중앙화 거래 애그리게이터로, 여러 탈중앙화 거래소의 유동성을 모아 더 나은 교환 가격을 제공합니다.' WHERE id = 'faq-jupiter-ko-1';
UPDATE platform_faqs SET answer = 'Solanaエコシステムの分散型取引所アグリゲーター。複数の分散型取引所の流動性を集約し、より良い交換価格を提供します。' WHERE id = 'faq-jupiter-ja-1';
UPDATE platform_faqs SET answer = 'مجمّع تداول لامركزي ضمن منظومة Solana يجمع سيولة عدة منصات تداول لامركزية للحصول على أسعار مبادلة أفضل.' WHERE id = 'faq-jupiter-ar-1';
UPDATE platform_faqs SET answer = 'ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana รวบรวมสภาพคล่องจากหลายแพลตฟอร์มเทรดแบบกระจายศูนย์เพื่อให้ได้ราคาสวอปที่ดีกว่า' WHERE id = 'faq-jupiter-th-1';
UPDATE platform_faqs SET answer = 'Agregador de exchanges descentralizados del ecosistema de Solana que reúne la liquidez de varios DEX para lograr mejores precios de intercambio.' WHERE id = 'faq-jupiter-es-1';
UPDATE platform_faqs SET answer = 'Agrégateur d''échanges décentralisés de l''écosystème Solana qui regroupe la liquidité de plusieurs DEX pour obtenir de meilleurs prix d''échange.' WHERE id = 'faq-jupiter-fr-1';
UPDATE platform_faqs SET answer = '基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线。' WHERE id = 'faq-lighter-zh-CN-1';
UPDATE platform_faqs SET answer = '基於自研二層網絡的零知識證明永續與現貨去中心化交易平台，2025 年 10 月主網上線。' WHERE id = 'faq-lighter-zh-TW-1';
UPDATE platform_faqs SET answer = 'A zero-knowledge perpetuals and spot DEX on its own Layer 2, live on mainnet since October 2025.' WHERE id = 'faq-lighter-en-1';
UPDATE platform_faqs SET answer = '자체 개발한 레이어 2 네트워크 기반의 영지식 증명 무기한·현물 탈중앙화 거래 플랫폼으로, 2025년 10월 메인넷이 출시되었습니다.' WHERE id = 'faq-lighter-ko-1';
UPDATE platform_faqs SET answer = '自社開発のレイヤー2ネットワーク上に構築されたゼロ知識証明の無期限・現物分散型取引プラットフォームで、メインネットは2025年10月にローンチしました。' WHERE id = 'faq-lighter-ja-1';
UPDATE platform_faqs SET answer = 'منصة تداول لامركزية للعقود الدائمة والتداول الفوري مبنية على شبكة طبقة ثانية خاصة بها باستخدام إثباتات المعرفة الصفرية؛ وأُطلقت شبكتها الرئيسية في أكتوبر 2025.' WHERE id = 'faq-lighter-ar-1';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุและสปอตแบบกระจายศูนย์ที่สร้างบนเครือข่ายเลเยอร์ 2 ที่พัฒนาขึ้นเองโดยใช้ Zero-Knowledge Proof เมนเน็ตเปิดตัวในเดือนตุลาคม 2025' WHERE id = 'faq-lighter-th-1';
UPDATE platform_faqs SET answer = 'Plataforma descentralizada de trading de perpetuos y al contado construida sobre su propia red de capa 2 con pruebas de conocimiento cero. Su red principal se lanzó en octubre de 2025.' WHERE id = 'faq-lighter-es-1';
UPDATE platform_faqs SET answer = 'Plateforme décentralisée de trading de contrats perpétuels et au comptant construite sur son propre réseau de couche 2 utilisant des preuves à divulgation nulle de connaissance. Son réseau principal a été lancé en octobre 2025.' WHERE id = 'faq-lighter-fr-1';
UPDATE platform_faqs SET answer = '成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面。' WHERE id = 'faq-mexc-zh-CN-1';
UPDATE platform_faqs SET answer = '成立於 2018 年的全球化加密資產交易平台，提供現貨、合約等交易服務，支援多語種介面。' WHERE id = 'faq-mexc-zh-TW-1';
UPDATE platform_faqs SET answer = 'A global crypto exchange founded in 2018, offering spot and derivatives trading with a multilingual interface.' WHERE id = 'faq-mexc-en-1';
UPDATE platform_faqs SET answer = '2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공하고 다국어 인터페이스를 지원합니다.' WHERE id = 'faq-mexc-ko-1';
UPDATE platform_faqs SET answer = '2018年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引や先物取引を提供し、多言語インターフェースに対応しています。' WHERE id = 'faq-mexc-ja-1';
UPDATE platform_faqs SET answer = 'منصة تداول عملات رقمية عالمية تأسست في عام 2018، تقدم التداول الفوري والعقود الآجلة بواجهة متعددة اللغات.' WHERE id = 'faq-mexc-ar-1';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 ให้บริการเทรดสปอตและฟิวเจอร์สพร้อมอินเทอร์เฟซหลายภาษา' WHERE id = 'faq-mexc-th-1';
UPDATE platform_faqs SET answer = 'Plataforma global de trading de criptomonedas fundada en 2018, con trading al contado y de futuros e interfaz multilingüe.' WHERE id = 'faq-mexc-es-1';
UPDATE platform_faqs SET answer = 'Plateforme mondiale de trading de crypto-actifs fondée en 2018, proposant du trading au comptant et sur contrats à terme avec une interface multilingue.' WHERE id = 'faq-mexc-fr-1';
UPDATE platform_faqs SET answer = 'Starknet 生态永续合约去中心化交易平台，2023 年上线。' WHERE id = 'faq-paradex-zh-CN-1';
UPDATE platform_faqs SET answer = 'Starknet 生態永續合約去中心化交易平台，2023 年上線。' WHERE id = 'faq-paradex-zh-TW-1';
UPDATE platform_faqs SET answer = 'A perpetuals DEX in the Starknet ecosystem, live since 2023.' WHERE id = 'faq-paradex-en-1';
UPDATE platform_faqs SET answer = 'Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼으로, 2023년에 출시되었습니다.' WHERE id = 'faq-paradex-ko-1';
UPDATE platform_faqs SET answer = 'Starknetエコシステムの無期限先物分散型取引プラットフォームで、2023年にローンチしました。' WHERE id = 'faq-paradex-ja-1';
UPDATE platform_faqs SET answer = 'منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، أُطلقت في عام 2023.' WHERE id = 'faq-paradex-ar-1';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet เปิดตัวในปี 2023' WHERE id = 'faq-paradex-th-1';
UPDATE platform_faqs SET answer = 'Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, lanzada en 2023.' WHERE id = 'faq-paradex-es-1';
UPDATE platform_faqs SET answer = 'Plateforme décentralisée de trading de contrats perpétuels de l''écosystème Starknet, lancée en 2023.' WHERE id = 'faq-paradex-fr-1';
UPDATE platform_faqs SET answer = '2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明，提供合约与现货交易服务。2025 年 1 月曾发生约 8,500 万美元安全事件。' WHERE id = 'faq-phemex-zh-CN-1';
UPDATE platform_faqs SET answer = '2019 年成立的全球加密資產交易平台，擁有 1,000 萬以上用戶與 100% 儲備證明，提供合約與現貨交易服務。2025 年 1 月曾發生約 8,500 萬美元安全事件。' WHERE id = 'faq-phemex-zh-TW-1';
UPDATE platform_faqs SET answer = 'A global crypto exchange founded in 2019 with 10M+ users and 100% proof of reserves, offering futures and spot trading. It suffered a security incident in January 2025 with losses of about $85M.' WHERE id = 'faq-phemex-en-1';
UPDATE platform_faqs SET answer = '2019년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 사용자 1,000만 명 이상과 100% 준비금 증명을 보유하고 있으며, 선물 및 현물 거래를 제공합니다. 2025년 1월에는 약 8,500만 달러 규모의 보안 사고가 있었습니다.' WHERE id = 'faq-phemex-ko-1';
UPDATE platform_faqs SET answer = '2019年に設立されたグローバルな暗号資産取引プラットフォームで、ユーザー数は1,000万人以上、準備金証明は100%です。先物取引と現物取引を提供しています。2025年1月には約8,500万ドル規模のセキュリティインシデントが発生しました。' WHERE id = 'faq-phemex-ja-1';
UPDATE platform_faqs SET answer = 'منصة تداول عملات رقمية عالمية تأسست في عام 2019، تضم أكثر من 10 ملايين مستخدم وتقدم إثبات احتياطيات بنسبة 100%، وتقدم تداول العقود والتداول الفوري. وقد تعرضت لحادث أمني بقيمة نحو 85 مليون دولار في يناير 2025.' WHERE id = 'faq-phemex-ar-1';
UPDATE platform_faqs SET answer = 'แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2019 มีผู้ใช้มากกว่า 10 ล้านคนและมีหลักฐานเงินสำรอง 100% ให้บริการเทรดฟิวเจอร์สและสปอต เคยเกิดเหตุการณ์ด้านความปลอดภัยมูลค่าประมาณ 85 ล้านดอลลาร์ในเดือนมกราคม 2025' WHERE id = 'faq-phemex-th-1';
UPDATE platform_faqs SET answer = 'Plataforma global de trading de criptomonedas fundada en 2019, con más de 10 millones de usuarios y una prueba de reservas del 100 %, con trading de futuros y al contado. En enero de 2025 sufrió un incidente de seguridad de unos 85 millones de dólares.' WHERE id = 'faq-phemex-es-1';
UPDATE platform_faqs SET answer = 'Plateforme mondiale de trading de crypto-actifs fondée en 2019, comptant plus de 10 millions d''utilisateurs et une preuve de réserves de 100 %, avec du trading de contrats à terme et au comptant. Elle a subi un incident de sécurité d''environ 85 millions de dollars en janvier 2025.' WHERE id = 'faq-phemex-fr-1';

-- ---------------------------------------------------------------- 核验（应用后执行，期望均为 0 行）：
-- SELECT COUNT(*) FROM platforms WHERE category IN ('cex','dex')
--   AND (tagline LIKE '%返佣%' OR tagline LIKE '%推荐%' OR description LIKE '%返佣%' OR description LIKE '%推荐%');
-- SELECT COUNT(*) FROM platform_translations t JOIN platforms p ON p.id = t.platform_id
--   WHERE p.category IN ('cex','dex')
--   AND (t.tagline LIKE '%返佣%' OR t.description LIKE '%返佣%');
-- SELECT COUNT(*) FROM platform_faqs f JOIN platforms p ON p.id = f.platform_id
--   WHERE p.category IN ('cex','dex') AND f.id LIKE '%-1'
--   AND f.answer LIKE '%返佣%';
