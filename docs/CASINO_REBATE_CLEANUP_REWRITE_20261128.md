# 赌场返佣清理与内容丰富 · 改写对照（2026-11-28）

用户决定 2026-11-28 04:23：赌场项目也去掉联盟返佣类内容，并丰富其他内容。
本文档由生成器 `/tmp/h2/gen.py` 从改写数据源 `/tmp/h2/data.py` 与线上 D1 实查导出
自动生成（改前文本取自线上 D1 导出，非手抄），与 migration-034 / migration-035 同源。

## 1. 命中总览（改前 → 改后）

| 位置 | 改前命中 | 改后命中 | 说明 |
|---|---|---|---|
| 介绍（platforms + platform_translations，5 家 × 20 字段） | 100 行 | 0 | duelbits / fortunejack / gamdom / rollbit / sportsbet 各 20 字段；其余 11 家 0 命中 |
| FAQ Q1（sort_order=1，答案 = 介绍） | 45 行 | 0 | 5 家 × 9 语言 |
| FAQ Q2（sort_order=2，披露句） | 144 行含披露句 | 144 行保留 | **按 2026-11-28 03:07 用户决定保留，不动** |
| FAQ Q3（sort_order=3） | 0 | 0 | 不动 |
| 详情三区（platform_detail_sections） | 0 | 0 | 仅 bc-game risk 2 行，0 命中，不动 |
| 奖励文案（platform_rewards） | 63 单元格 | 0 | 见 §4 |
| 奖励免责小字 disclaimer | 144 行非空 | 144 行保留 | 不动 |

逐语言介绍+Q1 改前命中：zh-CN 25，zh-TW / en / ko / ja / ar / th / es / fr 各 15。
改写规则：凡在介绍/Q1 中提到推荐/联盟/合作伙伴计划即改写，无论有无数字；
5 家英文 tagline 存中文文本的问题一并改写为英文。
用户向内容保留：迎新奖励数字（如首存 100% 最高 $1,000）、返水 / Rakeback / 返现
（玩家向奖励，非推荐人佣金）；Stake SICOM 200% 最高 $4,000、Shuffle CORG 200%
最高 $2,000 数字不变，仅「联盟站专属」改为「专属优惠码」。

## 2. 介绍改写对照（migration-034 §1–§2）

### duelbits

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | tagline | 加密娱乐场与体育博彩平台，5,000+ 游戏，推荐与合作伙伴计划并行。 | 加密娱乐场与体育博彩平台，5,000+ 游戏，迎新免费旋转与返水奖励。 |
| zh-CN | description | 加密娱乐场与体育博彩平台，提供 4,000–5,000+ 游戏；推荐计划与专业合作伙伴计划并行，专业计划 RevShare 20%–40%。 | 加密娱乐场与体育博彩平台，提供 4,000–5,000+ 游戏；新人活动 Rookie Rush 含 500 次免费旋转与 100 美元免费投注，另有 Ace's Rewards 返水奖励。 |
| zh-TW | tagline | 加密娛樂場與體育博彩平台，5,000+ 遊戲，推薦與合作夥伴計劃並行。 | 加密娛樂場與體育博彩平台，5,000+ 遊戲，迎新免費旋轉與返水獎勵。 |
| zh-TW | description | 加密娛樂場與體育博彩平台，提供 4,000–5,000+ 遊戲；推薦計劃與專業合作夥伴計劃並行，專業計劃 RevShare 20%–40%。 | 加密娛樂場與體育博彩平台，提供 4,000–5,000+ 遊戲；新人活動 Rookie Rush 含 500 次免費旋轉與 100 美元免費投注，另有 Ace's Rewards 返水獎勵。 |
| en | tagline | 加密娱乐场与体育博彩平台，5,000+ 游戏，推荐与合作伙伴计划并行。 | A crypto casino and sportsbook with 5,000+ games, welcome free spins and rakeback rewards. |
| en | description | A crypto casino and sportsbook offering 4,000–5,000+ games; its refer-a-friend program and professional Duelbits Partners program (RevShare 20%–40%) run in parallel. | A crypto casino and sportsbook offering 4,000–5,000+ games; the Rookie Rush new-player offer includes 500 free spins and a $100 free bet, plus Ace's Rewards rakeback. |
| ko | tagline | 암호화폐 카지노 및 스포츠 베팅 플랫폼, 5,000개 이상의 게임, 추천 및 파트너 프로그램 병행 운영. | 5,000개 이상의 게임, 웰컴 무료 스핀과 레이크백 보상을 제공하는 암호화폐 카지노 및 스포츠 베팅 플랫폼. |
| ko | description | 암호화폐 카지노 및 스포츠 베팅 플랫폼으로 4,000–5,000개 이상의 게임을 제공합니다. 추천 프로그램과 전문 파트너 프로그램이 병행 운영되며, 전문 프로그램은 20%–40%의 수익 배분을 지급합니다. | 4,000–5,000개 이상의 게임을 제공하는 암호화폐 카지노 및 스포츠 베팅 플랫폼입니다. 신규 플레이어 혜택 Rookie Rush에는 500회 무료 스핀과 100달러 무료 베팅이 포함되며, Ace's Rewards 레이크백도 있습니다. |
| ja | tagline | 暗号資産カジノ＆スポーツベッティングプラットフォーム。5,000以上のゲームを備え、紹介プログラムとパートナープログラムを並行運営。 | 5,000以上のゲームを備えた暗号資産カジノ＆スポーツベッティングプラットフォーム。ウェルカムフリースピンとレーキバック特典あり。 |
| ja | description | 暗号資産カジノ＆スポーツベッティングプラットフォームで、4,000〜5,000以上のゲームを提供しています。紹介プログラムとプロフェッショナルパートナープログラムを並行して運営し、プロフェッショナルプログラムのレベニューシェアは20%〜40%です。 | 4,000〜5,000以上のゲームを提供する暗号資産カジノ＆スポーツベッティングプラットフォーム。新規プレイヤー向け Rookie Rush では 500 回のフリースピンと 100 ドルのフリーベットがもらえ、Ace's Rewards のレーキバックもあります。 |
| ar | tagline | منصة كازينو عملات رقمية ومراهنات رياضية تضم أكثر من 5,000 لعبة، وتدير برنامجي إحالة وشراكة بالتوازي. | منصة كازينو عملات رقمية ومراهنات رياضية تضم أكثر من 5,000 لعبة، مع لفات مجانية ترحيبية ومكافآت استرداد. |
| ar | description | منصة كازينو عملات رقمية ومراهنات رياضية تقدم من 4,000 إلى أكثر من 5,000 لعبة. يعمل برنامج الإحالة وبرنامج الشركاء المحترفين فيها بالتوازي؛ ويدفع برنامج الشركاء المحترفين حصة إيرادات تتراوح بين 20% و40%. | منصة كازينو عملات رقمية ومراهنات رياضية تقدم من 4,000 إلى أكثر من 5,000 لعبة. يشمل عرض Rookie Rush للاعبين الجدد 500 لفة مجانية ورهانًا مجانيًا بقيمة 100 دولار، إضافة إلى استرداد Ace's Rewards. |
| th | tagline | แพลตฟอร์มคาสิโนคริปโตและเดิมพันกีฬา มีเกม 5,000+ เกม โปรแกรมแนะนำและโปรแกรมพาร์ตเนอร์ดำเนินควบคู่กัน | แพลตฟอร์มคาสิโนคริปโตและเดิมพันกีฬา มีเกม 5,000+ เกม พร้อมฟรีสปินต้อนรับและรางวัลเรคแบ็ก |
| th | description | แพลตฟอร์มคาสิโนคริปโตและเดิมพันกีฬา ให้บริการเกม 4,000–5,000+ เกม โปรแกรมแนะนำและโปรแกรมพาร์ตเนอร์ระดับมืออาชีพดำเนินควบคู่กัน โปรแกรมระดับมืออาชีพจ่ายส่วนแบ่งรายได้ 20%–40% | แพลตฟอร์มคาสิโนคริปโตและเดิมพันกีฬา ให้บริการเกม 4,000–5,000+ เกม ข้อเสนอสำหรับผู้เล่นใหม่ Rookie Rush มีฟรีสปิน 500 ครั้งและเดิมพันฟรี 100 ดอลลาร์ พร้อมเรคแบ็ก Ace's Rewards |
| es | tagline | Plataforma de casino cripto y apuestas deportivas con más de 5 000 juegos, con programas de recomendación y de socios en paralelo. | Plataforma de casino cripto y apuestas deportivas con más de 5 000 juegos, giros gratis de bienvenida y recompensas de rakeback. |
| es | description | Plataforma de casino cripto y apuestas deportivas con entre 4 000 y más de 5 000 juegos. Sus programas de recomendación y de socios profesionales funcionan en paralelo; el programa profesional paga entre un 20 % y un 40 % de participación en los ingresos. | Plataforma de casino cripto y apuestas deportivas con entre 4 000 y más de 5 000 juegos. La oferta para nuevos jugadores Rookie Rush incluye 500 giros gratis y una apuesta gratuita de 100 dólares, además del rakeback de Ace's Rewards. |
| fr | tagline | Plateforme de casino crypto et de paris sportifs avec plus de 5 000 jeux, menant en parallèle des programmes de parrainage et de partenariat. | Plateforme de casino crypto et de paris sportifs avec plus de 5 000 jeux, tours gratuits de bienvenue et récompenses de rakeback. |
| fr | description | Plateforme de casino crypto et de paris sportifs proposant de 4 000 à plus de 5 000 jeux. Ses programmes de parrainage et de partenariat professionnel fonctionnent en parallèle ; le programme professionnel verse de 20 % à 40 % de partage des revenus. | Plateforme de casino crypto et de paris sportifs proposant de 4 000 à plus de 5 000 jeux. L'offre pour les nouveaux joueurs Rookie Rush comprend 500 tours gratuits et un pari gratuit de 100 dollars, ainsi que le rakeback d'Ace's Rewards. |

### fortunejack

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | tagline | 老牌比特币娱乐场与体育博彩平台，2014 年成立，合作伙伴返佣最高 70%。 | 老牌比特币娱乐场与体育博彩平台，2014 年成立，迎新免费旋转与免费投注。 |
| zh-CN | description | 2014 年成立的老牌比特币娱乐场与体育博彩平台；合作伙伴计划 RevShare 最高 70%（首月），无负结转。 | 2014 年成立的老牌比特币娱乐场与体育博彩平台；娱乐场迎新分 4 项任务，免费旋转共最高 5,000 次，体育免费投注最高 200 美元。 |
| zh-TW | tagline | 老牌比特幣娛樂場與體育博彩平台，2014 年成立，合作夥伴返佣最高 70%。 | 老牌比特幣娛樂場與體育博彩平台，2014 年成立，迎新免費旋轉與免費投注。 |
| zh-TW | description | 2014 年成立的老牌比特幣娛樂場與體育博彩平台；合作夥伴計劃 RevShare 最高 70%（首月），無負結轉。 | 2014 年成立的老牌比特幣娛樂場與體育博彩平台；娛樂場迎新分 4 項任務，免費旋轉共最高 5,000 次，體育免費投注最高 200 美元。 |
| en | tagline | 老牌比特币娱乐场与体育博彩平台，2014 年成立，合作伙伴返佣最高 70%。 | A long-running Bitcoin casino and sportsbook founded in 2014, with welcome free spins and free bets. |
| en | description | A long-running Bitcoin casino and sportsbook founded in 2014; its partner program pays RevShare up to 70% in the first month with no negative carryover. | A long-running Bitcoin casino and sportsbook founded in 2014; the casino welcome offer spans 4 missions with up to 5,000 free spins in total, and the sports free bet goes up to $200. |
| ko | tagline | 2014년에 설립된 오래된 비트코인 카지노 및 스포츠 베팅 플랫폼, 파트너 수익 배분 최대 70%. | 2014년에 설립된 오래된 비트코인 카지노 및 스포츠 베팅 플랫폼, 웰컴 무료 스핀과 무료 베팅 제공. |
| ko | description | 2014년에 설립된 오래된 비트코인 카지노 및 스포츠 베팅 플랫폼입니다. 파트너 프로그램은 최대 70%의 수익 배분을 지급하며(첫 달 기준), 마이너스 이월이 없습니다. | 2014년에 설립된 오래된 비트코인 카지노 및 스포츠 베팅 플랫폼입니다. 카지노 웰컴 혜택은 4개 미션으로 구성되며 무료 스핀은 총 최대 5,000회, 스포츠 무료 베팅은 최대 200달러입니다. |
| ja | tagline | 2014年に設立された老舗のビットコインカジノ＆スポーツベッティングプラットフォーム。パートナーのレベニューシェアは最大70%。 | 2014年に設立された老舗のビットコインカジノ＆スポーツベッティングプラットフォーム。ウェルカムフリースピンとフリーベットあり。 |
| ja | description | 2014年に設立された老舗のビットコインカジノ＆スポーツベッティングプラットフォーム。パートナープログラムのレベニューシェアは最大70%（初月）で、ネガティブキャリーオーバーはありません。 | 2014年に設立された老舗のビットコインカジノ＆スポーツベッティングプラットフォーム。カジノのウェルカム特典は4つのミッションで構成され、フリースピンは合計最大5,000回、スポーツのフリーベットは最大200ドルです。 |
| ar | tagline | منصة كازينو بيتكوين ومراهنات رياضية عريقة تأسست في عام 2014، وحصة إيرادات الشركاء فيها تصل إلى 70%. | منصة كازينو بيتكوين ومراهنات رياضية عريقة تأسست في عام 2014، مع لفات مجانية ترحيبية ورهانات مجانية. |
| ar | description | منصة كازينو بيتكوين ومراهنات رياضية عريقة تأسست في عام 2014. يدفع برنامج الشركاء فيها حصة إيرادات تصل إلى 70% (في الشهر الأول)، دون ترحيل سلبي. | منصة كازينو بيتكوين ومراهنات رياضية عريقة تأسست في عام 2014. يتكون عرض الترحيب في الكازينو من 4 مهام بمجموع لفات مجانية يصل إلى 5,000 لفة، ويصل الرهان المجاني الرياضي إلى 200 دولار. |
| th | tagline | แพลตฟอร์มคาสิโนบิตคอยน์และเดิมพันกีฬาที่มีมายาวนาน ก่อตั้งในปี 2014 ส่วนแบ่งรายได้พาร์ตเนอร์สูงสุด 70% | แพลตฟอร์มคาสิโนบิตคอยน์และเดิมพันกีฬาที่มีมายาวนาน ก่อตั้งในปี 2014 พร้อมฟรีสปินและเดิมพันฟรีต้อนรับ |
| th | description | แพลตฟอร์มคาสิโนบิตคอยน์และเดิมพันกีฬาที่มีมายาวนาน ก่อตั้งในปี 2014 โปรแกรมพาร์ตเนอร์จ่ายส่วนแบ่งรายได้สูงสุด 70% (เดือนแรก) ไม่มียอดติดลบสะสม | แพลตฟอร์มคาสิโนบิตคอยน์และเดิมพันกีฬาที่มีมายาวนาน ก่อตั้งในปี 2014 ข้อเสนอต้อนรับคาสิโนแบ่งเป็น 4 ภารกิจ ฟรีสปินรวมสูงสุด 5,000 ครั้ง ส่วนเดิมพันฟรีกีฬาสูงสุด 200 ดอลลาร์ |
| es | tagline | Plataforma veterana de casino Bitcoin y apuestas deportivas fundada en 2014, con una participación en los ingresos para socios de hasta el 70 %. | Plataforma veterana de casino Bitcoin y apuestas deportivas fundada en 2014, con giros gratis y apuestas gratuitas de bienvenida. |
| es | description | Plataforma veterana de casino Bitcoin y apuestas deportivas fundada en 2014. Su programa de socios paga hasta un 70 % de participación en los ingresos (en el primer mes), sin arrastre negativo. | Plataforma veterana de casino Bitcoin y apuestas deportivas fundada en 2014. La oferta de bienvenida del casino consta de 4 misiones con hasta 5 000 giros gratis en total, y la apuesta gratuita de deportes llega hasta 200 dólares. |
| fr | tagline | Plateforme vétérane de casino Bitcoin et de paris sportifs fondée en 2014, avec un partage des revenus partenaires pouvant atteindre 70 %. | Plateforme vétérane de casino Bitcoin et de paris sportifs fondée en 2014, avec tours gratuits et paris gratuits de bienvenue. |
| fr | description | Plateforme vétérane de casino Bitcoin et de paris sportifs fondée en 2014. Son programme de partenaires verse jusqu'à 70 % de partage des revenus (le premier mois), sans report négatif. | Plateforme vétérane de casino Bitcoin et de paris sportifs fondée en 2014. L'offre de bienvenue du casino comprend 4 missions avec jusqu'à 5 000 tours gratuits au total, et le pari gratuit sportif atteint 200 dollars. |

### gamdom

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | tagline | 加密娱乐场平台，联盟计划固定 40% 净收益分成，无负结转。 | 加密娱乐场平台，注册 7 天 15% 返水。 |
| zh-CN | description | 加密娱乐场平台；联盟计划固定 40% 净收益分成，无负结转，按月结算；站内推荐返佣为 house edge 的 10%–20%。 | 加密娱乐场平台；注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求）。 |
| zh-TW | tagline | 加密娛樂場平台，聯盟計劃固定 40% 淨收益分成，無負結轉。 | 加密娛樂場平台，註冊 7 天 15% 返水。 |
| zh-TW | description | 加密娛樂場平台；聯盟計劃固定 40% 淨收益分成，無負結轉，按月結算；站內推薦返佣為 house edge 的 10%–20%。 | 加密娛樂場平台；註冊後 7 天內 15% 返水（須在註冊後 6 小時內激活，返水無流水要求）。 |
| en | tagline | 加密娱乐场平台，联盟计划固定 40% 净收益分成，无负结转。 | A crypto casino with 15% rakeback for 7 days after registration. |
| en | description | A crypto casino; its affiliate program pays a flat 40% net revenue share with no negative carryover and monthly payouts; in-account referrals pay 10%–20% of the house edge. | A crypto casino; new players get 15% rakeback for the first 7 days after registration (activate within 6 hours of signing up; no wagering requirement on rakeback). |
| ko | tagline | 암호화폐 카지노 플랫폼, 제휴 프로그램은 순수익의 40% 고정 배분, 마이너스 이월 없음. | 가입 후 7일 동안 15% 레이크백을 제공하는 암호화폐 카지노 플랫폼. |
| ko | description | 암호화폐 카지노 플랫폼입니다. 제휴 프로그램은 순수익의 40%를 고정 배분하며, 마이너스 이월이 없고 매월 정산됩니다. 사이트 내 추천 프로그램은 하우스 엣지의 10%–20%를 지급합니다. | 암호화폐 카지노 플랫폼입니다. 가입 후 7일 동안 15% 레이크백을 받을 수 있습니다(가입 후 6시간 이내에 활성화해야 하며 레이크백에는 베팅 요건이 없습니다). |
| ja | tagline | 暗号資産カジノプラットフォーム。アフィリエイトプログラムは純収益の40%固定配分で、ネガティブキャリーオーバーなし。 | 登録後7日間15%のレーキバックがある暗号資産カジノプラットフォーム。 |
| ja | description | 暗号資産カジノプラットフォーム。アフィリエイトプログラムは純収益の40%を固定配分し、ネガティブキャリーオーバーはなく、毎月決済されます。サイト内の紹介プログラムはハウスエッジの10%〜20%を支払います。 | 暗号資産カジノプラットフォーム。登録後7日間は15%のレーキバックがあります（登録後6時間以内に有効化が必要。レーキバックに賭け条件なし）。 |
| ar | tagline | منصة كازينو عملات رقمية، يدفع برنامج الشركاء التابعين فيها حصة ثابتة قدرها 40% من صافي الإيرادات دون ترحيل سلبي. | منصة كازينو عملات رقمية مع استرداد بنسبة 15% لمدة 7 أيام بعد التسجيل. |
| ar | description | منصة كازينو عملات رقمية. يدفع برنامج الشركاء التابعين فيها حصة ثابتة قدرها 40% من صافي الإيرادات، دون ترحيل سلبي، وتُسوَّى شهريًا. ويدفع برنامج الإحالة داخل الموقع 10%–20% من ميزة الكازينو (house edge). | منصة كازينو عملات رقمية. يحصل اللاعبون الجدد على استرداد بنسبة 15% خلال أول 7 أيام بعد التسجيل (فعّله خلال 6 ساعات من التسجيل؛ ولا يوجد شرط رهان على الاسترداد). |
| th | tagline | แพลตฟอร์มคาสิโนคริปโต โปรแกรมพันธมิตรแบ่งรายได้สุทธิคงที่ 40% ไม่มียอดติดลบสะสม | แพลตฟอร์มคาสิโนคริปโต เรคแบ็ก 15% ใน 7 วันแรกหลังสมัคร |
| th | description | แพลตฟอร์มคาสิโนคริปโต โปรแกรมพันธมิตรแบ่งรายได้สุทธิคงที่ 40% ไม่มียอดติดลบสะสม เคลียร์ยอดรายเดือน โปรแกรมแนะนำภายในเว็บไซต์จ่าย 10%–20% ของ house edge | แพลตฟอร์มคาสิโนคริปโต ผู้เล่นใหม่ได้รับเรคแบ็ก 15% ใน 7 วันแรกหลังสมัคร (ต้องเปิดใช้ภายใน 6 ชั่วโมงหลังสมัคร ไม่มีข้อกำหนดเทิร์นสำหรับเรคแบ็ก) |
| es | tagline | Plataforma de casino cripto con un programa de afiliados de participación fija del 40 % en los ingresos netos, sin arrastre negativo. | Plataforma de casino cripto con un 15 % de rakeback durante 7 días tras el registro. |
| es | description | Plataforma de casino cripto. Su programa de afiliados paga una participación fija del 40 % en los ingresos netos, sin arrastre negativo y con liquidación mensual. Su programa interno de recomendación paga entre un 10 % y un 20 % del house edge. | Plataforma de casino cripto. Los nuevos jugadores reciben un 15 % de rakeback durante los primeros 7 días tras el registro (actívalo dentro de las 6 horas posteriores al registro; el rakeback no tiene requisito de apuesta). |
| fr | tagline | Plateforme de casino crypto avec un programme d'affiliation à partage fixe de 40 % des revenus nets, sans report négatif. | Plateforme de casino crypto avec 15 % de rakeback pendant 7 jours après l'inscription. |
| fr | description | Plateforme de casino crypto. Son programme d'affiliation verse une part fixe de 40 % des revenus nets, sans report négatif et avec un règlement mensuel. Son programme interne de parrainage verse de 10 % à 20 % de l'avantage de la maison (house edge). | Plateforme de casino crypto. Les nouveaux joueurs reçoivent 15 % de rakeback pendant les 7 premiers jours après l'inscription (à activer dans les 6 heures suivant l'inscription ; aucune exigence de mise sur le rakeback). |

### rollbit

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | tagline | 加密娱乐场与 1000 倍杠杆交易平台，推荐返佣为 house edge 的 10%。 | 加密娱乐场与 1000 倍杠杆交易平台，首日 15% 返水。 |
| zh-CN | description | 加密娱乐场与交易平台，提供 10,000+ 娱乐场游戏与最高 1000 倍杠杆期货；站内推荐返佣为被推荐人下注 house edge 的 10%。 | 加密娱乐场与交易平台，提供 10,000+ 娱乐场游戏与最高 1000 倍杠杆期货；注册后首 24 小时 15% 返水，之后 5% 持续返水。 |
| zh-TW | tagline | 加密娛樂場與 1000 倍槓桿交易平台，推薦返佣為 house edge 的 10%。 | 加密娛樂場與 1000 倍槓桿交易平台，首日 15% 返水。 |
| zh-TW | description | 加密娛樂場與交易平台，提供 10,000+ 娛樂場遊戲與最高 1000 倍槓桿期貨；站內推薦返佣為被推薦人下注 house edge 的 10%。 | 加密娛樂場與交易平台，提供 10,000+ 娛樂場遊戲與最高 1000 倍槓桿期貨；註冊後首 24 小時 15% 返水，之後 5% 持續返水。 |
| en | tagline | 加密娱乐场与 1000 倍杠杆交易平台，推荐返佣为 house edge 的 10%。 | A crypto casino and 1000x leverage trading platform with 15% rakeback on day one. |
| en | description | A crypto casino and trading platform with 10,000+ casino games and futures up to 1000x leverage; its in-account referral pays 10% of the house edge on referred wagers. | A crypto casino and trading platform with 10,000+ casino games and futures up to 1000x leverage; new accounts get 15% rakeback for the first 24 hours after registration, then 5% ongoing rakeback. |
| ko | tagline | 암호화폐 카지노 및 1000배 레버리지 거래 플랫폼, 추천 수수료는 하우스 엣지의 10%. | 첫날 15% 레이크백을 제공하는 암호화폐 카지노 및 1000배 레버리지 거래 플랫폼. |
| ko | description | 암호화폐 카지노 및 거래 플랫폼으로 10,000개 이상의 카지노 게임과 최대 1000배 레버리지 선물을 제공합니다. 사이트 내 추천 프로그램은 피추천인 베팅의 하우스 엣지 중 10%를 지급합니다. | 암호화폐 카지노 및 거래 플랫폼으로 10,000개 이상의 카지노 게임과 최대 1000배 레버리지 선물을 제공합니다. 가입 후 첫 24시간 동안 15% 레이크백, 이후 5% 지속 레이크백을 받을 수 있습니다. |
| ja | tagline | 暗号資産カジノと1000倍レバレッジ取引プラットフォーム。紹介報酬はハウスエッジの10%。 | 初日15%レーキバックの暗号資産カジノと1000倍レバレッジ取引プラットフォーム。 |
| ja | description | 暗号資産カジノ＆取引プラットフォームで、10,000以上のカジノゲームと最大1000倍レバレッジの先物取引を提供しています。サイト内の紹介プログラムは、紹介されたユーザーのベットにおけるハウスエッジの10%を報酬として支払います。 | 暗号資産カジノ＆取引プラットフォームで、10,000以上のカジノゲームと最大1000倍レバレッジの先物取引を提供しています。登録後最初の24時間は15%のレーキバック、その後は5%の継続レーキバックがあります。 |
| ar | tagline | منصة كازينو عملات رقمية وتداول برافعة مالية تصل إلى 1000 ضعف، وعمولة الإحالة فيها 10% من ميزة الكازينو (house edge). | منصة كازينو عملات رقمية وتداول برافعة مالية تصل إلى 1000 ضعف، مع استرداد بنسبة 15% في اليوم الأول. |
| ar | description | منصة كازينو عملات رقمية وتداول تقدم أكثر من 10,000 لعبة كازينو وعقودًا آجلة برافعة مالية تصل إلى 1000 ضعف. يدفع برنامج الإحالة داخل الموقع 10% من ميزة الكازينو (house edge) على رهانات المحالين. | منصة كازينو عملات رقمية وتداول تقدم أكثر من 10,000 لعبة كازينو وعقودًا آجلة برافعة مالية تصل إلى 1000 ضعف. تحصل الحسابات الجديدة على استرداد بنسبة 15% خلال أول 24 ساعة بعد التسجيل، ثم استرداد مستمر بنسبة 5%. |
| th | tagline | แพลตฟอร์มคาสิโนคริปโตและเทรดเลเวอเรจ 1000 เท่า ค่าคอมมิชชันแนะนำเท่ากับ 10% ของ house edge | แพลตฟอร์มคาสิโนคริปโตและเทรดเลเวอเรจ 1000 เท่า วันแรกเรคแบ็ก 15% |
| th | description | แพลตฟอร์มคาสิโนคริปโตและเทรด ให้บริการเกมคาสิโน 10,000+ เกมและฟิวเจอร์สเลเวอเรจสูงสุด 1000 เท่า โปรแกรมแนะนำภายในเว็บไซต์จ่าย 10% ของ house edge จากยอดเดิมพันของผู้ถูกแนะนำ | แพลตฟอร์มคาสิโนคริปโตและเทรด ให้บริการเกมคาสิโน 10,000+ เกมและฟิวเจอร์สเลเวอเรจสูงสุด 1000 เท่า บัญชีใหม่รับเรคแบ็ก 15% ใน 24 ชั่วโมงแรกหลังสมัคร จากนั้นเรคแบ็กต่อเนื่อง 5% |
| es | tagline | Plataforma de casino cripto y trading con apalancamiento de 1000x, con una comisión por recomendación del 10 % del house edge. | Plataforma de casino cripto y trading con apalancamiento de 1000x y un 15 % de rakeback el primer día. |
| es | description | Plataforma de casino cripto y trading con más de 10 000 juegos de casino y futuros con apalancamiento de hasta 1000x. Su programa interno de recomendación paga el 10 % del house edge apostado por los recomendados. | Plataforma de casino cripto y trading con más de 10 000 juegos de casino y futuros con apalancamiento de hasta 1000x. Las cuentas nuevas reciben un 15 % de rakeback durante las primeras 24 horas tras el registro y luego un 5 % de rakeback continuo. |
| fr | tagline | Plateforme de casino crypto et de trading à effet de levier 1000x, avec une commission de parrainage de 10 % de l'avantage de la maison (house edge). | Plateforme de casino crypto et de trading à effet de levier 1000x, avec 15 % de rakeback le premier jour. |
| fr | description | Plateforme de casino crypto et de trading proposant plus de 10 000 jeux de casino et des contrats à terme avec un effet de levier pouvant atteindre 1000x. Son programme interne de parrainage verse 10 % de l'avantage de la maison (house edge) sur les mises des filleuls. | Plateforme de casino crypto et de trading proposant plus de 10 000 jeux de casino et des contrats à terme avec un effet de levier pouvant atteindre 1000x. Les nouveaux comptes reçoivent 15 % de rakeback pendant les 24 premières heures après l'inscription, puis 5 % de rakeback continu. |

### sportsbet

| 语言 | 字段 | 改前 | 改后 |
|---|---|---|---|
| zh-CN | tagline | 加密体育博彩与娱乐场平台，2016 年成立，联盟返佣最高 35%。 | 加密体育博彩与娱乐场平台，2016 年成立，首存 100% 最高 300 USDT。 |
| zh-CN | description | Yolo Group 旗下加密体育博彩与娱乐场平台，2016 年成立；联盟计划经 Partners.io 运营，RevShare 最高 35%。 | Yolo Group 旗下加密体育博彩与娱乐场平台，2016 年成立；首存 100% 匹配最高 300 USDT（体育或娱乐场）。 |
| zh-TW | tagline | 加密體育博彩與娛樂場平台，2016 年成立，聯盟返佣最高 35%。 | 加密體育博彩與娛樂場平台，2016 年成立，首存 100% 最高 300 USDT。 |
| zh-TW | description | Yolo Group 旗下加密體育博彩與娛樂場平台，2016 年成立；聯盟計劃經 Partners.io 營運，RevShare 最高 35%。 | Yolo Group 旗下加密體育博彩與娛樂場平台，2016 年成立；首存 100% 匹配最高 300 USDT（體育或娛樂場）。 |
| en | tagline | 加密体育博彩与娱乐场平台，2016 年成立，联盟返佣最高 35%。 | A crypto sportsbook and casino founded in 2016, with a 100% first-deposit match up to 300 USDT. |
| en | description | A crypto sportsbook and casino operated by Yolo Group, founded in 2016; its affiliate program runs via Partners.io with RevShare up to 35%. | A crypto sportsbook and casino operated by Yolo Group, founded in 2016; the first deposit is matched 100% up to 300 USDT (sports or casino). |
| ko | tagline | 2016년에 설립된 암호화폐 스포츠 베팅 및 카지노 플랫폼, 제휴 수수료 최대 35%. | 2016년에 설립된 암호화폐 스포츠 베팅 및 카지노 플랫폼, 첫 입금 100% 최대 300 USDT 매치. |
| ko | description | Yolo Group 산하의 암호화폐 스포츠 베팅 및 카지노 플랫폼으로, 2016년에 설립되었습니다. 제휴 프로그램은 Partners.io를 통해 운영되며 최대 35%의 수익 배분을 지급합니다. | Yolo Group 산하의 암호화폐 스포츠 베팅 및 카지노 플랫폼으로, 2016년에 설립되었습니다. 첫 입금을 100% 매치하며 최대 300 USDT까지 받을 수 있습니다(스포츠 또는 카지노). |
| ja | tagline | 2016年に設立された暗号資産スポーツベッティング＆カジノプラットフォーム。アフィリエイト報酬は最大35%。 | 2016年に設立された暗号資産スポーツベッティング＆カジノプラットフォーム。初回入金100%マッチ最大300 USDT。 |
| ja | description | Yolo Group傘下の暗号資産スポーツベッティング＆カジノプラットフォームで、2016年に設立されました。アフィリエイトプログラムはPartners.ioを通じて運営され、レベニューシェアは最大35%です。 | Yolo Group傘下の暗号資産スポーツベッティング＆カジノプラットフォームで、2016年に設立されました。初回入金は100%マッチで最大300 USDT（スポーツまたはカジノ）です。 |
| ar | tagline | منصة مراهنات رياضية وكازينو بالعملات الرقمية تأسست في عام 2016، وعمولة الشركاء التابعين فيها تصل إلى 35%. | منصة مراهنات رياضية وكازينو بالعملات الرقمية تأسست في عام 2016، مع مطابقة الإيداع الأول بنسبة 100% حتى 300 USDT. |
| ar | description | منصة مراهنات رياضية وكازينو بالعملات الرقمية تابعة لمجموعة Yolo Group، تأسست في عام 2016. يُدار برنامج الشركاء التابعين فيها عبر Partners.io ويدفع حصة إيرادات تصل إلى 35%. | منصة مراهنات رياضية وكازينو بالعملات الرقمية تابعة لمجموعة Yolo Group، تأسست في عام 2016. تتم مطابقة الإيداع الأول بنسبة 100% حتى 300 USDT (للرياضة أو الكازينو). |
| th | tagline | แพลตฟอร์มเดิมพันกีฬาคริปโตและคาสิโน ก่อตั้งในปี 2016 ค่าคอมมิชชันพันธมิตรสูงสุด 35% | แพลตฟอร์มเดิมพันกีฬาคริปโตและคาสิโน ก่อตั้งในปี 2016 ฝากครั้งแรกจับคู่ 100% สูงสุด 300 USDT |
| th | description | แพลตฟอร์มเดิมพันกีฬาคริปโตและคาสิโนในเครือ Yolo Group ก่อตั้งในปี 2016 โปรแกรมพันธมิตรดำเนินการผ่าน Partners.io จ่ายส่วนแบ่งรายได้สูงสุด 35% | แพลตฟอร์มเดิมพันกีฬาคริปโตและคาสิโนในเครือ Yolo Group ก่อตั้งในปี 2016 ฝากครั้งแรกจับคู่ 100% สูงสุด 300 USDT (กีฬาหรือคาสิโน) |
| es | tagline | Plataforma de apuestas deportivas cripto y casino fundada en 2016, con una comisión de afiliados de hasta el 35 %. | Plataforma de apuestas deportivas cripto y casino fundada en 2016, con igualación del primer depósito del 100 % hasta 300 USDT. |
| es | description | Plataforma de apuestas deportivas cripto y casino del grupo Yolo Group, fundada en 2016. Su programa de afiliados se opera a través de Partners.io y paga hasta un 35 % de participación en los ingresos. | Plataforma de apuestas deportivas cripto y casino del grupo Yolo Group, fundada en 2016. El primer depósito se iguala al 100 % hasta 300 USDT (deportes o casino). |
| fr | tagline | Plateforme de paris sportifs crypto et de casino fondée en 2016, avec une commission d'affiliation pouvant atteindre 35 %. | Plateforme de paris sportifs crypto et de casino fondée en 2016, avec une correspondance de 100 % sur le premier dépôt jusqu'à 300 USDT. |
| fr | description | Plateforme de paris sportifs crypto et de casino du groupe Yolo Group, fondée en 2016. Son programme d'affiliation est opéré via Partners.io et verse jusqu'à 35 % de partage des revenus. | Plateforme de paris sportifs crypto et de casino du groupe Yolo Group, fondée en 2016. Le premier dépôt est doublé à 100 % jusqu'à 300 USDT (sports ou casino). |

## 3. FAQ Q1 改写对照（migration-034 §3）

Q1 答案 = 介绍译文（J 组规则），与 §2 改后 description 完全一致，不另列表。
5 家 × 9 语言 = 45 行，`faq-{slug}-{locale}-1`。

## 4. 奖励改写对照（migration-034 §4，63 单元格）

改写方式：gamdom / rollbit 删除推荐人分成句；cloudbet / roobet「联盟站」→「第三方网站」；
stake / shuffle「联盟站专属」→「专属优惠码」（SICOM / CORG 数字不变）；stake terms「联盟站口径」→「第三方网站口径」。

### gamdom · body

| 语言 | 改前 | 改后 |
|---|---|---|
| zh-CN | 注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求）；联盟计划固定 40% 净收益分成，无负结转。 | 注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求）。 |
| zh-TW | 註冊後 7 天內 15% 返水（須在註冊後 6 小時內激活，返水無流水要求）；聯盟計畫固定 40% 淨收益分成，無負結轉。 | 註冊後 7 天內 15% 返水（須在註冊後 6 小時內激活，返水無流水要求）。 |
| en | 15% rakeback for the first 7 days after registration (activate within 6 hours of signing up; no wagering requirement on rakeback); the affiliate program pays a flat 40% net revenue share with no negative carryover. | 15% rakeback for the first 7 days after registration (activate within 6 hours of signing up; no wagering requirement on rakeback). |
| ko | 가입 후 7일 동안 15% 레이크백(가입 후 6시간 이내에 활성화해야 하며 레이크백에는 베팅 요건 없음). 제휴 프로그램은 마이너스 이월 없이 순수익의 40%를 고정 지급합니다. | 가입 후 7일 동안 15% 레이크백(가입 후 6시간 이내에 활성화해야 하며 레이크백에는 베팅 요건 없음). |
| ja | 登録後7日間は15%のレーキバック（登録後6時間以内に有効化が必要。レーキバックに賭け条件なし）。アフィリエイトプログラムはマイナス繰り越しなしで純収益の40%を固定で支払います。 | 登録後7日間は15%のレーキバック（登録後6時間以内に有効化が必要。レーキバックに賭け条件なし）。 |
| ar | استرداد بنسبة 15% خلال أول 7 أيام بعد التسجيل (فعّله خلال 6 ساعات من التسجيل؛ ولا يوجد شرط رهان على الاسترداد)؛ ويدفع برنامج الشركاء حصة ثابتة قدرها 40% من صافي الإيرادات دون ترحيل سلبي. | استرداد بنسبة 15% خلال أول 7 أيام بعد التسجيل (فعّله خلال 6 ساعات من التسجيل؛ ولا يوجد شرط رهان على الاسترداد). |
| th | เรคแบ็ก 15% ใน 7 วันแรกหลังสมัคร (ต้องเปิดใช้ภายใน 6 ชั่วโมงหลังสมัคร ไม่มีข้อกำหนดเทิร์นสำหรับเรคแบ็ก) โปรแกรมพันธมิตรจ่ายส่วนแบ่งรายได้สุทธิคงที่ 40% ไม่มีการยกยอดติดลบ | เรคแบ็ก 15% ใน 7 วันแรกหลังสมัคร (ต้องเปิดใช้ภายใน 6 ชั่วโมงหลังสมัคร ไม่มีข้อกำหนดเทิร์นสำหรับเรคแบ็ก) |
| es | 15% de rakeback durante los primeros 7 días tras el registro (actívalo dentro de las 6 horas posteriores al registro; el rakeback no tiene requisito de apuesta); el programa de afiliados paga una participación fija del 40% de los ingresos netos sin arrastre negativo. | 15% de rakeback durante los primeros 7 días tras el registro (actívalo dentro de las 6 horas posteriores al registro; el rakeback no tiene requisito de apuesta). |
| fr | 15 % de rakeback pendant les 7 premiers jours après l'inscription (à activer dans les 6 heures suivant l'inscription ; aucune exigence de mise sur le rakeback) ; le programme d'affiliation verse une part fixe de 40 % des revenus nets sans report négatif. | 15 % de rakeback pendant les 7 premiers jours après l'inscription (à activer dans les 6 heures suivant l'inscription ; aucune exigence de mise sur le rakeback). |

### rollbit · body

| 语言 | 改前 | 改后 |
|---|---|---|
| zh-CN | 无迎新奖金；注册后首 24 小时 15% 返水（部分来源称 10% Rakeboost，口径待核），之后 5% 持续返水；站内推荐返佣为被推荐人下注 house edge 的 10%。 | 无迎新奖金；注册后首 24 小时 15% 返水（部分来源称 10% Rakeboost，口径待核），之后 5% 持续返水。 |
| zh-TW | 無迎新獎金；註冊後首 24 小時 15% 返水（部分來源稱 10% Rakeboost，口徑待核），之後 5% 持續返水；站內推薦返佣為被推薦人下注 house edge 的 10%。 | 無迎新獎金；註冊後首 24 小時 15% 返水（部分來源稱 10% Rakeboost，口徑待核），之後 5% 持續返水。 |
| en | No welcome bonus; 15% rakeback for the first 24 hours after registration (some sources say 10% Rakeboost — unverified), then 5% ongoing rakeback; in-account referrals pay 10% of the house edge on referred wagers. | No welcome bonus; 15% rakeback for the first 24 hours after registration (some sources say 10% Rakeboost — unverified), then 5% ongoing rakeback. |
| ko | 웰컴 보너스는 없습니다. 가입 후 첫 24시간 동안 15% 레이크백(일부 출처는 10% Rakeboost라고 하며 미확인), 이후 5% 지속 레이크백. 계정 내 추천은 피추천인 베팅의 하우스 엣지 중 10%를 지급합니다. | 웰컴 보너스는 없습니다. 가입 후 첫 24시간 동안 15% 레이크백(일부 출처는 10% Rakeboost라고 하며 미확인), 이후 5% 지속 레이크백. |
| ja | ウェルカムボーナスはありません。登録後最初の24時間は15%のレーキバック（一部情報源では10%のRakeboostとされ、未確認）、その後は5%の継続レーキバック。アカウント内紹介は、被紹介者のベットのハウスエッジの10%が支払われます。 | ウェルカムボーナスはありません。登録後最初の24時間は15%のレーキバック（一部情報源では10%のRakeboostとされ、未確認）、その後は5%の継続レーキバック。 |
| ar | لا توجد مكافأة ترحيبية؛ استرداد بنسبة 15% خلال أول 24 ساعة بعد التسجيل (تقول بعض المصادر 10% Rakeboost — غير مؤكد)، ثم استرداد مستمر بنسبة 5%؛ وتدفع الإحالات داخل الحساب 10% من ميزة الكازينو على رهانات المُحالين. | لا توجد مكافأة ترحيبية؛ استرداد بنسبة 15% خلال أول 24 ساعة بعد التسجيل (تقول بعض المصادر 10% Rakeboost — غير مؤكد)، ثم استرداد مستمر بنسبة 5%. |
| th | ไม่มีโบนัสต้อนรับ เรคแบ็ก 15% ใน 24 ชั่วโมงแรกหลังสมัคร (บางแหล่งข้อมูลระบุ 10% Rakeboost ซึ่งยังไม่ยืนยัน) จากนั้นเรคแบ็กต่อเนื่อง 5% การแนะนำในบัญชีจ่าย 10% ของ house edge จากยอดเดิมพันของผู้ถูกแนะนำ | ไม่มีโบนัสต้อนรับ เรคแบ็ก 15% ใน 24 ชั่วโมงแรกหลังสมัคร (บางแหล่งข้อมูลระบุ 10% Rakeboost ซึ่งยังไม่ยืนยัน) จากนั้นเรคแบ็กต่อเนื่อง 5% |
| es | Sin bono de bienvenida; 15% de rakeback durante las primeras 24 horas tras el registro (algunas fuentes dicen 10% de Rakeboost, sin verificar) y luego un 5% de rakeback continuo; las recomendaciones dentro de la cuenta pagan el 10% de la ventaja de la casa sobre las apuestas referidas. | Sin bono de bienvenida; 15% de rakeback durante las primeras 24 horas tras el registro (algunas fuentes dicen 10% de Rakeboost, sin verificar) y luego un 5% de rakeback continuo. |
| fr | Pas de bonus de bienvenue ; 15 % de rakeback pendant les 24 premières heures après l'inscription (certaines sources indiquent 10 % de Rakeboost — non vérifié), puis 5 % de rakeback continu ; les parrainages dans le compte versent 10 % de l'avantage de la maison sur les mises parrainées. | Pas de bonus de bienvenue ; 15 % de rakeback pendant les 24 premières heures après l'inscription (certaines sources indiquent 10 % de Rakeboost — non vérifié), puis 5 % de rakeback continu. |

### cloudbet · terms

| 语言 | 改前 | 改后 |
|---|---|---|
| zh-CN | 无流水要求；自首存后首注起 30 天或达上限时结束；个别联盟站另称首存 50 美元+ 得 150 免费旋转，未经官网证实。 | 无流水要求；自首存后首注起 30 天或达上限时结束；个别第三方网站另称首存 50 美元+ 得 150 免费旋转，未经官网证实。 |
| zh-TW | 無流水要求；自首存後首注起 30 天或達上限時結束；個別聯盟站另稱首存 50 美元+ 得 150 免費旋轉，未經官網證實。 | 無流水要求；自首存後首注起 30 天或達上限時結束；個別第三方網站另稱首存 50 美元+ 得 150 免費旋轉，未經官網證實。 |
| en | No wagering requirements. Ends 30 days after your first bet following your first deposit, or when the cap is reached. Some affiliate sites also mention 150 free spins for a $50+ first deposit — not confirmed by the official site. | No wagering requirements. Ends 30 days after your first bet following your first deposit, or when the cap is reached. Some third-party sites also mention 150 free spins for a $50+ first deposit — not confirmed by the official site. |
| ko | 베팅 요건이 없습니다. 첫 입금 후 첫 베팅부터 30일이 지나거나 상한에 도달하면 종료됩니다. 일부 제휴 사이트는 50달러 이상 첫 입금 시 150회 무료 스핀도 언급하지만, 공식 사이트에서 확인되지 않았습니다. | 베팅 요건이 없습니다. 첫 입금 후 첫 베팅부터 30일이 지나거나 상한에 도달하면 종료됩니다. 일부 제3자 사이트는 50달러 이상 첫 입금 시 150회 무료 스핀도 언급하지만, 공식 사이트에서 확인되지 않았습니다. |
| ja | 賭け条件はありません。初回入金後の初回ベットから30日後、または上限到達時に終了します。一部のアフィリエイトサイトでは50ドル以上の初回入金で150回フリースピンとも案内されていますが、公式サイトでは確認されていません。 | 賭け条件はありません。初回入金後の初回ベットから30日後、または上限到達時に終了します。一部の第三者サイトでは50ドル以上の初回入金で150回フリースピンとも案内されていますが、公式サイトでは確認されていません。 |
| ar | لا توجد متطلبات رهان. وينتهي بعد 30 يومًا من أول رهان بعد إيداعك الأول أو عند بلوغ الحد الأقصى. وتذكر بعض مواقع الشركاء أيضًا 150 لفة مجانية لإيداع أول بقيمة 50 دولارًا أو أكثر — وهو أمر لم يؤكده الموقع الرسمي. | لا توجد متطلبات رهان. وينتهي بعد 30 يومًا من أول رهان بعد إيداعك الأول أو عند بلوغ الحد الأقصى. وتذكر بعض مواقع الطرف الثالث أيضًا 150 لفة مجانية لإيداع أول بقيمة 50 دولارًا أو أكثر — وهو أمر لم يؤكده الموقع الرسمي. |
| th | ไม่มีข้อกำหนดเทิร์น สิ้นสุด 30 วันหลังเดิมพันครั้งแรกหลังฝากครั้งแรก หรือเมื่อถึงเพดาน เว็บพันธมิตรบางแห่งยังระบุว่าฝากครั้งแรก 50 ดอลลาร์ขึ้นไปได้รับฟรีสปิน 150 ครั้ง ซึ่งยังไม่ได้รับการยืนยันจากเว็บทางการ | ไม่มีข้อกำหนดเทิร์น สิ้นสุด 30 วันหลังเดิมพันครั้งแรกหลังฝากครั้งแรก หรือเมื่อถึงเพดาน เว็บบางแห่งยังระบุว่าฝากครั้งแรก 50 ดอลลาร์ขึ้นไปได้รับฟรีสปิน 150 ครั้ง ซึ่งยังไม่ได้รับการยืนยันจากเว็บทางการ |
| es | Sin requisitos de apuesta. Termina 30 días después de tu primera apuesta tras el primer depósito, o al alcanzar el tope. Algunos sitios de afiliados mencionan además 150 giros gratis por un primer depósito de 50 dólares o más, algo no confirmado por el sitio oficial. | Sin requisitos de apuesta. Termina 30 días después de tu primera apuesta tras el primer depósito, o al alcanzar el tope. Algunos sitios de terceros mencionan además 150 giros gratis por un primer depósito de 50 dólares o más, algo no confirmado por el sitio oficial. |
| fr | Aucune condition de mise. Se termine 30 jours après votre premier pari suivant le premier dépôt, ou à l'atteinte du plafond. Certains sites affiliés mentionnent aussi 150 tours gratuits pour un premier dépôt de 50 dollars ou plus, ce qui n'est pas confirmé par le site officiel. | Aucune condition de mise. Se termine 30 jours après votre premier pari suivant le premier dépôt, ou à l'atteinte du plafond. Certains sites tiers mentionnent aussi 150 tours gratuits pour un premier dépôt de 50 dollars ou plus, ce qui n'est pas confirmé par le site officiel. |

### roobet · terms

| 语言 | 改前 | 改后 |
|---|---|---|
| zh-CN | Rakeback 到账后无流水要求；每笔存款提款前须下注 1 次；联盟站 100% 首存匹配说法与官网政策冲突，未采用。 | Rakeback 到账后无流水要求；每笔存款提款前须下注 1 次；第三方网站 100% 首存匹配说法与官网政策冲突，未采用。 |
| zh-TW | Rakeback 到帳後無流水要求；每筆存款提款前須下注 1 次；聯盟站 100% 首存匹配說法與官網政策衝突，未採用。 | Rakeback 到帳後無流水要求；每筆存款提款前須下注 1 次；第三方網站 100% 首存匹配說法與官網政策衝突，未採用。 |
| en | Rakeback has no wagering requirement once received. Each deposit must be wagered once before withdrawal. Affiliate sites' claim of a 100% deposit match conflicts with official policy and was not used. | Rakeback has no wagering requirement once received. Each deposit must be wagered once before withdrawal. Third-party sites' claim of a 100% deposit match conflicts with official policy and was not used. |
| ko | Rakeback은 수령 후 베팅 요건이 없습니다. 각 입금은 출금 전에 1회 베팅해야 합니다. 제휴 사이트의 100% 입금 매치 주장은 공식 정책과 충돌하므로 사용하지 않았습니다. | Rakeback은 수령 후 베팅 요건이 없습니다. 각 입금은 출금 전에 1회 베팅해야 합니다. 제3자 사이트의 100% 입금 매치 주장은 공식 정책과 충돌하므로 사용하지 않았습니다. |
| ja | Rakebackは受領後に賭け条件はありません。各入金は出金前に1回ベットする必要があります。アフィリエイトサイトの100%入金マッチの主張は公式ポリシーと矛盾するため採用していません。 | Rakebackは受領後に賭け条件はありません。各入金は出金前に1回ベットする必要があります。第三者サイトの100%入金マッチの主張は公式ポリシーと矛盾するため採用していません。 |
| ar | لا توجد متطلبات رهان على الاسترداد بعد استلامه. ويجب المراهنة بكل إيداع مرة واحدة قبل السحب. ويتعارض ادعاء مواقع الشركاء بمطابقة إيداع بنسبة 100% مع السياسة الرسمية ولم يُستخدم. | لا توجد متطلبات رهان على الاسترداد بعد استلامه. ويجب المراهنة بكل إيداع مرة واحدة قبل السحب. ويتعارض ادعاء مواقع الطرف الثالث بمطابقة إيداع بنسبة 100% مع السياسة الرسمية ولم يُستخدم. |
| th | Rakeback ไม่มีข้อกำหนดเทิร์นหลังได้รับ เงินฝากแต่ละยอดต้องเดิมพัน 1 ครั้งก่อนถอน ข้ออ้างของเว็บพันธมิตรเรื่องโบนัสจับคู่ฝาก 100% ขัดกับนโยบายทางการ จึงไม่ได้ใช้ | Rakeback ไม่มีข้อกำหนดเทิร์นหลังได้รับ เงินฝากแต่ละยอดต้องเดิมพัน 1 ครั้งก่อนถอน ข้ออ้างของเว็บบางแห่งเรื่องโบนัสจับคู่ฝาก 100% ขัดกับนโยบายทางการ จึงไม่ได้ใช้ |
| es | El Rakeback no tiene requisito de apuesta una vez recibido. Cada depósito debe apostarse una vez antes de retirarlo. La afirmación de los afiliados de una igualación del 100 % contradice la política oficial y no se ha usado. | El Rakeback no tiene requisito de apuesta una vez recibido. Cada depósito debe apostarse una vez antes de retirarlo. La afirmación de sitios de terceros de una igualación del 100 % contradice la política oficial y no se ha usado. |
| fr | Le Rakeback n'a pas de condition de mise une fois reçu. Chaque dépôt doit être misé une fois avant le retrait. L'affirmation des affiliés d'une correspondance de 100 % contredit la politique officielle et n'a pas été retenue. | Le Rakeback n'a pas de condition de mise une fois reçu. Chaque dépôt doit être misé une fois avant le retrait. L'affirmation des sites tiers d'une correspondance de 100 % contredit la politique officielle et n'a pas été retenue. |

### stake · body

| 语言 | 改前 | 改后 |
|---|---|---|
| zh-CN | 联盟站专属：用码 SICOM 可得 200% 首存匹配，最高 4,000 美元（最低存款 10 美元，须注册后 24 小时内领取）；官网无传统首存匹配，另有 Rakeback 与 VIP 体系。 | 专属优惠码：用码 SICOM 可得 200% 首存匹配，最高 4,000 美元（最低存款 10 美元，须注册后 24 小时内领取）；官网无传统首存匹配，另有 Rakeback 与 VIP 体系。 |
| zh-TW | 聯盟站專屬：用碼 SICOM 可得 200% 首存匹配，最高 4,000 美元（最低存款 10 美元，須註冊後 24 小時內領取）；官網無傳統首存匹配，另有 Rakeback 與 VIP 體系。 | 專屬優惠碼：用碼 SICOM 可得 200% 首存匹配，最高 4,000 美元（最低存款 10 美元，須註冊後 24 小時內領取）；官網無傳統首存匹配，另有 Rakeback 與 VIP 體系。 |
| en | Affiliate exclusive: code SICOM unlocks a 200% first-deposit match of up to $4,000 (minimum deposit $10, must be claimed within 24 hours of registration). The official site has no traditional deposit match; a Rakeback and VIP system runs instead. | Exclusive code: code SICOM unlocks a 200% first-deposit match of up to $4,000 (minimum deposit $10, must be claimed within 24 hours of registration). The official site has no traditional deposit match; a Rakeback and VIP system runs instead. |
| ko | 제휴 전용: 코드 SICOM으로 첫 입금 200% 매치 최대 4,000달러를 받을 수 있습니다(최소 입금 10달러, 가입 후 24시간 이내 수령 필요). 공식 사이트에는 전통적인 입금 매치가 없으며, 대신 Rakeback 및 VIP 시스템이 운영됩니다. | 전용 코드: 코드 SICOM으로 첫 입금 200% 매치 최대 4,000달러를 받을 수 있습니다(최소 입금 10달러, 가입 후 24시간 이내 수령 필요). 공식 사이트에는 전통적인 입금 매치가 없으며, 대신 Rakeback 및 VIP 시스템이 운영됩니다. |
| ja | アフィリエイト限定：コードSICOMで初回入金200%マッチ最大4,000ドルを獲得できます（最低入金10ドル、登録後24時間以内に受け取り必須）。公式サイトには従来の入金マッチはなく、代わりにRakebackとVIPシステムがあります。 | 限定コード：コードSICOMで初回入金200%マッチ最大4,000ドルを獲得できます（最低入金10ドル、登録後24時間以内に受け取り必須）。公式サイトには従来の入金マッチはなく、代わりにRakebackとVIPシステムがあります。 |
| ar | حصري للشركاء: يفتح الرمز SICOM مطابقة إيداع أول بنسبة 200% تصل إلى 4,000 دولار (الحد الأدنى للإيداع 10 دولارات، ويجب المطالبة بها خلال 24 ساعة من التسجيل). ولا يقدم الموقع الرسمي مطابقة إيداع تقليدية؛ بل يعمل نظام استرداد وVIP بدلًا من ذلك. | رمز حصري: يفتح الرمز SICOM مطابقة إيداع أول بنسبة 200% تصل إلى 4,000 دولار (الحد الأدنى للإيداع 10 دولارات، ويجب المطالبة بها خلال 24 ساعة من التسجيل). ولا يقدم الموقع الرسمي مطابقة إيداع تقليدية؛ بل يعمل نظام استرداد وVIP بدلًا من ذلك. |
| th | เฉพาะพันธมิตร: ใช้รหัส SICOM รับโบนัสจับคู่ฝากครั้งแรก 200% สูงสุด 4,000 ดอลลาร์ (ฝากขั้นต่ำ 10 ดอลลาร์ ต้องรับภายใน 24 ชั่วโมงหลังสมัคร) เว็บทางการไม่มีโบนัสจับคู่ฝากแบบดั้งเดิม แต่มีระบบ Rakeback และ VIP แทน | รหัสพิเศษ: ใช้รหัส SICOM รับโบนัสจับคู่ฝากครั้งแรก 200% สูงสุด 4,000 ดอลลาร์ (ฝากขั้นต่ำ 10 ดอลลาร์ ต้องรับภายใน 24 ชั่วโมงหลังสมัคร) เว็บทางการไม่มีโบนัสจับคู่ฝากแบบดั้งเดิม แต่มีระบบ Rakeback และ VIP แทน |
| es | Exclusivo de afiliados: el código SICOM desbloquea un 200 % de igualación del primer depósito hasta 4.000 dólares (depósito mínimo de 10 dólares; debe reclamarse dentro de las 24 horas posteriores al registro). El sitio oficial no tiene igualación tradicional; en su lugar hay un sistema de Rakeback y VIP. | Código exclusivo: el código SICOM desbloquea un 200 % de igualación del primer depósito hasta 4.000 dólares (depósito mínimo de 10 dólares; debe reclamarse dentro de las 24 horas posteriores al registro). El sitio oficial no tiene igualación tradicional; en su lugar hay un sistema de Rakeback y VIP. |
| fr | Exclusivité affiliés : le code SICOM débloque une correspondance de 200 % sur le premier dépôt jusqu'à 4 000 dollars (dépôt minimum de 10 dollars, à réclamer dans les 24 heures suivant l'inscription). Le site officiel n'a pas de correspondance traditionnelle ; un système de Rakeback et VIP est proposé à la place. | Code exclusif : le code SICOM débloque une correspondance de 200 % sur le premier dépôt jusqu'à 4 000 dollars (dépôt minimum de 10 dollars, à réclamer dans les 24 heures suivant l'inscription). Le site officiel n'a pas de correspondance traditionnelle ; un système de Rakeback et VIP est proposé à la place. |

### stake · terms

| 语言 | 改前 | 改后 |
|---|---|---|
| zh-CN | 流水 40x（存款 + 奖金），30 天内完成；奖励数字为联盟站口径，具体以官方网站为准。 | 流水 40x（存款 + 奖金），30 天内完成；奖励数字为第三方网站口径，具体以官方网站为准。 |
| zh-TW | 流水 40x（存款 + 獎金），30 天內完成；獎勵數字為聯盟站口徑，具體以官方網站為準。 | 流水 40x（存款 + 獎金），30 天內完成；獎勵數字為第三方網站口徑，具體以官方網站為準。 |
| en | Wagering 40x (deposit + bonus), to be completed within 30 days. The bonus figures follow affiliate-site reporting; see the official website for details. | Wagering 40x (deposit + bonus), to be completed within 30 days. The bonus figures follow third-party site reporting; see the official website for details. |
| ko | 베팅 요건 40배(입금 + 보너스)이며 30일 이내에 완료해야 합니다. 보너스 수치는 제휴 사이트 기준이며 자세한 내용은 공식 웹사이트를 참조하세요. | 베팅 요건 40배(입금 + 보너스)이며 30일 이내에 완료해야 합니다. 보너스 수치는 제3자 사이트 기준이며 자세한 내용은 공식 웹사이트를 참조하세요. |
| ja | 賭け条件40倍（入金＋ボーナス）、30日以内に完了すること。ボーナス数値はアフィリエイトサイトの表記に基づきます。詳細は公式サイトをご確認ください。 | 賭け条件40倍（入金＋ボーナス）、30日以内に完了すること。ボーナス数値は第三者サイトの表記に基づきます。詳細は公式サイトをご確認ください。 |
| ar | متطلبات الرهان 40 ضعفًا (الإيداع + المكافأة)، ويجب إكمالها خلال 30 يومًا. وأرقام المكافآت وفقًا لمواقع الشركاء؛ راجع الموقع الرسمي للتفاصيل. | متطلبات الرهان 40 ضعفًا (الإيداع + المكافأة)، ويجب إكمالها خلال 30 يومًا. وأرقام المكافآت وفقًا لمواقع الطرف الثالث؛ راجع الموقع الرسمي للتفاصيل. |
| th | เทิร์น 40 เท่า (เงินฝาก + โบนัส) ต้องทำให้ครบภายใน 30 วัน ตัวเลขโบนัสเป็นไปตามข้อมูลจากเว็บพันธมิตร ดูรายละเอียดได้ที่เว็บไซต์ทางการ | เทิร์น 40 เท่า (เงินฝาก + โบนัส) ต้องทำให้ครบภายใน 30 วัน ตัวเลขโบนัสเป็นไปตามข้อมูลจากเว็บบางแห่ง ดูรายละเอียดได้ที่เว็บไซต์ทางการ |
| es | Apuesta de 40x (depósito + bono), a completar en 30 días. Las cifras del bono siguen lo publicado por los afiliados; consulta el sitio web oficial para más detalles. | Apuesta de 40x (depósito + bono), a completar en 30 días. Las cifras del bono siguen lo publicado por sitios de terceros; consulta el sitio web oficial para más detalles. |
| fr | Mise de 40x (dépôt + bonus), à compléter en 30 jours. Les chiffres du bonus suivent les publications des affiliés ; voir le site officiel pour plus de détails. | Mise de 40x (dépôt + bonus), à compléter en 30 jours. Les chiffres du bonus suivent les publications de sites tiers ; voir le site officiel pour plus de détails. |

### shuffle · body

| 语言 | 改前 | 改后 |
|---|---|---|
| zh-CN | 联盟站专属：用码 CORG 可得 200% 首存匹配，最高 2,000 美元（最低存款 20 美元）；官网标准为 100% 最高 1,000 美元。 | 专属优惠码：用码 CORG 可得 200% 首存匹配，最高 2,000 美元（最低存款 20 美元）；官网标准为 100% 最高 1,000 美元。 |
| zh-TW | 聯盟站專屬：用碼 CORG 可得 200% 首存匹配，最高 2,000 美元（最低存款 20 美元）；官網標準為 100% 最高 1,000 美元。 | 專屬優惠碼：用碼 CORG 可得 200% 首存匹配，最高 2,000 美元（最低存款 20 美元）；官網標準為 100% 最高 1,000 美元。 |
| en | Affiliate exclusive: code CORG unlocks a 200% first-deposit match of up to $2,000 (minimum deposit $20). The official standard is 100% up to $1,000. | Exclusive code: code CORG unlocks a 200% first-deposit match of up to $2,000 (minimum deposit $20). The official standard is 100% up to $1,000. |
| ko | 제휴 전용: 코드 CORG로 첫 입금 200% 매치 최대 2,000달러를 받을 수 있습니다(최소 입금 20달러). 공식 기준은 100% 최대 1,000달러입니다. | 전용 코드: 코드 CORG로 첫 입금 200% 매치 최대 2,000달러를 받을 수 있습니다(최소 입금 20달러). 공식 기준은 100% 최대 1,000달러입니다. |
| ja | アフィリエイト限定：コードCORGで初回入金200%マッチ最大2,000ドルを獲得できます（最低入金20ドル）。公式の標準は100%最大1,000ドルです。 | 限定コード：コードCORGで初回入金200%マッチ最大2,000ドルを獲得できます（最低入金20ドル）。公式の標準は100%最大1,000ドルです。 |
| ar | حصري للشركاء: يفتح الرمز CORG مطابقة إيداع أول بنسبة 200% تصل إلى 2,000 دولار (الحد الأدنى للإيداع 20 دولارًا). والمعيار الرسمي هو 100% حتى 1,000 دولار. | رمز حصري: يفتح الرمز CORG مطابقة إيداع أول بنسبة 200% تصل إلى 2,000 دولار (الحد الأدنى للإيداع 20 دولارًا). والمعيار الرسمي هو 100% حتى 1,000 دولار. |
| th | เฉพาะพันธมิตร: ใช้รหัส CORG รับโบนัสจับคู่ฝากครั้งแรก 200% สูงสุด 2,000 ดอลลาร์ (ฝากขั้นต่ำ 20 ดอลลาร์) มาตรฐานทางการคือ 100% สูงสุด 1,000 ดอลลาร์ | รหัสพิเศษ: ใช้รหัส CORG รับโบนัสจับคู่ฝากครั้งแรก 200% สูงสุด 2,000 ดอลลาร์ (ฝากขั้นต่ำ 20 ดอลลาร์) มาตรฐานทางการคือ 100% สูงสุด 1,000 ดอลลาร์ |
| es | Exclusivo de afiliados: el código CORG desbloquea un 200 % de igualación del primer depósito hasta 2.000 dólares (depósito mínimo de 20 dólares). El estándar oficial es del 100 % hasta 1.000 dólares. | Código exclusivo: el código CORG desbloquea un 200 % de igualación del primer depósito hasta 2.000 dólares (depósito mínimo de 20 dólares). El estándar oficial es del 100 % hasta 1.000 dólares. |
| fr | Exclusivité affiliés : le code CORG débloque une correspondance de 200 % sur le premier dépôt jusqu'à 2 000 dollars (dépôt minimum de 20 dollars). Le standard officiel est de 100 % jusqu'à 1 000 dollars. | Code exclusif : le code CORG débloque une correspondance de 200 % sur le premier dépôt jusqu'à 2 000 dollars (dépôt minimum de 20 dollars). Le standard officiel est de 100 % jusqu'à 1 000 dollars. |

## 5. 保留的用户向返水/返现行（未改写，19 行）

以下为玩家向奖励（返水 / Rakeback / 返现），非推荐人佣金，按清理边界保留：
bc-game body ar/th（BCD 返现最高 360%）、betpanda body 9（每周返现 10%、周四 20% Reload）、
cloudbet body ar（10% 返水）、duelbits body ar（Ace's Rewards 最高 50% 返水）、gamdom badge ar
（15% 返水 7 天）、rollbit title + badge ar、roobet body ar（即时返水）、thrill body + terms ar（即时返水）。

## 6. 新增 FAQ Q4（migration-035，135 行）

问题模板（各语言）：zh-CN「{名} 有哪些持续活动、VIP 或赛事？」/ zh-TW「{名} 有哪些持續活動、VIP 或賽事？」/
en「What ongoing promotions, VIP perks or tournaments does {名} offer?」/ ko / ja / ar / th / es / fr（九语言版见迁移文件）。
每条答案末尾带当语言结尾句「具体活动与条款以官方网站为准。」。dexsport 无可核实事实，本轮不新增，标待核实。

| 赌场 | zh-CN 答案（其余 8 语言为同内容翻译，见迁移文件） | 来源（核验 2026-11-28） |
|---|---|---|
| BC.GAME | BC.GAME 设多级 VIP 体系（青铜、白银、黄金、铂金、钻石/SVIP），投注累计经验值（XP）升级，娱乐场每投注 1 美元得 1 XP、体育每 1 美元得 2 XP；升级奖励、返水、充值奖励与日/周/月奖励随等级解锁，另有幸运转盘、每日任务、每日竞赛与每周抽奖。 | https://bitedge.com/crypto-casinos/bc-game-casino-review/<br>https://worldpokerdeals.com/online-casinos/bcgame-casino-review |
| BetFury | BetFury 设 20 级等级体系，返水为每注 house edge 的 10%（每 20 分钟可领一次）；返现按等级为 5%–25%，每周二、周五结算；另有周/月等级奖励，VIP 俱乐部自 10 级起，BFG 代币可质押分享平台收益。 | https://betfury-casino.com/bonuses/cashback/ |
| Betpanda | Betpanda 的持续活动包括每周返现 10% 与每周四 20% Reload，迎新奖金为首存 100% 匹配最高 1 BTC。 | https://cryptomaniaks.com/gambling/reviews/betpanda |
| BK8 | BK8.io 设 VIP 等级（Bronze、Silver、Gold、Platinum、Titanium、Diamond），按累计投注额升级；各等级享即时/每日/每周/每月返水、免费旋转与免费投注，高等级另有生日奖励与专属 VIP 客服。 | https://masons-accountants.com/rebates/ |
| Cloudbet | Cloudbet Rewards 为常设忠诚计划，共 8 档（Bronze 至 Blue Diamond），按终身投注额升级、等级不降；返水为 5%/10%，TURBO 加成最高 25%，另有升级奖励与日/周/月现金掉落，高等级享 VIP 专属客服。 | https://www.bestbitcoincasino.com/review/cloudbet/<br>https://media.cloudbet.com/373542-cloudbet-launches-welcome-package-a-vip-launchpad-for-new-players/text |
| Duelbits | Duelbits 的 Ace's Rewards 为 30 级 VIP 体系，返水以 Bits 形式发放：即时 10%、每日/每周/每月各 5%（按 house edge 计），升级另有奖励；另有每日与每周排行榜及各类挑战赛。 | https://www.all4wins.com/Reviews-page/DuelBits/Bonus/<br>https://cs2-gamble.com/duelbits-casino-review |
| FortuneJack | FortuneJack 的 Jack's Loyalty Club 按 Jack Points（JP）升级，老虎机每投注 1 美元得 1 JP（体育 50%、真人娱乐场与 Crash 类 25%）；等级从 Bronze 至 Legend，返现 2%–15%，Silver I 起解锁每日返水与每周 Reload，另有月返现。 | https://www.ccn.com/crypto-casinos/reviews/fortunejack/<br>https://casinobee.com/reviews/fortunejack-casino/ |
| Gamdom | Gamdom Rewards 的返水分即时、每日、每周、每月四个池发放；Royalty Up 共 24 级、8 档（Bronze 至 Opal）；King of the Hill 为定期排行榜赛事，分每日与半月榜。 | https://gamdom.com/ |
| Rainbet | Rainbet 设 7 档 VIP（Bronze 至 Infernal Diamond），按累计投注额升级；返水每 15 分钟可领一次，另有每日/每周/赛前月/每月奖励；每日竞赛奖金池 25,000 美元、每周竞赛 100,000 美元，另有每周抽奖与各类挑战赛。 | https://www.igamingtoday.com/casino/rainbet/<br>https://worldpokerdeals.com/online-casinos/rainbet-casino-review |
| Rollbit | Rollbit 的持续活动包括 Daily Races（所有投注均计入排行，排名靠前的玩家分享奖池）、Challenges（率先达成指定倍数的玩家获奖），另有 Rollbit Rewards 忠诚计划（27 级，投注与存款累计忠诚积分，升级有奖励）。 | https://www.sportsgambler.com/review/rollbit/promo-code/ |
| Roobet | Roobet 官网无首存匹配与迎新优惠码；持续体系包括即时 Rakeback（新账户注册后 24 小时内 +10% 提升）、每周抽奖 100,000 美元与等级系统。 | https://www.bestbitcoincasino.com/bonus/roobet-promo-code/ |
| Shuffle | Shuffle VIP 为 50 余级忠诚体系，共 11 档（Bronze 至 Mythic），投注累计 XP 升级（娱乐场每 1 美元 1 XP、体育每 1 美元 3 XP），Bronze 需 1,000 XP；即时返水（house edge 的 5%）与日/周奖励自 Bronze 起，月奖励自 Silver 起，高等级享专属 VIP 客服；另有 SHFL Lottery 每周开奖与每周竞赛。 | https://shuffle.com/blog/shuffle-vip-program-explained-levels-and-rewards?modal=wallet<br>https://cryptobet.guide/review/shuffle/ |
| Sportsbet.io | Sportsbet.io 的 Clubhouse 为 7 档忠诚计划（Steel 至 Diamond），投注累计积分升级，每月可领奖励（免费投注、免费旋转或返现）；另有邀约制 VIP Clubhouse（专属经理、奢华奖励与专属活动），以及 4-3 Free、Bet Builder 与 Price Boost 等玩法功能。 | https://www.sportsbet.io/blog/clubhouse/what-is-the-clubhouse |
| Stake | Stake VIP 共 15 级（Bronze 至 Obsidian），投注累计 10,000 积分即可加入 Bronze；每周奖励、每月奖励、升级奖励与返水各等级均有，Silver 起奖励递增，Platinum 起享每日奖励，Diamond 起享定制权益与专属客服。 | https://help.stake.com/en/articles/9968893-what-are-the-stake-vip-levels-benefits |
| Thrill | Thrill 无首存匹配类迎新活动；持续体系包括即时 Rakeback（每注即时返还）、周/月奖励与 16 级 VIP，升级现金如 Bronze 15 美元、Diamond I 12,800 美元。 | https://gamblino.com/reviews/thrill/ |

冲突与取舍（详见 migration-035 头注）：BC.GAME 总等级数来源冲突（37 vs 140+），不写总数；
Rainbet 月竞赛奖池冲突（$500,000 vs $1,000,000），不写月金额；Duelbits 每周排行榜奖池来源不一，
不写每周金额；FortuneJack 车库档位说法已弃用；Shuffle 以官方博客 11 档为准；BK8 仅用 BK8.io 体系，
不写门槛数字；Rollbit 排除时限性活动。

## 7. 种子同步

改写同步至：`lib/data/platforms.ts`（5 家介绍）、`database/seed.sql` L69–73、
`database/migration-022-content-enrichment.sql`（介绍译文 + FAQ Q1，仅 Q1，Q2 不动）、
`database/seed-expansion-candidates-20261127.sql`（`cand_*` 行 + FAQ + gamdom/rollbit 奖励 en/zh-CN）、
`database/migration-021-rewards-completion.sql`（gamdom/rollbit 奖励 7 语言）、
`database/seed-platform-rewards-20261127.sql`（cloudbet/roobet/stake/shuffle 奖励 9 语言）。
Q4 新增行仅在 migration-035（新库经迁移文件获得，与 migration-027 口径一致）。

## 8. 验证

见 `tests/casino-rebate-cleanup-20261128.test.ts`：介绍与 FAQ 全语言 0 命中、Q2 披露句 144 行保留、
奖励免责小字 144 行保留、奖励窄口径检查器 0 命中、Q4 135 行存在且 dexsport 无 Q4、种子静态检查。
