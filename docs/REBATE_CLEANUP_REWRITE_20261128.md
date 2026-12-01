# JB8.ai 交易所返佣文案清理 — 改写组逐行核销（2026-11-28）

用户决定（2026-11-28 01:54）：交易所介绍与 FAQ 里的返佣数字也去掉。
定位依据：`docs/REBATE_CLEANUP_HITS_20261128.md` A 清单 251 行。
改写产物：`database/migration-027-rebate-cleanup-20261128.sql`（线上 D1 UPDATE，
由集成组统一应用；本组不直接应用线上 D1、不部署、不提交 Git）。
种子同步：`lib/data/platforms.ts`、`database/seed.sql`、
`database/migration-022-content-enrichment.sql`、
`database/seed-expansion-candidates-20261127.sql`。
FAQ Q1 答案与新介绍同文。8 行 en tagline 原存中文原文，本次一并补译为英文。
不动：FAQ Q2 模板披露句、奖励卡、赌场类、Affiliate 推广链接与任何 URL。

## 汇总

| 平台 | 介绍行 | FAQ Q1 行 | 小计 |
|---|---|---|---|
| bingx | 20 | 9 | 29 |
| coinex | 20 | 9 | 29 |
| dydx | 20 | 9 | 29 |
| htx | 20 | 9 | 29 |
| jupiter | 20 | 9 | 29 |
| lighter | 20 | 9 | 29 |
| mexc | 10 | 9 | 19 |
| paradex | 20 | 9 | 29 |
| phemex | 20 | 9 | 29 |
| **合计** | **170** | **81** | **251** |

mexc 各语言 tagline 本已干净（新人礼包最高 10,000 USDT，用户向欢迎礼包），
仅 en 行原存中文原文，本次补译为英文（与 migration-022 §1 英文版同文），
该行无返佣内容，不计入 251 行 A 清单，单列于上表以便核对。

## bingx

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | platforms.tagline | 全球加密资产交易平台，以跟单交易见长，联盟返佣最高 50%。 | 全球加密资产交易平台，以跟单交易见长。 |
| zh-CN | platforms.description | 2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长；全球合作伙伴计划返佣最高 50%，每日结算。 | 2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长。 |
| zh-CN | translations.tagline | 全球加密资产交易平台，以跟单交易见长，联盟返佣最高 50%。 | 全球加密资产交易平台，以跟单交易见长。 |
| zh-CN | translations.description | 2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长；全球合作伙伴计划返佣最高 50%，每日结算。 | 2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长。 |
| zh-CN | FAQ Q1 | 2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长；全球合作伙伴计划返佣最高 50%，每日结算。 | 2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长。 |
| zh-TW | translations.tagline | 全球加密資產交易平台，以跟單交易見長，聯盟返佣最高 50%。 | 全球加密資產交易平台，以跟單交易見長。 |
| zh-TW | translations.description | 2018 年成立的全球加密資產交易平台，以跟單交易與合約交易見長；全球合作夥伴計劃返佣最高 50%，每日結算。 | 2018 年成立的全球加密資產交易平台，以跟單交易與合約交易見長。 |
| zh-TW | FAQ Q1 | 2018 年成立的全球加密資產交易平台，以跟單交易與合約交易見長；全球合作夥伴計劃返佣最高 50%，每日結算。 | 2018 年成立的全球加密資產交易平台，以跟單交易與合約交易見長。 |
| en | translations.tagline | 全球加密资产交易平台，以跟单交易见长，联盟返佣最高 50%。 | A global crypto exchange known for copy trading. |
| en | translations.description | A global crypto exchange founded in 2018, known for copy trading and derivatives; its global partner program pays up to 50% commission with daily settlement. | A global crypto exchange founded in 2018, known for copy trading and derivatives. |
| en | FAQ Q1 | A global crypto trading platform founded in 2018, known for copy trading and futures trading. Its global partner program pays up to 50% in commission, settled daily. | A global crypto exchange founded in 2018, known for copy trading and derivatives. |
| ko | translations.tagline | 카피 트레이딩으로 잘 알려진 글로벌 암호화폐 거래 플랫폼, 제휴 수수료 최대 50%. | 카피 트레이딩으로 잘 알려진 글로벌 암호화폐 거래 플랫폼. |
| ko | translations.description | 2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 카피 트레이딩과 선물 거래로 잘 알려져 있습니다. 글로벌 파트너 프로그램은 최대 50%의 수수료를 매일 정산해 지급합니다. | 2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 카피 트레이딩과 선물 거래로 잘 알려져 있습니다. |
| ko | FAQ Q1 | 2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 카피 트레이딩과 선물 거래로 잘 알려져 있습니다. 글로벌 파트너 프로그램은 최대 50%의 수수료를 매일 정산해 지급합니다. | 2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 카피 트레이딩과 선물 거래로 잘 알려져 있습니다. |
| ja | translations.tagline | コピートレードに強みを持つグローバルな暗号資産取引プラットフォーム。アフィリエイト報酬は最大50%。 | コピートレードに強みを持つグローバルな暗号資産取引プラットフォーム。 |
| ja | translations.description | 2018年に設立されたグローバルな暗号資産取引プラットフォームで、コピートレードと先物取引に強みがあります。グローバルパートナープログラムの報酬は最大50%で、毎日決済されます。 | 2018年に設立されたグローバルな暗号資産取引プラットフォームで、コピートレードと先物取引に強みがあります。 |
| ja | FAQ Q1 | 2018年に設立されたグローバルな暗号資産取引プラットフォームで、コピートレードと先物取引に強みがあります。グローバルパートナープログラムの報酬は最大50%で、毎日決済されます。 | 2018年に設立されたグローバルな暗号資産取引プラットフォームで、コピートレードと先物取引に強みがあります。 |
| ar | translations.tagline | منصة تداول عملات رقمية عالمية معروفة بنسخ التداول، وعمولة الشركاء التابعين تصل إلى 50%. | منصة تداول عملات رقمية عالمية معروفة بنسخ التداول. |
| ar | translations.description | منصة تداول عملات رقمية عالمية تأسست في عام 2018، معروفة بنسخ التداول وتداول العقود. يدفع برنامج الشركاء العالميين لها عمولة تصل إلى 50%، وتُسوَّى يوميًا. | منصة تداول عملات رقمية عالمية تأسست في عام 2018، معروفة بنسخ التداول وتداول العقود. |
| ar | FAQ Q1 | منصة تداول عملات رقمية عالمية تأسست في عام 2018، معروفة بنسخ التداول وتداول العقود. يدفع برنامج الشركاء العالميين لها عمولة تصل إلى 50%، وتُسوَّى يوميًا. | منصة تداول عملات رقمية عالمية تأسست في عام 2018، معروفة بنسخ التداول وتداول العقود. |
| th | translations.tagline | แพลตฟอร์มเทรดคริปโตระดับโลก โดดเด่นด้านคัดลอกการเทรด ค่าคอมมิชชันพันธมิตรสูงสุด 50% | แพลตฟอร์มเทรดคริปโตระดับโลก โดดเด่นด้านคัดลอกการเทรด |
| th | translations.description | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 โดดเด่นด้านคัดลอกการเทรดและเทรดฟิวเจอร์ส โปรแกรมพาร์ตเนอร์ทั่วโลกจ่ายค่าคอมมิชชันสูงสุด 50% เคลียร์ยอดทุกวัน | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 โดดเด่นด้านคัดลอกการเทรดและเทรดฟิวเจอร์ส |
| th | FAQ Q1 | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 โดดเด่นด้านคัดลอกการเทรดและเทรดฟิวเจอร์ส โปรแกรมพาร์ตเนอร์ทั่วโลกจ่ายค่าคอมมิชชันสูงสุด 50% เคลียร์ยอดทุกวัน | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 โดดเด่นด้านคัดลอกการเทรดและเทรดฟิวเจอร์ส |
| es | translations.tagline | Plataforma global de trading de criptomonedas destacada en copy trading, con una comisión de afiliados de hasta el 50 %. | Plataforma global de trading de criptomonedas destacada en copy trading. |
| es | translations.description | Plataforma global de trading de criptomonedas fundada en 2018, destacada en copy trading y trading de futuros. Su programa global de socios paga hasta un 50 % de comisión, con liquidación diaria. | Plataforma global de trading de criptomonedas fundada en 2018, destacada en copy trading y trading de futuros. |
| es | FAQ Q1 | Plataforma global de trading de criptomonedas fundada en 2018, destacada en copy trading y trading de futuros. Su programa global de socios paga hasta un 50 % de comisión, con liquidación diaria. | Plataforma global de trading de criptomonedas fundada en 2018, destacada en copy trading y trading de futuros. |
| fr | translations.tagline | Plateforme mondiale de trading de crypto-actifs réputée pour le copy trading, avec une commission d'affiliation pouvant atteindre 50 %. | Plateforme mondiale de trading de crypto-actifs réputée pour le copy trading. |
| fr | translations.description | Plateforme mondiale de trading de crypto-actifs fondée en 2018, réputée pour le copy trading et le trading de contrats à terme. Son programme mondial de partenaires verse jusqu'à 50 % de commission, avec un règlement quotidien. | Plateforme mondiale de trading de crypto-actifs fondée en 2018, réputée pour le copy trading et le trading de contrats à terme. |
| fr | FAQ Q1 | Plateforme mondiale de trading de crypto-actifs fondée en 2018, réputée pour le copy trading et le trading de contrats à terme. Son programme mondial de partenaires verse jusqu'à 50 % de commission, avec un règlement quotidien. | Plateforme mondiale de trading de crypto-actifs fondée en 2018, réputée pour le copy trading et le trading de contrats à terme. |

## coinex

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | platforms.tagline | 全球加密资产交易平台，大使计划返佣最高 50%，每日 USDT 结算。 | 全球加密资产交易平台，提供现货与衍生品交易服务。 |
| zh-CN | platforms.description | 2017 年成立的全球加密资产交易平台；大使计划分银/金/钻石三档，返佣 40%/45%/50%，每日 USDT 结算。 | 2017 年成立的全球加密资产交易平台，提供现货与衍生品交易服务。 |
| zh-CN | translations.tagline | 全球加密资产交易平台，大使计划返佣最高 50%，每日 USDT 结算。 | 全球加密资产交易平台，提供现货与衍生品交易服务。 |
| zh-CN | translations.description | 2017 年成立的全球加密资产交易平台；大使计划分银/金/钻石三档，返佣 40%/45%/50%，每日 USDT 结算。 | 2017 年成立的全球加密资产交易平台，提供现货与衍生品交易服务。 |
| zh-CN | FAQ Q1 | 2017 年成立的全球加密资产交易平台；大使计划分银/金/钻石三档，返佣 40%/45%/50%，每日 USDT 结算。 | 2017 年成立的全球加密资产交易平台，提供现货与衍生品交易服务。 |
| zh-TW | translations.tagline | 全球加密資產交易平台，大使計劃返佣最高 50%，每日 USDT 結算。 | 全球加密資產交易平台，提供現貨與衍生品交易服務。 |
| zh-TW | translations.description | 2017 年成立的全球加密資產交易平台；大使計劃分銀/金/鑽石三檔，返佣 40%/45%/50%，每日 USDT 結算。 | 2017 年成立的全球加密資產交易平台，提供現貨與衍生品交易服務。 |
| zh-TW | FAQ Q1 | 2017 年成立的全球加密資產交易平台；大使計劃分銀/金/鑽石三檔，返佣 40%/45%/50%，每日 USDT 結算。 | 2017 年成立的全球加密資產交易平台，提供現貨與衍生品交易服務。 |
| en | translations.tagline | 全球加密资产交易平台，大使计划返佣最高 50%，每日 USDT 结算。 | A global crypto exchange offering spot and derivatives trading. |
| en | translations.description | A global crypto exchange founded in 2017; its ambassador program has Silver/Gold/Diamond tiers paying 40%/45%/50% commission with daily USDT settlement. | A global crypto exchange founded in 2017, offering spot and derivatives trading. |
| en | FAQ Q1 | A global crypto trading platform founded in 2017. Its ambassador program has three tiers — Silver, Gold and Diamond — paying 40%, 45% and 50% in commission, settled daily in USDT. | A global crypto exchange founded in 2017, offering spot and derivatives trading. |
| ko | translations.tagline | 글로벌 암호화폐 거래 플랫폼, 앰배서더 프로그램 수수료 최대 50%, 매일 USDT로 정산. | 현물 및 파생상품 거래를 제공하는 글로벌 암호화폐 거래 플랫폼. |
| ko | translations.description | 2017년에 설립된 글로벌 암호화폐 거래 플랫폼입니다. 앰배서더 프로그램은 실버/골드/다이아몬드 3개 등급으로 나뉘며 40%/45%/50%의 수수료를 매일 USDT로 정산해 지급합니다. | 2017년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 파생상품 거래를 제공합니다. |
| ko | FAQ Q1 | 2017년에 설립된 글로벌 암호화폐 거래 플랫폼입니다. 앰배서더 프로그램은 실버/골드/다이아몬드 3개 등급으로 나뉘며 40%/45%/50%의 수수료를 매일 USDT로 정산해 지급합니다. | 2017년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 파생상품 거래를 제공합니다. |
| ja | translations.tagline | グローバルな暗号資産取引プラットフォーム。アンバサダープログラムの報酬は最大50%で、毎日USDTで決済されます。 | 現物取引とデリバティブ取引を提供するグローバルな暗号資産取引プラットフォーム。 |
| ja | translations.description | 2017年に設立されたグローバルな暗号資産取引プラットフォーム。アンバサダープログラムはシルバー/ゴールド/ダイヤモンドの3段階で、報酬は40%/45%/50%、毎日USDTで決済されます。 | 2017年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引とデリバティブ取引を提供しています。 |
| ja | FAQ Q1 | 2017年に設立されたグローバルな暗号資産取引プラットフォーム。アンバサダープログラムはシルバー/ゴールド/ダイヤモンドの3段階で、報酬は40%/45%/50%、毎日USDTで決済されます。 | 2017年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引とデリバティブ取引を提供しています。 |
| ar | translations.tagline | منصة تداول عملات رقمية عالمية، يدفع برنامج السفراء فيها عمولة تصل إلى 50%، وتُسوَّى يوميًا بعملة USDT. | منصة تداول عملات رقمية عالمية تقدم التداول الفوري وتداول المشتقات. |
| ar | translations.description | منصة تداول عملات رقمية عالمية تأسست في عام 2017. يتكون برنامج السفراء فيها من ثلاث فئات — الفضية والذهبية والماسية — ويدفع عمولة بنسبة 40% و45% و50%، وتُسوَّى يوميًا بعملة USDT. | منصة تداول عملات رقمية عالمية تأسست في عام 2017، وتقدم التداول الفوري وتداول المشتقات. |
| ar | FAQ Q1 | منصة تداول عملات رقمية عالمية تأسست في عام 2017. يتكون برنامج السفراء فيها من ثلاث فئات — الفضية والذهبية والماسية — ويدفع عمولة بنسبة 40% و45% و50%، وتُسوَّى يوميًا بعملة USDT. | منصة تداول عملات رقمية عالمية تأسست في عام 2017، وتقدم التداول الفوري وتداول المشتقات. |
| th | translations.tagline | แพลตฟอร์มเทรดคริปโตระดับโลก โปรแกรมแอมบาสเดอร์ค่าคอมมิชชันสูงสุด 50% เคลียร์ยอดรายวันด้วย USDT | แพลตฟอร์มเทรดคริปโตระดับโลก ให้บริการเทรดสปอตและอนุพันธ์ |
| th | translations.description | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2017 โปรแกรมแอมบาสเดอร์แบ่งเป็น 3 ระดับ เงิน/ทอง/เพชร จ่ายค่าคอมมิชชัน 40%/45%/50% เคลียร์ยอดรายวันด้วย USDT | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2017 ให้บริการเทรดสปอตและอนุพันธ์ |
| th | FAQ Q1 | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2017 โปรแกรมแอมบาสเดอร์แบ่งเป็น 3 ระดับ เงิน/ทอง/เพชร จ่ายค่าคอมมิชชัน 40%/45%/50% เคลียร์ยอดรายวันด้วย USDT | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2017 ให้บริการเทรดสปอตและอนุพันธ์ |
| es | translations.tagline | Plataforma global de trading de criptomonedas con un programa de embajadores que paga hasta un 50 % de comisión, con liquidación diaria en USDT. | Plataforma global de trading de criptomonedas con trading al contado y de derivados. |
| es | translations.description | Plataforma global de trading de criptomonedas fundada en 2017. Su programa de embajadores tiene tres niveles —Plata, Oro y Diamante— que pagan un 40 %, un 45 % y un 50 % de comisión, con liquidación diaria en USDT. | Plataforma global de trading de criptomonedas fundada en 2017, con trading al contado y de derivados. |
| es | FAQ Q1 | Plataforma global de trading de criptomonedas fundada en 2017. Su programa de embajadores tiene tres niveles —Plata, Oro y Diamante— que pagan un 40 %, un 45 % y un 50 % de comisión, con liquidación diaria en USDT. | Plataforma global de trading de criptomonedas fundada en 2017, con trading al contado y de derivados. |
| fr | translations.tagline | Plateforme mondiale de trading de crypto-actifs avec un programme d'ambassadeurs versant jusqu'à 50 % de commission, réglée quotidiennement en USDT. | Plateforme mondiale de trading de crypto-actifs avec du trading au comptant et sur produits dérivés. |
| fr | translations.description | Plateforme mondiale de trading de crypto-actifs fondée en 2017. Son programme d'ambassadeurs compte trois niveaux — Argent, Or et Diamant — versant 40 %, 45 % et 50 % de commission, réglée quotidiennement en USDT. | Plateforme mondiale de trading de crypto-actifs fondée en 2017, proposant du trading au comptant et sur produits dérivés. |
| fr | FAQ Q1 | Plateforme mondiale de trading de crypto-actifs fondée en 2017. Son programme d'ambassadeurs compte trois niveaux — Argent, Or et Diamant — versant 40 %, 45 % et 50 % de commission, réglée quotidiennement en USDT. | Plateforme mondiale de trading de crypto-actifs fondée en 2017, proposant du trading au comptant et sur produits dérivés. |

## dydx

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | platforms.tagline | 去中心化永续合约交易平台，链上 USDC 即时结算推荐分成。 | 去中心化永续合约交易平台，交易在链上结算。 |
| zh-CN | platforms.description | 去中心化永续合约交易平台；推荐计划按被推荐人 taker 费 30%–50% 分成，终身有效，链上 USDC 即时结算；美国/加拿大等受限地区不可用。 | 去中心化永续合约交易平台，交易在链上结算；美国/加拿大等受限地区不可用。 |
| zh-CN | translations.tagline | 去中心化永续合约交易平台，链上 USDC 即时结算推荐分成。 | 去中心化永续合约交易平台，交易在链上结算。 |
| zh-CN | translations.description | 去中心化永续合约交易平台；推荐计划按被推荐人 taker 费 30%–50% 分成，终身有效，链上 USDC 即时结算；美国/加拿大等受限地区不可用。 | 去中心化永续合约交易平台，交易在链上结算；美国/加拿大等受限地区不可用。 |
| zh-CN | FAQ Q1 | 去中心化永续合约交易平台；推荐计划按被推荐人 taker 费 30%–50% 分成，终身有效，链上 USDC 即时结算；美国/加拿大等受限地区不可用。 | 去中心化永续合约交易平台，交易在链上结算；美国/加拿大等受限地区不可用。 |
| zh-TW | translations.tagline | 去中心化永續合約交易平台，鏈上 USDC 即時結算推薦分成。 | 去中心化永續合約交易平台，交易在鏈上結算。 |
| zh-TW | translations.description | 去中心化永續合約交易平台；推薦計劃按被推薦人 taker 費 30%–50% 分成，終身有效，鏈上 USDC 即時結算；美國/加拿大等受限地區不可用。 | 去中心化永續合約交易平台，交易在鏈上結算；美國/加拿大等受限地區不可用。 |
| zh-TW | FAQ Q1 | 去中心化永續合約交易平台；推薦計劃按被推薦人 taker 費 30%–50% 分成，終身有效，鏈上 USDC 即時結算；美國/加拿大等受限地區不可用。 | 去中心化永續合約交易平台，交易在鏈上結算；美國/加拿大等受限地區不可用。 |
| en | translations.tagline | 去中心化永续合约交易平台，链上 USDC 即时结算推荐分成。 | A decentralized perpetuals exchange with on-chain settlement. |
| en | translations.description | A decentralized perpetuals exchange; its referral program pays 30%–50% of referred taker fees for life, settled instantly in on-chain USDC; unavailable in the US, Canada and other restricted jurisdictions. | A decentralized perpetuals exchange with on-chain settlement. Unavailable in the US, Canada and other restricted jurisdictions. |
| en | FAQ Q1 | A decentralized perpetuals trading platform. Its referral program shares 30%–50% of referees' taker fees, valid for life and settled instantly on-chain in USDC. Restricted regions such as the US and Canada cannot use it. | A decentralized perpetuals exchange with on-chain settlement. Unavailable in the US, Canada and other restricted jurisdictions. |
| ko | translations.tagline | 탈중앙화 무기한 선물 거래 플랫폼, 온체인 USDC로 추천 수익을 즉시 정산. | 온체인 결제로 거래하는 탈중앙화 무기한 선물 거래 플랫폼. |
| ko | translations.description | 탈중앙화 무기한 선물 거래 플랫폼입니다. 추천 프로그램은 피추천인의 taker 수수료 중 30%–50%를 평생 나누며, 온체인 USDC로 즉시 정산됩니다. 미국/캐나다 등 제한 지역에서는 이용할 수 없습니다. | 탈중앙화 무기한 선물 거래 플랫폼으로, 거래는 온체인으로 결제됩니다. 미국/캐나다 등 제한 지역에서는 이용할 수 없습니다. |
| ko | FAQ Q1 | 탈중앙화 무기한 선물 거래 플랫폼입니다. 추천 프로그램은 피추천인의 taker 수수료 중 30%–50%를 평생 나누며, 온체인 USDC로 즉시 정산됩니다. 미국/캐나다 등 제한 지역에서는 이용할 수 없습니다. | 탈중앙화 무기한 선물 거래 플랫폼으로, 거래는 온체인으로 결제됩니다. 미국/캐나다 등 제한 지역에서는 이용할 수 없습니다. |
| ja | translations.tagline | 分散型無期限先物取引プラットフォーム。紹介収益はオンチェーンでUSDCにより即時決済されます。 | オンチェーン決済の分散型無期限先物取引プラットフォーム。 |
| ja | translations.description | 分散型無期限先物取引プラットフォーム。紹介プログラムは、紹介されたユーザーのtaker手数料の30%〜50%を分け合い、終身有効で、オンチェーンのUSDCで即時決済されます。米国・カナダなどの制限地域では利用できません。 | 分散型無期限先物取引プラットフォーム。取引はオンチェーンで決済されます。米国・カナダなどの制限地域では利用できません。 |
| ja | FAQ Q1 | 分散型無期限先物取引プラットフォーム。紹介プログラムは、紹介されたユーザーのtaker手数料の30%〜50%を分け合い、終身有効で、オンチェーンのUSDCで即時決済されます。米国・カナダなどの制限地域では利用できません。 | 分散型無期限先物取引プラットフォーム。取引はオンチェーンで決済されます。米国・カナダなどの制限地域では利用できません。 |
| ar | translations.tagline | منصة تداول عقود دائمة لامركزية، تُسوَّى فيها عائدات الإحالة فورًا على السلسلة بعملة USDC. | منصة تداول عقود دائمة لامركزية تتم تسوية التداول فيها على السلسلة. |
| ar | translations.description | منصة تداول عقود دائمة لامركزية. يشارك برنامج الإحالة فيها بنسبة 30%–50% من رسوم taker للمحالين، ويبقى ساريًا مدى الحياة، ويُسوَّى فورًا على السلسلة بعملة USDC. ولا يمكن استخدامها في المناطق المقيدة مثل الولايات المتحدة وكندا. | منصة تداول عقود دائمة لامركزية تتم تسوية التداول فيها على السلسلة. ولا يمكن استخدامها في المناطق المقيدة مثل الولايات المتحدة وكندا. |
| ar | FAQ Q1 | منصة تداول عقود دائمة لامركزية. يشارك برنامج الإحالة فيها بنسبة 30%–50% من رسوم taker للمحالين، ويبقى ساريًا مدى الحياة، ويُسوَّى فورًا على السلسلة بعملة USDC. ولا يمكن استخدامها في المناطق المقيدة مثل الولايات المتحدة وكندا. | منصة تداول عقود دائمة لامركزية تتم تسوية التداول فيها على السلسلة. ولا يمكن استخدامها في المناطق المقيدة مثل الولايات المتحدة وكندا. |
| th | translations.tagline | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ แบ่งรายได้แนะนำและชำระทันทีบนเชนด้วย USDC | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ ชำระการเทรดบนเชน |
| th | translations.description | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ โปรแกรมแนะนำแบ่งค่าธรรมเนียม taker ของผู้ถูกแนะนำ 30%–50% มีผลตลอดชีพ ชำระทันทีบนเชนด้วย USDC ภูมิภาคที่ถูกจำกัด เช่น สหรัฐอเมริกา/แคนาดา ใช้งานไม่ได้ | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ ชำระการเทรดบนเชน ภูมิภาคที่ถูกจำกัด เช่น สหรัฐอเมริกา/แคนาดา ใช้งานไม่ได้ |
| th | FAQ Q1 | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ โปรแกรมแนะนำแบ่งค่าธรรมเนียม taker ของผู้ถูกแนะนำ 30%–50% มีผลตลอดชีพ ชำระทันทีบนเชนด้วย USDC ภูมิภาคที่ถูกจำกัด เช่น สหรัฐอเมริกา/แคนาดา ใช้งานไม่ได้ | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ ชำระการเทรดบนเชน ภูมิภาคที่ถูกจำกัด เช่น สหรัฐอเมริกา/แคนาดา ใช้งานไม่ได้ |
| es | translations.tagline | Plataforma descentralizada de trading de perpetuos, con ingresos por recomendación liquidados al instante en cadena en USDC. | Plataforma descentralizada de trading de perpetuos con liquidación en cadena. |
| es | translations.description | Plataforma descentralizada de trading de perpetuos. Su programa de recomendación reparte entre un 30 % y un 50 % de las comisiones taker de los recomendados, de por vida y con liquidación instantánea en cadena en USDC. Las regiones restringidas, como EE. UU. y Canadá, no pueden usarla. | Plataforma descentralizada de trading de perpetuos con liquidación en cadena. Las regiones restringidas, como EE. UU. y Canadá, no pueden usarla. |
| es | FAQ Q1 | Plataforma descentralizada de trading de perpetuos. Su programa de recomendación reparte entre un 30 % y un 50 % de las comisiones taker de los recomendados, de por vida y con liquidación instantánea en cadena en USDC. Las regiones restringidas, como EE. UU. y Canadá, no pueden usarla. | Plataforma descentralizada de trading de perpetuos con liquidación en cadena. Las regiones restringidas, como EE. UU. y Canadá, no pueden usarla. |
| fr | translations.tagline | Plateforme décentralisée de trading de contrats perpétuels, dont les revenus de parrainage sont réglés instantanément on-chain en USDC. | Plateforme décentralisée de trading de contrats perpétuels avec règlement on-chain. |
| fr | translations.description | Plateforme décentralisée de trading de contrats perpétuels. Son programme de parrainage partage de 30 % à 50 % des frais taker des filleuls, à vie, avec un règlement instantané on-chain en USDC. Les régions restreintes, comme les États-Unis et le Canada, ne peuvent pas l'utiliser. | Plateforme décentralisée de trading de contrats perpétuels avec règlement on-chain. Les régions restreintes, comme les États-Unis et le Canada, ne peuvent pas l'utiliser. |
| fr | FAQ Q1 | Plateforme décentralisée de trading de contrats perpétuels. Son programme de parrainage partage de 30 % à 50 % des frais taker des filleuls, à vie, avec un règlement instantané on-chain en USDC. Les régions restreintes, comme les États-Unis et le Canada, ne peuvent pas l'utiliser. | Plateforme décentralisée de trading de contrats perpétuels avec règlement on-chain. Les régions restreintes, comme les États-Unis et le Canada, ne peuvent pas l'utiliser. |

## htx

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | platforms.tagline | 老牌全球加密资产交易平台（原火币），现货与合约交易，联盟返佣最高 60%。 | 老牌全球加密资产交易平台（原火币），现货与合约交易。 |
| zh-CN | platforms.description | 原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台；联盟计划分 8 级，返佣最高 60%。 | 原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台，提供现货与合约交易服务。 |
| zh-CN | translations.tagline | 老牌全球加密资产交易平台（原火币），现货与合约交易，联盟返佣最高 60%。 | 老牌全球加密资产交易平台（原火币），现货与合约交易。 |
| zh-CN | translations.description | 原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台；联盟计划分 8 级，返佣最高 60%。 | 原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台，提供现货与合约交易服务。 |
| zh-CN | FAQ Q1 | 原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台；联盟计划分 8 级，返佣最高 60%。 | 原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台，提供现货与合约交易服务。 |
| zh-TW | translations.tagline | 老牌全球加密資產交易平台（原火幣），現貨與合約交易，聯盟返佣最高 60%。 | 老牌全球加密資產交易平台（原火幣），現貨與合約交易。 |
| zh-TW | translations.description | 原火幣（Huobi），2023 年 9 月更名為 HTX 的全球加密資產交易平台；聯盟計劃分 8 級，返佣最高 60%。 | 原火幣（Huobi），2023 年 9 月更名為 HTX 的全球加密資產交易平台，提供現貨與合約交易服務。 |
| zh-TW | FAQ Q1 | 原火幣（Huobi），2023 年 9 月更名為 HTX 的全球加密資產交易平台；聯盟計劃分 8 級，返佣最高 60%。 | 原火幣（Huobi），2023 年 9 月更名為 HTX 的全球加密資產交易平台，提供現貨與合約交易服務。 |
| en | translations.tagline | 老牌全球加密资产交易平台（原火币），现货与合约交易，联盟返佣最高 60%。 | A long-established global crypto exchange (formerly Huobi) offering spot and futures trading. |
| en | translations.description | A global crypto exchange formerly known as Huobi, rebranded to HTX in September 2023; its affiliate program has 8 tiers paying up to 60% commission. | A global crypto exchange formerly known as Huobi, rebranded to HTX in September 2023, offering spot and futures trading. |
| en | FAQ Q1 | A global crypto trading platform formerly known as Huobi, renamed HTX in September 2023. Its affiliate program has 8 tiers and pays up to 60% in commission. | A global crypto exchange formerly known as Huobi, rebranded to HTX in September 2023, offering spot and futures trading. |
| ko | translations.tagline | 오래된 글로벌 암호화폐 거래 플랫폼(구 후오비), 현물 및 선물 거래, 제휴 수수료 최대 60%. | 오래된 글로벌 암호화폐 거래 플랫폼(구 후오비), 현물 및 선물 거래. |
| ko | translations.description | 후오비(Huobi)에서 2023년 9월 HTX로 이름을 바꾼 글로벌 암호화폐 거래 플랫폼입니다. 제휴 프로그램은 8개 등급으로 나뉘며 최대 60%의 수수료를 지급합니다. | 후오비(Huobi)에서 2023년 9월 HTX로 이름을 바꾼 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공합니다. |
| ko | FAQ Q1 | 후오비(Huobi)에서 2023년 9월 HTX로 이름을 바꾼 글로벌 암호화폐 거래 플랫폼입니다. 제휴 프로그램은 8개 등급으로 나뉘며 최대 60%의 수수료를 지급합니다. | 후오비(Huobi)에서 2023년 9월 HTX로 이름을 바꾼 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공합니다. |
| ja | translations.tagline | 老舗のグローバル暗号資産取引プラットフォーム（旧Huobi）。現物取引と先物取引を提供し、アフィリエイト報酬は最大60%。 | 老舗のグローバル暗号資産取引プラットフォーム（旧Huobi）。現物取引と先物取引を提供。 |
| ja | translations.description | 旧Huobiで、2023年9月にHTXへ名称変更したグローバルな暗号資産取引プラットフォーム。アフィリエイトプログラムは8段階に分かれ、報酬は最大60%です。 | 旧Huobiで、2023年9月にHTXへ名称変更したグローバルな暗号資産取引プラットフォーム。現物取引と先物取引を提供しています。 |
| ja | FAQ Q1 | 旧Huobiで、2023年9月にHTXへ名称変更したグローバルな暗号資産取引プラットフォーム。アフィリエイトプログラムは8段階に分かれ、報酬は最大60%です。 | 旧Huobiで、2023年9月にHTXへ名称変更したグローバルな暗号資産取引プラットフォーム。現物取引と先物取引を提供しています。 |
| ar | translations.tagline | منصة تداول عملات رقمية عالمية عريقة (هووبي سابقًا)، تقدم التداول الفوري وتداول العقود، وعمولة الشركاء التابعين تصل إلى 60%. | منصة تداول عملات رقمية عالمية عريقة (هووبي سابقًا)، تقدم التداول الفوري وتداول العقود. |
| ar | translations.description | منصة تداول عملات رقمية عالمية كانت تُعرف باسم هووبي (Huobi)، وأعيدت تسميتها إلى HTX في سبتمبر 2023. يتكون برنامج الشركاء التابعين لها من 8 مستويات ويدفع عمولة تصل إلى 60%. | منصة تداول عملات رقمية عالمية كانت تُعرف باسم هووبي (Huobi)، وأعيدت تسميتها إلى HTX في سبتمبر 2023، وتقدم التداول الفوري وتداول العقود. |
| ar | FAQ Q1 | منصة تداول عملات رقمية عالمية كانت تُعرف باسم هووبي (Huobi)، وأعيدت تسميتها إلى HTX في سبتمبر 2023. يتكون برنامج الشركاء التابعين لها من 8 مستويات ويدفع عمولة تصل إلى 60%. | منصة تداول عملات رقمية عالمية كانت تُعرف باسم هووبي (Huobi)، وأعيدت تسميتها إلى HTX في سبتمبر 2023، وتقدم التداول الفوري وتداول العقود. |
| th | translations.tagline | แพลตฟอร์มเทรดคริปโตระดับโลกที่มีมายาวนาน (เดิมคือ Huobi) เทรดสปอตและฟิวเจอร์ส ค่าคอมมิชชันพันธมิตรสูงสุด 60% | แพลตฟอร์มเทรดคริปโตระดับโลกที่มีมายาวนาน (เดิมคือ Huobi) เทรดสปอตและฟิวเจอร์ส |
| th | translations.description | แพลตฟอร์มเทรดคริปโตระดับโลก เดิมคือ Huobi (ฮั่วปี้) เปลี่ยนชื่อเป็น HTX ในเดือนกันยายน 2023 โปรแกรมพันธมิตรแบ่งเป็น 8 ระดับ จ่ายค่าคอมมิชชันสูงสุด 60% | แพลตฟอร์มเทรดคริปโตระดับโลก เดิมคือ Huobi (ฮั่วปี้) เปลี่ยนชื่อเป็น HTX ในเดือนกันยายน 2023 ให้บริการเทรดสปอตและฟิวเจอร์ส |
| th | FAQ Q1 | แพลตฟอร์มเทรดคริปโตระดับโลก เดิมคือ Huobi (ฮั่วปี้) เปลี่ยนชื่อเป็น HTX ในเดือนกันยายน 2023 โปรแกรมพันธมิตรแบ่งเป็น 8 ระดับ จ่ายค่าคอมมิชชันสูงสุด 60% | แพลตฟอร์มเทรดคริปโตระดับโลก เดิมคือ Huobi (ฮั่วปี้) เปลี่ยนชื่อเป็น HTX ในเดือนกันยายน 2023 ให้บริการเทรดสปอตและฟิวเจอร์ส |
| es | translations.tagline | Plataforma global de trading de criptomonedas con larga trayectoria (antes Huobi), con trading al contado y de futuros y una comisión de afiliados de hasta el 60 %. | Plataforma global de trading de criptomonedas con larga trayectoria (antes Huobi), con trading al contado y de futuros. |
| es | translations.description | Plataforma global de trading de criptomonedas antes conocida como Huobi, rebautizada como HTX en septiembre de 2023. Su programa de afiliados tiene 8 niveles y paga hasta un 60 % de comisión. | Plataforma global de trading de criptomonedas antes conocida como Huobi, rebautizada como HTX en septiembre de 2023, con trading al contado y de futuros. |
| es | FAQ Q1 | Plataforma global de trading de criptomonedas antes conocida como Huobi, rebautizada como HTX en septiembre de 2023. Su programa de afiliados tiene 8 niveles y paga hasta un 60 % de comisión. | Plataforma global de trading de criptomonedas antes conocida como Huobi, rebautizada como HTX en septiembre de 2023, con trading al contado y de futuros. |
| fr | translations.tagline | Plateforme mondiale de trading de crypto-actifs de longue date (anciennement Huobi), avec du trading au comptant et sur contrats à terme et une commission d'affiliation pouvant atteindre 60 %. | Plateforme mondiale de trading de crypto-actifs de longue date (anciennement Huobi), avec du trading au comptant et sur contrats à terme. |
| fr | translations.description | Plateforme mondiale de trading de crypto-actifs anciennement connue sous le nom de Huobi, rebaptisée HTX en septembre 2023. Son programme d'affiliation compte 8 niveaux et verse jusqu'à 60 % de commission. | Plateforme mondiale de trading de crypto-actifs anciennement connue sous le nom de Huobi, rebaptisée HTX en septembre 2023, proposant du trading au comptant et sur contrats à terme. |
| fr | FAQ Q1 | Plateforme mondiale de trading de crypto-actifs anciennement connue sous le nom de Huobi, rebaptisée HTX en septembre 2023. Son programme d'affiliation compte 8 niveaux et verse jusqu'à 60 % de commission. | Plateforme mondiale de trading de crypto-actifs anciennement connue sous le nom de Huobi, rebaptisée HTX en septembre 2023, proposant du trading au comptant et sur contrats à terme. |

## jupiter

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | platforms.tagline | Solana 生态去中心化交易聚合器，链上推荐计划钱包自助开通。 | Solana 生态去中心化交易聚合器，聚合多家 DEX 流动性。 |
| zh-CN | platforms.description | Solana 生态去中心化交易聚合器；链上推荐计划由钱包自助开通，推荐人自设最高 1% 兑换费分成；另有 Jupiter 卡推荐奖励。 | Solana 生态去中心化交易聚合器，聚合多个去中心化交易所的流动性，帮助用户获得更优兑换价格。 |
| zh-CN | translations.tagline | Solana 生态去中心化交易聚合器，链上推荐计划钱包自助开通。 | Solana 生态去中心化交易聚合器，聚合多家 DEX 流动性。 |
| zh-CN | translations.description | Solana 生态去中心化交易聚合器；链上推荐计划由钱包自助开通，推荐人自设最高 1% 兑换费分成；另有 Jupiter 卡推荐奖励。 | Solana 生态去中心化交易聚合器，聚合多个去中心化交易所的流动性，帮助用户获得更优兑换价格。 |
| zh-CN | FAQ Q1 | Solana 生态去中心化交易聚合器；链上推荐计划由钱包自助开通，推荐人自设最高 1% 兑换费分成；另有 Jupiter 卡推荐奖励。 | Solana 生态去中心化交易聚合器，聚合多个去中心化交易所的流动性，帮助用户获得更优兑换价格。 |
| zh-TW | translations.tagline | Solana 生態去中心化交易聚合器，鏈上推薦計劃錢包自助開通。 | Solana 生態去中心化交易聚合器，聚合多家 DEX 流動性。 |
| zh-TW | translations.description | Solana 生態去中心化交易聚合器；鏈上推薦計劃由錢包自助開通，推薦人自設最高 1% 兌換費分成；另有 Jupiter 卡推薦獎勵。 | Solana 生態去中心化交易聚合器，聚合多個去中心化交易所的流動性，幫助用戶獲得更優兌換價格。 |
| zh-TW | FAQ Q1 | Solana 生態去中心化交易聚合器；鏈上推薦計劃由錢包自助開通，推薦人自設最高 1% 兌換費分成；另有 Jupiter 卡推薦獎勵。 | Solana 生態去中心化交易聚合器，聚合多個去中心化交易所的流動性，幫助用戶獲得更優兌換價格。 |
| en | translations.tagline | Solana 生态去中心化交易聚合器，链上推荐计划钱包自助开通。 | A decentralized exchange aggregator on Solana, pooling liquidity across DEXs. |
| en | translations.description | A decentralized exchange aggregator on Solana; its on-chain referral program is opened self-serve from a wallet, with the referrer setting up to 1% of swap fees; a Jupiter Card referral program also exists. | A decentralized exchange aggregator on Solana that pools liquidity across DEXs for better swap prices. |
| en | FAQ Q1 | A decentralized exchange aggregator in the Solana ecosystem. Its on-chain referral program is opened self-serve from a wallet, with referrers setting their own swap-fee share of up to 1%. There are also referral rewards for the Jupiter Card. | A decentralized exchange aggregator on Solana that pools liquidity across DEXs for better swap prices. |
| ko | translations.tagline | Solana 생태계의 탈중앙화 거래 애그리게이터, 온체인 추천 프로그램은 지갑에서 직접 개설. | Solana 생태계의 탈중앙화 거래 애그리게이터, 여러 DEX 유동성 통합. |
| ko | translations.description | Solana 생태계의 탈중앙화 거래 애그리게이터입니다. 온체인 추천 프로그램은 지갑에서 직접 개설할 수 있으며, 추천인이 최대 1%의 교환 수수료 배분을 직접 설정합니다. Jupiter 카드 추천 보상도 있습니다. | Solana 생태계의 탈중앙화 거래 애그리게이터로, 여러 탈중앙화 거래소의 유동성을 모아 더 나은 교환 가격을 제공합니다. |
| ko | FAQ Q1 | Solana 생태계의 탈중앙화 거래 애그리게이터입니다. 온체인 추천 프로그램은 지갑에서 직접 개설할 수 있으며, 추천인이 최대 1%의 교환 수수료 배분을 직접 설정합니다. Jupiter 카드 추천 보상도 있습니다. | Solana 생태계의 탈중앙화 거래 애그리게이터로, 여러 탈중앙화 거래소의 유동성을 모아 더 나은 교환 가격을 제공합니다. |
| ja | translations.tagline | Solanaエコシステムの分散型取引所アグリゲーター。オンチェーンの紹介プログラムはウォレットからセルフサービスで開設できます。 | Solanaエコシステムの分散型取引所アグリゲーター。複数のDEXの流動性を統合。 |
| ja | translations.description | Solanaエコシステムの分散型取引所アグリゲーター。オンチェーンの紹介プログラムはウォレットからセルフサービスで開設でき、紹介者が最大1%のスワップ手数料配分を自分で設定します。Jupiterカードの紹介特典もあります。 | Solanaエコシステムの分散型取引所アグリゲーター。複数の分散型取引所の流動性を集約し、より良い交換価格を提供します。 |
| ja | FAQ Q1 | Solanaエコシステムの分散型取引所アグリゲーター。オンチェーンの紹介プログラムはウォレットからセルフサービスで開設でき、紹介者が最大1%のスワップ手数料配分を自分で設定します。Jupiterカードの紹介特典もあります。 | Solanaエコシステムの分散型取引所アグリゲーター。複数の分散型取引所の流動性を集約し、より良い交換価格を提供します。 |
| ar | translations.tagline | مجمّع تداول لامركزي ضمن منظومة Solana، وبرنامج الإحالة على السلسلة يُفتح ذاتيًا من المحفظة. | مجمّع تداول لامركزي ضمن منظومة Solana، يجمع سيولة عدة منصات لامركزية. |
| ar | translations.description | مجمّع تداول لامركزي ضمن منظومة Solana. يُفتح برنامج الإحالة على السلسلة ذاتيًا من المحفظة، ويحدد المُحيل بنفسه حصة تصل إلى 1% من رسوم المبادلة. وهناك أيضًا مكافآت إحالة لبطاقة Jupiter. | مجمّع تداول لامركزي ضمن منظومة Solana يجمع سيولة عدة منصات تداول لامركزية للحصول على أسعار مبادلة أفضل. |
| ar | FAQ Q1 | مجمّع تداول لامركزي ضمن منظومة Solana. يُفتح برنامج الإحالة على السلسلة ذاتيًا من المحفظة، ويحدد المُحيل بنفسه حصة تصل إلى 1% من رسوم المبادلة. وهناك أيضًا مكافآت إحالة لبطاقة Jupiter. | مجمّع تداول لامركزي ضمن منظومة Solana يجمع سيولة عدة منصات تداول لامركزية للحصول على أسعار مبادلة أفضل. |
| th | translations.tagline | ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana โปรแกรมแนะนำบนเชนเปิดใช้เองได้จากกระเป๋าเงิน | ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana รวมสภาพคล่องจากหลาย DEX |
| th | translations.description | ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana โปรแกรมแนะนำบนเชนเปิดใช้เองได้จากกระเป๋าเงิน ผู้แนะนำกำหนดส่วนแบ่งค่าธรรมเนียมสวอปเองได้สูงสุด 1% และยังมีรางวัลแนะนำสำหรับบัตร Jupiter อีกด้วย | ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana รวบรวมสภาพคล่องจากหลายแพลตฟอร์มเทรดแบบกระจายศูนย์เพื่อให้ได้ราคาสวอปที่ดีกว่า |
| th | FAQ Q1 | ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana โปรแกรมแนะนำบนเชนเปิดใช้เองได้จากกระเป๋าเงิน ผู้แนะนำกำหนดส่วนแบ่งค่าธรรมเนียมสวอปเองได้สูงสุด 1% และยังมีรางวัลแนะนำสำหรับบัตร Jupiter อีกด้วย | ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana รวบรวมสภาพคล่องจากหลายแพลตฟอร์มเทรดแบบกระจายศูนย์เพื่อให้ได้ราคาสวอปที่ดีกว่า |
| es | translations.tagline | Agregador de exchanges descentralizados del ecosistema de Solana, con un programa de recomendación en cadena que se activa desde la billetera. | Agregador de exchanges descentralizados del ecosistema de Solana, que reúne la liquidez de varios DEX. |
| es | translations.description | Agregador de exchanges descentralizados del ecosistema de Solana. Su programa de recomendación en cadena se activa desde la billetera, y cada recomendante fija su propia participación de hasta el 1 % en la comisión de intercambio. También hay recompensas por recomendar la Jupiter Card. | Agregador de exchanges descentralizados del ecosistema de Solana que reúne la liquidez de varios DEX para lograr mejores precios de intercambio. |
| es | FAQ Q1 | Agregador de exchanges descentralizados del ecosistema de Solana. Su programa de recomendación en cadena se activa desde la billetera, y cada recomendante fija su propia participación de hasta el 1 % en la comisión de intercambio. También hay recompensas por recomendar la Jupiter Card. | Agregador de exchanges descentralizados del ecosistema de Solana que reúne la liquidez de varios DEX para lograr mejores precios de intercambio. |
| fr | translations.tagline | Agrégateur d'échanges décentralisés de l'écosystème Solana, avec un programme de parrainage on-chain activé en libre-service depuis le portefeuille. | Agrégateur d'échanges décentralisés de l'écosystème Solana, qui regroupe la liquidité de plusieurs DEX. |
| fr | translations.description | Agrégateur d'échanges décentralisés de l'écosystème Solana. Son programme de parrainage on-chain s'active en libre-service depuis un portefeuille, chaque parrain fixant lui-même sa part, jusqu'à 1 %, des frais d'échange. Il existe aussi des récompenses de parrainage pour la Jupiter Card. | Agrégateur d'échanges décentralisés de l'écosystème Solana qui regroupe la liquidité de plusieurs DEX pour obtenir de meilleurs prix d'échange. |
| fr | FAQ Q1 | Agrégateur d'échanges décentralisés de l'écosystème Solana. Son programme de parrainage on-chain s'active en libre-service depuis un portefeuille, chaque parrain fixant lui-même sa part, jusqu'à 1 %, des frais d'échange. Il existe aussi des récompenses de parrainage pour la Jupiter Card. | Agrégateur d'échanges décentralisés de l'écosystème Solana qui regroupe la liquidité de plusieurs DEX pour obtenir de meilleurs prix d'échange. |

## lighter

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | platforms.tagline | 零知识证明二层永续与现货去中心化交易平台，推荐分成最高 30%。 | 零知识证明二层永续与现货去中心化交易平台。 |
| zh-CN | platforms.description | 基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线；推荐计划 2026 年 7 月 28 日上线，分成最高 30%。 | 基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线。 |
| zh-CN | translations.tagline | 零知识证明二层永续与现货去中心化交易平台，推荐分成最高 30%。 | 零知识证明二层永续与现货去中心化交易平台。 |
| zh-CN | translations.description | 基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线；推荐计划 2026 年 7 月 28 日上线，分成最高 30%。 | 基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线。 |
| zh-CN | FAQ Q1 | 基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线；推荐计划 2026 年 7 月 28 日上线，分成最高 30%。 | 基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线。 |
| zh-TW | translations.tagline | 零知識證明二層永續與現貨去中心化交易平台，推薦分成最高 30%。 | 零知識證明二層永續與現貨去中心化交易平台。 |
| zh-TW | translations.description | 基於自研二層網絡的零知識證明永續與現貨去中心化交易平台，2025 年 10 月主網上線；推薦計劃 2026 年 7 月 28 日上線，分成最高 30%。 | 基於自研二層網絡的零知識證明永續與現貨去中心化交易平台，2025 年 10 月主網上線。 |
| zh-TW | FAQ Q1 | 基於自研二層網絡的零知識證明永續與現貨去中心化交易平台，2025 年 10 月主網上線；推薦計劃 2026 年 7 月 28 日上線，分成最高 30%。 | 基於自研二層網絡的零知識證明永續與現貨去中心化交易平台，2025 年 10 月主網上線。 |
| en | translations.tagline | 零知识证明二层永续与现货去中心化交易平台，推荐分成最高 30%。 | A zero-knowledge Layer 2 DEX for perpetuals and spot trading. |
| en | translations.description | A zero-knowledge perpetuals and spot DEX on its own Layer 2, live on mainnet since October 1, 2025; its referral program launched July 28, 2026, paying up to 30% of referred users' gross fees. | A zero-knowledge perpetuals and spot DEX on its own Layer 2, live on mainnet since October 2025. |
| en | FAQ Q1 | A decentralized perpetuals and spot trading platform built on its own Layer 2 network using zero-knowledge proofs; its mainnet launched in October 2025. Its referral program launched on 28 July 2026, with revenue share of up to 30%. | A zero-knowledge perpetuals and spot DEX on its own Layer 2, live on mainnet since October 2025. |
| ko | translations.tagline | 영지식 증명 레이어 2 무기한·현물 탈중앙화 거래 플랫폼, 추천 수익 배분 최대 30%. | 영지식 증명 레이어 2 무기한·현물 탈중앙화 거래 플랫폼. |
| ko | translations.description | 자체 개발한 레이어 2 네트워크 기반의 영지식 증명 무기한·현물 탈중앙화 거래 플랫폼으로, 2025년 10월 메인넷이 출시되었습니다. 추천 프로그램은 2026년 7월 28일에 출시되었으며 수익 배분은 최대 30%입니다. | 자체 개발한 레이어 2 네트워크 기반의 영지식 증명 무기한·현물 탈중앙화 거래 플랫폼으로, 2025년 10월 메인넷이 출시되었습니다. |
| ko | FAQ Q1 | 자체 개발한 레이어 2 네트워크 기반의 영지식 증명 무기한·현물 탈중앙화 거래 플랫폼으로, 2025년 10월 메인넷이 출시되었습니다. 추천 프로그램은 2026년 7월 28일에 출시되었으며 수익 배분은 최대 30%입니다. | 자체 개발한 레이어 2 네트워크 기반의 영지식 증명 무기한·현물 탈중앙화 거래 플랫폼으로, 2025년 10월 메인넷이 출시되었습니다. |
| ja | translations.tagline | ゼロ知識証明レイヤー2の無期限・現物分散型取引プラットフォーム。紹介収益の配分は最大30%。 | ゼロ知識証明レイヤー2の無期限・現物分散型取引プラットフォーム。 |
| ja | translations.description | 自社開発のレイヤー2ネットワーク上に構築されたゼロ知識証明の無期限・現物分散型取引プラットフォームで、メインネットは2025年10月にローンチしました。紹介プログラムは2026年7月28日に開始され、収益配分は最大30%です。 | 自社開発のレイヤー2ネットワーク上に構築されたゼロ知識証明の無期限・現物分散型取引プラットフォームで、メインネットは2025年10月にローンチしました。 |
| ja | FAQ Q1 | 自社開発のレイヤー2ネットワーク上に構築されたゼロ知識証明の無期限・現物分散型取引プラットフォームで、メインネットは2025年10月にローンチしました。紹介プログラムは2026年7月28日に開始され、収益配分は最大30%です。 | 自社開発のレイヤー2ネットワーク上に構築されたゼロ知識証明の無期限・現物分散型取引プラットフォームで、メインネットは2025年10月にローンチしました。 |
| ar | translations.tagline | منصة تداول لامركزية للعقود الدائمة والتداول الفوري على الطبقة الثانية بإثباتات المعرفة الصفرية، وحصة عائدات الإحالة تصل إلى 30%. | منصة تداول لامركزية للعقود الدائمة والتداول الفوري على الطبقة الثانية بإثباتات المعرفة الصفرية. |
| ar | translations.description | منصة تداول لامركزية للعقود الدائمة والتداول الفوري مبنية على شبكة طبقة ثانية خاصة بها باستخدام إثباتات المعرفة الصفرية؛ وأُطلقت شبكتها الرئيسية في أكتوبر 2025. وأُطلق برنامج الإحالة فيها في 28 يوليو 2026، وتصل حصة العائدات إلى 30%. | منصة تداول لامركزية للعقود الدائمة والتداول الفوري مبنية على شبكة طبقة ثانية خاصة بها باستخدام إثباتات المعرفة الصفرية؛ وأُطلقت شبكتها الرئيسية في أكتوبر 2025. |
| ar | FAQ Q1 | منصة تداول لامركزية للعقود الدائمة والتداول الفوري مبنية على شبكة طبقة ثانية خاصة بها باستخدام إثباتات المعرفة الصفرية؛ وأُطلقت شبكتها الرئيسية في أكتوبر 2025. وأُطلق برنامج الإحالة فيها في 28 يوليو 2026، وتصل حصة العائدات إلى 30%. | منصة تداول لامركزية للعقود الدائمة والتداول الفوري مبنية على شبكة طبقة ثانية خاصة بها باستخدام إثباتات المعرفة الصفرية؛ وأُطلقت شبكتها الرئيسية في أكتوبر 2025. |
| th | translations.tagline | แพลตฟอร์มเทรดแบบกระจายศูนย์สำหรับสัญญาไม่จำกัดอายุและสปอตบนเลเยอร์ 2 แบบ Zero-Knowledge แบ่งรายได้แนะนำสูงสุด 30% | แพลตฟอร์มเทรดแบบกระจายศูนย์สำหรับสัญญาไม่จำกัดอายุและสปอตบนเลเยอร์ 2 แบบ Zero-Knowledge |
| th | translations.description | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุและสปอตแบบกระจายศูนย์ที่สร้างบนเครือข่ายเลเยอร์ 2 ที่พัฒนาขึ้นเองโดยใช้ Zero-Knowledge Proof เมนเน็ตเปิดตัวในเดือนตุลาคม 2025 โปรแกรมแนะนำเปิดตัวเมื่อ 28 กรกฎาคม 2026 แบ่งรายได้สูงสุด 30% | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุและสปอตแบบกระจายศูนย์ที่สร้างบนเครือข่ายเลเยอร์ 2 ที่พัฒนาขึ้นเองโดยใช้ Zero-Knowledge Proof เมนเน็ตเปิดตัวในเดือนตุลาคม 2025 |
| th | FAQ Q1 | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุและสปอตแบบกระจายศูนย์ที่สร้างบนเครือข่ายเลเยอร์ 2 ที่พัฒนาขึ้นเองโดยใช้ Zero-Knowledge Proof เมนเน็ตเปิดตัวในเดือนตุลาคม 2025 โปรแกรมแนะนำเปิดตัวเมื่อ 28 กรกฎาคม 2026 แบ่งรายได้สูงสุด 30% | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุและสปอตแบบกระจายศูนย์ที่สร้างบนเครือข่ายเลเยอร์ 2 ที่พัฒนาขึ้นเองโดยใช้ Zero-Knowledge Proof เมนเน็ตเปิดตัวในเดือนตุลาคม 2025 |
| es | translations.tagline | Plataforma descentralizada de trading de perpetuos y al contado en capa 2 de conocimiento cero, con una participación en los ingresos por recomendación de hasta el 30 %. | Plataforma descentralizada de trading de perpetuos y al contado en capa 2 de conocimiento cero. |
| es | translations.description | Plataforma descentralizada de trading de perpetuos y al contado construida sobre su propia red de capa 2 con pruebas de conocimiento cero; su red principal se lanzó en octubre de 2025. Su programa de recomendación se lanzó el 28 de julio de 2026, con una participación en los ingresos de hasta el 30 %. | Plataforma descentralizada de trading de perpetuos y al contado construida sobre su propia red de capa 2 con pruebas de conocimiento cero. Su red principal se lanzó en octubre de 2025. |
| es | FAQ Q1 | Plataforma descentralizada de trading de perpetuos y al contado construida sobre su propia red de capa 2 con pruebas de conocimiento cero; su red principal se lanzó en octubre de 2025. Su programa de recomendación se lanzó el 28 de julio de 2026, con una participación en los ingresos de hasta el 30 %. | Plataforma descentralizada de trading de perpetuos y al contado construida sobre su propia red de capa 2 con pruebas de conocimiento cero. Su red principal se lanzó en octubre de 2025. |
| fr | translations.tagline | Plateforme décentralisée de trading de contrats perpétuels et au comptant en couche 2 à connaissance nulle, avec une part des revenus de parrainage pouvant atteindre 30 %. | Plateforme décentralisée de trading de contrats perpétuels et au comptant en couche 2 à connaissance nulle. |
| fr | translations.description | Plateforme décentralisée de trading de contrats perpétuels et au comptant construite sur son propre réseau de couche 2 utilisant des preuves à divulgation nulle de connaissance ; son réseau principal a été lancé en octobre 2025. Son programme de parrainage a été lancé le 28 juillet 2026, avec une part des revenus pouvant atteindre 30 %. | Plateforme décentralisée de trading de contrats perpétuels et au comptant construite sur son propre réseau de couche 2 utilisant des preuves à divulgation nulle de connaissance. Son réseau principal a été lancé en octobre 2025. |
| fr | FAQ Q1 | Plateforme décentralisée de trading de contrats perpétuels et au comptant construite sur son propre réseau de couche 2 utilisant des preuves à divulgation nulle de connaissance ; son réseau principal a été lancé en octobre 2025. Son programme de parrainage a été lancé le 28 juillet 2026, avec une part des revenus pouvant atteindre 30 %. | Plateforme décentralisée de trading de contrats perpétuels et au comptant construite sur son propre réseau de couche 2 utilisant des preuves à divulgation nulle de connaissance. Son réseau principal a été lancé en octobre 2025. |

## mexc

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | platforms.tagline | 全球化加密资产交易平台，现货与衍生品品类齐全，新人礼包最高 10,000 USDT。 | （本已干净，未改动） |
| zh-CN | platforms.description | 成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面；联盟计划返佣最高 70%，另有 10% 次级联盟奖励。 | 成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面。 |
| zh-CN | translations.tagline | 全球化加密资产交易平台，现货与衍生品品类齐全，新人礼包最高 10,000 USDT。 | （本已干净，未改动） |
| zh-CN | translations.description | 成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面；联盟计划返佣最高 70%，另有 10% 次级联盟奖励。 | 成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面。 |
| zh-CN | FAQ Q1 | 成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面；联盟计划返佣最高 70%，另有 10% 次级联盟奖励。 | 成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面。 |
| zh-TW | translations.tagline | 全球化加密資產交易平台，現貨與衍生品品類齊全，新人禮包最高 10,000 USDT。 | （本已干净，未改动） |
| zh-TW | translations.description | 成立於 2018 年的全球化加密資產交易平台，提供現貨、合約等交易服務，支援多語種介面；聯盟計劃返佣最高 70%，另有 10% 次級聯盟獎勵。 | 成立於 2018 年的全球化加密資產交易平台，提供現貨、合約等交易服務，支援多語種介面。 |
| zh-TW | FAQ Q1 | 成立於 2018 年的全球化加密資產交易平台，提供現貨、合約等交易服務，支援多語種介面；聯盟計劃返佣最高 70%，另有 10% 次級聯盟獎勵。 | 成立於 2018 年的全球化加密資產交易平台，提供現貨、合約等交易服務，支援多語種介面。 |
| en | translations.tagline | 全球化加密资产交易平台，现货与衍生品品类齐全，新人礼包最高 10,000 USDT。 | Global crypto trading platform with a full range of spot and derivatives products, and a new-user gift of up to 10,000 USDT. |
| en | translations.description | A global crypto exchange founded in 2018, offering spot and derivatives trading with a multilingual interface; its affiliate program pays up to 70% commission plus a 10% sub-affiliate reward. | A global crypto exchange founded in 2018, offering spot and derivatives trading with a multilingual interface. |
| en | FAQ Q1 | A global crypto trading platform founded in 2018, offering spot and futures trading with a multilingual interface. Its affiliate program pays up to 70% in commission, plus a 10% sub-affiliate reward. | A global crypto exchange founded in 2018, offering spot and derivatives trading with a multilingual interface. |
| ko | translations.tagline | 현물과 파생상품을 폭넓게 갖춘 글로벌 암호화폐 거래 플랫폼, 신규 가입자 혜택 최대 10,000 USDT. | （本已干净，未改动） |
| ko | translations.description | 2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공하고 다국어 인터페이스를 지원합니다. 제휴 프로그램은 최대 70%의 수수료를 지급하며, 하위 제휴 보너스 10%가 추가로 제공됩니다. | 2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공하고 다국어 인터페이스를 지원합니다. |
| ko | FAQ Q1 | 2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공하고 다국어 인터페이스를 지원합니다. 제휴 프로그램은 최대 70%의 수수료를 지급하며, 하위 제휴 보너스 10%가 추가로 제공됩니다. | 2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공하고 다국어 인터페이스를 지원합니다. |
| ja | translations.tagline | 現物・デリバティブを幅広く取りそろえたグローバルな暗号資産取引プラットフォーム。新規ユーザー特典は最大10,000 USDT。 | （本已干净，未改动） |
| ja | translations.description | 2018年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引や先物取引を提供し、多言語インターフェースに対応しています。アフィリエイトプログラムは最大70%の報酬で、さらに10%のサブアフィリエイト報酬があります。 | 2018年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引や先物取引を提供し、多言語インターフェースに対応しています。 |
| ja | FAQ Q1 | 2018年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引や先物取引を提供し、多言語インターフェースに対応しています。アフィリエイトプログラムは最大70%の報酬で、さらに10%のサブアフィリエイト報酬があります。 | 2018年に設立されたグローバルな暗号資産取引プラットフォームで、現物取引や先物取引を提供し、多言語インターフェースに対応しています。 |
| ar | translations.tagline | منصة تداول عملات رقمية عالمية بتشكيلة واسعة من المنتجات الفورية والمشتقات، وهدية للمستخدمين الجدد تصل إلى 10,000 USDT. | （本已干净，未改动） |
| ar | translations.description | منصة تداول عملات رقمية عالمية تأسست في عام 2018، تقدم التداول الفوري والعقود الآجلة بواجهة متعددة اللغات. يدفع برنامج الشركاء التابعين لها عمولة تصل إلى 70%، إضافة إلى مكافأة شركاء فرعيين بنسبة 10%. | منصة تداول عملات رقمية عالمية تأسست في عام 2018، تقدم التداول الفوري والعقود الآجلة بواجهة متعددة اللغات. |
| ar | FAQ Q1 | منصة تداول عملات رقمية عالمية تأسست في عام 2018، تقدم التداول الفوري والعقود الآجلة بواجهة متعددة اللغات. يدفع برنامج الشركاء التابعين لها عمولة تصل إلى 70%، إضافة إلى مكافأة شركاء فرعيين بنسبة 10%. | منصة تداول عملات رقمية عالمية تأسست في عام 2018، تقدم التداول الفوري والعقود الآجلة بواجهة متعددة اللغات. |
| th | translations.tagline | แพลตฟอร์มเทรดคริปโตระดับโลก มีสินค้าสปอตและอนุพันธ์ครบครัน ของขวัญผู้ใช้ใหม่สูงสุด 10,000 USDT | （本已干净，未改动） |
| th | translations.description | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 ให้บริการเทรดสปอตและฟิวเจอร์สพร้อมอินเทอร์เฟซหลายภาษา โปรแกรมพันธมิตรจ่ายค่าคอมมิชชันสูงสุด 70% พร้อมโบนัสพันธมิตรย่อยอีก 10% | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 ให้บริการเทรดสปอตและฟิวเจอร์สพร้อมอินเทอร์เฟซหลายภาษา |
| th | FAQ Q1 | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 ให้บริการเทรดสปอตและฟิวเจอร์สพร้อมอินเทอร์เฟซหลายภาษา โปรแกรมพันธมิตรจ่ายค่าคอมมิชชันสูงสุด 70% พร้อมโบนัสพันธมิตรย่อยอีก 10% | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 ให้บริการเทรดสปอตและฟิวเจอร์สพร้อมอินเทอร์เฟซหลายภาษา |
| es | translations.tagline | Plataforma global de trading de criptomonedas con una amplia gama de productos al contado y derivados, y un regalo de bienvenida de hasta 10 000 USDT. | （本已干净，未改动） |
| es | translations.description | Plataforma global de trading de criptomonedas fundada en 2018, con trading al contado y de futuros e interfaz multilingüe. Su programa de afiliados paga hasta un 70 % de comisión, más un 10 % adicional por subafiliados. | Plataforma global de trading de criptomonedas fundada en 2018, con trading al contado y de futuros e interfaz multilingüe. |
| es | FAQ Q1 | Plataforma global de trading de criptomonedas fundada en 2018, con trading al contado y de futuros e interfaz multilingüe. Su programa de afiliados paga hasta un 70 % de comisión, más un 10 % adicional por subafiliados. | Plataforma global de trading de criptomonedas fundada en 2018, con trading al contado y de futuros e interfaz multilingüe. |
| fr | translations.tagline | Plateforme mondiale de trading de crypto-actifs avec une gamme complète de produits au comptant et dérivés, et un cadeau de bienvenue pouvant atteindre 10 000 USDT. | （本已干净，未改动） |
| fr | translations.description | Plateforme mondiale de trading de crypto-actifs fondée en 2018, proposant du trading au comptant et sur contrats à terme avec une interface multilingue. Son programme d'affiliation verse jusqu'à 70 % de commission, plus une récompense de sous-affiliation de 10 %. | Plateforme mondiale de trading de crypto-actifs fondée en 2018, proposant du trading au comptant et sur contrats à terme avec une interface multilingue. |
| fr | FAQ Q1 | Plateforme mondiale de trading de crypto-actifs fondée en 2018, proposant du trading au comptant et sur contrats à terme avec une interface multilingue. Son programme d'affiliation verse jusqu'à 70 % de commission, plus une récompense de sous-affiliation de 10 %. | Plateforme mondiale de trading de crypto-actifs fondée en 2018, proposant du trading au comptant et sur contrats à terme avec une interface multilingue. |

## paradex

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | platforms.tagline | Starknet 生态永续合约去中心化交易平台，第二季联盟计划最高 25%。 | Starknet 生态永续合约去中心化交易平台。 |
| zh-CN | platforms.description | Starknet 生态永续合约去中心化交易平台，2023 年上线；第二季联盟计划最高 25% taker 费分成 + 最高 25% XP 加成。 | Starknet 生态永续合约去中心化交易平台，2023 年上线。 |
| zh-CN | translations.tagline | Starknet 生态永续合约去中心化交易平台，第二季联盟计划最高 25%。 | Starknet 生态永续合约去中心化交易平台。 |
| zh-CN | translations.description | Starknet 生态永续合约去中心化交易平台，2023 年上线；第二季联盟计划最高 25% taker 费分成 + 最高 25% XP 加成。 | Starknet 生态永续合约去中心化交易平台，2023 年上线。 |
| zh-CN | FAQ Q1 | Starknet 生态永续合约去中心化交易平台，2023 年上线；第二季联盟计划最高 25% taker 费分成 + 最高 25% XP 加成。 | Starknet 生态永续合约去中心化交易平台，2023 年上线。 |
| zh-TW | translations.tagline | Starknet 生態永續合約去中心化交易平台，第二季聯盟計劃最高 25%。 | Starknet 生態永續合約去中心化交易平台。 |
| zh-TW | translations.description | Starknet 生態永續合約去中心化交易平台，2023 年上線；第二季聯盟計劃最高 25% taker 費分成 + 最高 25% XP 加成。 | Starknet 生態永續合約去中心化交易平台，2023 年上線。 |
| zh-TW | FAQ Q1 | Starknet 生態永續合約去中心化交易平台，2023 年上線；第二季聯盟計劃最高 25% taker 費分成 + 最高 25% XP 加成。 | Starknet 生態永續合約去中心化交易平台，2023 年上線。 |
| en | translations.tagline | Starknet 生态永续合约去中心化交易平台，第二季联盟计划最高 25%。 | A perpetuals DEX in the Starknet ecosystem. |
| en | translations.description | A perpetuals DEX in the Starknet ecosystem, live since 2023; its Season 2 affiliate program pays up to 25% of referred taker fees plus up to a 25% XP bonus. | A perpetuals DEX in the Starknet ecosystem, live since 2023. |
| en | FAQ Q1 | A decentralized perpetuals trading platform in the Starknet ecosystem, launched in 2023. Its Season 2 affiliate program offers up to 25% of taker fees plus up to a 25% XP boost. | A perpetuals DEX in the Starknet ecosystem, live since 2023. |
| ko | translations.tagline | Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼, 시즌 2 제휴 프로그램 최대 25%. | Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼. |
| ko | translations.description | Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼으로, 2023년에 출시되었습니다. 시즌 2 제휴 프로그램은 taker 수수료 최대 25%와 XP 부스트 최대 25%를 제공합니다. | Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼으로, 2023년에 출시되었습니다. |
| ko | FAQ Q1 | Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼으로, 2023년에 출시되었습니다. 시즌 2 제휴 프로그램은 taker 수수료 최대 25%와 XP 부스트 최대 25%를 제공합니다. | Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼으로, 2023년에 출시되었습니다. |
| ja | translations.tagline | Starknetエコシステムの無期限先物分散型取引プラットフォーム。シーズン2アフィリエイトプログラムは最大25%。 | Starknetエコシステムの無期限先物分散型取引プラットフォーム。 |
| ja | translations.description | Starknetエコシステムの無期限先物分散型取引プラットフォームで、2023年にローンチしました。シーズン2アフィリエイトプログラムは、taker手数料の最大25%と、XPブースト最大25%を提供します。 | Starknetエコシステムの無期限先物分散型取引プラットフォームで、2023年にローンチしました。 |
| ja | FAQ Q1 | Starknetエコシステムの無期限先物分散型取引プラットフォームで、2023年にローンチしました。シーズン2アフィリエイトプログラムは、taker手数料の最大25%と、XPブースト最大25%を提供します。 | Starknetエコシステムの無期限先物分散型取引プラットフォームで、2023年にローンチしました。 |
| ar | translations.tagline | منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، وبرنامج الشركاء التابعين للموسم الثاني يصل إلى 25%. | منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet. |
| ar | translations.description | منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، أُطلقت في عام 2023. يقدم برنامج الشركاء التابعين للموسم الثاني فيها ما يصل إلى 25% من رسوم taker، إضافة إلى تعزيز XP بنسبة تصل إلى 25%. | منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، أُطلقت في عام 2023. |
| ar | FAQ Q1 | منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، أُطلقت في عام 2023. يقدم برنامج الشركاء التابعين للموسم الثاني فيها ما يصل إلى 25% من رسوم taker، إضافة إلى تعزيز XP بنسبة تصل إلى 25%. | منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، أُطلقت في عام 2023. |
| th | translations.tagline | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet โปรแกรมพันธมิตรซีซัน 2 สูงสุด 25% | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet |
| th | translations.description | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet เปิดตัวในปี 2023 โปรแกรมพันธมิตรซีซัน 2 ให้ส่วนแบ่งค่าธรรมเนียม taker สูงสุด 25% และโบนัส XP เพิ่มสูงสุด 25% | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet เปิดตัวในปี 2023 |
| th | FAQ Q1 | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet เปิดตัวในปี 2023 โปรแกรมพันธมิตรซีซัน 2 ให้ส่วนแบ่งค่าธรรมเนียม taker สูงสุด 25% และโบนัส XP เพิ่มสูงสุด 25% | แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet เปิดตัวในปี 2023 |
| es | translations.tagline | Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, con un programa de afiliados de la Temporada 2 de hasta el 25 %. | Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet. |
| es | translations.description | Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, lanzada en 2023. Su programa de afiliados de la Temporada 2 ofrece hasta un 25 % de las comisiones taker más un impulso de XP de hasta el 25 %. | Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, lanzada en 2023. |
| es | FAQ Q1 | Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, lanzada en 2023. Su programa de afiliados de la Temporada 2 ofrece hasta un 25 % de las comisiones taker más un impulso de XP de hasta el 25 %. | Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, lanzada en 2023. |
| fr | translations.tagline | Plateforme décentralisée de trading de contrats perpétuels de l'écosystème Starknet, avec un programme d'affiliation de la Saison 2 pouvant atteindre 25 %. | Plateforme décentralisée de trading de contrats perpétuels de l'écosystème Starknet. |
| fr | translations.description | Plateforme décentralisée de trading de contrats perpétuels de l'écosystème Starknet, lancée en 2023. Son programme d'affiliation de la Saison 2 offre jusqu'à 25 % des frais taker, plus un bonus d'XP pouvant atteindre 25 %. | Plateforme décentralisée de trading de contrats perpétuels de l'écosystème Starknet, lancée en 2023. |
| fr | FAQ Q1 | Plateforme décentralisée de trading de contrats perpétuels de l'écosystème Starknet, lancée en 2023. Son programme d'affiliation de la Saison 2 offre jusqu'à 25 % des frais taker, plus un bonus d'XP pouvant atteindre 25 %. | Plateforme décentralisée de trading de contrats perpétuels de l'écosystème Starknet, lancée en 2023. |

## phemex

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | platforms.tagline | 全球加密资产交易平台，2019 年成立，合约与现货交易，合作者返佣最高 60%。 | 全球加密资产交易平台，2019 年成立，合约与现货交易。 |
| zh-CN | platforms.description | 2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明；合作者计划返佣 30%–60%（按 vePT 持有量分档），另有 10% 次级联盟奖励。2025 年 1 月曾发生约 8,500 万美元安全事件。 | 2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明，提供合约与现货交易服务。2025 年 1 月曾发生约 8,500 万美元安全事件。 |
| zh-CN | translations.tagline | 全球加密资产交易平台，2019 年成立，合约与现货交易，合作者返佣最高 60%。 | 全球加密资产交易平台，2019 年成立，合约与现货交易。 |
| zh-CN | translations.description | 2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明；合作者计划返佣 30%–60%（按 vePT 持有量分档），另有 10% 次级联盟奖励。2025 年 1 月曾发生约 8,500 万美元安全事件。 | 2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明，提供合约与现货交易服务。2025 年 1 月曾发生约 8,500 万美元安全事件。 |
| zh-CN | FAQ Q1 | 2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明；合作者计划返佣 30%–60%（按 vePT 持有量分档），另有 10% 次级联盟奖励。2025 年 1 月曾发生约 8,500 万美元安全事件。 | 2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明，提供合约与现货交易服务。2025 年 1 月曾发生约 8,500 万美元安全事件。 |
| zh-TW | translations.tagline | 全球加密資產交易平台，2019 年成立，合約與現貨交易，合作者返佣最高 60%。 | 全球加密資產交易平台，2019 年成立，合約與現貨交易。 |
| zh-TW | translations.description | 2019 年成立的全球加密資產交易平台，擁有 1,000 萬以上用戶與 100% 儲備證明；合作者計劃返佣 30%–60%（按 vePT 持有量分檔），另有 10% 次級聯盟獎勵。2025 年 1 月曾發生約 8,500 萬美元安全事件。 | 2019 年成立的全球加密資產交易平台，擁有 1,000 萬以上用戶與 100% 儲備證明，提供合約與現貨交易服務。2025 年 1 月曾發生約 8,500 萬美元安全事件。 |
| zh-TW | FAQ Q1 | 2019 年成立的全球加密資產交易平台，擁有 1,000 萬以上用戶與 100% 儲備證明；合作者計劃返佣 30%–60%（按 vePT 持有量分檔），另有 10% 次級聯盟獎勵。2025 年 1 月曾發生約 8,500 萬美元安全事件。 | 2019 年成立的全球加密資產交易平台，擁有 1,000 萬以上用戶與 100% 儲備證明，提供合約與現貨交易服務。2025 年 1 月曾發生約 8,500 萬美元安全事件。 |
| en | translations.tagline | 全球加密资产交易平台，2019 年成立，合约与现货交易，合作者返佣最高 60%。 | A global crypto exchange founded in 2019, offering futures and spot trading. |
| en | translations.description | A global crypto exchange founded in 2019 with 10M+ users and 100% proof of reserves; its collaborator program pays 30%–60% by vePT holdings plus a 10% sub-affiliate reward. It suffered a security incident in January 2025 with losses of about $85M. | A global crypto exchange founded in 2019 with 10M+ users and 100% proof of reserves, offering futures and spot trading. It suffered a security incident in January 2025 with losses of about $85M. |
| en | FAQ Q1 | A global crypto trading platform founded in 2019, with over 10 million users and 100% proof of reserves. Its partner program pays 30%–60% in commission (tiered by vePT holdings), plus a 10% sub-affiliate reward. It suffered a security incident of around $85 million in January 2025. | A global crypto exchange founded in 2019 with 10M+ users and 100% proof of reserves, offering futures and spot trading. It suffered a security incident in January 2025 with losses of about $85M. |
| ko | translations.tagline | 2019년에 설립된 글로벌 암호화폐 거래 플랫폼, 선물 및 현물 거래, 파트너 수수료 최대 60%. | 2019년에 설립된 글로벌 암호화폐 거래 플랫폼, 선물 및 현물 거래. |
| ko | translations.description | 2019년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 사용자 1,000만 명 이상과 100% 준비금 증명을 보유하고 있습니다. 파트너 프로그램은 vePT 보유량에 따라 등급이 나뉘며 30%–60%의 수수료를 지급하고, 하위 제휴 보너스 10%가 추가로 제공됩니다. 2025년 1월에는 약 8,500만 달러 규모의 보안 사고가 있었습니다. | 2019년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 사용자 1,000만 명 이상과 100% 준비금 증명을 보유하고 있으며, 선물 및 현물 거래를 제공합니다. 2025년 1월에는 약 8,500만 달러 규모의 보안 사고가 있었습니다. |
| ko | FAQ Q1 | 2019년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 사용자 1,000만 명 이상과 100% 준비금 증명을 보유하고 있습니다. 파트너 프로그램은 vePT 보유량에 따라 등급이 나뉘며 30%–60%의 수수료를 지급하고, 하위 제휴 보너스 10%가 추가로 제공됩니다. 2025년 1월에는 약 8,500만 달러 규모의 보안 사고가 있었습니다. | 2019년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 사용자 1,000만 명 이상과 100% 준비금 증명을 보유하고 있으며, 선물 및 현물 거래를 제공합니다. 2025년 1월에는 약 8,500만 달러 규모의 보안 사고가 있었습니다. |
| ja | translations.tagline | 2019年に設立されたグローバルな暗号資産取引プラットフォーム。先物取引と現物取引を提供し、パートナー報酬は最大60%。 | 2019年に設立されたグローバルな暗号資産取引プラットフォーム。先物取引と現物取引を提供。 |
| ja | translations.description | 2019年に設立されたグローバルな暗号資産取引プラットフォームで、ユーザー数は1,000万人以上、準備金証明は100%です。パートナープログラムの報酬は30%〜60%（vePT保有量による段階制）で、さらに10%のサブアフィリエイト報酬があります。2025年1月には約8,500万ドル規模のセキュリティインシデントが発生しました。 | 2019年に設立されたグローバルな暗号資産取引プラットフォームで、ユーザー数は1,000万人以上、準備金証明は100%です。先物取引と現物取引を提供しています。2025年1月には約8,500万ドル規模のセキュリティインシデントが発生しました。 |
| ja | FAQ Q1 | 2019年に設立されたグローバルな暗号資産取引プラットフォームで、ユーザー数は1,000万人以上、準備金証明は100%です。パートナープログラムの報酬は30%〜60%（vePT保有量による段階制）で、さらに10%のサブアフィリエイト報酬があります。2025年1月には約8,500万ドル規模のセキュリティインシデントが発生しました。 | 2019年に設立されたグローバルな暗号資産取引プラットフォームで、ユーザー数は1,000万人以上、準備金証明は100%です。先物取引と現物取引を提供しています。2025年1月には約8,500万ドル規模のセキュリティインシデントが発生しました。 |
| ar | translations.tagline | منصة تداول عملات رقمية عالمية تأسست في عام 2019، تقدم تداول العقود والتداول الفوري، وعمولة الشركاء تصل إلى 60%. | منصة تداول عملات رقمية عالمية تأسست في عام 2019، تقدم تداول العقود والتداول الفوري. |
| ar | translations.description | منصة تداول عملات رقمية عالمية تأسست في عام 2019، تضم أكثر من 10 ملايين مستخدم وتقدم إثبات احتياطيات بنسبة 100%. يدفع برنامج الشركاء فيها عمولة تتراوح بين 30% و60% (حسب فئة حيازة vePT)، إضافة إلى مكافأة شركاء فرعيين بنسبة 10%. وقد تعرضت لحادث أمني بقيمة نحو 85 مليون دولار في يناير 2025. | منصة تداول عملات رقمية عالمية تأسست في عام 2019، تضم أكثر من 10 ملايين مستخدم وتقدم إثبات احتياطيات بنسبة 100%، وتقدم تداول العقود والتداول الفوري. وقد تعرضت لحادث أمني بقيمة نحو 85 مليون دولار في يناير 2025. |
| ar | FAQ Q1 | منصة تداول عملات رقمية عالمية تأسست في عام 2019، تضم أكثر من 10 ملايين مستخدم وتقدم إثبات احتياطيات بنسبة 100%. يدفع برنامج الشركاء فيها عمولة تتراوح بين 30% و60% (حسب فئة حيازة vePT)، إضافة إلى مكافأة شركاء فرعيين بنسبة 10%. وقد تعرضت لحادث أمني بقيمة نحو 85 مليون دولار في يناير 2025. | منصة تداول عملات رقمية عالمية تأسست في عام 2019، تضم أكثر من 10 ملايين مستخدم وتقدم إثبات احتياطيات بنسبة 100%، وتقدم تداول العقود والتداول الفوري. وقد تعرضت لحادث أمني بقيمة نحو 85 مليون دولار في يناير 2025. |
| th | translations.tagline | แพลตฟอร์มเทรดคริปโตระดับโลก ก่อตั้งในปี 2019 เทรดฟิวเจอร์สและสปอต ค่าคอมมิชชันพาร์ตเนอร์สูงสุด 60% | แพลตฟอร์มเทรดคริปโตระดับโลก ก่อตั้งในปี 2019 เทรดฟิวเจอร์สและสปอต |
| th | translations.description | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2019 มีผู้ใช้มากกว่า 10 ล้านคนและมีหลักฐานเงินสำรอง 100% โปรแกรมพาร์ตเนอร์จ่ายค่าคอมมิชชัน 30%–60% (แบ่งระดับตามปริมาณ vePT ที่ถือ) พร้อมโบนัสพันธมิตรย่อยอีก 10% เคยเกิดเหตุการณ์ด้านความปลอดภัยมูลค่าประมาณ 85 ล้านดอลลาร์ในเดือนมกราคม 2025 | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2019 มีผู้ใช้มากกว่า 10 ล้านคนและมีหลักฐานเงินสำรอง 100% ให้บริการเทรดฟิวเจอร์สและสปอต เคยเกิดเหตุการณ์ด้านความปลอดภัยมูลค่าประมาณ 85 ล้านดอลลาร์ในเดือนมกราคม 2025 |
| th | FAQ Q1 | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2019 มีผู้ใช้มากกว่า 10 ล้านคนและมีหลักฐานเงินสำรอง 100% โปรแกรมพาร์ตเนอร์จ่ายค่าคอมมิชชัน 30%–60% (แบ่งระดับตามปริมาณ vePT ที่ถือ) พร้อมโบนัสพันธมิตรย่อยอีก 10% เคยเกิดเหตุการณ์ด้านความปลอดภัยมูลค่าประมาณ 85 ล้านดอลลาร์ในเดือนมกราคม 2025 | แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2019 มีผู้ใช้มากกว่า 10 ล้านคนและมีหลักฐานเงินสำรอง 100% ให้บริการเทรดฟิวเจอร์สและสปอต เคยเกิดเหตุการณ์ด้านความปลอดภัยมูลค่าประมาณ 85 ล้านดอลลาร์ในเดือนมกราคม 2025 |
| es | translations.tagline | Plataforma global de trading de criptomonedas fundada en 2019, con trading de futuros y al contado y una comisión para socios de hasta el 60 %. | Plataforma global de trading de criptomonedas fundada en 2019, con trading de futuros y al contado. |
| es | translations.description | Plataforma global de trading de criptomonedas fundada en 2019, con más de 10 millones de usuarios y una prueba de reservas del 100 %. Su programa de socios paga entre un 30 % y un 60 % de comisión (por niveles según las tenencias de vePT), más un 10 % adicional por subafiliados. En enero de 2025 sufrió un incidente de seguridad de unos 85 millones de dólares. | Plataforma global de trading de criptomonedas fundada en 2019, con más de 10 millones de usuarios y una prueba de reservas del 100 %, con trading de futuros y al contado. En enero de 2025 sufrió un incidente de seguridad de unos 85 millones de dólares. |
| es | FAQ Q1 | Plataforma global de trading de criptomonedas fundada en 2019, con más de 10 millones de usuarios y una prueba de reservas del 100 %. Su programa de socios paga entre un 30 % y un 60 % de comisión (por niveles según las tenencias de vePT), más un 10 % adicional por subafiliados. En enero de 2025 sufrió un incidente de seguridad de unos 85 millones de dólares. | Plataforma global de trading de criptomonedas fundada en 2019, con más de 10 millones de usuarios y una prueba de reservas del 100 %, con trading de futuros y al contado. En enero de 2025 sufrió un incidente de seguridad de unos 85 millones de dólares. |
| fr | translations.tagline | Plateforme mondiale de trading de crypto-actifs fondée en 2019, avec du trading de contrats à terme et au comptant et une commission partenaire pouvant atteindre 60 %. | Plateforme mondiale de trading de crypto-actifs fondée en 2019, avec du trading de contrats à terme et au comptant. |
| fr | translations.description | Plateforme mondiale de trading de crypto-actifs fondée en 2019, comptant plus de 10 millions d'utilisateurs et une preuve de réserves de 100 %. Son programme de partenaires verse de 30 % à 60 % de commission (par paliers selon les avoirs en vePT), plus une récompense de sous-affiliation de 10 %. Elle a subi un incident de sécurité d'environ 85 millions de dollars en janvier 2025. | Plateforme mondiale de trading de crypto-actifs fondée en 2019, comptant plus de 10 millions d'utilisateurs et une preuve de réserves de 100 %, avec du trading de contrats à terme et au comptant. Elle a subi un incident de sécurité d'environ 85 millions de dollars en janvier 2025. |
| fr | FAQ Q1 | Plateforme mondiale de trading de crypto-actifs fondée en 2019, comptant plus de 10 millions d'utilisateurs et une preuve de réserves de 100 %. Son programme de partenaires verse de 30 % à 60 % de commission (par paliers selon les avoirs en vePT), plus une récompense de sous-affiliation de 10 %. Elle a subi un incident de sécurité d'environ 85 millions de dollars en janvier 2025. | Plateforme mondiale de trading de crypto-actifs fondée en 2019, comptant plus de 10 millions d'utilisateurs et une preuve de réserves de 100 %, avec du trading de contrats à terme et au comptant. Elle a subi un incident de sécurité d'environ 85 millions de dollars en janvier 2025. |
