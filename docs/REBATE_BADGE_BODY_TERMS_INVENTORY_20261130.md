# JB8.ai 奖励正文/条款返佣表述清点（migration-048 第一阶段，2026-11-30）

**范围与口径**：线上 D1 `platform_rewards` 全表 414 行（2026-11-30 实查）；
只清点、不改写。命中词：rebate / rakeback / cashback / commission / referr /
返佣 / 返还（含繁体 返還）/ 返现 / 返水 / 佣金（含繁体 傭金）/ 推薦 / 리베이트 / 레이크백 /
캐시백 / レーキバック / リベート / キャッシュバック / 還元 / 환급 / reembolso / remboursement /
استرداد / เงินคืน / เรคแบ็ก / parrainage / عمولة / คอมมิชชัน / 報酬。
本阶段只改了 badge/title（migration-048，54 行）与代码模板；以下 body/terms 均未动，
由主理人定夺是否改写、如何改写。

**汇总**：body 命中 158 行，terms 命中 63 行，合计 221 行，涉及 26 家平台。

## 按平台汇总（行数）

| 平台 | body | terms | 备注 |
|---|---|---|---|
| 1inch | 0 | 3 | 仅 terms 否定表述：无公开推荐好友页，老推荐链接已退役 |
| aster | 9 | 0 | body 首句即 5% 手续费返还；另有 Harvest 积分 |
| bc-game | 9 | 0 | body 第四次存款 BCD 返水最高 360%（该 360% 口径本身存疑，见 MEMORY） |
| betpanda | 8 | 0 | body 每周返现 10% |
| binance | 8 | 8 | body/terms 手续费返还券最高 100 美元 |
| bybit | 3 | 0 | body 推荐任务最高 250 USDT（en/fr 行） |
| cloudbet | 9 | 0 | body 娱乐场 10% Rakeback |
| coinbase | 3 | 0 | body 推荐奖励：买 15 美元得 20 美元 BTC（en/fr 行） |
| coinex | 8 | 0 | body 返现券 |
| cwallet | 7 | 0 | body/terms 10 USDC 手续费返还券 |
| duelbits | 9 | 0 | body 最高 50% 返水 |
| gamdom | 9 | 0 | body 注册后 7 天 15% 返水 |
| htx | 8 | 0 | body 手续费返还券 |
| imtoken | 0 | 3 | 仅 terms 否定表述：钱包本体无推荐/积分计划 |
| jupiter | 8 | 8 | body/terms 持卡 2% 返现 |
| lighter | 9 | 9 | body/terms 已付手续费 10% 每周一以 LIT 返还 |
| nordvpn | 3 | 3 | 仅 30 天退款保证（money-back guarantee，误报，非返佣） |
| okx | 3 | 8 | body 首笔交易全额返还礼包；terms 奖励可能是返现卡 |
| pancakeswap | 3 | 0 | 仅否定表述：目前无公开新人礼包或推荐活动 |
| rollbit | 9 | 0 | body 无迎新奖金；首 24 小时 15% 返水，之后 5% 持续返水 |
| roobet | 9 | 9 | body/terms 即时 Rakeback（+10% 提升） |
| stake | 9 | 0 | body 另有 Rakeback 与 VIP 体系 |
| surfshark | 3 | 3 | 仅 30 天退款保证（误报，非返佣） |
| thrill | 9 | 9 | body/terms 即时 Rakeback |
| uniswap | 1 | 0 | 仅 ja 行 UNI 報酬一词 |
| upbit | 2 | 0 | body 限时活动含 referral rewards（en/fr 行） |

## 逐行清单（slug / locale / field / 命中词 / 正文前 120 字）

- 1inch · en · terms · [ended] · referr · The official website and help center have no public refer-a-friend page; the old referral link format belongs to a retir
- 1inch · fr · terms · [ended] · parrainage · Le site officiel et le centre d'aide n'ont pas de page publique de parrainage ; l'ancien format de lien de parrainage ap
- 1inch · zh-TW · terms · [ended] · 推薦 · 官網與幫助中心無公開的推薦好友頁面；舊版推薦連結格式屬於已退役的老計畫。
- aster · ar · body · [published] · استرداد · يحصل المستخدمون الجدد على استرداد بنسبة 5% من رسوم التداول. كما يجري برنامج نقاط Harvest (نقاط Rh)، وترتبط النقاط بمكافآ
- aster · en · body · [published] · rebate · New users get a 5% rebate on trading fees. The Harvest points program (Rh points) is also running, with points tied to $
- aster · es · body · [published] · reembolso/rembours · Los usuarios nuevos obtienen un 5% de reembolso en las comisiones de trading. También está en marcha el programa de punt
- aster · fr · body · [published] · reembolso/rembours · Les nouveaux utilisateurs obtiennent un remboursement de 5 % sur les frais de trading. Le programme de points Harvest (p
- aster · ja · body · [published] · 報酬, 還元/환급/返還 · 新規ユーザーは取引手数料の5%還元を受けられます。Harvestポイントプログラム（Rhポイント）も実施中で、ポイントはASTERトークン報酬に紐付いています。
- aster · ko · body · [published] · 還元/환급/返還 · 신규 사용자는 거래 수수료의 5%를 환급받을 수 있습니다. Harvest 포인트 프로그램(Rh 포인트)도 진행 중이며, 포인트는 ASTER 토큰 보상과 연결됩니다.
- aster · th · body · [published] · เงินคืน/เรคแบ็ก · ผู้ใช้ใหม่ได้รับเงินคืนค่าธรรมเนียมการเทรด 5% นอกจากนี้ยังมีโปรแกรมคะแนน Harvest (คะแนน Rh) ที่กำลังดำเนินอยู่ โดยคะแนนเ
- aster · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 新用户享 5% 手续费返还；另有 Harvest 积分活动（Rh 积分）进行中，积分对应 ASTER 代币奖励。
- aster · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 新用戶享 5% 手續費返還；另有 Harvest 積分活動（Rh 積分）進行中，積分對應 ASTER 代幣獎勵。
- bc-game · ar · body · [published] · استرداد · يحصل اللاعبون الجدد على مطابقة نقدية على مراحل لإيداعاتهم الأولى. ويحصل الإيداع الرابع على استرداد BCD بنسبة تصل إلى 360
- bc-game · en · body · [published] · rakeback · New players get a staged cash match on their first deposits. The 4th deposit earns BCD rakeback of up to 360%. Wagering 
- bc-game · es · body · [published] · rakeback · Los nuevos jugadores reciben una bonificación en efectivo por etapas en sus primeros depósitos. El cuarto depósito otorg
- bc-game · fr · body · [published] · rakeback · Les nouveaux joueurs reçoivent un bonus en espèces par étapes sur leurs premiers dépôts. Le 4e dépôt donne droit à un ra
- bc-game · ja · body · [published] · レーキバック/リベート/キャッシュバック · 新規プレイヤーは初回入金で段階的なキャッシュマッチを受けられます。4回目の入金では最大360%のBCDレーキバックが付与されます。賭け条件は40x〜45xで、解除済みのBCDに有効期限はなく、最低入金額は約10ドルです。
- bc-game · ko · body · [published] · 리베이트/레이크백/캐시백 · 신규 플레이어는 첫 입금에 대해 단계별 현금 매치를 받습니다. 네 번째 입금에는 최대 360%의 BCD 레이크백이 적용됩니다. 베팅 요건은 40x–45x이며, 잠금 해제된 BCD에는 유효기간이 없고, 최소 입금액은 
- bc-game · th · body · [published] · เงินคืน/เรคแบ็ก · ผู้เล่นใหม่จะได้รับเงินคืนแบบแบ่งขั้นตามยอดฝากครั้งแรก การฝากครั้งที่ 4 จะได้รับ BCD คืนสูงสุด 360% ข้อกำหนดการเทิร์นอยู
- bc-game · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 新用户首存礼包为分阶段现金匹配；第四次存款可享 BCD 返水，最高 360%。流水要求为 40x–45x；已解锁的 BCD 没有有效期；最低存款约 10 美元。
- bc-game · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 新用戶首存禮包為分階段現金匹配；第四次存款可享 BCD 返水，最高 360%。流水要求為 40x–45x；已解鎖的 BCD 沒有有效期；最低存款約 10 美元。
- betpanda · ar · body · [published] · استرداد · مكافأة ترحيبية: مطابقة الإيداع الأول بنسبة 100% حتى 1 BTC (أو ما يعادلها من العملات المشفرة)، بدون لفات مجانية. وتشمل ال
- betpanda · en · body · [published] · cashback · Welcome bonus: 100% first-deposit match up to 1 BTC (or equivalent crypto), with no free spins. Ongoing offers include 1
- betpanda · es · body · [published] · reembolso/rembours · Bono de bienvenida: igualación del 100 % del primer depósito hasta 1 BTC (o su equivalente en criptomonedas), sin giros 
- betpanda · fr · body · [published] · cashback · Bonus de bienvenue : correspondance de 100 % sur le premier dépôt jusqu'à 1 BTC (ou son équivalent en crypto), sans tour
- betpanda · ja · body · [published] · レーキバック/リベート/キャッシュバック · ウェルカムボーナス：初回入金100%マッチ最大1 BTC（または同等額の暗号資産）、フリースピンなし。週間キャッシュバック10%、毎週木曜20%リロードなどの継続特典もあります。
- betpanda · ko · body · [published] · 리베이트/레이크백/캐시백 · 웰컴 보너스: 첫 입금 100% 매치 최대 1 BTC(또는 동일 가치의 암호화폐), 무료 스핀 없음. 주간 캐시백 10%, 목요일 20% 리로드 등 지속적인 프로모션도 있습니다.
- betpanda · th · body · [published] · เงินคืน/เรคแบ็ก · โบนัสต้อนรับ: จับคู่ฝากครั้งแรก 100% สูงสุด 1 BTC (หรือคริปโตมูลค่าเท่ากัน) ไม่มีฟรีสปิน นอกจากนี้ยังมีเงินคืนรายสัปดาห์
- betpanda · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 迎新奖金：首存 100% 匹配，最高 1 BTC（或等值加密货币），无免费旋转；另有每周返现 10%、每周四 20% Reload 等持续活动。
- binance · ar · body · [published] · استرداد · تتيح مهام المستخدمين الجدد الحصول على قسائم استرداد رسوم تداول تصل قيمتها إلى 100 دولار أمريكي عند إكمال التحقق من الهوي
- binance · ar · terms · [published] · استرداد · المكافآت قسائم استرداد رسوم للتداول الفوري داخل تطبيق Binance فقط ولا يمكن سحبها مباشرة. ويجب إكمال المهام خلال المهلة ا
- binance · en · body · [published] · rebate · New-user tasks pay up to $100 in trading fee rebate vouchers for completing identity verification, a first deposit and a
- binance · en · terms · [published] · rebate · Rewards are fee rebate vouchers for spot trading in the Binance app only and cannot be withdrawn directly. Tasks must be
- binance · es · body · [published] · reembolso/rembours · Las tareas para usuarios nuevos pagan hasta 100 USD en cupones de reembolso de comisiones por completar la verificación 
- binance · es · terms · [published] · reembolso/rembours · Las recompensas son cupones de reembolso de comisiones solo para operaciones al contado dentro de la aplicación de Binan
- binance · fr · body · [published] · reembolso/rembours · Les tâches pour nouveaux utilisateurs rapportent jusqu'à 100 $ en bons de remboursement de frais de trading après vérifi
- binance · fr · terms · [published] · reembolso/rembours · Les récompenses sont des bons de remboursement de frais utilisables uniquement pour le trading au comptant dans l'applic
- binance · ja · body · [published] · 還元/환급/返還 · 新規ユーザータスクで最大100ドル分の取引手数料還元バウチャーを獲得できます。本人確認、初回入金、初回取引の3つのタスクを達成すると付与され、いずれも現物手数料の還元バウチャーで現金ではありません。招待コードで登録すると現物取引手数料20%
- binance · ja · terms · [published] · 還元/환급/返還 · 特典はBinanceアプリ内の現物取引にのみ使える手数料還元バウチャーで、直接出金はできません。タスクは登録後の期限内に完了する必要があります。期間限定のLifestyleイベントは最大26 USDT（2026-11-17〜2026-12-
- binance · ko · body · [published] · 還元/환급/返還 · 신규 사용자 미션을 완료하면 최대 100달러 상당의 거래 수수료 환급 바우처를 받을 수 있습니다. 본인 인증, 첫 입금, 첫 거래를 완료해야 하며, 모두 현물 수수료 환급 바우처로 현금이 아닙니다. 초대 코드로 가입
- binance · ko · terms · [published] · 還元/환급/返還 · 보상은 Binance 앱 내 현물 거래에만 사용할 수 있는 수수료 환급 바우처이며 직접 출금할 수 없습니다. 미션은 가입 후 제한 기간 안에 완료해야 합니다. 한정 Lifestyle 이벤트는 최대 26 USDT(20
- binance · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 新人任务最高 100 美元手续费返还券：完成身份验证、首存与首笔交易三项新手任务可领，均为现货手续费返还券，非现金；通过邀请码注册可享 20% 现货手续费折扣。任务与金额因地区而异，以 App 内 Rewards Hub 为准。
- binance · zh-CN · terms · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 奖励为手续费返还券，仅限 Binance App 内现货交易抵扣，不可直接提现；任务须在注册后限期内完成；限时 Lifestyle 活动最高 26 USDT（2026-11-17 至 2026-12-14）另见官方公告。
- binance · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 新人任務最高 100 美元手續費返還券：完成身份驗證、首存與首筆交易三項新手任務可領，均為現貨手續費返還券，非現金；通過邀請碼註冊可享 20% 現貨手續費折扣。任務與金額因地區而異，以 App 內 Rewards Hub 為準。
- binance · zh-TW · terms · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 獎勵為手續費返還券，僅限 Binance App 內現貨交易抵扣，不可直接提現；任務須在註冊後限期內完成；限時 Lifestyle 活動最高 26 USDT（2026-11-17 至 2026-12-14）另見官方公告。
- bybit · en · body · [published] · referr · New-player welcome gift of up to 5,100 USDT for completing sign-up, deposit and trading tasks, plus referral tasks worth
- bybit · fr · body · [published] · parrainage · Cadeau de bienvenue pour les nouveaux joueurs jusqu'à 5 100 USDT en accomplissant des tâches d'inscription, de dépôt et 
- bybit · zh-TW · body · [published] · 推薦 · 新用戶迎新禮包最高 5,100 USDT：註冊、入金與交易任務累計可領，另有推薦任務最高 250 USDT。獎勵多為交易金/優惠券，不可直接提現。
- cloudbet · ar · body · [published] · استرداد · حزمة ترحيب: مكافآت نقدية تصل إلى 2,500 دولار خلال أول 30 يومًا (نقد حقيقي قابل للسحب وليس أموال مكافآت مقفلة)، تشمل استر
- cloudbet · en · body · [published] · rakeback · Welcome package: up to $2,500 in cash rewards across your first 30 days (real cash you can withdraw, not locked bonus fu
- cloudbet · es · body · [published] · rakeback · Paquete de bienvenida: hasta 2.500 dólares en recompensas en efectivo durante tus primeros 30 días (efectivo real que pu
- cloudbet · fr · body · [published] · rakeback · Pack de bienvenue : jusqu'à 2 500 dollars de récompenses en espèces pendant vos 30 premiers jours (de l'argent réel reti
- cloudbet · ja · body · [published] · rakeback · ウェルカムパッケージ：最初の30日間で最大2,500ドルの現金特典（出金可能な本物の現金であり、ロックされたボーナスではありません）。カジノ10% Rakebackと毎日/毎週のキャッシュドロップを含みます。
- cloudbet · ko · body · [published] · rakeback · 웰컴 패키지: 첫 30일 동안 최대 2,500달러 현금 보상(출금 가능한 실제 현금이며 잠긴 보너스가 아님). 카지노 10% Rakeback과 일일/주간 현금 드롭이 포함됩니다.
- cloudbet · th · body · [published] · rakeback · แพ็กต้อนรับ: รางวัลเงินสดสูงสุด 2,500 ดอลลาร์ภายใน 30 วันแรก (เงินสดจริงที่ถอนได้ ไม่ใช่โบนัสที่ถูกล็อก) รวมถึง Rakeback
- cloudbet · zh-CN · body · [published] · rakeback · 迎新礼包：首 30 天内最高 2,500 美元现金奖励（可提现的真实现金，非锁定奖金），含娱乐场 10% Rakeback 与每日/每周现金掉落。
- cloudbet · zh-TW · body · [published] · rakeback · 迎新禮包：首 30 天內最高 2,500 美元現金獎勵（可提領的真正現金，非鎖定獎金），含娛樂場 10% Rakeback 與每日/每週現金掉落。
- coinbase · en · body · [published] · referr · New users who make a first purchase of $50 or more receive a random reward of $10 to $2,000 in BTC (99% get $10–$100). R
- coinbase · fr · body · [published] · parrainage · Les nouveaux utilisateurs qui effectuent un premier achat de 50 dollars ou plus reçoivent une récompense aléatoire de 10
- coinbase · zh-TW · body · [published] · 推薦 · 新用戶首筆購買 ≥50 美元，可隨機獲得 10 至 2,000 美元 BTC（99% 為 10 至 100 美元）；另有推薦獎勵：買 15 美元得 20 美元 BTC。
- coinex · ar · body · [published] · استرداد · مكافآت للمستخدمين الجدد تصل إلى 100 دولار عند إكمال ثلاث مهام: التحقق من الهوية، وإيداع صافٍ لا يقل عن 50 USDT، وحجم تدا
- coinex · en · body · [published] · cashback · New-user rewards of up to $100 for completing three tasks: identity verification, a net deposit of at least 50 USDT, and
- coinex · es · body · [published] · reembolso/rembours · Recompensas para usuarios nuevos de hasta $100 por completar tres tareas: verificación de identidad, un depósito neto de
- coinex · fr · body · [published] · reembolso/rembours · Des récompenses pour nouveaux utilisateurs allant jusqu'à 100 $ en accomplissant trois tâches : vérification d'identité,
- coinex · ja · body · [published] · レーキバック/リベート/キャッシュバック · 本人確認、50 USDT以上の純入金、累計取引量100ドル以上の3つのタスクを完了すると、最大100ドルの新規ユーザー特典を獲得できます。さらに20%の取引手数料割引もあります。特典の多くはバウチャーやキャッシュバッククーポンで、現金ではあ
- coinex · ko · body · [published] · 리베이트/레이크백/캐시백 · 세 가지 미션(본인 인증, 50 USDT 이상 순입금, 누적 거래량 100달러 이상)을 완료하면 최대 100달러의 신규 사용자 보상을 받을 수 있습니다. 여기에 20% 거래 수수료 할인도 적용됩니다. 보상은 대부분 
- coinex · th · body · [published] · เงินคืน/เรคแบ็ก · รางวัลผู้ใช้ใหม่สูงสุด $100 เมื่อทำสามภารกิจสำเร็จ ได้แก่ ยืนยันตัวตน ฝากสุทธิอย่างน้อย 50 USDT และปริมาณเทรดสะสม 100 ดอ
- coinex · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 新人奖励最高 100 USDT：完成身份验证、净入金 ≥50 USDT、累计交易 ≥100 美元三项任务可领；另享 20% 手续费折扣。奖励多为代金券/返现券，非现金。
- cwallet · ar · body · [published] · استرداد · احصل على قسيمة استرداد رسوم بقيمة 10 USDC بمجرد التسجيل (بدون إيداع وبدون تحقق). ويؤدي إكمال التحقق من الهوية إلى فتح ما
- cwallet · en · body · [published] · rebate · Get a 10 USDC fee-rebate voucher just for signing up (no deposit, no KYC). Completing identity verification unlocks up t
- cwallet · es · body · [published] · reembolso/rembours · Recibe un cupón de reembolso de comisiones de 10 USDC solo por registrarte (sin depósito ni KYC). Completar la verificac
- cwallet · ja · body · [published] · レーキバック/リベート/キャッシュバック · 登録するだけで10 USDCの手数料リベートバウチャーを獲得できます（入金不要・KYC不要）。本人確認を完了すると、さらに最大2 USDCを獲得できます。
- cwallet · ko · body · [published] · 리베이트/레이크백/캐시백 · 가입만으로 10 USDC 수수료 리베이트 바우처를 받습니다(입금 불필요, KYC 불필요). 본인 인증을 완료하면 최대 2 USDC를 추가로 받을 수 있습니다.
- cwallet · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 注册即得 10 USDC 手续费返还代金券（无需入金、无需 KYC）；完成身份验证另解锁最高 2 USDC 奖金。
- cwallet · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 註冊即得 10 USDC 手續費返還代金券（無需入金、無需 KYC）；完成身分驗證另解鎖最高 2 USDC 獎金。
- duelbits · ar · body · [published] · استرداد · ‏Rookie Rush: ‏500 لفة مجانية (رهان مرحلي، حد أدنى للإيداع 20 دولارًا) + رهان مجاني بقيمة 100 دولار (مطابقة 100% لإيداع 
- duelbits · en · body · [published] · rakeback · Rookie Rush: 500 free spins (staged wagering, $20 minimum deposit) plus $100 in free bets (100% sports deposit match, 5x
- duelbits · es · body · [published] · rakeback · Rookie Rush: 500 giros gratis (apuestas por etapas, depósito mínimo de $20) más $100 en apuestas gratis (100% de coincid
- duelbits · fr · body · [published] · rakeback · Rookie Rush : 500 tours gratuits (mises par étapes, dépôt minimum de 20 $) plus 100 $ en paris gratuits (100 % de corres
- duelbits · ja · body · [published] · レーキバック/リベート/キャッシュバック · Rookie Rushフリースピン500回（段階制の賭け条件、最低入金20ドル）＋フリーベット100ドル（スポーツ初回入金100%マッチ、5倍の賭け条件）＋最大50%のレーキバック（Ace's Rewards）。フリースピンの段階別しきい値
- duelbits · ko · body · [published] · 리베이트/레이크백/캐시백 · Rookie Rush 무료 스핀 500회(단계별 베팅, 최소 입금 20달러) + 무료 베팅 100달러(스포츠 첫 입금 100% 매치, 5배 베팅) + 최대 50% 레이크백(Ace's Rewards). 무료 스핀 단계
- duelbits · th · body · [published] · เงินคืน/เรคแบ็ก · Rookie Rush ฟรีสปิน 500 ครั้ง (เดิมพันแบบเป็นขั้น ฝากขั้นต่ำ $20) + เดิมพันฟรี $100 (แมตช์ฝากครั้งแรกสายกีฬา 100% เทิร์น
- duelbits · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · Rookie Rush 500 次免费旋转（分阶段下注，最低存款 20 美元）+ 100 美元免费投注（100% 体育首存匹配，5 倍流水）+ 最高 50% 返水（Ace's Rewards）。免费旋转分阶段门槛各来源说法不一，本站采用 $
- duelbits · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · Rookie Rush 500 次免費旋轉（分階段下注，最低存款 20 美元）+ 100 美元免費投注（100% 體育首存匹配，5 倍流水）+ 最高 50% 返水（Ace's Rewards）。免費旋轉分階段門檻各來源說法不一，本站採用 $
- gamdom · ar · body · [published] · استرداد · استرداد بنسبة 15% خلال أول 7 أيام بعد التسجيل (فعّله خلال 6 ساعات من التسجيل؛ ولا يوجد شرط رهان على الاسترداد).
- gamdom · en · body · [published] · rakeback · 15% rakeback for the first 7 days after registration (activate within 6 hours of signing up; no wagering requirement on 
- gamdom · es · body · [published] · rakeback · 15% de rakeback durante los primeros 7 días tras el registro (actívalo dentro de las 6 horas posteriores al registro; el
- gamdom · fr · body · [published] · rakeback · 15 % de rakeback pendant les 7 premiers jours après l'inscription (à activer dans les 6 heures suivant l'inscription ; a
- gamdom · ja · body · [published] · レーキバック/リベート/キャッシュバック · 登録後7日間は15%のレーキバック（登録後6時間以内に有効化が必要。レーキバックに賭け条件なし）。
- gamdom · ko · body · [published] · 리베이트/레이크백/캐시백 · 가입 후 7일 동안 15% 레이크백(가입 후 6시간 이내에 활성화해야 하며 레이크백에는 베팅 요건 없음).
- gamdom · th · body · [published] · เงินคืน/เรคแบ็ก · เรคแบ็ก 15% ใน 7 วันแรกหลังสมัคร (ต้องเปิดใช้ภายใน 6 ชั่วโมงหลังสมัคร ไม่มีข้อกำหนดเทิร์นสำหรับเรคแบ็ก)
- gamdom · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求）。
- gamdom · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 註冊後 7 天內 15% 返水（須在註冊後 6 小時內激活，返水無流水要求）。
- htx · ar · body · [published] · استرداد · تدفع مهام المبتدئين ما يصل إلى 100 USDT: مكافآت للتسجيل وإكمال التحقق من الهوية وأول إيداع يتجاوز 20 USDT وأول صفقات فور
- htx · en · body · [published] · rebate · Beginner tasks pay up to 100 USDT: rewards for signing up, completing KYC, a first deposit over 20 USDT, and first spot 
- htx · es · body · [published] · reembolso/rembours · Las tareas para principiantes pagan hasta 100 USDT: recompensas por registrarse, completar el KYC, un primer depósito su
- htx · fr · body · [published] · reembolso/rembours · Les tâches pour débutants rapportent jusqu'à 100 USDT : des récompenses pour l'inscription, la vérification KYC, un prem
- htx · ja · body · [published] · 還元/환급/返還 · 初心者タスクで最大100 USDTを獲得できます。登録、KYC完了、20 USDT超の初回入金、初回の現物・先物取引に対する特典（エアドロップ、現金、手数料還元バウチャー）があります。上級取引タスクでは最大3,000 USDTを獲得できます
- htx · ko · body · [published] · 還元/환급/返還 · 초보자 미션은 최대 100 USDT를 지급합니다. 가입, KYC 완료, 20 USDT 초과 첫 입금, 첫 현물 및 선물 거래에 대한 보상(에어드롭, 현금, 수수료 환급 바우처)이 있습니다. 고급 거래 미션은 최대 3
- htx · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 新人任务最高 100 USDT：注册、KYC、首存超 20 USDT、首笔现货与期货交易各有奖励（空投、现金与手续费返还券）；进阶交易任务最高 3,000 USDT。多为代金券/体验金，非现金。
- htx · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 新人任務最高 100 USDT：註冊、KYC、首存超 20 USDT、首筆現貨與期貨交易各有獎勵（空投、現金與手續費返還券）；進階交易任務最高 3,000 USDT。多為代金券/體驗金，非現金。
- imtoken · en · terms · [ended] · referr · imToken states officially that it does not claim airdrops on users' behalf and publishes no airdrop tutorials; the walle
- imtoken · fr · terms · [ended] · parrainage · imToken déclare officiellement ne pas réclamer d'airdrops au nom des utilisateurs et ne pas publier de tutoriels à ce su
- imtoken · zh-TW · terms · [ended] · 推薦 · imToken 官方已聲明不代領空投、不發佈空投教程，錢包本體無推薦/積分計畫。
- jupiter · ar · body · [published] · استرداد · تدفع بطاقة Jupiter استردادًا نقديًا بنسبة 2% بعملة USDC على كل عملية شراء مؤهلة، بحد أقصى 100 دولار شهريًا. ويكسب المستخ
- jupiter · ar · terms · [published] · استرداد · يُدفع الاسترداد النقدي بعملة USDC بعد تسوية كل معاملة. راجع الموقع الرسمي للاطلاع على الشروط الكاملة.
- jupiter · en · body · [published] · cashback · The Jupiter Card pays 2% cashback in USDC on every qualifying purchase, up to $100 a month. New users who spend $1,000 w
- jupiter · en · terms · [published] · cashback · Cashback is paid in USDC after each transaction settles. See the official website for full terms.
- jupiter · es · body · [published] · reembolso/rembours · La tarjeta Jupiter paga un 2% de reembolso en USDC en cada compra válida, hasta $100 al mes. Los usuarios nuevos que gas
- jupiter · es · terms · [published] · reembolso/rembours · El reembolso se paga en USDC después de que se liquida cada transacción. Consulta los términos completos en el sitio web
- jupiter · fr · body · [published] · cashback · La carte Jupiter offre 2 % de cashback en USDC sur chaque achat admissible, jusqu'à 100 $ par mois. Les nouveaux utilisa
- jupiter · fr · terms · [published] · cashback · Le cashback est versé en USDC après le règlement de chaque transaction. Consultez les conditions complètes sur le site o
- jupiter · ja · body · [published] · レーキバック/リベート/キャッシュバック · Jupiterカードは、対象となるすべての購入でUSDCによる2%キャッシュバックが付与され、月額上限は100ドルです。カード有効化から30日以内に1,000ドルを利用した新規ユーザーは、さらに20 USDCを獲得できます。スワップに現金の
- jupiter · ja · terms · [published] · レーキバック/リベート/キャッシュバック · キャッシュバックは各取引の決済後にUSDCで付与されます。詳細は公式サイトをご確認ください。
- jupiter · ko · body · [published] · 리베이트/레이크백/캐시백 · Jupiter 카드는 모든 적격 구매에 대해 USDC로 2% 캐시백을 지급하며, 월 최대 100달러까지 가능합니다. 카드 활성화 후 30일 이내에 1,000달러를 사용한 신규 사용자는 20 USDC를 추가로 받습니다
- jupiter · ko · terms · [published] · 리베이트/레이크백/캐시백 · 캐시백은 각 거래가 정산된 후 USDC로 지급됩니다. 자세한 약관은 공식 웹사이트를 참조하세요.
- jupiter · th · body · [published] · เงินคืน/เรคแบ็ก · บัตร Jupiter ให้เงินคืน 2% เป็น USDC สำหรับทุกการซื้อที่มีคุณสมบัติ สูงสุด $100 ต่อเดือน ผู้ใช้ใหม่ที่ใช้จ่ายครบ $1,000 
- jupiter · th · terms · [published] · เงินคืน/เรคแบ็ก · เงินคืนจ่ายเป็น USDC หลังแต่ละรายการชำระเสร็จ โปรดดูข้อกำหนดฉบับเต็มบนเว็บไซต์ทางการ
- jupiter · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · Jupiter 卡：每笔合资格消费享 2% 返现（USDC，每月最高 100 美元）；新用户卡激活后 30 天内消费满 1,000 美元另得 20 USDC。兑换无现金迎新奖金。
- jupiter · zh-CN · terms · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 返现按交易结算后发放；具体条款以官方网站为准。
- lighter · ar · body · [published] · استرداد · لا توجد مكافأة ترحيبية نقدية. تتداول الحسابات القياسية العقود الدائمة والتداول الفوري برسوم 0%. ويحصل المستخدمون الجدد ا
- lighter · ar · terms · [published] · استرداد · تُدفع الاستردادات كل يوم اثنين، بحد أدنى أسبوعي قدره دولار واحد. ولا يمكن ربط رمز الدعوة إلا عند التسجيل. راجع الموقع ال
- lighter · en · body · [published] · rebate · No cash welcome bonus. Standard accounts trade perpetuals and spot at 0% fees. New users who sign up through an invite l
- lighter · en · terms · [published] · rebate · Rebates are paid every Monday, with a $1 weekly minimum. An invite code can only be attached at sign-up. See the officia
- lighter · es · body · [published] · reembolso/rembours · Sin bono de bienvenida en efectivo. Las cuentas Standard operan perpetuos y contado con un 0% de comisiones. Los usuario
- lighter · es · terms · [published] · reembolso/rembours · Los reembolsos se pagan cada lunes, con un mínimo semanal de $1. Un código de invitación solo puede vincularse al regist
- lighter · fr · body · [published] · reembolso/rembours · Pas de bonus de bienvenue en espèces. Les comptes Standard tradent les contrats perpétuels et le comptant à 0 % de frais
- lighter · fr · terms · [published] · reembolso/rembours · Les remboursements sont versés chaque lundi, avec un minimum hebdomadaire de 1 $. Un code d'invitation ne peut être ratt
- lighter · ja · body · [published] · 還元/환급/返還 · 現金のウェルカムボーナスはありません。スタンダードアカウントは無期限先物と現物を手数料0%で取引できます。招待リンクから登録した新規ユーザーは、支払った手数料の10%が毎週月曜日にLITで還元されます。還元が発生するのは有料アカウントタイプ
- lighter · ja · terms · [published] · 還元/환급/返還 · 還元は毎週月曜日に付与され、週あたりの最低額は1ドルです。招待コードは登録時にのみ紐付けできます。詳細は公式サイトをご確認ください。
- lighter · ko · body · [published] · 還元/환급/返還 · 현금 웰컴 보너스는 없습니다. 스탠다드 계정은 무기한 선물과 현물을 0% 수수료로 거래합니다. 초대 링크를 통해 가입한 신규 사용자는 지불한 수수료의 10%를 매주 월요일 LIT로 환급받습니다. 유료 계정 유형만 환
- lighter · ko · terms · [published] · 還元/환급/返還 · 환급은 매주 월요일에 지급되며 주간 최소 금액은 1달러입니다. 초대 코드는 가입 시에만 연결할 수 있습니다. 자세한 약관은 공식 웹사이트를 참조하세요.
- lighter · th · body · [published] · เงินคืน/เรคแบ็ก · ไม่มีโบนัสต้อนรับเป็นเงินสด บัญชี Standard เทรดเพอร์เพทชวลและสปอตโดยไม่มีค่าธรรมเนียม ผู้ใช้ใหม่ที่สมัครผ่านลิงก์เชิญจะไ
- lighter · th · terms · [published] · เงินคืน/เรคแบ็ก · เงินคืนจ่ายทุกวันจันทร์ ขั้นต่ำรายสัปดาห์ $1 รหัสเชิญผูกได้เฉพาะตอนสมัครเท่านั้น โปรดดูข้อกำหนดฉบับเต็มบนเว็บไซต์ทางการ
- lighter · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 无现金迎新奖金；标准账户永续与现货交易 0 手续费；通过邀请链接注册的新用户，已付手续费的 10% 每周一以 LIT 返还（仅付费账户类型产生返还）。
- lighter · zh-CN · terms · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 返还每周一发放，单周不足 1 美元不发放；邀请码仅可在注册时绑定；具体条款以官方网站为准。
- lighter · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 無現金迎新獎金；標準賬戶永續與現貨交易 0 手續費；通過邀請連結註冊的新用戶，已付手續費的 10% 每週一以 LIT 返還（僅付費賬戶類型產生返還）。
- lighter · zh-TW · terms · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 返還每週一發放，單週不足 1 美元不發放；邀請碼僅可在註冊時綁定；具體條款以官方網站為準。
- nordvpn · ar · body · [published] · استرداد · تأتي الباقات طويلة الأمد مع خصم و3 أشهر إضافية مجانًا؛ وتشمل جميع الباقات ضمان استرداد الأموال لمدة 30 يومًا. تتغير نسب 
- nordvpn · ar · terms · [published] · استرداد · يسري الخصم على فترة الاشتراك الأولى فقط؛ وتُحاسَب التجديدات بالسعر القياسي. ويخضع ضمان استرداد الأموال لمدة 30 يومًا للش
- nordvpn · es · body · [published] · reembolso/rembours · Los planes a largo plazo incluyen un descuento y 3 meses gratis, y todos los planes incluyen garantía de reembolso de 30
- nordvpn · es · terms · [published] · reembolso/rembours · El descuento solo se aplica al primer período de suscripción, y las renovaciones se cobran al precio estándar. La garant
- nordvpn · fr · body · [published] · reembolso/rembours · Les formules longue durée incluent une réduction et 3 mois supplémentaires offerts, et toutes les formules incluent une 
- nordvpn · fr · terms · [published] · reembolso/rembours · La réduction ne s'applique qu'à la première période d'abonnement, et les renouvellements sont facturés au tarif standard
- okx · ar · terms · [published] · استرداد · سجّل عبر قناة معيّنة وأكمل أول صفقة مؤهلة خلال 29 يومًا من التسجيل. تُقفل المكافآت عند استلامها وتُحرَّر تلقائيًا عند ان
- okx · en · terms · [published] · rebate · Register through a designated channel and complete your first qualifying trade within 29 days of registration. Rewards a
- okx · es · terms · [published] · reembolso/rembours · Regístrate a través de un canal designado y completa tu primera operación válida dentro de los 29 días posteriores al re
- okx · fr · terms · [published] · reembolso/rembours · Inscrivez-vous via un canal désigné et effectuez votre première transaction admissible dans les 29 jours suivant l'inscr
- okx · ja · body · [published] · 報酬 · 新規ユーザーは、初回の対象取引額の100%に相当するギフトパッケージを7日間に分けて受け取れます。専用キャンペーンページでは、初回取引後に10 USDTも獲得できます。報酬の上限と対象取引種別はキャンペーンページに準じ、地域により異なります
- okx · ja · terms · [published] · レーキバック/リベート/キャッシュバック · 指定チャネルから登録し、登録後29日以内に初回の対象取引を完了する必要があります。特典は受領時にロックされ、ロック期間終了後に自動で解除されます。特典は暗号資産またはリベートカードの場合があり、Campaign Centerでご自身のタスク
- okx · ko · terms · [published] · 리베이트/레이크백/캐시백 · 지정된 채널을 통해 가입하고 가입 후 29일 이내에 첫 적격 거래를 완료해야 합니다. 보상은 수령 시 잠기며 잠금 기간이 끝나면 자동으로 해제됩니다. 보상은 암호화폐 또는 리베이트 카드일 수 있으며, Campaign
- okx · th · terms · [published] · เงินคืน/เรคแบ็ก · ต้องสมัครผ่านช่องทางที่กำหนดและทำการเทรดครั้งแรกที่มีคุณสมบัติภายใน 29 วันหลังสมัคร รางวัลจะถูกล็อกเมื่อได้รับและจะปลดล็
- okx · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 新用户首笔交易全额返还礼包：礼包金额等于首笔合资格交易额的 100%，分 7 天发放；另有专属活动页：完成首次交易后可领 10 USDT。奖励上限与适用交易类型以活动页为准，因地区而异。
- okx · zh-CN · terms · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 须通过指定渠道注册并在注册后 29 天内完成首笔合资格交易；奖励到账后有锁定期，期满自动释放；奖励可能是加密货币或返现卡，须在 Campaign Center 查看本人任务。
- okx · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 新用戶首筆交易全額返還禮包：禮包金額等於首筆合資格交易額的 100%，分 7 天發放；另有專屬活動頁：完成首次交易後可領 10 USDT。獎勵上限與適用交易類型以活動頁為準，因地區而異。
- pancakeswap · en · body · [ended] · referr · The previous rewards program has been archived and taken offline. There is currently no public new-user gift or referral
- pancakeswap · fr · body · [ended] · parrainage · L'ancien programme de récompenses a été archivé et retiré. Il n'y a actuellement aucun cadeau public pour nouveaux utili
- pancakeswap · zh-TW · body · [ended] · 推薦 · 歷史獎勵計畫已歸檔下線，目前無公開的新人禮包或推薦活動。
- rollbit · ar · body · [published] · استرداد · لا توجد مكافأة ترحيبية؛ استرداد بنسبة 15% خلال أول 24 ساعة بعد التسجيل (تقول بعض المصادر 10% Rakeboost — غير مؤكد)، ثم ا
- rollbit · en · body · [published] · rakeback · No welcome bonus; 15% rakeback for the first 24 hours after registration (some sources say 10% Rakeboost — unverified), 
- rollbit · es · body · [published] · rakeback · Sin bono de bienvenida; 15% de rakeback durante las primeras 24 horas tras el registro (algunas fuentes dicen 10% de Rak
- rollbit · fr · body · [published] · rakeback · Pas de bonus de bienvenue ; 15 % de rakeback pendant les 24 premières heures après l'inscription (certaines sources indi
- rollbit · ja · body · [published] · レーキバック/リベート/キャッシュバック · ウェルカムボーナスはありません。登録後最初の24時間は15%のレーキバック（一部情報源では10%のRakeboostとされ、未確認）、その後は5%の継続レーキバック。
- rollbit · ko · body · [published] · 리베이트/레이크백/캐시백 · 웰컴 보너스는 없습니다. 가입 후 첫 24시간 동안 15% 레이크백(일부 출처는 10% Rakeboost라고 하며 미확인), 이후 5% 지속 레이크백.
- rollbit · th · body · [published] · เงินคืน/เรคแบ็ก · ไม่มีโบนัสต้อนรับ เรคแบ็ก 15% ใน 24 ชั่วโมงแรกหลังสมัคร (บางแหล่งข้อมูลระบุ 10% Rakeboost ซึ่งยังไม่ยืนยัน) จากนั้นเรคแบ
- rollbit · zh-CN · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 无迎新奖金；注册后首 24 小时 15% 返水（部分来源称 10% Rakeboost，口径待核），之后 5% 持续返水。
- rollbit · zh-TW · body · [published] · 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 無迎新獎金；註冊後首 24 小時 15% 返水（部分來源稱 10% Rakeboost，口徑待核），之後 5% 持續返水。
- roobet · ar · body · [no_activity] · استرداد · لا يقدم الموقع الرسمي مطابقة إيداع أول ولا رمزًا ترويجيًا ترحيبيًا. ويوجد نظام مستمر فعلًا: استرداد فوري (زيادة +10% خلا
- roobet · ar · terms · [no_activity] · استرداد · لا توجد متطلبات رهان على الاسترداد بعد استلامه. ويجب المراهنة بكل إيداع مرة واحدة قبل السحب. ويتعارض ادعاء مواقع الطرف ا
- roobet · en · body · [no_activity] · rakeback · The official site has no first-deposit match and no welcome promo code. An ongoing system does exist: instant Rakeback (
- roobet · en · terms · [no_activity] · rakeback · Rakeback has no wagering requirement once received. Each deposit must be wagered once before withdrawal. Third-party sit
- roobet · es · body · [no_activity] · rakeback · El sitio oficial no tiene igualación del primer depósito ni código promocional de bienvenida. Sí existe un sistema conti
- roobet · es · terms · [no_activity] · rakeback · El Rakeback no tiene requisito de apuesta una vez recibido. Cada depósito debe apostarse una vez antes de retirarlo. La 
- roobet · fr · body · [no_activity] · rakeback · Le site officiel n'a ni correspondance du premier dépôt ni code promo de bienvenue. Un système continu existe bien : Rak
- roobet · fr · terms · [no_activity] · rakeback · Le Rakeback n'a pas de condition de mise une fois reçu. Chaque dépôt doit être misé une fois avant le retrait. L'affirma
- roobet · ja · body · [no_activity] · rakeback · 公式サイトには初回入金マッチやウェルカムプロモコードはありません。継続システムは実在します：即時Rakeback（新規登録後24時間は＋10%ブースト）＋毎週100,000ドルの抽選＋レベルシステム。
- roobet · ja · terms · [no_activity] · rakeback · Rakebackは受領後に賭け条件はありません。各入金は出金前に1回ベットする必要があります。第三者サイトの100%入金マッチの主張は公式ポリシーと矛盾するため採用していません。
- roobet · ko · body · [no_activity] · rakeback · 공식 사이트에는 첫 입금 매치나 웰컴 프로모 코드가 없습니다. 지속적인 시스템은 실재합니다: 즉시 Rakeback(새 계정 가입 후 24시간 동안 +10% 부스트) + 주간 래플 100,000달러 + 레벨 시스템.
- roobet · ko · terms · [no_activity] · rakeback · Rakeback은 수령 후 베팅 요건이 없습니다. 각 입금은 출금 전에 1회 베팅해야 합니다. 제3자 사이트의 100% 입금 매치 주장은 공식 정책과 충돌하므로 사용하지 않았습니다.
- roobet · th · body · [no_activity] · rakeback · เว็บทางการไม่มีโบนัสจับคู่ฝากครั้งแรกและไม่มีรหัสโปรโมชันต้อนรับ แต่มีระบบต่อเนื่องอยู่จริง: Rakeback ทันที (บัญชีใหม่รั
- roobet · th · terms · [no_activity] · rakeback · Rakeback ไม่มีข้อกำหนดเทิร์นหลังได้รับ เงินฝากแต่ละยอดต้องเดิมพัน 1 ครั้งก่อนถอน ข้ออ้างของเว็บบางแห่งเรื่องโบนัสจับคู่ฝ
- roobet · zh-CN · body · [no_activity] · rakeback · 官网无首存匹配、无迎新优惠码；持续体系真实存在：即时 Rakeback（新账户注册后 24 小时内 +10% 提升）+ 每周抽奖 100,000 美元 + 等级系统。
- roobet · zh-CN · terms · [no_activity] · rakeback · Rakeback 到账后无流水要求；每笔存款提款前须下注 1 次；第三方网站 100% 首存匹配说法与官网政策冲突，未采用。
- roobet · zh-TW · body · [no_activity] · rakeback · 官網無首存匹配、無迎新優惠碼；持續體系真實存在：即時 Rakeback（新帳戶註冊後 24 小時內 +10% 提升）+ 每週抽獎 100,000 美元 + 等級系統。
- roobet · zh-TW · terms · [no_activity] · rakeback · Rakeback 到帳後無流水要求；每筆存款提款前須下注 1 次；第三方網站 100% 首存匹配說法與官網政策衝突，未採用。
- stake · ar · body · [published] · استرداد · رمز حصري: يفتح الرمز SICOM مطابقة إيداع أول بنسبة 200% تصل إلى 4,000 دولار (الحد الأدنى للإيداع 10 دولارات، ويجب المطالب
- stake · en · body · [published] · rakeback · Exclusive code: code SICOM unlocks a 200% first-deposit match of up to $4,000 (minimum deposit $10, must be claimed with
- stake · es · body · [published] · rakeback · Código exclusivo: el código SICOM desbloquea un 200 % de igualación del primer depósito hasta 4.000 dólares (depósito mí
- stake · fr · body · [published] · rakeback · Code exclusif : le code SICOM débloque une correspondance de 200 % sur le premier dépôt jusqu'à 4 000 dollars (dépôt min
- stake · ja · body · [published] · rakeback · 限定コード：コードSICOMで初回入金200%マッチ最大4,000ドルを獲得できます（最低入金10ドル、登録後24時間以内に受け取り必須）。公式サイトには従来の入金マッチはなく、代わりにRakebackとVIPシステムがあります。
- stake · ko · body · [published] · rakeback · 전용 코드: 코드 SICOM으로 첫 입금 200% 매치 최대 4,000달러를 받을 수 있습니다(최소 입금 10달러, 가입 후 24시간 이내 수령 필요). 공식 사이트에는 전통적인 입금 매치가 없으며, 대신 Rakeb
- stake · th · body · [published] · rakeback · รหัสพิเศษ: ใช้รหัส SICOM รับโบนัสจับคู่ฝากครั้งแรก 200% สูงสุด 4,000 ดอลลาร์ (ฝากขั้นต่ำ 10 ดอลลาร์ ต้องรับภายใน 24 ชั่ว
- stake · zh-CN · body · [published] · rakeback · 专属优惠码：用码 SICOM 可得 200% 首存匹配，最高 4,000 美元（最低存款 10 美元，须注册后 24 小时内领取）；官网无传统首存匹配，另有 Rakeback 与 VIP 体系。
- stake · zh-TW · body · [published] · rakeback · 專屬優惠碼：用碼 SICOM 可得 200% 首存匹配，最高 4,000 美元（最低存款 10 美元，須註冊後 24 小時內領取）；官網無傳統首存匹配，另有 Rakeback 與 VIP 體系。
- surfshark · ar · body · [published] · استرداد · تأتي الباقات طويلة الأمد مع خصم و3 أشهر إضافية مجانًا؛ وتشمل جميع الباقات ضمان استرداد الأموال لمدة 30 يومًا. تتغير نسب 
- surfshark · ar · terms · [published] · استرداد · يسري الخصم على فترة الاشتراك الأولى فقط؛ وتُحاسَب التجديدات بالسعر القياسي. ويخضع ضمان استرداد الأموال لمدة 30 يومًا للش
- surfshark · es · body · [published] · reembolso/rembours · Los planes a largo plazo incluyen un descuento y 3 meses gratis, y todos los planes incluyen garantía de reembolso de 30
- surfshark · es · terms · [published] · reembolso/rembours · El descuento solo se aplica al primer período de suscripción, y las renovaciones se cobran al precio estándar. La garant
- surfshark · fr · body · [published] · reembolso/rembours · Les formules longue durée incluent une réduction et 3 mois supplémentaires offerts, et toutes les formules incluent une 
- surfshark · fr · terms · [published] · reembolso/rembours · La réduction ne s'applique qu'à la première période d'abonnement, et les renouvellements sont facturés au tarif standard
- thrill · ar · body · [no_activity] · استرداد · لا يوجد عرض ترحيبي لمطابقة الإيداع الأول. ويوجد نظام مستمر فعلًا: استرداد فوري (يُعاد مع كل رهان) + مكافآت أسبوعية/شهرية
- thrill · ar · terms · [no_activity] · استرداد · يمكن سحب الاسترداد مباشرة بعد استلامه دون متطلبات رهان. ويجب المراهنة بكل إيداع مرة واحدة قبل السحب.
- thrill · en · body · [no_activity] · rakeback · No first-deposit match welcome offer. An ongoing system does exist: instant Rakeback (returned on every bet) + weekly/mo
- thrill · en · terms · [no_activity] · rakeback · Rakeback can be withdrawn directly once received, with no wagering requirement. Each deposit must be wagered once before
- thrill · es · body · [no_activity] · rakeback · No hay oferta de bienvenida con igualación del primer depósito. Sí existe un sistema continuo: Rakeback instantáneo (dev
- thrill · es · terms · [no_activity] · rakeback · El Rakeback se puede retirar directamente al recibirlo, sin requisito de apuesta. Cada depósito debe apostarse una vez a
- thrill · fr · body · [no_activity] · rakeback · Pas d'offre de bienvenue avec correspondance du premier dépôt. Un système continu existe bien : Rakeback instantané (rev
- thrill · fr · terms · [no_activity] · rakeback · Le Rakeback peut être retiré directement dès sa réception, sans condition de mise. Chaque dépôt doit être misé une fois 
- thrill · ja · body · [no_activity] · rakeback, 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 初回入金マッチのウェルカムオファーはありません。継続システムは実在します：即時Rakeback（ベットごとに即時返還）＋週/月特典＋16段階VIPで、Bronze 15ドル、Diamond I 12,800ドルなどのランクアップ現金がありま
- thrill · ja · terms · [no_activity] · rakeback · Rakebackは受領後、賭け条件なしで直接出金できます。各入金は出金前に1回ベットする必要があります。
- thrill · ko · body · [no_activity] · rakeback · 첫 입금 매치 웰컴 오퍼는 없습니다. 지속적인 시스템은 실재합니다: 즉시 Rakeback(매 베팅마다 즉시 반환) + 주간/월간 보상 + 16개 VIP 등급, Bronze 15달러, Diamond I 12,800달러
- thrill · ko · terms · [no_activity] · rakeback · Rakeback은 수령 후 베팅 요건 없이 바로 출금할 수 있습니다. 각 입금은 출금 전에 1회 베팅해야 합니다.
- thrill · th · body · [no_activity] · rakeback · ไม่มีข้อเสนอต้อนรับแบบจับคู่ฝากครั้งแรก แต่มีระบบต่อเนื่องอยู่จริง: Rakeback ทันที (คืนทุกยอดเดิมพัน) + รางวัลรายสัปดาห์
- thrill · th · terms · [no_activity] · rakeback · Rakeback ถอนได้ทันทีหลังได้รับ ไม่มีข้อกำหนดเทิร์น เงินฝากแต่ละยอดต้องเดิมพัน 1 ครั้งก่อนถอน
- thrill · zh-CN · body · [no_activity] · rakeback, 返佣/返还/返現/返水/佣金/返還/傭金/返傭 · 无首存匹配类迎新活动；持续体系真实存在：即时 Rakeback（每注即时返还）+ 周/月奖励 + 16 级 VIP，升级现金如 Bronze 15 美元、Diamond I 12,800 美元。
- thrill · zh-CN · terms · [no_activity] · rakeback · Rakeback 到账后可直接提款，无流水要求；每笔存款提款前须下注 1 次。
- thrill · zh-TW · body · [no_activity] · rakeback, 返佣/返还/返現/返水/佣金/返還/傭金/返傭, 還元/환급/返還 · 無首存匹配類迎新活動；持續體系真實存在：即時 Rakeback（每注即時返還）+ 週/月獎勵 + 16 級 VIP，升級現金如 Bronze 15 美元、Diamond I 12,800 美元。
- thrill · zh-TW · terms · [no_activity] · rakeback · Rakeback 到帳後可直接提款，無流水要求；每筆存款提款前須下注 1 次。
- uniswap · ja · body · [published] · 報酬 · UNI Rewards：対象のv4流動性プールに流動性を提供するとUNIトークン報酬を獲得できます。具体的な金額はプールとインセンティブ期間により異なり、固定金額はありません。
- upbit · en · body · [published] · referr · Limited-time event: RLUSD trading, deposit and referral rewards totalling 52,301.26 XRP + 25,000 RLUSD. There is no stan
- upbit · fr · body · [published] · parrainage · Événement à durée limitée : récompenses de trading, de dépôt et de parrainage RLUSD pour un total de 52 301,26 XRP + 25 
