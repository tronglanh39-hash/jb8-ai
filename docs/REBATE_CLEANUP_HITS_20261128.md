# JB8.ai 交易所返佣文案清理 — 命中清单（定位组）

**定位日期**：2026-11-28（UTC+8）｜**线上版本**：b0eeb108（`https://jb8-ai.tronglanh39.workers.dev`）｜**数据来源**：线上 D1 `jb8-ai` 实查

**任务**：只定位、不改代码、不动数据库、不部署。用户 2026-11-28 01:54 决定：交易所（CEX/DEX）平台介绍与 FAQ 里的返佣数字也去掉。奖励卡上一轮已清理，本轮复核。赌场类只记录、不列入清理清单；Fun Web 不在范围。

**平台基数核对**：`platforms` 表 category IN ('cex','dex') 且 active=1 共 **28 家**（CEX 15 家：binance、bingx、bitget、bybit、coinbase、coinex、cwallet、gate-io、htx、kraken、kucoin、mexc、okx、phemex、upbit；DEX 13 家：1inch、aster、dydx、gmx、hyperliquid、imtoken、jupiter、lighter、metamask、pancakeswap、paradex、tokenpocket、uniswap）。GMGN active=0 已软删除，已排除。上一轮汇报称 19 家，与本次 DB 实查 28 家不符，以实查为准。

**阅读说明**：命中分三层（见 §1）。A 为本次清理清单；B 为待决策的模板披露句；C 为奖励卡复核（不在清理范围）。`platforms` 表的 tagline/description（zh-CN）与 `platform_translations` 的 zh-CN 行**逐字相同**（已逐行比对，0 处差异），同一文案存了两份，改写组两处都要改（前台读取见 §6）。

## 1. 汇总

| 层 | 范围 | 行数 | 说明 |
|---|---|---|---|
| **A 清理清单** | 交易所介绍（tagline/description）+ FAQ Q1（`…是什么？`） | **251 行** | 其中含返佣数字（A1）231 句、仅提及推荐/联盟计划无数字（A2）20 句；涉及 **9 家**平台，其余 19 家介绍与 Q1 全干净 |
| **B 待决策** | FAQ Q2（`您是否可以使用X？`）18+ 合规模板披露句 | **252 行** | 28 家 × 9 语言；句中含“联盟佣金链接”，无数字；是否删除需用户/总协调人定（见 §5） |
| **C 奖励卡复核** | `platform_rewards` 全部命中行 | **184 行** | 均为面向新用户的手续费返还/折扣/持卡返现，**无推荐人佣金比例**；另有 20 行提及 referral（用户侧或否定表述，见 §4） |
| D 已确认干净 | `platform_detail_sections`（交易所 4 行）、`site_texts`（全表 0 行） | 0 命中 | 交易所详情页三区 DB 行无返佣词；`site_texts` 为空表 |
| 代码/种子 | 见 §6 | — | `lib/data/platforms.ts` 17 行等旧口径副本；`lib/platform-i18n.ts`、`lib/detail-sections.ts` 干净 |
| 附录·赌场（只记录） | casino 介绍 + FAQ Q1/Q2 | 96 + 189 行 | 5 家赌场介绍含返佣数字（duelbits、fortunejack、gamdom、rollbit、sportsbet），**不在清理范围** |

### A 层按平台分布（行数 = 介绍行 + FAQ Q1 行）

| 平台 | 分类 | 介绍行 | FAQ Q1 行 | 小计 | 返佣口径（zh-CN 原文要点） |
|---|---|---|---|---|---|
| bingx | cex | 20 | 9 | 29 | 联盟返佣最高 50%，每日结算 |
| coinex | cex | 20 | 9 | 29 | 大使计划返佣 40%/45%/50%，每日 USDT 结算 |
| htx | cex | 20 | 9 | 29 | 联盟计划 8 级，返佣最高 60% |
| mexc | cex | 10 | 9 | 19 | 联盟计划返佣最高 70% + 10% 次级联盟奖励 |
| phemex | cex | 20 | 9 | 29 | 合作者计划返佣 30%–60%（vePT 分档）+ 10% 次级联盟奖励 |
| dydx | dex | 20 | 9 | 29 | 推荐计划按被推荐人 taker 费 30%–50% 分成，终身有效 |
| jupiter | dex | 20 | 9 | 29 | 推荐人自设最高 1% 兑换费分成；另有 Jupiter 卡推荐奖励 |
| lighter | dex | 20 | 9 | 29 | 推荐计划分成最高 30%（2026-07-28 上线） |
| paradex | dex | 20 | 9 | 29 | 第二季联盟计划最高 25% taker 费分成 + 最高 25% XP 加成 |

### A 层按语言分布（行数）

| 语言 | 介绍行 | FAQ Q1 行 | 小计 |
|---|---|---|---|
| zh-CN | 34 | 9 | 43 |
| zh-TW | 17 | 9 | 26 |
| en | 17 | 9 | 26 |
| ko | 17 | 9 | 26 |
| ja | 17 | 9 | 26 |
| ar | 17 | 9 | 26 |
| th | 17 | 9 | 26 |
| es | 17 | 9 | 26 |
| fr | 17 | 9 | 26 |

> 注意：`en` 语言 17 个介绍命中行中有 8 行 tagline 实际存的是**未翻译的中文原文**（bingx、coinex、htx、phemex、dydx、jupiter、lighter、paradex 的 en tagline 均为中文，见 §2 明细）。按行 locale 选词表会漏检，本清单改用全语言词表并行扫描才全部命中（见 §10 方法）。

## 2. A 清单 · 平台介绍（tagline / description）

共 170 行：`platforms` 基础行 17 行（tagline 8 + description 9）+ `platform_translations` 153 行（tagline 72 + description 81）。`platforms` 行即 zh-CN 原文；`platform_translations` 行以（platform slug，locale）为行键（主键 platform_id + locale）。


### bingx（cex）· zh-CN

- [A1 含数字] **description**｜platforms.slug=bingx（基础行）｜命中词：zh:返佣｜2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长；全球合作伙伴计划返佣最高 50%，每日结算。
- [A1 含数字] **description**｜platform_translations（bingx，zh-CN）｜命中词：zh:返佣｜2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长；全球合作伙伴计划返佣最高 50%，每日结算。
- [A1 含数字] **tagline**｜platforms.slug=bingx（基础行）｜命中词：zh:返佣｜全球加密资产交易平台，以跟单交易见长，联盟返佣最高 50%。
- [A1 含数字] **tagline**｜platform_translations（bingx，zh-CN）｜命中词：zh:返佣｜全球加密资产交易平台，以跟单交易见长，联盟返佣最高 50%。

### bingx（cex）· zh-TW

- [A1 含数字] **description**｜platform_translations（bingx，zh-TW）｜命中词：zh:返佣｜2018 年成立的全球加密資產交易平台，以跟單交易與合約交易見長；全球合作夥伴計劃返佣最高 50%，每日結算。
- [A1 含数字] **tagline**｜platform_translations（bingx，zh-TW）｜命中词：zh:返佣｜全球加密資產交易平台，以跟單交易見長，聯盟返佣最高 50%。

### bingx（cex）· en

- [A1 含数字] **description**｜platform_translations（bingx，en）｜命中词：en:commission, fr:commission｜A global crypto exchange founded in 2018, known for copy trading and derivatives; its global partner program pays up to 50% commission with daily settlement.
- [A1 含数字] **tagline**｜platform_translations（bingx，en）｜命中词：zh:返佣｜全球加密资产交易平台，以跟单交易见长，联盟返佣最高 50%。

### bingx（cex）· ko

- [A1 含数字] **description**｜platform_translations（bingx，ko）｜命中词：ko:수수료, ko:파트너 프로그램｜2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 카피 트레이딩과 선물 거래로 잘 알려져 있습니다. 글로벌 파트너 프로그램은 최대 50%의 수수료를 매일 정산해 지급합니다.
- [A1 含数字] **tagline**｜platform_translations（bingx，ko）｜命中词：ko:제휴, ko:수수료｜카피 트레이딩으로 잘 알려진 글로벌 암호화폐 거래 플랫폼, 제휴 수수료 최대 50%.

### bingx（cex）· ja

- [A1 含数字] **description**｜platform_translations（bingx，ja）｜命中词：ja:報酬｜グローバルパートナープログラムの報酬は最大50%で、毎日決済されます。
- [A1 含数字] **tagline**｜platform_translations（bingx，ja）｜命中词：ja:アフィリエイト, ja:報酬｜アフィリエイト報酬は最大50%。

### bingx（cex）· ar

- [A1 含数字] **description**｜platform_translations（bingx，ar）｜命中词：ar:عمولة, ar:الشركاء｜منصة تداول عملات رقمية عالمية تأسست في عام 2018، معروفة بنسخ التداول وتداول العقود. يدفع برنامج الشركاء العالميين لها عمولة تصل إلى 50%، وتُسوَّى يوميًا.
- [A1 含数字] **tagline**｜platform_translations（bingx，ar）｜命中词：ar:عمولة, ar:الشركاء, ar:التابعين｜منصة تداول عملات رقمية عالمية معروفة بنسخ التداول، وعمولة الشركاء التابعين تصل إلى 50%.

### bingx（cex）· th

- [A1 含数字] **description**｜platform_translations（bingx，th）｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 โดดเด่นด้านคัดลอกการเทรดและเทรดฟิวเจอร์ส โปรแกรมพาร์ตเนอร์ทั่วโลกจ่ายค่าคอมมิชชันสูงสุด 50% เคลียร์ยอดทุกวัน
- [A1 含数字] **tagline**｜platform_translations（bingx，th）｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลก โดดเด่นด้านคัดลอกการเทรด ค่าคอมมิชชันพันธมิตรสูงสุด 50%

### bingx（cex）· es

- [A1 含数字] **description**｜platform_translations（bingx，es）｜命中词：es:comision｜Plataforma global de trading de criptomonedas fundada en 2018, destacada en copy trading y trading de futuros. Su programa global de socios paga hasta un 50 % de comisión, con liquidación diaria.
- [A1 含数字] **tagline**｜platform_translations（bingx，es）｜命中词：es:comision, es:afiliado｜Plataforma global de trading de criptomonedas destacada en copy trading, con una comisión de afiliados de hasta el 50 %.

### bingx（cex）· fr

- [A1 含数字] **description**｜platform_translations（bingx，fr）｜命中词：en:commission, fr:commission｜Plateforme mondiale de trading de crypto-actifs fondée en 2018, réputée pour le copy trading et le trading de contrats à terme. Son programme mondial de partenaires verse jusqu'à 50 % de commission, avec un règlement quotidien.
- [A1 含数字] **tagline**｜platform_translations（bingx，fr）｜命中词：en:commission, fr:commission, fr:affiliation｜Plateforme mondiale de trading de crypto-actifs réputée pour le copy trading, avec une commission d'affiliation pouvant atteindre 50 %.

### coinex（cex）· zh-CN

- [A1 含数字] **description**｜platforms.slug=coinex（基础行）｜命中词：zh:返佣｜2017 年成立的全球加密资产交易平台；大使计划分银/金/钻石三档，返佣 40%/45%/50%，每日 USDT 结算。
- [A1 含数字] **description**｜platform_translations（coinex，zh-CN）｜命中词：zh:返佣｜2017 年成立的全球加密资产交易平台；大使计划分银/金/钻石三档，返佣 40%/45%/50%，每日 USDT 结算。
- [A1 含数字] **tagline**｜platforms.slug=coinex（基础行）｜命中词：zh:返佣｜全球加密资产交易平台，大使计划返佣最高 50%，每日 USDT 结算。
- [A1 含数字] **tagline**｜platform_translations（coinex，zh-CN）｜命中词：zh:返佣｜全球加密资产交易平台，大使计划返佣最高 50%，每日 USDT 结算。

### coinex（cex）· zh-TW

- [A1 含数字] **description**｜platform_translations（coinex，zh-TW）｜命中词：zh:返佣｜2017 年成立的全球加密資產交易平台；大使計劃分銀/金/鑽石三檔，返佣 40%/45%/50%，每日 USDT 結算。
- [A1 含数字] **tagline**｜platform_translations（coinex，zh-TW）｜命中词：zh:返佣｜全球加密資產交易平台，大使計劃返佣最高 50%，每日 USDT 結算。

### coinex（cex）· en

- [A1 含数字] **description**｜platform_translations（coinex，en）｜命中词：en:commission, fr:commission｜A global crypto exchange founded in 2017; its ambassador program has Silver/Gold/Diamond tiers paying 40%/45%/50% commission with daily USDT settlement.
- [A1 含数字] **tagline**｜platform_translations（coinex，en）｜命中词：zh:返佣｜全球加密资产交易平台，大使计划返佣最高 50%，每日 USDT 结算。

### coinex（cex）· ko

- [A1 含数字] **description**｜platform_translations（coinex，ko）｜命中词：ko:수수료｜2017년에 설립된 글로벌 암호화폐 거래 플랫폼입니다. 앰배서더 프로그램은 실버/골드/다이아몬드 3개 등급으로 나뉘며 40%/45%/50%의 수수료를 매일 USDT로 정산해 지급합니다.
- [A1 含数字] **tagline**｜platform_translations（coinex，ko）｜命中词：ko:수수료｜글로벌 암호화폐 거래 플랫폼, 앰배서더 프로그램 수수료 최대 50%, 매일 USDT로 정산.

### coinex（cex）· ja

- [A1 含数字] **description**｜platform_translations（coinex，ja）｜命中词：ja:報酬｜アンバサダープログラムはシルバー/ゴールド/ダイヤモンドの3段階で、報酬は40%/45%/50%、毎日USDTで決済されます。
- [A1 含数字] **tagline**｜platform_translations（coinex，ja）｜命中词：ja:報酬｜アンバサダープログラムの報酬は最大50%で、毎日USDTで決済されます。

### coinex（cex）· ar

- [A1 含数字] **description**｜platform_translations（coinex，ar）｜命中词：ar:عمولة｜منصة تداول عملات رقمية عالمية تأسست في عام 2017. يتكون برنامج السفراء فيها من ثلاث فئات — الفضية والذهبية والماسية — ويدفع عمولة بنسبة 40% و45% و50%، وتُسوَّى يوميًا بعملة USDT.
- [A1 含数字] **tagline**｜platform_translations（coinex，ar）｜命中词：ar:عمولة｜منصة تداول عملات رقمية عالمية، يدفع برنامج السفراء فيها عمولة تصل إلى 50%، وتُسوَّى يوميًا بعملة USDT.

### coinex（cex）· th

- [A1 含数字] **description**｜platform_translations（coinex，th）｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2017 โปรแกรมแอมบาสเดอร์แบ่งเป็น 3 ระดับ เงิน/ทอง/เพชร จ่ายค่าคอมมิชชัน 40%/45%/50% เคลียร์ยอดรายวันด้วย USDT
- [A1 含数字] **tagline**｜platform_translations（coinex，th）｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลก โปรแกรมแอมบาสเดอร์ค่าคอมมิชชันสูงสุด 50% เคลียร์ยอดรายวันด้วย USDT

### coinex（cex）· es

- [A1 含数字] **description**｜platform_translations（coinex，es）｜命中词：es:comision｜Plataforma global de trading de criptomonedas fundada en 2017. Su programa de embajadores tiene tres niveles —Plata, Oro y Diamante— que pagan un 40 %, un 45 % y un 50 % de comisión, con liquidación diaria en USDT.
- [A1 含数字] **tagline**｜platform_translations（coinex，es）｜命中词：es:comision｜Plataforma global de trading de criptomonedas con un programa de embajadores que paga hasta un 50 % de comisión, con liquidación diaria en USDT.

### coinex（cex）· fr

- [A1 含数字] **description**｜platform_translations（coinex，fr）｜命中词：en:commission, fr:commission｜Plateforme mondiale de trading de crypto-actifs fondée en 2017. Son programme d'ambassadeurs compte trois niveaux — Argent, Or et Diamant — versant 40 %, 45 % et 50 % de commission, réglée quotidiennement en USDT.
- [A1 含数字] **tagline**｜platform_translations（coinex，fr）｜命中词：en:commission, fr:commission｜Plateforme mondiale de trading de crypto-actifs avec un programme d'ambassadeurs versant jusqu'à 50 % de commission, réglée quotidiennement en USDT.

### htx（cex）· zh-CN

- [A1 含数字] **description**｜platforms.slug=htx（基础行）｜命中词：zh:返佣, zh:联盟计划｜原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台；联盟计划分 8 级，返佣最高 60%。
- [A1 含数字] **description**｜platform_translations（htx，zh-CN）｜命中词：zh:返佣, zh:联盟计划｜原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台；联盟计划分 8 级，返佣最高 60%。
- [A1 含数字] **tagline**｜platforms.slug=htx（基础行）｜命中词：zh:返佣｜老牌全球加密资产交易平台（原火币），现货与合约交易，联盟返佣最高 60%。
- [A1 含数字] **tagline**｜platform_translations（htx，zh-CN）｜命中词：zh:返佣｜老牌全球加密资产交易平台（原火币），现货与合约交易，联盟返佣最高 60%。

### htx（cex）· zh-TW

- [A1 含数字] **description**｜platform_translations（htx，zh-TW）｜命中词：zh:返佣, zh:聯盟計劃｜原火幣（Huobi），2023 年 9 月更名為 HTX 的全球加密資產交易平台；聯盟計劃分 8 級，返佣最高 60%。
- [A1 含数字] **tagline**｜platform_translations（htx，zh-TW）｜命中词：zh:返佣｜老牌全球加密資產交易平台（原火幣），現貨與合約交易，聯盟返佣最高 60%。

### htx（cex）· en

- [A1 含数字] **description**｜platform_translations（htx，en）｜命中词：en:commission, en:affiliate, fr:commission｜A global crypto exchange formerly known as Huobi, rebranded to HTX in September 2023; its affiliate program has 8 tiers paying up to 60% commission.
- [A1 含数字] **tagline**｜platform_translations（htx，en）｜命中词：zh:返佣｜老牌全球加密资产交易平台（原火币），现货与合约交易，联盟返佣最高 60%。

### htx（cex）· ko

- [A1 含数字] **description**｜platform_translations（htx，ko）｜命中词：ko:제휴, ko:수수료｜후오비(Huobi)에서 2023년 9월 HTX로 이름을 바꾼 글로벌 암호화폐 거래 플랫폼입니다. 제휴 프로그램은 8개 등급으로 나뉘며 최대 60%의 수수료를 지급합니다.
- [A1 含数字] **tagline**｜platform_translations（htx，ko）｜命中词：ko:제휴, ko:수수료｜오래된 글로벌 암호화폐 거래 플랫폼(구 후오비), 현물 및 선물 거래, 제휴 수수료 최대 60%.

### htx（cex）· ja

- [A1 含数字] **description**｜platform_translations（htx，ja）｜命中词：ja:アフィリエイト, ja:報酬｜アフィリエイトプログラムは8段階に分かれ、報酬は最大60%です。
- [A1 含数字] **tagline**｜platform_translations（htx，ja）｜命中词：ja:アフィリエイト, ja:報酬｜現物取引と先物取引を提供し、アフィリエイト報酬は最大60%。

### htx（cex）· ar

- [A1 含数字] **description**｜platform_translations（htx，ar）｜命中词：ar:عمولة, ar:الشركاء, ar:التابعين｜منصة تداول عملات رقمية عالمية كانت تُعرف باسم هووبي (Huobi)، وأعيدت تسميتها إلى HTX في سبتمبر 2023. يتكون برنامج الشركاء التابعين لها من 8 مستويات ويدفع عمولة تصل إلى 60%.
- [A1 含数字] **tagline**｜platform_translations（htx，ar）｜命中词：ar:عمولة, ar:الشركاء, ar:التابعين｜منصة تداول عملات رقمية عالمية عريقة (هووبي سابقًا)، تقدم التداول الفوري وتداول العقود، وعمولة الشركاء التابعين تصل إلى 60%.

### htx（cex）· th

- [A1 含数字] **description**｜platform_translations（htx，th）｜命中词：th:คอมมิชชัน, th:โปรแกรมพันธมิตร｜แพลตฟอร์มเทรดคริปโตระดับโลก เดิมคือ Huobi (ฮั่วปี้) เปลี่ยนชื่อเป็น HTX ในเดือนกันยายน 2023 โปรแกรมพันธมิตรแบ่งเป็น 8 ระดับ จ่ายค่าคอมมิชชันสูงสุด 60%
- [A1 含数字] **tagline**｜platform_translations（htx，th）｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลกที่มีมายาวนาน (เดิมคือ Huobi) เทรดสปอตและฟิวเจอร์ส ค่าคอมมิชชันพันธมิตรสูงสุด 60%

### htx（cex）· es

- [A1 含数字] **description**｜platform_translations（htx，es）｜命中词：es:comision, es:afiliado｜Plataforma global de trading de criptomonedas antes conocida como Huobi, rebautizada como HTX en septiembre de 2023. Su programa de afiliados tiene 8 niveles y paga hasta un 60 % de comisión.
- [A1 含数字] **tagline**｜platform_translations（htx，es）｜命中词：es:comision, es:afiliado｜Plataforma global de trading de criptomonedas con larga trayectoria (antes Huobi), con trading al contado y de futuros y una comisión de afiliados de hasta el 60 %.

### htx（cex）· fr

- [A1 含数字] **description**｜platform_translations（htx，fr）｜命中词：en:commission, fr:commission, fr:affiliation｜Plateforme mondiale de trading de crypto-actifs anciennement connue sous le nom de Huobi, rebaptisée HTX en septembre 2023. Son programme d'affiliation compte 8 niveaux et verse jusqu'à 60 % de commission.
- [A1 含数字] **tagline**｜platform_translations（htx，fr）｜命中词：en:commission, fr:commission, fr:affiliation｜Plateforme mondiale de trading de crypto-actifs de longue date (anciennement Huobi), avec du trading au comptant et sur contrats à terme et une commission d'affiliation pouvant atteindre 60 %.

### mexc（cex）· zh-CN

- [A1 含数字] **description**｜platforms.slug=mexc（基础行）｜命中词：zh:返佣, zh:联盟计划, zh:次级联盟｜成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面；联盟计划返佣最高 70%，另有 10% 次级联盟奖励。
- [A1 含数字] **description**｜platform_translations（mexc，zh-CN）｜命中词：zh:返佣, zh:联盟计划, zh:次级联盟｜成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面；联盟计划返佣最高 70%，另有 10% 次级联盟奖励。

### mexc（cex）· zh-TW

- [A1 含数字] **description**｜platform_translations（mexc，zh-TW）｜命中词：zh:返佣, zh:聯盟計劃, zh:次級聯盟｜成立於 2018 年的全球化加密資產交易平台，提供現貨、合約等交易服務，支援多語種介面；聯盟計劃返佣最高 70%，另有 10% 次級聯盟獎勵。

### mexc（cex）· en

- [A1 含数字] **description**｜platform_translations（mexc，en）｜命中词：en:commission, en:affiliate, fr:commission｜A global crypto exchange founded in 2018, offering spot and derivatives trading with a multilingual interface; its affiliate program pays up to 70% commission plus a 10% sub-affiliate reward.

### mexc（cex）· ko

- [A1 含数字] **description**｜platform_translations（mexc，ko）｜命中词：ko:제휴, ko:수수료, ko:하위 제휴｜2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공하고 다국어 인터페이스를 지원합니다. 제휴 프로그램은 최대 70%의 수수료를 지급하며, 하위 제휴 보너스 10%가 추가로 제공됩니다.

### mexc（cex）· ja

- [A1 含数字] **description**｜platform_translations（mexc，ja）｜命中词：ja:アフィリエイト, ja:報酬｜アフィリエイトプログラムは最大70%の報酬で、さらに10%のサブアフィリエイト報酬があります。

### mexc（cex）· ar

- [A1 含数字] **description**｜platform_translations（mexc，ar）｜命中词：ar:عمولة, ar:الشركاء, ar:التابعين｜منصة تداول عملات رقمية عالمية تأسست في عام 2018، تقدم التداول الفوري والعقود الآجلة بواجهة متعددة اللغات. يدفع برنامج الشركاء التابعين لها عمولة تصل إلى 70%، إضافة إلى مكافأة شركاء فرعيين بنسبة 10%.

### mexc（cex）· th

- [A1 含数字] **description**｜platform_translations（mexc，th）｜命中词：th:คอมมิชชัน, th:โปรแกรมพันธมิตร｜แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 ให้บริการเทรดสปอตและฟิวเจอร์สพร้อมอินเทอร์เฟซหลายภาษา โปรแกรมพันธมิตรจ่ายค่าคอมมิชชันสูงสุด 70% พร้อมโบนัสพันธมิตรย่อยอีก 10%

### mexc（cex）· es

- [A1 含数字] **description**｜platform_translations（mexc，es）｜命中词：es:comision, es:afiliado｜Plataforma global de trading de criptomonedas fundada en 2018, con trading al contado y de futuros e interfaz multilingüe. Su programa de afiliados paga hasta un 70 % de comisión, más un 10 % adicional por subafiliados.

### mexc（cex）· fr

- [A1 含数字] **description**｜platform_translations（mexc，fr）｜命中词：en:commission, fr:commission, fr:affiliation｜Plateforme mondiale de trading de crypto-actifs fondée en 2018, proposant du trading au comptant et sur contrats à terme avec une interface multilingue. Son programme d'affiliation verse jusqu'à 70 % de commission, plus une récompense de sous-affiliation de 10 %.

### phemex（cex）· zh-CN

- [A1 含数字] **description**｜platforms.slug=phemex（基础行）｜命中词：zh:返佣, zh:次级联盟｜2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明；合作者计划返佣 30%–60%（按 vePT 持有量分档），另有 10% 次级联盟奖励。
- [A1 含数字] **description**｜platform_translations（phemex，zh-CN）｜命中词：zh:返佣, zh:次级联盟｜2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明；合作者计划返佣 30%–60%（按 vePT 持有量分档），另有 10% 次级联盟奖励。
- [A1 含数字] **tagline**｜platforms.slug=phemex（基础行）｜命中词：zh:返佣｜全球加密资产交易平台，2019 年成立，合约与现货交易，合作者返佣最高 60%。
- [A1 含数字] **tagline**｜platform_translations（phemex，zh-CN）｜命中词：zh:返佣｜全球加密资产交易平台，2019 年成立，合约与现货交易，合作者返佣最高 60%。

### phemex（cex）· zh-TW

- [A1 含数字] **description**｜platform_translations（phemex，zh-TW）｜命中词：zh:返佣, zh:次級聯盟｜2019 年成立的全球加密資產交易平台，擁有 1,000 萬以上用戶與 100% 儲備證明；合作者計劃返佣 30%–60%（按 vePT 持有量分檔），另有 10% 次級聯盟獎勵。
- [A1 含数字] **tagline**｜platform_translations（phemex，zh-TW）｜命中词：zh:返佣｜全球加密資產交易平台，2019 年成立，合約與現貨交易，合作者返佣最高 60%。

### phemex（cex）· en

- [A1 含数字] **description**｜platform_translations（phemex，en）｜命中词：en:affiliate｜A global crypto exchange founded in 2019 with 10M+ users and 100% proof of reserves; its collaborator program pays 30%–60% by vePT holdings plus a 10% sub-affiliate reward. It suffered a security incident in January 2025 with losses of about $85M.
- [A1 含数字] **tagline**｜platform_translations（phemex，en）｜命中词：zh:返佣｜全球加密资产交易平台，2019 年成立，合约与现货交易，合作者返佣最高 60%。

### phemex（cex）· ko

- [A1 含数字] **description**｜platform_translations（phemex，ko）｜命中词：ko:제휴, ko:수수료, ko:하위 제휴, ko:파트너 프로그램｜2019년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 사용자 1,000만 명 이상과 100% 준비금 증명을 보유하고 있습니다. 파트너 프로그램은 vePT 보유량에 따라 등급이 나뉘며 30%–60%의 수수료를 지급하고, 하위 제휴 보너스 10%가 추가로 제공됩니다. 2025년 1월에는 약 8,500만 달러 규모의 보안 사고가 있었습니다.
- [A1 含数字] **tagline**｜platform_translations（phemex，ko）｜命中词：ko:수수료｜2019년에 설립된 글로벌 암호화폐 거래 플랫폼, 선물 및 현물 거래, 파트너 수수료 최대 60%.

### phemex（cex）· ja

- [A1 含数字] **description**｜platform_translations（phemex，ja）｜命中词：ja:アフィリエイト, ja:報酬｜パートナープログラムの報酬は30%〜60%（vePT保有量による段階制）で、さらに10%のサブアフィリエイト報酬があります。
- [A1 含数字] **tagline**｜platform_translations（phemex，ja）｜命中词：ja:報酬｜先物取引と現物取引を提供し、パートナー報酬は最大60%。

### phemex（cex）· ar

- [A1 含数字] **description**｜platform_translations（phemex，ar）｜命中词：ar:عمولة, ar:الشركاء｜منصة تداول عملات رقمية عالمية تأسست في عام 2019، تضم أكثر من 10 ملايين مستخدم وتقدم إثبات احتياطيات بنسبة 100%. يدفع برنامج الشركاء فيها عمولة تتراوح بين 30% و60% (حسب فئة حيازة vePT)، إضافة إلى مكافأة شركاء فرعيين بنسبة 10%. وقد تعرضت لحادث أمني بقيمة نحو 85 مليون دولار في يناير 2025.
- [A1 含数字] **tagline**｜platform_translations（phemex，ar）｜命中词：ar:عمولة, ar:الشركاء｜منصة تداول عملات رقمية عالمية تأسست في عام 2019، تقدم تداول العقود والتداول الفوري، وعمولة الشركاء تصل إلى 60%.

### phemex（cex）· th

- [A1 含数字] **description**｜platform_translations（phemex，th）｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2019 มีผู้ใช้มากกว่า 10 ล้านคนและมีหลักฐานเงินสำรอง 100% โปรแกรมพาร์ตเนอร์จ่ายค่าคอมมิชชัน 30%–60% (แบ่งระดับตามปริมาณ vePT ที่ถือ) พร้อมโบนัสพันธมิตรย่อยอีก 10% เคยเกิดเหตุการณ์ด้านความปลอดภัยมูลค่าประมาณ 85 ล้านดอลลาร์ในเดือนมกราคม 2025
- [A1 含数字] **tagline**｜platform_translations（phemex，th）｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลก ก่อตั้งในปี 2019 เทรดฟิวเจอร์สและสปอต ค่าคอมมิชชันพาร์ตเนอร์สูงสุด 60%

### phemex（cex）· es

- [A1 含数字] **description**｜platform_translations（phemex，es）｜命中词：es:comision, es:afiliado｜Plataforma global de trading de criptomonedas fundada en 2019, con más de 10 millones de usuarios y una prueba de reservas del 100 %. Su programa de socios paga entre un 30 % y un 60 % de comisión (por niveles según las tenencias de vePT), más un 10 % adicional por subafiliados. En enero de 2025 sufrió un incidente de seguridad de unos 85 millones de dólares.
- [A1 含数字] **tagline**｜platform_translations（phemex，es）｜命中词：es:comision｜Plataforma global de trading de criptomonedas fundada en 2019, con trading de futuros y al contado y una comisión para socios de hasta el 60 %.

### phemex（cex）· fr

- [A1 含数字] **description**｜platform_translations（phemex，fr）｜命中词：en:commission, fr:commission, fr:affiliation｜Plateforme mondiale de trading de crypto-actifs fondée en 2019, comptant plus de 10 millions d'utilisateurs et une preuve de réserves de 100 %. Son programme de partenaires verse de 30 % à 60 % de commission (par paliers selon les avoirs en vePT), plus une récompense de sous-affiliation de 10 %. Elle a subi un incident de sécurité d'environ 85 millions de dollars en janvier 2025.
- [A1 含数字] **tagline**｜platform_translations（phemex，fr）｜命中词：en:commission, fr:commission｜Plateforme mondiale de trading de crypto-actifs fondée en 2019, avec du trading de contrats à terme et au comptant et une commission partenaire pouvant atteindre 60 %.

### dydx（dex）· zh-CN

- [A1 含数字] **description**｜platforms.slug=dydx（基础行）｜命中词：zh:分成, zh:推荐计划｜去中心化永续合约交易平台；推荐计划按被推荐人 taker 费 30%–50% 分成，终身有效，链上 USDC 即时结算；美国/加拿大等受限地区不可用。
- [A1 含数字] **description**｜platform_translations（dydx，zh-CN）｜命中词：zh:分成, zh:推荐计划｜去中心化永续合约交易平台；推荐计划按被推荐人 taker 费 30%–50% 分成，终身有效，链上 USDC 即时结算；美国/加拿大等受限地区不可用。
- [A2 仅提及无数字] **tagline**｜platforms.slug=dydx（基础行）｜命中词：zh:分成｜去中心化永续合约交易平台，链上 USDC 即时结算推荐分成。
- [A2 仅提及无数字] **tagline**｜platform_translations（dydx，zh-CN）｜命中词：zh:分成｜去中心化永续合约交易平台，链上 USDC 即时结算推荐分成。

### dydx（dex）· zh-TW

- [A1 含数字] **description**｜platform_translations（dydx，zh-TW）｜命中词：zh:分成, zh:推薦計劃｜去中心化永續合約交易平台；推薦計劃按被推薦人 taker 費 30%–50% 分成，終身有效，鏈上 USDC 即時結算；美國/加拿大等受限地區不可用。
- [A2 仅提及无数字] **tagline**｜platform_translations（dydx，zh-TW）｜命中词：zh:分成｜去中心化永續合約交易平台，鏈上 USDC 即時結算推薦分成。

### dydx（dex）· en

- [A1 含数字] **description**｜platform_translations（dydx，en）｜命中词：en:referral｜A decentralized perpetuals exchange; its referral program pays 30%–50% of referred taker fees for life, settled instantly in on-chain USDC; unavailable in the US, Canada and other restricted jurisdictions.
- [A2 仅提及无数字] **tagline**｜platform_translations（dydx，en）｜命中词：zh:分成｜去中心化永续合约交易平台，链上 USDC 即时结算推荐分成。

### dydx（dex）· ko

- [A1 含数字] **description**｜platform_translations（dydx，ko）｜命中词：ko:추천인, ko:추천 프로그램, ko:수수료｜탈중앙화 무기한 선물 거래 플랫폼입니다. 추천 프로그램은 피추천인의 taker 수수료 중 30%–50%를 평생 나누며, 온체인 USDC로 즉시 정산됩니다. 미국/캐나다 등 제한 지역에서는 이용할 수 없습니다.
- [A2 仅提及无数字] **tagline**｜platform_translations（dydx，ko）｜命中词：ko:추천 수익｜탈중앙화 무기한 선물 거래 플랫폼, 온체인 USDC로 추천 수익을 즉시 정산.

### dydx（dex）· ja

- [A1 含数字] **description**｜platform_translations（dydx，ja）｜命中词：ja:紹介プログラム｜紹介プログラムは、紹介されたユーザーのtaker手数料の30%〜50%を分け合い、終身有効で、オンチェーンのUSDCで即時決済されます。
- [A2 仅提及无数字] **tagline**｜platform_translations（dydx，ja）｜命中词：ja:紹介収益｜紹介収益はオンチェーンでUSDCにより即時決済されます。

### dydx（dex）· ar

- [A1 含数字] **description**｜platform_translations（dydx，ar）｜命中词：ar:برنامج الإحالة, ar:الإحالة｜منصة تداول عقود دائمة لامركزية. يشارك برنامج الإحالة فيها بنسبة 30%–50% من رسوم taker للمحالين، ويبقى ساريًا مدى الحياة، ويُسوَّى فورًا على السلسلة بعملة USDC. ولا يمكن استخدامها في المناطق المقيدة مثل الولايات المتحدة وكندا.
- [A2 仅提及无数字] **tagline**｜platform_translations（dydx，ar）｜命中词：ar:الإحالة｜منصة تداول عقود دائمة لامركزية، تُسوَّى فيها عائدات الإحالة فورًا على السلسلة بعملة USDC.

### dydx（dex）· th

- [A1 含数字] **description**｜platform_translations（dydx，th）｜命中词：th:โปรแกรมแนะนำ｜แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ โปรแกรมแนะนำแบ่งค่าธรรมเนียม taker ของผู้ถูกแนะนำ 30%–50% มีผลตลอดชีพ ชำระทันทีบนเชนด้วย USDC ภูมิภาคที่ถูกจำกัด เช่น สหรัฐอเมริกา/แคนาดา ใช้งานไม่ได้
- [A2 仅提及无数字] **tagline**｜platform_translations（dydx，th）｜命中词：th:แบ่งรายได้, th:รายได้｜แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ แบ่งรายได้แนะนำและชำระทันทีบนเชนด้วย USDC

### dydx（dex）· es

- [A1 含数字] **description**｜platform_translations（dydx，es）｜命中词：es:comision, es:recomendacion, es:repart｜Plataforma descentralizada de trading de perpetuos. Su programa de recomendación reparte entre un 30 % y un 50 % de las comisiones taker de los recomendados, de por vida y con liquidación instantánea en cadena en USDC. Las regiones restringidas, como EE. UU. y Canadá, no pueden usarla.
- [A2 仅提及无数字] **tagline**｜platform_translations（dydx，es）｜命中词：es:recomendacion, es:ingresos por｜Plataforma descentralizada de trading de perpetuos, con ingresos por recomendación liquidados al instante en cadena en USDC.

### dydx（dex）· fr

- [A1 含数字] **description**｜platform_translations（dydx，fr）｜命中词：fr:parrainage｜Plateforme décentralisée de trading de contrats perpétuels. Son programme de parrainage partage de 30 % à 50 % des frais taker des filleuls, à vie, avec un règlement instantané on-chain en USDC. Les régions restreintes, comme les États-Unis et le Canada, ne peuvent pas l'utiliser.
- [A2 仅提及无数字] **tagline**｜platform_translations（dydx，fr）｜命中词：fr:parrainage｜Plateforme décentralisée de trading de contrats perpétuels, dont les revenus de parrainage sont réglés instantanément on-chain en USDC.

### jupiter（dex）· zh-CN

- [A1 含数字] **description**｜platforms.slug=jupiter（基础行）｜命中词：zh:分成, zh:推荐计划, zh:推荐奖励｜Solana 生态去中心化交易聚合器；链上推荐计划由钱包自助开通，推荐人自设最高 1% 兑换费分成；另有 Jupiter 卡推荐奖励。
- [A1 含数字] **description**｜platform_translations（jupiter，zh-CN）｜命中词：zh:分成, zh:推荐计划, zh:推荐奖励｜Solana 生态去中心化交易聚合器；链上推荐计划由钱包自助开通，推荐人自设最高 1% 兑换费分成；另有 Jupiter 卡推荐奖励。
- [A2 仅提及无数字] **tagline**｜platforms.slug=jupiter（基础行）｜命中词：zh:推荐计划｜Solana 生态去中心化交易聚合器，链上推荐计划钱包自助开通。
- [A2 仅提及无数字] **tagline**｜platform_translations（jupiter，zh-CN）｜命中词：zh:推荐计划｜Solana 生态去中心化交易聚合器，链上推荐计划钱包自助开通。

### jupiter（dex）· zh-TW

- [A1 含数字] **description**｜platform_translations（jupiter，zh-TW）｜命中词：zh:分成, zh:推薦計劃, zh:推薦獎勵｜Solana 生態去中心化交易聚合器；鏈上推薦計劃由錢包自助開通，推薦人自設最高 1% 兌換費分成；另有 Jupiter 卡推薦獎勵。
- [A2 仅提及无数字] **tagline**｜platform_translations（jupiter，zh-TW）｜命中词：zh:推薦計劃｜Solana 生態去中心化交易聚合器，鏈上推薦計劃錢包自助開通。

### jupiter（dex）· en

- [A1 含数字] **description**｜platform_translations（jupiter，en）｜命中词：en:referral, en:referrer｜A decentralized exchange aggregator on Solana; its on-chain referral program is opened self-serve from a wallet, with the referrer setting up to 1% of swap fees; a Jupiter Card referral program also exists.
- [A2 仅提及无数字] **tagline**｜platform_translations（jupiter，en）｜命中词：zh:推荐计划｜Solana 生态去中心化交易聚合器，链上推荐计划钱包自助开通。

### jupiter（dex）· ko

- [A1 含数字] **description**｜platform_translations（jupiter，ko）｜命中词：ko:추천인, ko:추천 보상, ko:추천 프로그램, ko:수수료｜Solana 생태계의 탈중앙화 거래 애그리게이터입니다. 온체인 추천 프로그램은 지갑에서 직접 개설할 수 있으며, 추천인이 최대 1%의 교환 수수료 배분을 직접 설정합니다. Jupiter 카드 추천 보상도 있습니다.
- [A2 仅提及无数字] **tagline**｜platform_translations（jupiter，ko）｜命中词：ko:추천 프로그램｜Solana 생태계의 탈중앙화 거래 애그리게이터, 온체인 추천 프로그램은 지갑에서 직접 개설.

### jupiter（dex）· ja

- [A1 含数字] **description**｜platform_translations（jupiter，ja）｜命中词：ja:紹介プログラム｜オンチェーンの紹介プログラムはウォレットからセルフサービスで開設でき、紹介者が最大1%のスワップ手数料配分を自分で設定します。
- [A2 仅提及无数字] **tagline**｜platform_translations（jupiter，ja）｜命中词：ja:紹介プログラム｜オンチェーンの紹介プログラムはウォレットからセルフサービスで開設できます。

### jupiter（dex）· ar

- [A1 含数字] **description**｜platform_translations（jupiter，ar）｜命中词：ar:برنامج الإحالة, ar:الإحالة｜مجمّع تداول لامركزي ضمن منظومة Solana. يُفتح برنامج الإحالة على السلسلة ذاتيًا من المحفظة، ويحدد المُحيل بنفسه حصة تصل إلى 1% من رسوم المبادلة. وهناك أيضًا مكافآت إحالة لبطاقة Jupiter.
- [A2 仅提及无数字] **tagline**｜platform_translations（jupiter，ar）｜命中词：ar:برنامج الإحالة, ar:الإحالة｜مجمّع تداول لامركزي ضمن منظومة Solana، وبرنامج الإحالة على السلسلة يُفتح ذاتيًا من المحفظة.

### jupiter（dex）· th

- [A1 含数字] **description**｜platform_translations（jupiter，th）｜命中词：th:โปรแกรมแนะนำ, th:ส่วนแบ่งค่าธรรมเนียม, th:รางวัลแนะนำ｜ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana โปรแกรมแนะนำบนเชนเปิดใช้เองได้จากกระเป๋าเงิน ผู้แนะนำกำหนดส่วนแบ่งค่าธรรมเนียมสวอปเองได้สูงสุด 1% และยังมีรางวัลแนะนำสำหรับบัตร Jupiter อีกด้วย
- [A2 仅提及无数字] **tagline**｜platform_translations（jupiter，th）｜命中词：th:โปรแกรมแนะนำ｜ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana โปรแกรมแนะนำบนเชนเปิดใช้เองได้จากกระเป๋าเงิน

### jupiter（dex）· es

- [A1 含数字] **description**｜platform_translations（jupiter，es）｜命中词：es:comision, es:recomendacion｜Agregador de exchanges descentralizados del ecosistema de Solana. Su programa de recomendación en cadena se activa desde la billetera, y cada recomendante fija su propia participación de hasta el 1 % en la comisión de intercambio. También hay recompensas por recomendar la Jupiter Card.
- [A2 仅提及无数字] **tagline**｜platform_translations（jupiter，es）｜命中词：es:recomendacion｜Agregador de exchanges descentralizados del ecosistema de Solana, con un programa de recomendación en cadena que se activa desde la billetera.

### jupiter（dex）· fr

- [A1 含数字] **description**｜platform_translations（jupiter，fr）｜命中词：fr:parrainage｜Agrégateur d'échanges décentralisés de l'écosystème Solana. Son programme de parrainage on-chain s'active en libre-service depuis un portefeuille, chaque parrain fixant lui-même sa part, jusqu'à 1 %, des frais d'échange. Il existe aussi des récompenses de parrainage pour la Jupiter Card.
- [A2 仅提及无数字] **tagline**｜platform_translations（jupiter，fr）｜命中词：fr:parrainage｜Agrégateur d'échanges décentralisés de l'écosystème Solana, avec un programme de parrainage on-chain activé en libre-service depuis le portefeuille.

### lighter（dex）· zh-CN

- [A1 含数字] **description**｜platforms.slug=lighter（基础行）｜命中词：zh:分成, zh:推荐计划｜基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线；推荐计划 2026 年 7 月 28 日上线，分成最高 30%。
- [A1 含数字] **description**｜platform_translations（lighter，zh-CN）｜命中词：zh:分成, zh:推荐计划｜基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线；推荐计划 2026 年 7 月 28 日上线，分成最高 30%。
- [A1 含数字] **tagline**｜platforms.slug=lighter（基础行）｜命中词：zh:分成｜零知识证明二层永续与现货去中心化交易平台，推荐分成最高 30%。
- [A1 含数字] **tagline**｜platform_translations（lighter，zh-CN）｜命中词：zh:分成｜零知识证明二层永续与现货去中心化交易平台，推荐分成最高 30%。

### lighter（dex）· zh-TW

- [A1 含数字] **description**｜platform_translations（lighter，zh-TW）｜命中词：zh:分成, zh:推薦計劃｜基於自研二層網絡的零知識證明永續與現貨去中心化交易平台，2025 年 10 月主網上線；推薦計劃 2026 年 7 月 28 日上線，分成最高 30%。
- [A1 含数字] **tagline**｜platform_translations（lighter，zh-TW）｜命中词：zh:分成｜零知識證明二層永續與現貨去中心化交易平台，推薦分成最高 30%。

### lighter（dex）· en

- [A1 含数字] **description**｜platform_translations（lighter，en）｜命中词：en:referral｜A zero-knowledge perpetuals and spot DEX on its own Layer 2, live on mainnet since October 1, 2025; its referral program launched July 28, 2026, paying up to 30% of referred users' gross fees.
- [A1 含数字] **tagline**｜platform_translations（lighter，en）｜命中词：zh:分成｜零知识证明二层永续与现货去中心化交易平台，推荐分成最高 30%。

### lighter（dex）· ko

- [A1 含数字] **description**｜platform_translations（lighter，ko）｜命中词：ko:추천 프로그램, ko:수익 배분｜자체 개발한 레이어 2 네트워크 기반의 영지식 증명 무기한·현물 탈중앙화 거래 플랫폼으로, 2025년 10월 메인넷이 출시되었습니다. 추천 프로그램은 2026년 7월 28일에 출시되었으며 수익 배분은 최대 30%입니다.
- [A1 含数字] **tagline**｜platform_translations（lighter，ko）｜命中词：ko:추천 수익, ko:수익 배분｜영지식 증명 레이어 2 무기한·현물 탈중앙화 거래 플랫폼, 추천 수익 배분 최대 30%.

### lighter（dex）· ja

- [A1 含数字] **description**｜platform_translations（lighter，ja）｜命中词：ja:紹介プログラム, ja:収益配分｜紹介プログラムは2026年7月28日に開始され、収益配分は最大30%です。
- [A1 含数字] **tagline**｜platform_translations（lighter，ja）｜命中词：ja:紹介収益｜紹介収益の配分は最大30%。

### lighter（dex）· ar

- [A1 含数字] **description**｜platform_translations（lighter，ar）｜命中词：ar:برنامج الإحالة, ar:الإحالة｜منصة تداول لامركزية للعقود الدائمة والتداول الفوري مبنية على شبكة طبقة ثانية خاصة بها باستخدام إثباتات المعرفة الصفرية؛ وأُطلقت شبكتها الرئيسية في أكتوبر 2025. وأُطلق برنامج الإحالة فيها في 28 يوليو 2026، وتصل حصة العائدات إلى 30%.
- [A1 含数字] **tagline**｜platform_translations（lighter，ar）｜命中词：ar:الإحالة｜منصة تداول لامركزية للعقود الدائمة والتداول الفوري على الطبقة الثانية بإثباتات المعرفة الصفرية، وحصة عائدات الإحالة تصل إلى 30%.

### lighter（dex）· th

- [A1 含数字] **description**｜platform_translations（lighter，th）｜命中词：th:โปรแกรมแนะนำ, th:แบ่งรายได้, th:รายได้｜แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุและสปอตแบบกระจายศูนย์ที่สร้างบนเครือข่ายเลเยอร์ 2 ที่พัฒนาขึ้นเองโดยใช้ Zero-Knowledge Proof เมนเน็ตเปิดตัวในเดือนตุลาคม 2025 โปรแกรมแนะนำเปิดตัวเมื่อ 28 กรกฎาคม 2026 แบ่งรายได้สูงสุด 30%
- [A1 含数字] **tagline**｜platform_translations（lighter，th）｜命中词：th:แบ่งรายได้, th:รายได้｜แพลตฟอร์มเทรดแบบกระจายศูนย์สำหรับสัญญาไม่จำกัดอายุและสปอตบนเลเยอร์ 2 แบบ Zero-Knowledge แบ่งรายได้แนะนำสูงสุด 30%

### lighter（dex）· es

- [A1 含数字] **description**｜platform_translations（lighter，es）｜命中词：es:recomendacion｜Plataforma descentralizada de trading de perpetuos y al contado construida sobre su propia red de capa 2 con pruebas de conocimiento cero; su red principal se lanzó en octubre de 2025. Su programa de recomendación se lanzó el 28 de julio de 2026, con una participación en los ingresos de hasta el 30 %.
- [A1 含数字] **tagline**｜platform_translations（lighter，es）｜命中词：es:recomendacion, es:ingresos por｜Plataforma descentralizada de trading de perpetuos y al contado en capa 2 de conocimiento cero, con una participación en los ingresos por recomendación de hasta el 30 %.

### lighter（dex）· fr

- [A1 含数字] **description**｜platform_translations（lighter，fr）｜命中词：fr:parrainage, fr:part des revenus｜Plateforme décentralisée de trading de contrats perpétuels et au comptant construite sur son propre réseau de couche 2 utilisant des preuves à divulgation nulle de connaissance ; son réseau principal a été lancé en octobre 2025. Son programme de parrainage a été lancé le 28 juillet 2026, avec une part des revenus pouvant atteindre 30 %.
- [A1 含数字] **tagline**｜platform_translations（lighter，fr）｜命中词：fr:parrainage, fr:part des revenus｜Plateforme décentralisée de trading de contrats perpétuels et au comptant en couche 2 à connaissance nulle, avec une part des revenus de parrainage pouvant atteindre 30 %.

### paradex（dex）· zh-CN

- [A1 含数字] **description**｜platforms.slug=paradex（基础行）｜命中词：zh:分成, zh:联盟计划｜Starknet 生态永续合约去中心化交易平台，2023 年上线；第二季联盟计划最高 25% taker 费分成 + 最高 25% XP 加成。
- [A1 含数字] **description**｜platform_translations（paradex，zh-CN）｜命中词：zh:分成, zh:联盟计划｜Starknet 生态永续合约去中心化交易平台，2023 年上线；第二季联盟计划最高 25% taker 费分成 + 最高 25% XP 加成。
- [A1 含数字] **tagline**｜platforms.slug=paradex（基础行）｜命中词：zh:联盟计划｜Starknet 生态永续合约去中心化交易平台，第二季联盟计划最高 25%。
- [A1 含数字] **tagline**｜platform_translations（paradex，zh-CN）｜命中词：zh:联盟计划｜Starknet 生态永续合约去中心化交易平台，第二季联盟计划最高 25%。

### paradex（dex）· zh-TW

- [A1 含数字] **description**｜platform_translations（paradex，zh-TW）｜命中词：zh:分成, zh:聯盟計劃｜Starknet 生態永續合約去中心化交易平台，2023 年上線；第二季聯盟計劃最高 25% taker 費分成 + 最高 25% XP 加成。
- [A1 含数字] **tagline**｜platform_translations（paradex，zh-TW）｜命中词：zh:聯盟計劃｜Starknet 生態永續合約去中心化交易平台，第二季聯盟計劃最高 25%。

### paradex（dex）· en

- [A1 含数字] **description**｜platform_translations（paradex，en）｜命中词：en:affiliate｜A perpetuals DEX in the Starknet ecosystem, live since 2023; its Season 2 affiliate program pays up to 25% of referred taker fees plus up to a 25% XP bonus.
- [A1 含数字] **tagline**｜platform_translations（paradex，en）｜命中词：zh:联盟计划｜Starknet 生态永续合约去中心化交易平台，第二季联盟计划最高 25%。

### paradex（dex）· ko

- [A1 含数字] **description**｜platform_translations（paradex，ko）｜命中词：ko:제휴, ko:수수료｜Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼으로, 2023년에 출시되었습니다. 시즌 2 제휴 프로그램은 taker 수수료 최대 25%와 XP 부스트 최대 25%를 제공합니다.
- [A1 含数字] **tagline**｜platform_translations（paradex，ko）｜命中词：ko:제휴｜Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼, 시즌 2 제휴 프로그램 최대 25%.

### paradex（dex）· ja

- [A1 含数字] **description**｜platform_translations（paradex，ja）｜命中词：ja:アフィリエイト｜シーズン2アフィリエイトプログラムは、taker手数料の最大25%と、XPブースト最大25%を提供します。
- [A1 含数字] **tagline**｜platform_translations（paradex，ja）｜命中词：ja:アフィリエイト｜シーズン2アフィリエイトプログラムは最大25%。

### paradex（dex）· ar

- [A1 含数字] **description**｜platform_translations（paradex，ar）｜命中词：ar:الشركاء, ar:التابعين｜منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، أُطلقت في عام 2023. يقدم برنامج الشركاء التابعين للموسم الثاني فيها ما يصل إلى 25% من رسوم taker، إضافة إلى تعزيز XP بنسبة تصل إلى 25%.
- [A1 含数字] **tagline**｜platform_translations（paradex，ar）｜命中词：ar:الشركاء, ar:التابعين｜منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، وبرنامج الشركاء التابعين للموسم الثاني يصل إلى 25%.

### paradex（dex）· th

- [A1 含数字] **description**｜platform_translations（paradex，th）｜命中词：th:โปรแกรมพันธมิตร, th:ส่วนแบ่งค่าธรรมเนียม｜แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet เปิดตัวในปี 2023 โปรแกรมพันธมิตรซีซัน 2 ให้ส่วนแบ่งค่าธรรมเนียม taker สูงสุด 25% และโบนัส XP เพิ่มสูงสุด 25%
- [A1 含数字] **tagline**｜platform_translations（paradex，th）｜命中词：th:โปรแกรมพันธมิตร｜แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet โปรแกรมพันธมิตรซีซัน 2 สูงสุด 25%

### paradex（dex）· es

- [A1 含数字] **description**｜platform_translations（paradex，es）｜命中词：es:comision, es:afiliado｜Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, lanzada en 2023. Su programa de afiliados de la Temporada 2 ofrece hasta un 25 % de las comisiones taker más un impulso de XP de hasta el 25 %.
- [A1 含数字] **tagline**｜platform_translations（paradex，es）｜命中词：es:afiliado｜Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, con un programa de afiliados de la Temporada 2 de hasta el 25 %.

### paradex（dex）· fr

- [A1 含数字] **description**｜platform_translations（paradex，fr）｜命中词：fr:affiliation｜Plateforme décentralisée de trading de contrats perpétuels de l'écosystème Starknet, lancée en 2023. Son programme d'affiliation de la Saison 2 offre jusqu'à 25 % des frais taker, plus un bonus d'XP pouvant atteindre 25 %.
- [A1 含数字] **tagline**｜platform_translations（paradex，fr）｜命中词：fr:affiliation｜Plateforme décentralisée de trading de contrats perpétuels de l'écosystème Starknet, avec un programme d'affiliation de la Saison 2 pouvant atteindre 25 %.

## 3. A 清单 · FAQ Q1（`…是什么？`答案 = 介绍复述）

共 81 行（9 家 × 9 语言，全部命中，无一漏网）。行 id 形如 `faq-<slug>-<locale>-1`，问题为“<平台>是什么？”（各语言译文）。答案与 §2 介绍同源，改写时须与介绍同步。

- [A1 含数字] **bingx**（cex）｜`platform_faqs.id=faq-bingx-zh-CN-1`｜zh-CN｜命中词：zh:返佣｜2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长；全球合作伙伴计划返佣最高 50%，每日结算。
- [A1 含数字] **bingx**（cex）｜`platform_faqs.id=faq-bingx-zh-TW-1`｜zh-TW｜命中词：zh:返佣｜2018 年成立的全球加密資產交易平台，以跟單交易與合約交易見長；全球合作夥伴計劃返佣最高 50%，每日結算。
- [A1 含数字] **bingx**（cex）｜`platform_faqs.id=faq-bingx-en-1`｜en｜命中词：en:commission, fr:commission｜A global crypto trading platform founded in 2018, known for copy trading and futures trading. Its global partner program pays up to 50% in commission, settled daily.
- [A1 含数字] **bingx**（cex）｜`platform_faqs.id=faq-bingx-ko-1`｜ko｜命中词：ko:수수료, ko:파트너 프로그램｜2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 카피 트레이딩과 선물 거래로 잘 알려져 있습니다. 글로벌 파트너 프로그램은 최대 50%의 수수료를 매일 정산해 지급합니다.
- [A1 含数字] **bingx**（cex）｜`platform_faqs.id=faq-bingx-ja-1`｜ja｜命中词：ja:報酬｜グローバルパートナープログラムの報酬は最大50%で、毎日決済されます。
- [A1 含数字] **bingx**（cex）｜`platform_faqs.id=faq-bingx-ar-1`｜ar｜命中词：ar:عمولة, ar:الشركاء｜منصة تداول عملات رقمية عالمية تأسست في عام 2018، معروفة بنسخ التداول وتداول العقود. يدفع برنامج الشركاء العالميين لها عمولة تصل إلى 50%، وتُسوَّى يوميًا.
- [A1 含数字] **bingx**（cex）｜`platform_faqs.id=faq-bingx-th-1`｜th｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 โดดเด่นด้านคัดลอกการเทรดและเทรดฟิวเจอร์ส โปรแกรมพาร์ตเนอร์ทั่วโลกจ่ายค่าคอมมิชชันสูงสุด 50% เคลียร์ยอดทุกวัน
- [A1 含数字] **bingx**（cex）｜`platform_faqs.id=faq-bingx-es-1`｜es｜命中词：es:comision｜Plataforma global de trading de criptomonedas fundada en 2018, destacada en copy trading y trading de futuros. Su programa global de socios paga hasta un 50 % de comisión, con liquidación diaria.
- [A1 含数字] **bingx**（cex）｜`platform_faqs.id=faq-bingx-fr-1`｜fr｜命中词：en:commission, fr:commission｜Plateforme mondiale de trading de crypto-actifs fondée en 2018, réputée pour le copy trading et le trading de contrats à terme. Son programme mondial de partenaires verse jusqu'à 50 % de commission, avec un règlement quotidien.
- [A1 含数字] **coinex**（cex）｜`platform_faqs.id=faq-coinex-zh-CN-1`｜zh-CN｜命中词：zh:返佣｜2017 年成立的全球加密资产交易平台；大使计划分银/金/钻石三档，返佣 40%/45%/50%，每日 USDT 结算。
- [A1 含数字] **coinex**（cex）｜`platform_faqs.id=faq-coinex-zh-TW-1`｜zh-TW｜命中词：zh:返佣｜2017 年成立的全球加密資產交易平台；大使計劃分銀/金/鑽石三檔，返佣 40%/45%/50%，每日 USDT 結算。
- [A1 含数字] **coinex**（cex）｜`platform_faqs.id=faq-coinex-en-1`｜en｜命中词：en:commission, fr:commission｜A global crypto trading platform founded in 2017. Its ambassador program has three tiers — Silver, Gold and Diamond — paying 40%, 45% and 50% in commission, settled daily in USDT.
- [A1 含数字] **coinex**（cex）｜`platform_faqs.id=faq-coinex-ko-1`｜ko｜命中词：ko:수수료｜2017년에 설립된 글로벌 암호화폐 거래 플랫폼입니다. 앰배서더 프로그램은 실버/골드/다이아몬드 3개 등급으로 나뉘며 40%/45%/50%의 수수료를 매일 USDT로 정산해 지급합니다.
- [A1 含数字] **coinex**（cex）｜`platform_faqs.id=faq-coinex-ja-1`｜ja｜命中词：ja:報酬｜アンバサダープログラムはシルバー/ゴールド/ダイヤモンドの3段階で、報酬は40%/45%/50%、毎日USDTで決済されます。
- [A1 含数字] **coinex**（cex）｜`platform_faqs.id=faq-coinex-ar-1`｜ar｜命中词：ar:عمولة｜منصة تداول عملات رقمية عالمية تأسست في عام 2017. يتكون برنامج السفراء فيها من ثلاث فئات — الفضية والذهبية والماسية — ويدفع عمولة بنسبة 40% و45% و50%، وتُسوَّى يوميًا بعملة USDT.
- [A1 含数字] **coinex**（cex）｜`platform_faqs.id=faq-coinex-th-1`｜th｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2017 โปรแกรมแอมบาสเดอร์แบ่งเป็น 3 ระดับ เงิน/ทอง/เพชร จ่ายค่าคอมมิชชัน 40%/45%/50% เคลียร์ยอดรายวันด้วย USDT
- [A1 含数字] **coinex**（cex）｜`platform_faqs.id=faq-coinex-es-1`｜es｜命中词：es:comision｜Plataforma global de trading de criptomonedas fundada en 2017. Su programa de embajadores tiene tres niveles —Plata, Oro y Diamante— que pagan un 40 %, un 45 % y un 50 % de comisión, con liquidación diaria en USDT.
- [A1 含数字] **coinex**（cex）｜`platform_faqs.id=faq-coinex-fr-1`｜fr｜命中词：en:commission, fr:commission｜Plateforme mondiale de trading de crypto-actifs fondée en 2017. Son programme d'ambassadeurs compte trois niveaux — Argent, Or et Diamant — versant 40 %, 45 % et 50 % de commission, réglée quotidiennement en USDT.
- [A1 含数字] **htx**（cex）｜`platform_faqs.id=faq-htx-zh-CN-1`｜zh-CN｜命中词：zh:返佣, zh:联盟计划｜原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台；联盟计划分 8 级，返佣最高 60%。
- [A1 含数字] **htx**（cex）｜`platform_faqs.id=faq-htx-zh-TW-1`｜zh-TW｜命中词：zh:返佣, zh:聯盟計劃｜原火幣（Huobi），2023 年 9 月更名為 HTX 的全球加密資產交易平台；聯盟計劃分 8 級，返佣最高 60%。
- [A1 含数字] **htx**（cex）｜`platform_faqs.id=faq-htx-en-1`｜en｜命中词：en:commission, en:affiliate, fr:commission｜A global crypto trading platform formerly known as Huobi, renamed HTX in September 2023. Its affiliate program has 8 tiers and pays up to 60% in commission.
- [A1 含数字] **htx**（cex）｜`platform_faqs.id=faq-htx-ko-1`｜ko｜命中词：ko:제휴, ko:수수료｜후오비(Huobi)에서 2023년 9월 HTX로 이름을 바꾼 글로벌 암호화폐 거래 플랫폼입니다. 제휴 프로그램은 8개 등급으로 나뉘며 최대 60%의 수수료를 지급합니다.
- [A1 含数字] **htx**（cex）｜`platform_faqs.id=faq-htx-ja-1`｜ja｜命中词：ja:アフィリエイト, ja:報酬｜アフィリエイトプログラムは8段階に分かれ、報酬は最大60%です。
- [A1 含数字] **htx**（cex）｜`platform_faqs.id=faq-htx-ar-1`｜ar｜命中词：ar:عمولة, ar:الشركاء, ar:التابعين｜منصة تداول عملات رقمية عالمية كانت تُعرف باسم هووبي (Huobi)، وأعيدت تسميتها إلى HTX في سبتمبر 2023. يتكون برنامج الشركاء التابعين لها من 8 مستويات ويدفع عمولة تصل إلى 60%.
- [A1 含数字] **htx**（cex）｜`platform_faqs.id=faq-htx-th-1`｜th｜命中词：th:คอมมิชชัน, th:โปรแกรมพันธมิตร｜แพลตฟอร์มเทรดคริปโตระดับโลก เดิมคือ Huobi (ฮั่วปี้) เปลี่ยนชื่อเป็น HTX ในเดือนกันยายน 2023 โปรแกรมพันธมิตรแบ่งเป็น 8 ระดับ จ่ายค่าคอมมิชชันสูงสุด 60%
- [A1 含数字] **htx**（cex）｜`platform_faqs.id=faq-htx-es-1`｜es｜命中词：es:comision, es:afiliado｜Plataforma global de trading de criptomonedas antes conocida como Huobi, rebautizada como HTX en septiembre de 2023. Su programa de afiliados tiene 8 niveles y paga hasta un 60 % de comisión.
- [A1 含数字] **htx**（cex）｜`platform_faqs.id=faq-htx-fr-1`｜fr｜命中词：en:commission, fr:commission, fr:affiliation｜Plateforme mondiale de trading de crypto-actifs anciennement connue sous le nom de Huobi, rebaptisée HTX en septembre 2023. Son programme d'affiliation compte 8 niveaux et verse jusqu'à 60 % de commission.
- [A1 含数字] **mexc**（cex）｜`platform_faqs.id=faq-mexc-zh-CN-1`｜zh-CN｜命中词：zh:返佣, zh:联盟计划, zh:次级联盟｜成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面；联盟计划返佣最高 70%，另有 10% 次级联盟奖励。
- [A1 含数字] **mexc**（cex）｜`platform_faqs.id=faq-mexc-zh-TW-1`｜zh-TW｜命中词：zh:返佣, zh:聯盟計劃, zh:次級聯盟｜成立於 2018 年的全球化加密資產交易平台，提供現貨、合約等交易服務，支援多語種介面；聯盟計劃返佣最高 70%，另有 10% 次級聯盟獎勵。
- [A1 含数字] **mexc**（cex）｜`platform_faqs.id=faq-mexc-en-1`｜en｜命中词：en:commission, en:affiliate, fr:commission｜A global crypto trading platform founded in 2018, offering spot and futures trading with a multilingual interface. Its affiliate program pays up to 70% in commission, plus a 10% sub-affiliate reward.
- [A1 含数字] **mexc**（cex）｜`platform_faqs.id=faq-mexc-ko-1`｜ko｜命中词：ko:제휴, ko:수수료, ko:하위 제휴｜2018년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 현물 및 선물 거래를 제공하고 다국어 인터페이스를 지원합니다. 제휴 프로그램은 최대 70%의 수수료를 지급하며, 하위 제휴 보너스 10%가 추가로 제공됩니다.
- [A1 含数字] **mexc**（cex）｜`platform_faqs.id=faq-mexc-ja-1`｜ja｜命中词：ja:アフィリエイト, ja:報酬｜アフィリエイトプログラムは最大70%の報酬で、さらに10%のサブアフィリエイト報酬があります。
- [A1 含数字] **mexc**（cex）｜`platform_faqs.id=faq-mexc-ar-1`｜ar｜命中词：ar:عمولة, ar:الشركاء, ar:التابعين｜منصة تداول عملات رقمية عالمية تأسست في عام 2018، تقدم التداول الفوري والعقود الآجلة بواجهة متعددة اللغات. يدفع برنامج الشركاء التابعين لها عمولة تصل إلى 70%، إضافة إلى مكافأة شركاء فرعيين بنسبة 10%.
- [A1 含数字] **mexc**（cex）｜`platform_faqs.id=faq-mexc-th-1`｜th｜命中词：th:คอมมิชชัน, th:โปรแกรมพันธมิตร｜แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2018 ให้บริการเทรดสปอตและฟิวเจอร์สพร้อมอินเทอร์เฟซหลายภาษา โปรแกรมพันธมิตรจ่ายค่าคอมมิชชันสูงสุด 70% พร้อมโบนัสพันธมิตรย่อยอีก 10%
- [A1 含数字] **mexc**（cex）｜`platform_faqs.id=faq-mexc-es-1`｜es｜命中词：es:comision, es:afiliado｜Plataforma global de trading de criptomonedas fundada en 2018, con trading al contado y de futuros e interfaz multilingüe. Su programa de afiliados paga hasta un 70 % de comisión, más un 10 % adicional por subafiliados.
- [A1 含数字] **mexc**（cex）｜`platform_faqs.id=faq-mexc-fr-1`｜fr｜命中词：en:commission, fr:commission, fr:affiliation｜Plateforme mondiale de trading de crypto-actifs fondée en 2018, proposant du trading au comptant et sur contrats à terme avec une interface multilingue. Son programme d'affiliation verse jusqu'à 70 % de commission, plus une récompense de sous-affiliation de 10 %.
- [A1 含数字] **phemex**（cex）｜`platform_faqs.id=faq-phemex-zh-CN-1`｜zh-CN｜命中词：zh:返佣, zh:次级联盟｜2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明；合作者计划返佣 30%–60%（按 vePT 持有量分档），另有 10% 次级联盟奖励。
- [A1 含数字] **phemex**（cex）｜`platform_faqs.id=faq-phemex-zh-TW-1`｜zh-TW｜命中词：zh:返佣, zh:次級聯盟｜2019 年成立的全球加密資產交易平台，擁有 1,000 萬以上用戶與 100% 儲備證明；合作者計劃返佣 30%–60%（按 vePT 持有量分檔），另有 10% 次級聯盟獎勵。
- [A1 含数字] **phemex**（cex）｜`platform_faqs.id=faq-phemex-en-1`｜en｜命中词：en:commission, en:affiliate, fr:commission｜A global crypto trading platform founded in 2019, with over 10 million users and 100% proof of reserves. Its partner program pays 30%–60% in commission (tiered by vePT holdings), plus a 10% sub-affiliate reward. It suffered a security incident of around $85 million in January 2025.
- [A1 含数字] **phemex**（cex）｜`platform_faqs.id=faq-phemex-ko-1`｜ko｜命中词：ko:제휴, ko:수수료, ko:하위 제휴, ko:파트너 프로그램｜2019년에 설립된 글로벌 암호화폐 거래 플랫폼으로, 사용자 1,000만 명 이상과 100% 준비금 증명을 보유하고 있습니다. 파트너 프로그램은 vePT 보유량에 따라 등급이 나뉘며 30%–60%의 수수료를 지급하고, 하위 제휴 보너스 10%가 추가로 제공됩니다. 2025년 1월에는 약 8,500만 달러 규모의 보안 사고가 있었습니다.
- [A1 含数字] **phemex**（cex）｜`platform_faqs.id=faq-phemex-ja-1`｜ja｜命中词：ja:アフィリエイト, ja:報酬｜パートナープログラムの報酬は30%〜60%（vePT保有量による段階制）で、さらに10%のサブアフィリエイト報酬があります。
- [A1 含数字] **phemex**（cex）｜`platform_faqs.id=faq-phemex-ar-1`｜ar｜命中词：ar:عمولة, ar:الشركاء｜منصة تداول عملات رقمية عالمية تأسست في عام 2019، تضم أكثر من 10 ملايين مستخدم وتقدم إثبات احتياطيات بنسبة 100%. يدفع برنامج الشركاء فيها عمولة تتراوح بين 30% و60% (حسب فئة حيازة vePT)، إضافة إلى مكافأة شركاء فرعيين بنسبة 10%. وقد تعرضت لحادث أمني بقيمة نحو 85 مليون دولار في يناير 2025.
- [A1 含数字] **phemex**（cex）｜`platform_faqs.id=faq-phemex-th-1`｜th｜命中词：th:คอมมิชชัน｜แพลตฟอร์มเทรดคริปโตระดับโลกที่ก่อตั้งในปี 2019 มีผู้ใช้มากกว่า 10 ล้านคนและมีหลักฐานเงินสำรอง 100% โปรแกรมพาร์ตเนอร์จ่ายค่าคอมมิชชัน 30%–60% (แบ่งระดับตามปริมาณ vePT ที่ถือ) พร้อมโบนัสพันธมิตรย่อยอีก 10% เคยเกิดเหตุการณ์ด้านความปลอดภัยมูลค่าประมาณ 85 ล้านดอลลาร์ในเดือนมกราคม 2025
- [A1 含数字] **phemex**（cex）｜`platform_faqs.id=faq-phemex-es-1`｜es｜命中词：es:comision, es:afiliado｜Plataforma global de trading de criptomonedas fundada en 2019, con más de 10 millones de usuarios y una prueba de reservas del 100 %. Su programa de socios paga entre un 30 % y un 60 % de comisión (por niveles según las tenencias de vePT), más un 10 % adicional por subafiliados. En enero de 2025 sufrió un incidente de seguridad de unos 85 millones de dólares.
- [A1 含数字] **phemex**（cex）｜`platform_faqs.id=faq-phemex-fr-1`｜fr｜命中词：en:commission, fr:commission, fr:affiliation｜Plateforme mondiale de trading de crypto-actifs fondée en 2019, comptant plus de 10 millions d'utilisateurs et une preuve de réserves de 100 %. Son programme de partenaires verse de 30 % à 60 % de commission (par paliers selon les avoirs en vePT), plus une récompense de sous-affiliation de 10 %. Elle a subi un incident de sécurité d'environ 85 millions de dollars en janvier 2025.
- [A1 含数字] **dydx**（dex）｜`platform_faqs.id=faq-dydx-zh-CN-1`｜zh-CN｜命中词：zh:分成, zh:推荐计划｜去中心化永续合约交易平台；推荐计划按被推荐人 taker 费 30%–50% 分成，终身有效，链上 USDC 即时结算；美国/加拿大等受限地区不可用。
- [A1 含数字] **dydx**（dex）｜`platform_faqs.id=faq-dydx-zh-TW-1`｜zh-TW｜命中词：zh:分成, zh:推薦計劃｜去中心化永續合約交易平台；推薦計劃按被推薦人 taker 費 30%–50% 分成，終身有效，鏈上 USDC 即時結算；美國/加拿大等受限地區不可用。
- [A1 含数字] **dydx**（dex）｜`platform_faqs.id=faq-dydx-en-1`｜en｜命中词：en:referral｜A decentralized perpetuals trading platform. Its referral program shares 30%–50% of referees' taker fees, valid for life and settled instantly on-chain in USDC. Restricted regions such as the US and Canada cannot use it.
- [A1 含数字] **dydx**（dex）｜`platform_faqs.id=faq-dydx-ko-1`｜ko｜命中词：ko:추천인, ko:추천 프로그램, ko:수수료｜탈중앙화 무기한 선물 거래 플랫폼입니다. 추천 프로그램은 피추천인의 taker 수수료 중 30%–50%를 평생 나누며, 온체인 USDC로 즉시 정산됩니다. 미국/캐나다 등 제한 지역에서는 이용할 수 없습니다.
- [A1 含数字] **dydx**（dex）｜`platform_faqs.id=faq-dydx-ja-1`｜ja｜命中词：ja:紹介プログラム｜紹介プログラムは、紹介されたユーザーのtaker手数料の30%〜50%を分け合い、終身有効で、オンチェーンのUSDCで即時決済されます。
- [A1 含数字] **dydx**（dex）｜`platform_faqs.id=faq-dydx-ar-1`｜ar｜命中词：ar:برنامج الإحالة, ar:الإحالة｜منصة تداول عقود دائمة لامركزية. يشارك برنامج الإحالة فيها بنسبة 30%–50% من رسوم taker للمحالين، ويبقى ساريًا مدى الحياة، ويُسوَّى فورًا على السلسلة بعملة USDC. ولا يمكن استخدامها في المناطق المقيدة مثل الولايات المتحدة وكندا.
- [A1 含数字] **dydx**（dex）｜`platform_faqs.id=faq-dydx-th-1`｜th｜命中词：th:โปรแกรมแนะนำ｜แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ โปรแกรมแนะนำแบ่งค่าธรรมเนียม taker ของผู้ถูกแนะนำ 30%–50% มีผลตลอดชีพ ชำระทันทีบนเชนด้วย USDC ภูมิภาคที่ถูกจำกัด เช่น สหรัฐอเมริกา/แคนาดา ใช้งานไม่ได้
- [A1 含数字] **dydx**（dex）｜`platform_faqs.id=faq-dydx-es-1`｜es｜命中词：es:comision, es:recomendacion, es:repart｜Plataforma descentralizada de trading de perpetuos. Su programa de recomendación reparte entre un 30 % y un 50 % de las comisiones taker de los recomendados, de por vida y con liquidación instantánea en cadena en USDC. Las regiones restringidas, como EE. UU. y Canadá, no pueden usarla.
- [A1 含数字] **dydx**（dex）｜`platform_faqs.id=faq-dydx-fr-1`｜fr｜命中词：fr:parrainage｜Plateforme décentralisée de trading de contrats perpétuels. Son programme de parrainage partage de 30 % à 50 % des frais taker des filleuls, à vie, avec un règlement instantané on-chain en USDC. Les régions restreintes, comme les États-Unis et le Canada, ne peuvent pas l'utiliser.
- [A1 含数字] **jupiter**（dex）｜`platform_faqs.id=faq-jupiter-zh-CN-1`｜zh-CN｜命中词：zh:分成, zh:推荐计划, zh:推荐奖励｜Solana 生态去中心化交易聚合器；链上推荐计划由钱包自助开通，推荐人自设最高 1% 兑换费分成；另有 Jupiter 卡推荐奖励。
- [A1 含数字] **jupiter**（dex）｜`platform_faqs.id=faq-jupiter-zh-TW-1`｜zh-TW｜命中词：zh:分成, zh:推薦計劃, zh:推薦獎勵｜Solana 生態去中心化交易聚合器；鏈上推薦計劃由錢包自助開通，推薦人自設最高 1% 兌換費分成；另有 Jupiter 卡推薦獎勵。
- [A1 含数字] **jupiter**（dex）｜`platform_faqs.id=faq-jupiter-en-1`｜en｜命中词：en:referral, en:referrer, en:fee share｜A decentralized exchange aggregator in the Solana ecosystem. Its on-chain referral program is opened self-serve from a wallet, with referrers setting their own swap-fee share of up to 1%. There are also referral rewards for the Jupiter Card.
- [A1 含数字] **jupiter**（dex）｜`platform_faqs.id=faq-jupiter-ko-1`｜ko｜命中词：ko:추천인, ko:추천 보상, ko:추천 프로그램, ko:수수료｜Solana 생태계의 탈중앙화 거래 애그리게이터입니다. 온체인 추천 프로그램은 지갑에서 직접 개설할 수 있으며, 추천인이 최대 1%의 교환 수수료 배분을 직접 설정합니다. Jupiter 카드 추천 보상도 있습니다.
- [A1 含数字] **jupiter**（dex）｜`platform_faqs.id=faq-jupiter-ja-1`｜ja｜命中词：ja:紹介プログラム｜オンチェーンの紹介プログラムはウォレットからセルフサービスで開設でき、紹介者が最大1%のスワップ手数料配分を自分で設定します。
- [A1 含数字] **jupiter**（dex）｜`platform_faqs.id=faq-jupiter-ar-1`｜ar｜命中词：ar:برنامج الإحالة, ar:الإحالة｜مجمّع تداول لامركزي ضمن منظومة Solana. يُفتح برنامج الإحالة على السلسلة ذاتيًا من المحفظة، ويحدد المُحيل بنفسه حصة تصل إلى 1% من رسوم المبادلة. وهناك أيضًا مكافآت إحالة لبطاقة Jupiter.
- [A1 含数字] **jupiter**（dex）｜`platform_faqs.id=faq-jupiter-th-1`｜th｜命中词：th:โปรแกรมแนะนำ, th:ส่วนแบ่งค่าธรรมเนียม, th:รางวัลแนะนำ｜ตัวรวบรวมการเทรดแบบกระจายศูนย์ในระบบนิเวศ Solana โปรแกรมแนะนำบนเชนเปิดใช้เองได้จากกระเป๋าเงิน ผู้แนะนำกำหนดส่วนแบ่งค่าธรรมเนียมสวอปเองได้สูงสุด 1% และยังมีรางวัลแนะนำสำหรับบัตร Jupiter อีกด้วย
- [A1 含数字] **jupiter**（dex）｜`platform_faqs.id=faq-jupiter-es-1`｜es｜命中词：es:comision, es:recomendacion｜Agregador de exchanges descentralizados del ecosistema de Solana. Su programa de recomendación en cadena se activa desde la billetera, y cada recomendante fija su propia participación de hasta el 1 % en la comisión de intercambio. También hay recompensas por recomendar la Jupiter Card.
- [A1 含数字] **jupiter**（dex）｜`platform_faqs.id=faq-jupiter-fr-1`｜fr｜命中词：fr:parrainage｜Agrégateur d'échanges décentralisés de l'écosystème Solana. Son programme de parrainage on-chain s'active en libre-service depuis un portefeuille, chaque parrain fixant lui-même sa part, jusqu'à 1 %, des frais d'échange. Il existe aussi des récompenses de parrainage pour la Jupiter Card.
- [A1 含数字] **lighter**（dex）｜`platform_faqs.id=faq-lighter-zh-CN-1`｜zh-CN｜命中词：zh:分成, zh:推荐计划｜基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线；推荐计划 2026 年 7 月 28 日上线，分成最高 30%。
- [A1 含数字] **lighter**（dex）｜`platform_faqs.id=faq-lighter-zh-TW-1`｜zh-TW｜命中词：zh:分成, zh:推薦計劃｜基於自研二層網絡的零知識證明永續與現貨去中心化交易平台，2025 年 10 月主網上線；推薦計劃 2026 年 7 月 28 日上線，分成最高 30%。
- [A1 含数字] **lighter**（dex）｜`platform_faqs.id=faq-lighter-en-1`｜en｜命中词：en:referral, en:revenue share｜A decentralized perpetuals and spot trading platform built on its own Layer 2 network using zero-knowledge proofs; its mainnet launched in October 2025. Its referral program launched on 28 July 2026, with revenue share of up to 30%.
- [A1 含数字] **lighter**（dex）｜`platform_faqs.id=faq-lighter-ko-1`｜ko｜命中词：ko:추천 프로그램, ko:수익 배분｜자체 개발한 레이어 2 네트워크 기반의 영지식 증명 무기한·현물 탈중앙화 거래 플랫폼으로, 2025년 10월 메인넷이 출시되었습니다. 추천 프로그램은 2026년 7월 28일에 출시되었으며 수익 배분은 최대 30%입니다.
- [A1 含数字] **lighter**（dex）｜`platform_faqs.id=faq-lighter-ja-1`｜ja｜命中词：ja:紹介プログラム, ja:収益配分｜紹介プログラムは2026年7月28日に開始され、収益配分は最大30%です。
- [A1 含数字] **lighter**（dex）｜`platform_faqs.id=faq-lighter-ar-1`｜ar｜命中词：ar:برنامج الإحالة, ar:الإحالة｜منصة تداول لامركزية للعقود الدائمة والتداول الفوري مبنية على شبكة طبقة ثانية خاصة بها باستخدام إثباتات المعرفة الصفرية؛ وأُطلقت شبكتها الرئيسية في أكتوبر 2025. وأُطلق برنامج الإحالة فيها في 28 يوليو 2026، وتصل حصة العائدات إلى 30%.
- [A1 含数字] **lighter**（dex）｜`platform_faqs.id=faq-lighter-th-1`｜th｜命中词：th:โปรแกรมแนะนำ, th:แบ่งรายได้, th:รายได้｜แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุและสปอตแบบกระจายศูนย์ที่สร้างบนเครือข่ายเลเยอร์ 2 ที่พัฒนาขึ้นเองโดยใช้ Zero-Knowledge Proof เมนเน็ตเปิดตัวในเดือนตุลาคม 2025 โปรแกรมแนะนำเปิดตัวเมื่อ 28 กรกฎาคม 2026 แบ่งรายได้สูงสุด 30%
- [A1 含数字] **lighter**（dex）｜`platform_faqs.id=faq-lighter-es-1`｜es｜命中词：es:recomendacion｜Plataforma descentralizada de trading de perpetuos y al contado construida sobre su propia red de capa 2 con pruebas de conocimiento cero; su red principal se lanzó en octubre de 2025. Su programa de recomendación se lanzó el 28 de julio de 2026, con una participación en los ingresos de hasta el 30 %.
- [A1 含数字] **lighter**（dex）｜`platform_faqs.id=faq-lighter-fr-1`｜fr｜命中词：fr:parrainage, fr:part des revenus｜Plateforme décentralisée de trading de contrats perpétuels et au comptant construite sur son propre réseau de couche 2 utilisant des preuves à divulgation nulle de connaissance ; son réseau principal a été lancé en octobre 2025. Son programme de parrainage a été lancé le 28 juillet 2026, avec une part des revenus pouvant atteindre 30 %.
- [A1 含数字] **paradex**（dex）｜`platform_faqs.id=faq-paradex-zh-CN-1`｜zh-CN｜命中词：zh:分成, zh:联盟计划｜Starknet 生态永续合约去中心化交易平台，2023 年上线；第二季联盟计划最高 25% taker 费分成 + 最高 25% XP 加成。
- [A1 含数字] **paradex**（dex）｜`platform_faqs.id=faq-paradex-zh-TW-1`｜zh-TW｜命中词：zh:分成, zh:聯盟計劃｜Starknet 生態永續合約去中心化交易平台，2023 年上線；第二季聯盟計劃最高 25% taker 費分成 + 最高 25% XP 加成。
- [A1 含数字] **paradex**（dex）｜`platform_faqs.id=faq-paradex-en-1`｜en｜命中词：en:affiliate｜A decentralized perpetuals trading platform in the Starknet ecosystem, launched in 2023. Its Season 2 affiliate program offers up to 25% of taker fees plus up to a 25% XP boost.
- [A1 含数字] **paradex**（dex）｜`platform_faqs.id=faq-paradex-ko-1`｜ko｜命中词：ko:제휴, ko:수수료｜Starknet 생태계의 무기한 선물 탈중앙화 거래 플랫폼으로, 2023년에 출시되었습니다. 시즌 2 제휴 프로그램은 taker 수수료 최대 25%와 XP 부스트 최대 25%를 제공합니다.
- [A1 含数字] **paradex**（dex）｜`platform_faqs.id=faq-paradex-ja-1`｜ja｜命中词：ja:アフィリエイト｜シーズン2アフィリエイトプログラムは、taker手数料の最大25%と、XPブースト最大25%を提供します。
- [A1 含数字] **paradex**（dex）｜`platform_faqs.id=faq-paradex-ar-1`｜ar｜命中词：ar:الشركاء, ar:التابعين｜منصة تداول عقود دائمة لامركزية ضمن منظومة Starknet، أُطلقت في عام 2023. يقدم برنامج الشركاء التابعين للموسم الثاني فيها ما يصل إلى 25% من رسوم taker، إضافة إلى تعزيز XP بنسبة تصل إلى 25%.
- [A1 含数字] **paradex**（dex）｜`platform_faqs.id=faq-paradex-th-1`｜th｜命中词：th:โปรแกรมพันธมิตร, th:ส่วนแบ่งค่าธรรมเนียม｜แพลตฟอร์มเทรดสัญญาไม่จำกัดอายุแบบกระจายศูนย์ในระบบนิเวศ Starknet เปิดตัวในปี 2023 โปรแกรมพันธมิตรซีซัน 2 ให้ส่วนแบ่งค่าธรรมเนียม taker สูงสุด 25% และโบนัส XP เพิ่มสูงสุด 25%
- [A1 含数字] **paradex**（dex）｜`platform_faqs.id=faq-paradex-es-1`｜es｜命中词：es:comision, es:afiliado｜Plataforma descentralizada de trading de perpetuos del ecosistema de Starknet, lanzada en 2023. Su programa de afiliados de la Temporada 2 ofrece hasta un 25 % de las comisiones taker más un impulso de XP de hasta el 25 %.
- [A1 含数字] **paradex**（dex）｜`platform_faqs.id=faq-paradex-fr-1`｜fr｜命中词：fr:affiliation｜Plateforme décentralisée de trading de contrats perpétuels de l'écosystème Starknet, lancée en 2023. Son programme d'affiliation de la Saison 2 offre jusqu'à 25 % des frais taker, plus un bonus d'XP pouvant atteindre 25 %.

## 4. C 复核 · 奖励卡（platform_rewards）

命中 184 行（title/body/terms/badge），按平台分布：

- jupiter：36 行
- aster：21 行
- lighter：18 行
- okx：13 行
- binance：12 行
- gmx：12 行
- hyperliquid：10 行
- coinex：9 行
- dydx：9 行
- cwallet：8 行
- htx：6 行
- coinbase：5 行
- imtoken：4 行
- upbit：4 行
- 1inch：3 行
- bingx：3 行
- mexc：3 行
- pancakeswap：3 行
- bybit：2 行
- paradex：2 行
- uniswap：1 行

**结论：无推荐人佣金比例。** 命中词分三类，均不属于本次清理口径：

1. **用户向手续费返还/折扣**（主体）：en `rebate`、es `reembolso`、fr `remise/remboursement`、ar `استرداد`、ja `還元/リベート`、ko `리베이트`、th `เงินคืน`、zh `返现`——如 Binance 新用户任务“$100 手续费返还券”、Aster 新用户“5% 手续费返还”、GMX/Hyperliquid 新用户手续费折扣、MEXC/BingX 终身 20% 手续费折扣、OKX“首笔交易全额返还/返现卡”、Cwallet 10 USDC 手续费返还券、Lighter 受邀新用户 10% 手续费返还（LIT，每周一）。这些是 2026-11-27 23:47 决定保留的“用户向欢迎奖励”口径。

2. **持卡消费返现**：Jupiter 卡 2% 返现（en/fr `cashback`、ja `キャッシュバック`、ko `캐시백`、zh `返现`，9 语言 × 4 字段 = 36 行中的大头）与 CoinEx“返现券”（zh 2 行）。

3. **提及 referral 的 20 行**（逐条如下）：全部是用户侧奖励或否定表述，无推荐人佣金数字——

   - **1inch**｜`platform_rewards.id=rw-1inch-en`｜en｜terms｜The official website and help center have no public refer-a-friend page; the old referral link format belongs to a retired program.
   - **1inch**｜`platform_rewards.id=rw-1inch-ar`｜ar｜terms｜لا توجد صفحة عامة لدعوة الأصدقاء على الموقع الرسمي أو مركز المساعدة؛ وصيغة رابط الإحالة القديمة تخص برنامجًا متقاعدًا.
   - **1inch**｜`platform_rewards.id=rw-1inch-fr`｜fr｜terms｜Le site officiel et le centre d'aide n'ont pas de page publique de parrainage ; l'ancien format de lien de parrainage appartient à un programme retiré.
   - **bybit**｜`platform_rewards.id=rw-bybit-en`｜en｜body｜New-player welcome gift of up to 5,100 USDT for completing sign-up, deposit and trading tasks, plus referral tasks worth up to 250 USDT. Rewards are mostly trading credit/vouchers and cannot be withdrawn directly.
   - **bybit**｜`platform_rewards.id=rw-bybit-fr`｜fr｜body｜Cadeau de bienvenue pour les nouveaux joueurs jusqu'à 5 100 USDT en accomplissant des tâches d'inscription, de dépôt et de trading, plus des tâches de parrainage jusqu'à 250 USDT. Les récompenses sont surtout du crédit de trading ou des bons, non retirables directement.
   - **coinbase**｜`platform_rewards.id=rw-coinbase-zh-CN`｜zh-CN｜body｜新用户首笔购买 ≥50 美元，可随机获得 10 至 2,000 美元 BTC（99% 为 10 至 100 美元）；另有推荐奖励：买 15 美元得 20 美元 BTC。
   - **coinbase**｜`platform_rewards.id=rw-coinbase-zh-TW`｜zh-TW｜body｜新用戶首筆購買 ≥50 美元，可隨機獲得 10 至 2,000 美元 BTC（99% 為 10 至 100 美元）；另有推薦獎勵：買 15 美元得 20 美元 BTC。
   - **coinbase**｜`platform_rewards.id=rw-coinbase-en`｜en｜body｜New users who make a first purchase of $50 or more receive a random reward of $10 to $2,000 in BTC (99% get $10–$100). Referral bonus: buy $15, get $20 in BTC.
   - **coinbase**｜`platform_rewards.id=rw-coinbase-ar`｜ar｜body｜يحصل المستخدمون الجدد الذين يجرون أول عملية شراء بقيمة 50 دولارًا أو أكثر على مكافأة عشوائية تتراوح بين 10 و2,000 دولار بعملة BTC (99% يحصلون على 10–100 دولار). مكافأة الإحالة: اشترِ بقيمة 15 دولارًا واحصل على 20 دولارًا بعملة BTC.
   - **coinbase**｜`platform_rewards.id=rw-coinbase-fr`｜fr｜body｜Les nouveaux utilisateurs qui effectuent un premier achat de 50 dollars ou plus reçoivent une récompense aléatoire de 10 à 2 000 dollars en BTC (99 % reçoivent 10 à 100 dollars). Bonus de parrainage : achetez pour 15 dollars et recevez 20 dollars en BTC.
   - **imtoken**｜`platform_rewards.id=rw-imtoken-en`｜en｜terms｜imToken states officially that it does not claim airdrops on users' behalf and publishes no airdrop tutorials; the wallet itself has no referral or points program.
   - **imtoken**｜`platform_rewards.id=rw-imtoken-es`｜es｜terms｜imToken declara oficialmente que no reclama airdrops en nombre de los usuarios ni publica tutoriales sobre ellos; la billetera en sí no tiene programa de recomendación ni de puntos.
   - **imtoken**｜`platform_rewards.id=rw-imtoken-fr`｜fr｜terms｜imToken déclare officiellement ne pas réclamer d'airdrops au nom des utilisateurs et ne pas publier de tutoriels à ce sujet ; le portefeuille lui-même n'a ni programme de parrainage ni programme de points.
   - **pancakeswap**｜`platform_rewards.id=rw-pancakeswap-en`｜en｜body｜The previous rewards program has been archived and taken offline. There is currently no public new-user gift or referral event.
   - **pancakeswap**｜`platform_rewards.id=rw-pancakeswap-es`｜es｜body｜El programa de recompensas anterior ha sido archivado y retirado. Actualmente no hay ningún regalo público para usuarios nuevos ni evento de recomendación.
   - **pancakeswap**｜`platform_rewards.id=rw-pancakeswap-fr`｜fr｜body｜L'ancien programme de récompenses a été archivé et retiré. Il n'y a actuellement aucun cadeau public pour nouveaux utilisateurs ni événement de parrainage.
   - **upbit**｜`platform_rewards.id=rw-upbit-en`｜en｜body｜Limited-time event: RLUSD trading, deposit and referral rewards totalling 52,301.26 XRP + 25,000 RLUSD. There is no standing sign-up bonus.
   - **upbit**｜`platform_rewards.id=rw-upbit-ko`｜ko｜body｜한정 이벤트: RLUSD 거래, 입금, 추천 보상으로 총 52,301.26 XRP + 25,000 RLUSD를 지급합니다. 상시 가입 보너스는 없습니다.
   - **upbit**｜`platform_rewards.id=rw-upbit-ar`｜ar｜body｜حدث لفترة محدودة: مكافآت تداول RLUSD والإيداع والإحالة بإجمالي 52,301.26 XRP + 25,000 RLUSD. ولا توجد مكافأة تسجيل دائمة.
   - **upbit**｜`platform_rewards.id=rw-upbit-fr`｜fr｜body｜Événement à durée limitée : récompenses de trading, de dépôt et de parrainage RLUSD pour un total de 52 301,26 XRP + 25 000 RLUSD. Il n'y a pas de bonus d'inscription permanent.

   - 其中 1inch（ar/en/fr terms）与 imToken（en/es/fr terms）、PancakeSwap（en/es/fr body）为**否定表述**（无公开邀请页 / 无推荐计划 / 旧计划已退役）；Coinbase（ar/en/fr/zh-CN/zh-TW body）“推荐奖励：买 $15 得 $20 BTC”、Bybit（en/fr body）“推荐任务最高 250 USDT”、Upbit（ar/en/fr/ko body）限时活动“推荐奖励”是**被推荐人/新用户一侧**的奖励。

**边界提醒**：zh `返现`在奖励卡出现 12 行（CoinEx 2、Jupiter 8、OKX 2），但现有测试断言（`tests/f-group-round2.test.ts` I2 与 `tests/i-group-rewards-completion.test.ts` BANNED 正则）均**未包含“返现”**，只禁 返佣/佣金/分成/联盟/推荐人/推荐计划/次级——即测试会放行这些行。若用户要求站内零“返”字，奖励卡也须改词，否则不在本次范围。

## 5. B 待决策 · FAQ Q2 模板披露句（252 行）

每家平台 Q2（`您是否可以使用X？`）答案均为统一模板，含一句 Affiliate 披露，无数字。28 家 × 9 语言 = 252 行，行 id `faq-<slug>-<locale>-2`。

### 5.1 九语言模板原文（各 1 条，28 家共用）

- **zh-CN**：仅限18+合规地区用户。本页包含联盟佣金链接，但不影响平台的独立客观排名。请遵守当地法律法规。
- **zh-TW**：僅限18+合規地區用戶。本頁包含聯盟佣金連結，但不影響平台的獨立客觀排名。請遵守當地法律法規。
- **en**：Only for users aged 18+ in compliant regions. This page contains affiliate commission links, which do not affect the platform's independent, objective ranking. Please follow your local laws and regulations.
- **ko**：18세 이상이며 규정을 준수하는 지역의 사용자만 이용할 수 있습니다. 이 페이지에는 제휴 수수료 링크가 포함되어 있지만, 플랫폼의 독립적이고 객관적인 순위에는 영향을 주지 않습니다. 현지 법규를 준수해 주세요.
- **ja**：18歳以上で、法令を遵守する地域のユーザーのみ利用できます。本ページにはアフィリエイトリンクが含まれていますが、プラットフォームの独立した客観的なランキングには影響しません。現地の法令を遵守してください。
- **ar**：للمستخدمين البالغين 18 عامًا فأكثر في المناطق المتوافقة مع القوانين فقط. تحتوي هذه الصفحة على روابط عمولة تابعة، لكنها لا تؤثر على التصنيف المستقل والموضوعي للمنصة. يُرجى الالتزام بالقوانين واللوائح المحلية。
- **th**：สำหรับผู้ใช้ที่มีอายุ 18 ปีขึ้นไปในพื้นที่ที่ถูกต้องตามกฎหมายเท่านั้น หน้านี้มีลิงก์ค่าคอมมิชชันพันธมิตร แต่ไม่มีผลต่อการจัดอันดับที่เป็นอิสระและเป็นกลางของแพลตฟอร์ม โปรดปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น
- **es**：Solo para usuarios mayores de 18 años en regiones donde su uso es legal. Esta página contiene enlaces de comisión de afiliados, que no afectan la clasificación independiente y objetiva de la plataforma. Respeta las leyes y normativas locales.
- **fr**：Uniquement pour les utilisateurs de 18 ans et plus dans les régions conformes. Cette page contient des liens de commission d'affiliation, qui n'affectent pas le classement indépendant et objectif de la plateforme. Veuillez respecter les lois et réglementations locales.

### 5.2 决策点

- 该句是**本站 Affiliate 链接的合规披露**（说明本页含推广链接、但不影响独立排名），不是某平台的返佣数字；删掉会失去披露，留着则站内仍有“佣金/commission”字样。

- 两处测试把该句钉死为精确断言，改动须同步改测试：`tests/i18n-a-platform.test.ts:171-179`（Q2 全平台统一新格式）与 `tests/j-group-content-enrichment.test.ts:112`，断言 zh-CN 答案逐字等于模板句。

- 种子同源：`database/seed-platform-faqs.sql`（810 条 INSERT OR REPLACE，含全部 30 家 × 9 语言 × 3 条 FAQ）与 `database/migration-022-content-enrichment.sql`（§2，378 条 INSERT OR REPLACE）都含该模板句；若决定删除，两文件须同步改，否则重跑种子会恢复。


### 5.3 252 行对照（slug × locale → 行 id）

| 平台 | 分类 | zh-CN | zh-TW | en | ko | ja | ar | th | es | fr |
|---|---|---|---|---|---|---|---|---|---|---|
| 1inch | dex | `faq-1inch-zh-CN-2` | `faq-1inch-zh-TW-2` | `faq-1inch-en-2` | `faq-1inch-ko-2` | `faq-1inch-ja-2` | `faq-1inch-ar-2` | `faq-1inch-th-2` | `faq-1inch-es-2` | `faq-1inch-fr-2` |
| aster | dex | `faq-aster-zh-CN-2` | `faq-aster-zh-TW-2` | `faq-aster-en-2` | `faq-aster-ko-2` | `faq-aster-ja-2` | `faq-aster-ar-2` | `faq-aster-th-2` | `faq-aster-es-2` | `faq-aster-fr-2` |
| binance | cex | `faq-binance-zh-CN-2` | `faq-binance-zh-TW-2` | `faq-binance-en-2` | `faq-binance-ko-2` | `faq-binance-ja-2` | `faq-binance-ar-2` | `faq-binance-th-2` | `faq-binance-es-2` | `faq-binance-fr-2` |
| bingx | cex | `faq-bingx-zh-CN-2` | `faq-bingx-zh-TW-2` | `faq-bingx-en-2` | `faq-bingx-ko-2` | `faq-bingx-ja-2` | `faq-bingx-ar-2` | `faq-bingx-th-2` | `faq-bingx-es-2` | `faq-bingx-fr-2` |
| bitget | cex | `faq-bitget-zh-CN-2` | `faq-bitget-zh-TW-2` | `faq-bitget-en-2` | `faq-bitget-ko-2` | `faq-bitget-ja-2` | `faq-bitget-ar-2` | `faq-bitget-th-2` | `faq-bitget-es-2` | `faq-bitget-fr-2` |
| bybit | cex | `faq-bybit-zh-CN-2` | `faq-bybit-zh-TW-2` | `faq-bybit-en-2` | `faq-bybit-ko-2` | `faq-bybit-ja-2` | `faq-bybit-ar-2` | `faq-bybit-th-2` | `faq-bybit-es-2` | `faq-bybit-fr-2` |
| coinbase | cex | `faq-coinbase-zh-CN-2` | `faq-coinbase-zh-TW-2` | `faq-coinbase-en-2` | `faq-coinbase-ko-2` | `faq-coinbase-ja-2` | `faq-coinbase-ar-2` | `faq-coinbase-th-2` | `faq-coinbase-es-2` | `faq-coinbase-fr-2` |
| coinex | cex | `faq-coinex-zh-CN-2` | `faq-coinex-zh-TW-2` | `faq-coinex-en-2` | `faq-coinex-ko-2` | `faq-coinex-ja-2` | `faq-coinex-ar-2` | `faq-coinex-th-2` | `faq-coinex-es-2` | `faq-coinex-fr-2` |
| cwallet | cex | `faq-cwallet-zh-CN-2` | `faq-cwallet-zh-TW-2` | `faq-cwallet-en-2` | `faq-cwallet-ko-2` | `faq-cwallet-ja-2` | `faq-cwallet-ar-2` | `faq-cwallet-th-2` | `faq-cwallet-es-2` | `faq-cwallet-fr-2` |
| dydx | dex | `faq-dydx-zh-CN-2` | `faq-dydx-zh-TW-2` | `faq-dydx-en-2` | `faq-dydx-ko-2` | `faq-dydx-ja-2` | `faq-dydx-ar-2` | `faq-dydx-th-2` | `faq-dydx-es-2` | `faq-dydx-fr-2` |
| gate-io | cex | `faq-gate-io-zh-CN-2` | `faq-gate-io-zh-TW-2` | `faq-gate-io-en-2` | `faq-gate-io-ko-2` | `faq-gate-io-ja-2` | `faq-gate-io-ar-2` | `faq-gate-io-th-2` | `faq-gate-io-es-2` | `faq-gate-io-fr-2` |
| gmx | dex | `faq-gmx-zh-CN-2` | `faq-gmx-zh-TW-2` | `faq-gmx-en-2` | `faq-gmx-ko-2` | `faq-gmx-ja-2` | `faq-gmx-ar-2` | `faq-gmx-th-2` | `faq-gmx-es-2` | `faq-gmx-fr-2` |
| htx | cex | `faq-htx-zh-CN-2` | `faq-htx-zh-TW-2` | `faq-htx-en-2` | `faq-htx-ko-2` | `faq-htx-ja-2` | `faq-htx-ar-2` | `faq-htx-th-2` | `faq-htx-es-2` | `faq-htx-fr-2` |
| hyperliquid | dex | `faq-hyperliquid-zh-CN-2` | `faq-hyperliquid-zh-TW-2` | `faq-hyperliquid-en-2` | `faq-hyperliquid-ko-2` | `faq-hyperliquid-ja-2` | `faq-hyperliquid-ar-2` | `faq-hyperliquid-th-2` | `faq-hyperliquid-es-2` | `faq-hyperliquid-fr-2` |
| imtoken | dex | `faq-imtoken-zh-CN-2` | `faq-imtoken-zh-TW-2` | `faq-imtoken-en-2` | `faq-imtoken-ko-2` | `faq-imtoken-ja-2` | `faq-imtoken-ar-2` | `faq-imtoken-th-2` | `faq-imtoken-es-2` | `faq-imtoken-fr-2` |
| jupiter | dex | `faq-jupiter-zh-CN-2` | `faq-jupiter-zh-TW-2` | `faq-jupiter-en-2` | `faq-jupiter-ko-2` | `faq-jupiter-ja-2` | `faq-jupiter-ar-2` | `faq-jupiter-th-2` | `faq-jupiter-es-2` | `faq-jupiter-fr-2` |
| kraken | cex | `faq-kraken-zh-CN-2` | `faq-kraken-zh-TW-2` | `faq-kraken-en-2` | `faq-kraken-ko-2` | `faq-kraken-ja-2` | `faq-kraken-ar-2` | `faq-kraken-th-2` | `faq-kraken-es-2` | `faq-kraken-fr-2` |
| kucoin | cex | `faq-kucoin-zh-CN-2` | `faq-kucoin-zh-TW-2` | `faq-kucoin-en-2` | `faq-kucoin-ko-2` | `faq-kucoin-ja-2` | `faq-kucoin-ar-2` | `faq-kucoin-th-2` | `faq-kucoin-es-2` | `faq-kucoin-fr-2` |
| lighter | dex | `faq-lighter-zh-CN-2` | `faq-lighter-zh-TW-2` | `faq-lighter-en-2` | `faq-lighter-ko-2` | `faq-lighter-ja-2` | `faq-lighter-ar-2` | `faq-lighter-th-2` | `faq-lighter-es-2` | `faq-lighter-fr-2` |
| metamask | dex | `faq-metamask-zh-CN-2` | `faq-metamask-zh-TW-2` | `faq-metamask-en-2` | `faq-metamask-ko-2` | `faq-metamask-ja-2` | `faq-metamask-ar-2` | `faq-metamask-th-2` | `faq-metamask-es-2` | `faq-metamask-fr-2` |
| mexc | cex | `faq-mexc-zh-CN-2` | `faq-mexc-zh-TW-2` | `faq-mexc-en-2` | `faq-mexc-ko-2` | `faq-mexc-ja-2` | `faq-mexc-ar-2` | `faq-mexc-th-2` | `faq-mexc-es-2` | `faq-mexc-fr-2` |
| okx | cex | `faq-okx-zh-CN-2` | `faq-okx-zh-TW-2` | `faq-okx-en-2` | `faq-okx-ko-2` | `faq-okx-ja-2` | `faq-okx-ar-2` | `faq-okx-th-2` | `faq-okx-es-2` | `faq-okx-fr-2` |
| pancakeswap | dex | `faq-pancakeswap-zh-CN-2` | `faq-pancakeswap-zh-TW-2` | `faq-pancakeswap-en-2` | `faq-pancakeswap-ko-2` | `faq-pancakeswap-ja-2` | `faq-pancakeswap-ar-2` | `faq-pancakeswap-th-2` | `faq-pancakeswap-es-2` | `faq-pancakeswap-fr-2` |
| paradex | dex | `faq-paradex-zh-CN-2` | `faq-paradex-zh-TW-2` | `faq-paradex-en-2` | `faq-paradex-ko-2` | `faq-paradex-ja-2` | `faq-paradex-ar-2` | `faq-paradex-th-2` | `faq-paradex-es-2` | `faq-paradex-fr-2` |
| phemex | cex | `faq-phemex-zh-CN-2` | `faq-phemex-zh-TW-2` | `faq-phemex-en-2` | `faq-phemex-ko-2` | `faq-phemex-ja-2` | `faq-phemex-ar-2` | `faq-phemex-th-2` | `faq-phemex-es-2` | `faq-phemex-fr-2` |
| tokenpocket | dex | `faq-tokenpocket-zh-CN-2` | `faq-tokenpocket-zh-TW-2` | `faq-tokenpocket-en-2` | `faq-tokenpocket-ko-2` | `faq-tokenpocket-ja-2` | `faq-tokenpocket-ar-2` | `faq-tokenpocket-th-2` | `faq-tokenpocket-es-2` | `faq-tokenpocket-fr-2` |
| uniswap | dex | `faq-uniswap-zh-CN-2` | `faq-uniswap-zh-TW-2` | `faq-uniswap-en-2` | `faq-uniswap-ko-2` | `faq-uniswap-ja-2` | `faq-uniswap-ar-2` | `faq-uniswap-th-2` | `faq-uniswap-es-2` | `faq-uniswap-fr-2` |
| upbit | cex | `faq-upbit-zh-CN-2` | `faq-upbit-zh-TW-2` | `faq-upbit-en-2` | `faq-upbit-ko-2` | `faq-upbit-ja-2` | `faq-upbit-ar-2` | `faq-upbit-th-2` | `faq-upbit-es-2` | `faq-upbit-fr-2` |

## 6. 代码与种子命中（前台可见文案 vs 仅测试/文档/注释）

### 6.1 前台可见或可达的旧口径副本（改写组须同步处理，否则回退/重跑即恢复）


**① `lib/data/platforms.ts`（本地种子源，seedIfEmpty 用）——CEX/DEX 17 行**：`lib/d1.ts:11,50` 的 `seedIfEmpty` 在 D1 为空时用此文件种子平台表；`lib/content.ts:358` 每次服务端读数前调用。命中行：

- L512：mexc description：联盟计划返佣最高 70%，另有 10% 次级联盟奖励
- L524：htx tagline：联盟返佣最高 60%
- L526：htx description：联盟计划分 8 级，返佣最高 60%
- L538：bingx tagline：联盟返佣最高 50%
- L540：bingx description：全球合作伙伴计划返佣最高 50%，每日结算
- L552：coinex tagline：大使计划返佣最高 50%，每日 USDT 结算
- L554：coinex description：返佣 40%/45%/50%
- L569：phemex tagline：合作者返佣最高 60%
- L571：phemex description：返佣 30%–60%（vePT 分档），另有 10% 次级联盟奖励
- L586：dydx tagline：链上 USDC 即时结算推荐分成
- L588：dydx description：推荐计划按被推荐人 taker 费 30%–50% 分成
- L603：jupiter tagline：链上推荐计划钱包自助开通
- L605：jupiter description：推荐人自设最高 1% 兑换费分成
- L620：lighter tagline：推荐分成最高 30%
- L622：lighter description：推荐计划 2026 年 7 月 28 日上线，分成最高 30%
- L637：paradex tagline：第二季联盟计划最高 25%
- L639：paradex description：最高 25% taker 费分成 + 最高 25% XP 加成
  另有赌场行 L654–711（duelbits、rollbit、gamdom、sportsbet、fortunejack，见附录）。

**② `database/seed.sql` L58–71**：9 家 CEX/DEX 的 zh-CN tagline/description 原文（与 `platforms` 基础行同源，`INSERT … ON CONFLICT (slug) DO NOTHING`），另含 5 家赌场行 L67–71。

**③ `database/migration-022-content-enrichment.sql`**：§1 新 14 家介绍九语言（112 条 `INSERT OR IGNORE INTO platform_translations`，不覆盖已改行）与 §2 FAQ 378 条（`INSERT OR REPLACE INTO platform_faqs`——**重跑会覆盖已改写的 Q1/Q2 答案**，风险最高）。含返佣句的行号（去重后）：L31、39、47、55、63、71、87、135、145、148、172、175、199、202、226、229、253、256、280、283、307、334、337、361。

**④ `database/seed-expansion-candidates-20261127.sql`**：平台行 `INSERT OR IGNORE`（L46 起，14 家）+ FAQ 84 条 `INSERT OR REPLACE` + 奖励 28 条 `INSERT OR REPLACE`；文件头 L36 注释自述“含 MEXC‘联盟计划返佣最高 70%’等返佣表述”。含返佣句的行号：L47、50、53、56、59、63、66、69、72、88、207、209、211、213、215、217、219、223。

**⑤ `database/seed-platform-faqs.sql`**：810 条 `INSERT OR REPLACE INTO platform_faqs`（30 家 × 9 语言 × 3 条），命中 121 行，全部是 Q2 模板披露句（§5），无 Q1 返佣答案。

**⑥ 奖励旧口径种子（仅作回退风险记录，不在本次清理范围）**：`database/seed-platform-rewards-20261127.sql`（261 条 `INSERT OR REPLACE`，文件头自述“整库重跑种子会把上述行覆盖回旧返佣口径，重跑后必须重放 migration-021”）与 `database/migration-021-rewards-completion.sql`（75 行命中，均为已改写后的用户向奖励文案，如 Binance 手续费返还券）。


### 6.2 前台读取路径（决定哪些副本必须改）

- `lib/content.ts:366-391 mapPlatformRow`：tagline 取 `t_tagline || tagline`；description 取 `t_description || localizePlatformDescription(slug, description, locale)`。即：已发布翻译行优先；无翻译行时回退 `lib/platform-i18n.ts` 代码表，再回退英文，最后回退中文原文（`platforms.description`）。

- `lib/platform-i18n.ts`：**干净，0 命中**。且 9 家涉事平台在该代码表里**无条目**（全表 27 家，均为扩容前平台），即回退时直接落到中文原文——删除翻译行会立刻让返佣中文重现，改写组不要用“删行”方式清理。

- `lib/detail-sections.ts`：**干净，0 命中**（词表含 返佣/佣金/分成/rebate/commission/affiliate/referral/cashback/推荐/邀请）。类别模板（CEX/DEX/Casino）与 6 家逐家覆盖（dydx、jupiter、lighter、paradex、rollbit、phemex 各一区九语言）均无返佣词。

- `locales/*.json`：仅 `platform.affiliateNote`（9 语言全有，站内推广链接披露）与 `footer.legal_affiliate-disclosure`（页标题）含 Affiliate 字样，属站内披露，非平台返佣数字。

- `lib/legal-content.ts:449-463`：`affiliate-disclosure` 法务页九语言文案，含“本站可能获得合作方支付的佣金”（站内披露，非平台返佣数字，边界见 §8）。

- `app/admin/platforms/rewards/page.tsx:249,264`：后台奖励表单提示文本，本身就是禁写口径（“返佣 / 佣金分成计划不在前台展示，请勿写入”），不是命中。

- `app/`、`lib/`、`components/` 其余 243 处 grep 命中：几乎全是 `affiliate_url` 字段名、Affiliate 点击/结算后台文案与注释，无前台返佣文案。


### 6.3 仅测试/文档/注释（不算命中，但改写组须知）

- `tests/i18n-a-platform.test.ts:171-179`、`tests/j-group-content-enrichment.test.ts:112`：精确断言 Q2 模板句（见 §5.2）。

- `tests/f-group-round2.test.ts:523-530`（I2：奖励行 zh 正则 `/返佣|佣金|分润|分成|联盟计划/`）、`:565-580`（I6：重跑旧种子回退防护，断言旧 MEXC body 含“返佣”）；`tests/i-group-rewards-completion.test.ts:25`（BANNED 正则，未含“返现”）、`:188,206,238`。

- `tests/e-round2.test.ts:227,242-246`：断言后台奖励表单含禁写提示。`tests/fun-web*.test.ts`、`tests/admin-affiliate-settle.test.ts`：Affiliate 结算/佣金逻辑断言（后台结算数据，明确不在清理范围）。

- `scripts/gen-fun-web-vpn-seed.py:18,71,75`：Fun Web VPN 注释（范围外）。

## 7. 已确认干净的表与位置

- `platform_detail_sections`：交易所 4 行（gate-io guide en/zh-CN、kraken eligibility en/zh-CN），0 命中；全表 33 行中其余为 ESLive（27 行）与 bc-game risk（2 行），均不在交易所清理范围。

- `site_texts`：全表 **0 行**（空表），无文案可查。

- 其余 19 家 CEX/DEX：介绍（tagline/description，全部 9 语言）与 FAQ Q1 **0 命中**（binance、bitget、bybit、coinbase、cwallet、gate-io、kraken、kucoin、okx、upbit、1inch、aster、gmx、hyperliquid、imtoken、metamask、pancakeswap、tokenpocket、uniswap）。

- MEXC 全部 9 语言 tagline 干净（“新人礼包最高 10,000 USDT”，用户向欢迎礼包，无返佣词）。

- `platform_rewards`：无推荐人佣金比例（见 §4）。

## 8. 边界情况（拿不准的，需用户/总协调人定）

1. **FAQ Q2 模板披露句（252 行）**：含“联盟佣金链接”，是本站 Affiliate 披露而非平台返佣数字。删则失披露、留则站内仍有佣金字样；且两处测试精确钉死。建议由用户定去留，改写组不要自行决定。

2. **奖励卡的用户向“返还/返现”词（184 行）**：Binance/Aster/OKX 等的“手续费返还券/返现卡”与 Jupiter 卡 2% 返现是欢迎奖励口径，但字面上仍有 rebate/reembolso/remise/返现。若用户要站内零“返”字，须另立一轮改词；本次按既定口径不列入清理。

3. **A2 仅提及无数字的 20 句**（dydx、jupiter 各 10 句 tagline，如“链上推荐计划钱包自助开通”）：无数字，但明确提到推荐计划。用户原决定是“返佣数字也去掉”——严格按字面只需删数字句；按“返佣口径”则这些句也应改。清单已单列 A2，请定。

4. **ko `수수료`、es `comisiones`、fr `commission` 的中性歧义**：ko“수수료”单用可指交易手续费，但在“파트너 프로그램은 최대 50%의 수수료를 지급”句中明确是支付的佣金，计入；es `comisiones de trading`（交易手续费）在奖励卡中性表述不计入推荐人佣金，但在 dydx/lighter es 介绍中“reparte … de las comisiones taker”计入；fr `remise` 在奖励卡一律指用户向手续费折扣，不计入 A 层。

5. **ja `報酬`、th `รายได้`、ar `حصة/الإيرادات` 的泛化风险**：`報酬`单用可指任何奖励，仅在“アフィリエイト/パートナー/紹介プログラムの報酬”句中计入；th `รายได้`（收入）仅在“แบ่งรายได้แนะนำ”（推荐收入分成）句中计入；ar `حصة الإيرادات`（收入份额）仅在赌场 fortunejack 句中出现，交易所无此表述。

6. **zh `分成`/`推荐计划`**：`分成`在交易所介绍中均指推荐/联盟分成（计入）；但 dydx/jupiter tagline 的“推荐分成/推荐计划”无数字，归 A2。

7. **en tagline 存中文原文**：8 家平台的 en tagline 仍是中文（含返佣句），属翻译缺失叠加返佣问题；改写英文版时须同时补译，不要只删数字。

8. **`lib/legal-content.ts` affiliate-disclosure 页与 `locales/*.json` affiliateNote**：站内“本站可能获得佣金”的披露，与平台返佣数字无关；是否随本次清理改动，需另定。

9. **赌场 5 家的介绍/Q1 返佣数字**（附录）：用户已明确赌场不在清理范围，本清单只记录；但注意赌场介绍与交易所介绍共用同一批种子文件与同一套 FAQ 模板，改写组改种子文件时不要误伤/误删赌场行。

## 9. 附录 · 赌场类（只记录，不列入清理清单）

介绍 96 行（`platforms` 基础 10 行 + `platform_translations` 86 行）+ FAQ 189 行（Q1 45 行 + Q2 模板 144 行）。


| 平台 | 分类 | 介绍行 | FAQ Q1 行 | 返佣口径（zh-CN 要点） |
|---|---|---|---|---|
| duelbits | casino | 18 | 9 | 推荐计划与专业合作伙伴计划并行，专业计划 RevShare 20%–40% |
| fortunejack | casino | 18 | 9 | 合作伙伴返佣最高 70%（首月），无负结转 |
| gamdom | casino | 20 | 9 | 联盟计划固定 40% 净收益分成，无负结转；站内推荐返佣 house edge 的 10%–20% |
| rollbit | casino | 20 | 9 | 站内推荐返佣为 house edge 的 10% |
| sportsbet | casino | 20 | 9 | 联盟返佣最高 35%（Partners.io 运营） |

注：duelbits、fortunejack 各有 2 个翻译格无返佣数字（duelbits zh-TW/ar tagline、fortunejack es/fr tagline 仅提及计划存在）；其余 11 家赌场（bc-game、betfury、betpanda、bk8、cloudbet、dexsport、rainbet、roobet、shuffle、stake、thrill）介绍与 Q1 均无返佣数字，仅有 Q2 模板句。Fun Web 不在本次排查范围，未统计。

## 10. 核对方法（改写组复用）

### 10.1 D1 查询（凭证方式与部署脚本一致，见 `~/workspace/custom-connectors/custom.cloudflare/CONNECTOR.md`；Token 只走进程内代用凭证，绝不写入聊天、文件、日志）

```bash
cd ~/workspace/jb8-ai
# 平台基数
python3 scripts/d1-exec.py --command "SELECT slug, category, active FROM platforms WHERE category IN ('cex','dex') ORDER BY category, slug" --json
# 全量导出（本清单据此扫描）
python3 scripts/d1-exec.py --command "SELECT p.slug, p.category, p.tagline, p.description FROM platforms p WHERE p.category IN ('cex','dex') AND p.active=1" --json
python3 scripts/d1-exec.py --command "SELECT p.slug, p.category, t.locale, t.tagline, t.description FROM platform_translations t JOIN platforms p ON p.id=t.platform_id WHERE p.category IN ('cex','dex') AND p.active=1" --json
python3 scripts/d1-exec.py --command "SELECT p.slug, p.category, f.id, f.locale, f.question, f.answer FROM platform_faqs f JOIN platforms p ON p.id=f.platform_id WHERE p.category IN ('cex','dex') AND p.active=1" --json
python3 scripts/d1-exec.py --command "SELECT p.slug, p.category, s.id, s.locale, s.section, s.title, s.body FROM platform_detail_sections s JOIN platforms p ON p.id=s.platform_id WHERE p.category IN ('cex','dex') AND p.active=1" --json
python3 scripts/d1-exec.py --command "SELECT p.slug, p.category, r.id, r.locale, r.title, r.body, r.terms, r.badge FROM platform_rewards r JOIN platforms p ON p.id=r.platform_id WHERE p.category IN ('cex','dex') AND p.active=1" --json
python3 scripts/d1-exec.py --command "SELECT COUNT(*) AS n FROM site_texts" --json   # 0 行
```

### 10.2 词表（逐语言，见教训）

- 第一轮按行 locale 选词表**漏检 38 行**：介绍漏 32 行、FAQ Q1 漏 6 行。原因：th `ค่าคอมมิชชัน` 存在 ชัน/ชั่น 两种拼写；ja `報酬` 单独出现时无 `アフィリエイト` 伴生；ko `수수료` 单独出现时无 `제휴/추천인` 伴生；es `comisiones`（无重音复数）不含 `comisión` 子串；8 行 en tagline 实际存中文原文。

- 终版用**全语言并行词表 + 拉丁文去重音匹配**重扫，CEX/DEX 计数不再变化（intro 170、FAQ 333、rewards 184、sections 0），赌场计数修正为 intro 96、FAQ 189。词表：zh 返佣/佣金/分成/分润/联盟计划/次级联盟/返利/返现/推荐计划/推荐奖励；en rebate/commission/affiliate/referral/referrer/revshare/fee share/revenue share/cashback/partner program；ko 리베이트/커미션/제휴/추천인/추천 프로그램/추천 수익/수익 배분/수수료/캐시백/페이백/파트너 프로그램；ja リベート/コミッション/アフィリエイト/紹介報酬/紹介プログラム/紹介収益/収益配分/報酬/還元/キャッシュバック/レベニューシェア/パートナープログラム；ar عمولة/ريبَيت/استرداد/برنامج الإحالة/الإحالة/التسويق بالعمولة/الشريك/الشركاء/التابعين/حصة/الإيرادات/برنامج الشركاء；th คอมมิชชั่น/คอมมิชชัน/รีเบท/เงินคืน/โปรแกรมพันธมิตร/โปรแกรมแนะนำ/ส่วนแบ่งค่าธรรมเนียม/แบ่งรายได้/รายได้/รางวัลแนะนำ；es reembolso/comisión/afiliado/programa de referidos/recomendación/ingresos por/repart/cashback/programa de socios；fr remise/commission/affiliation/parrainage/remboursement/rétrocommission/part des revenus/programme de partenaires。

- 逐句人工复核：`commission/comisiones/수수료/remise` 在奖励卡与“交易手续费”语境中为中性，已剔除出 A 层；`推荐奖励/Referral bonus` 在奖励卡为用户侧，已剔除出 A 层。

### 10.3 代码 grep

```bash
cd ~/workspace/jb8-ai
grep -rn -E '返佣|佣金|分成|分润|联盟计划|返利|返现|rebate|commission|affiliate|referral|revshare|fee share|revenue share|cashback' app/ lib/ components/
grep -rn -E '返佣|佣金|返利|返现|联盟计划|rebate|commission|referral' database/*.sql database/*.json scripts/
grep -rn -E '返佣|佣金|返利|返现|rebate|commission|referral' tests/ locales/
```

### 10.4 复核建议（给改写组）

- 改写后用同一词表重扫 D1（intro + FAQ Q1 应为 0 命中；Q2 按 §5 决策结果验收；rewards 按 §4 口径验收）。

- 同步改 `lib/data/platforms.ts`、`database/seed.sql`、`database/migration-022-content-enrichment.sql`、`database/seed-expansion-candidates-20261127.sql` 四处旧口径副本，否则本地空库种子或重跑迁移即恢复；migration-022 的 FAQ 部分是 `INSERT OR REPLACE`，重跑必覆盖。

- `platforms` 与 `platform_translations` 的 zh-CN 两份须同步改；en tagline 的 8 处中文原文须补译。

- 若动 Q2 模板句，同步改 `tests/i18n-a-platform.test.ts:171-179` 与 `tests/j-group-content-enrichment.test.ts:112` 及 `database/seed-platform-faqs.sql`。
