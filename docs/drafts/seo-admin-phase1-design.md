# JB8.ai SEO 管理后台 + 内容修复：Phase A 审计与一期设计

> **文档性质**：Phase A 只读审计 + 设计 + 干净文案草稿。**未改任何代码、未写线上 D1、未部署、未修复任何东西。**
> **日期**：2026-11-30（核查 04:34–05:00 CST）
> **前提冲突**：主聊天 P0 优化轮（P0-1 canonical/hreflang、P0-2 测试数据清理、P0-3、P0-4）正在跑，改同一棵代码树、同一个 D1、同一条部署线。本轮只读核查 + 写本文档。Phase B 实施等 P0 验收完再派。
> **线上核查基准**：线上 D1（`jb8-ai`，只读 `scripts/d1-exec.py`）+ 线上页面 `https://jb8-ai.tronglanh39.workers.dev`（curl HTML + RSC payload）+ 本地工作树（HEAD `e0f951d`，157 个文件未提交，含 P0 改动，只读描述）。
> **用户任务原文要点**（2026-11-30 04:31）：(1) Duelbits、Rollbit 优惠文案暴露内部备注；(2) Gate.io 卡片多语言混杂 + "brand logo" alt 文本；(3) 设计并实现 SEO 管理后台 `/admin/seo`（M1–M14，三期）；(4) 赌场优惠卡片旁没有就近的 18+/风险/联盟披露，也看不到按地区限制访问的机制。

---

## 0. 总览：问题总数与分布

| 类别 | 数量 | 说明 |
|---|---|---|
| A1 内部核实备注（前台可见） | **54 条** | 6 平台 × 9 语言，全在 `platform_rewards`（body 36 + terms 18）；`platform_translations` / `platform_faqs` 为 0 |
| A2 奖励 badge 非中文语言含中文 | **91 行** | 13 平台 × 7 门非中文语言，全部 `published`；Gate.io 是其中之一 |
| A2 badge zh-TW 含简体字 | **7 句** | 13 句中文 badge 中 7 句的 zh-TW 行用了简体字 |
| A2 tagline 英文原文未翻 | **150 行** | 30 平台 × ko/ja/th/es/fr 各 30 行；ar 0 行、description 0 行 |
| A2 zh-TW 翻译行缺失 | **31 平台** | zh-TW 卡片 tagline 直接显示英文原文 |
| A2 字典内英文原文未翻（待甄别） | 约 98 处 | fr 27 / es 15 / ko 12 / zh-TW 12 / ja 11 / th 11 / ar 10；其中一部分是有意保留的品牌术语，需逐条甄别，不全是缺陷 |
| A2 badge 全空 / cta 全空（显示相关） | 7 平台 badge 全空（63 行）、8 平台 cta 全空（72 行） | 空 badge 不占位、不报错；空 cta 有兜底，无破损 |
| A1 附带乱码 | **2 处** | Rollbit ja body `Rakeboost���され`（U+FFFD×3）、OKX ja terms `ロック��間終了後` |
| A3 合规披露缺失 | **全部受测页面** | 奖励卡片就近披露为 0；18+/风险/联盟/地区四要素只在详情页奖励卡下方 2–3 个 section 与全站页脚 |
| A3 地区限制机制 | **无** | 无 geo 拦截、无受限地区列表、无年龄确认、无出站点击提示 |
| A3 FAQ 与实际链接矛盾 | **4 家赌场详情页** | FAQ 称"本页含联盟佣金链接"，实际出站全部直链官网、无 Affiliate 追踪 |
| SEO 后台现状 | — | `app/admin/seo` 只是"语言 SEO"（翻译任务 + 术语表），不是 SEO 后台；全站 canonical/hreflang/title/description 全部来自 layout 首页 meta（P0-1 正在修） |

**干净文案是否全部九语言齐全**：是。A1 Duelbits、Rollbit 干净文案 9 语言 × 2 平台已齐（§1.5）；A2 13 句中文 badge 的 7 门语言译文已齐（§2.3）；A3 赌场卡片就近披露文案 9 语言已齐（§3.3）。另有 4 个 A1 新发现平台（Cloudbet/KuCoin/TokenPocket/Roobet）只给了删除方向，未给完整九语言干净稿（§1.6，Phase B 补）。

**无法确认的数字（未编造任何数字）**：见 §1.7。核心是 Duelbits $50/$250/$500 分阶段门槛（各来源冲突，已从干净稿删除）、Rollbit 15%/5% 返水、Duelbits 保留的 $20/100%/5x、KuCoin 上限（700 vs 10,650/11,000 USDT）、Cloudbet 150 免费旋转——全部未经官网核对，需官方复核后才能定稿。

---

## 1. A1 — 内部核实备注：Duelbits / Rollbit 及全库扫描

### 1.1 核查方法与表结构

- 线上 D1 只读查询：`platform_rewards(id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, …)`，`UNIQUE(platform_id, locale)`；`platform_translations` 467 行、`platform_faqs` 1503 行、`platform_rewards` 414 行，三张表共 2384 行全部在扫描范围内（约 70 个中/英/阿/西/法/日/韩/泰等价短语，分 5 轮 LIKE 扫描 + INSTR 补查；D1 两次报错均已绕过：首轮合并查询 "Expression tree is too large" 拆批重跑；两组泰语 LIKE "pattern too complex" 改 INSTR 补查）。
- 前台可见性依据（代码核实）：`lib/rewards.ts:214` 的 `PUBLIC_STATUS_FILTER = status IN ('published','pending_verification','ended','no_activity')`——四种非草稿状态全部前台显示；`app/[locale]/platform/[slug]/page.tsx` 渲染 `reward.body` 全文 + `reward.terms` 全文；`pending_verification` 行前台带 "Pending verification" 角标。因此 54 条全部前台可见。
- 平台 id：Duelbits = `cand_duelbits`、Rollbit = `cand_rollbit`。

### 1.2 完整清单（54 条）

#### 1.2.1 Duelbits — 9 条，字段 `body`，状态 `published`，行 id `rw-duelbits-<locale>`

问题句在 body 末尾："各来源说法不一，本站采用 $50/$250/$500 版本"类表述。

| 语言 | 原文（body 全文） |
|---|---|
| en | Rookie Rush: 500 free spins (staged wagering, $20 minimum deposit) plus $100 in free bets (100% sports deposit match, 5x wagering) and up to 50% rakeback (Ace's Rewards). **Sources differ on the staged free-spin thresholds; this page uses the $50/$250/$500 version.** |
| zh-CN | Rookie Rush 500 次免费旋转（分阶段下注，最低存款 20 美元）+ 100 美元免费投注（100% 体育首存匹配，5 倍流水）+ 最高 50% 返水（Ace's Rewards）。**免费旋转分阶段门槛各来源说法不一，本站采用 $50/$250/$500 版本。** |
| zh-TW | Rookie Rush 500 次免費旋轉（分階段下注，最低存款 20 美元）+ 100 美元免費投注（100% 體育首存匹配，5 倍流水）+ 最高 50% 返水（Ace's Rewards）。**免費旋轉分階段門檻各來源說法不一，本站採用 $50/$250/$500 版本。** |
| ko | Rookie Rush 무료 스핀 500회(단계별 베팅, 최소 입금 20달러) + 무료 베팅 100달러(스포츠 첫 입금 100% 매치, 5배 베팅) + 최대 50% 레이크백(Ace's Rewards). **무료 스핀 단계별 기준은 출처마다 다르며, 이 페이지는 $50/$250/$500 버전을 사용합니다.** |
| ja | Rookie Rushフリースピン500回（段階制の賭け条件、最低入金20ドル）＋フリーベット100ドル（スポーツ初回入金100%マッチ、5倍の賭け条件）＋最大50%のレーキバック（Ace's Rewards）。**フリースピンの段階別しきい値は情報源により異なります。本ページは$50/$250/$500版を採用しています。** |
| ar | ‏Rookie Rush: ‏500 لفة مجانية (رهان مرحلي، حد أدنى للإيداع 20 دولارًا) + رهان مجاني بقيمة 100 دولار (مطابقة 100% لإيداع الرياضة الأول، رهان 5 أضعاف) + استرداد يصل إلى 50% (Ace's Rewards). **وتختلف المصادر حول حدود مراحل اللفات المجانية؛ وتستخدم هذه الصفحة نسخة 50/250/500 دولارًا.** |
| th | Rookie Rush ฟรีสปิน 500 ครั้ง (เดิมพันแบบเป็นขั้น ฝากขั้นต่ำ $20) + เดิมพันฟรี $100 (แมตช์ฝากครั้งแรกสายกีฬา 100% เทิร์น 5 เท่า) + เรคแบ็กสูงสุด 50% (Ace's Rewards) **เกณฑ์ฟรีสปินแต่ละขั้นแตกต่างกันตามแหล่งข้อมูล หน้านี้ใช้เวอร์ชัน $50/$250/$500**（注：th 句前缺句号分隔） |
| es | Rookie Rush: 500 giros gratis (apuestas por etapas, depósito mínimo de $20) más $100 en apuestas gratis (100% de coincidencia en el primer depósito de deportes, apuesta 5x) y hasta un 50% de rakeback (Ace's Rewards). **Las fuentes difieren en los umbrales por etapas de los giros gratis; esta página usa la versión de $50/$250/$500.** |
| fr | Rookie Rush : 500 tours gratuits (mises par étapes, dépôt minimum de 20 $) plus 100 $ en paris gratuits (100 % de correspondance sur le premier dépôt sportif, mise 5x) et jusqu'à 50 % de rakeback (Ace's Rewards). **Les sources divergent sur les seuils par étapes des tours gratuits ; cette page utilise la version 50 $/250 $/500 $.** |

来源文件：en/zh-CN 在 `database/seed-expansion-candidates-20261127.sql:226-227`；其余七语言在 `database/migration-021-rewards-completion.sql:218-224`。Duelbits 的 title/badge/terms/disclaimer 九语言均干净，无需改。

#### 1.2.2 Rollbit — 9 条，字段 `body`，状态 `published`，行 id `rw-rollbit-<locale>`

问题句在 body 中部括号内："（部分来源称 10% Rakeboost，口径待核）"类表述。

| 语言 | 原文（body 全文） |
|---|---|
| en | No welcome bonus; 15% rakeback for the first 24 hours after registration **(some sources say 10% Rakeboost — unverified)**, then 5% ongoing rakeback. |
| zh-CN | 无迎新奖金；注册后首 24 小时 15% 返水**（部分来源称 10% Rakeboost，口径待核）**，之后 5% 持续返水。 |
| zh-TW | 無迎新獎金；註冊後首 24 小時 15% 返水**（部分來源稱 10% Rakeboost，口徑待核）**，之後 5% 持續返水。 |
| ko | 웰컴 보너스는 없습니다. 가입 후 첫 24시간 동안 15% 레이크백**(일부 출처는 10% Rakeboost라고 하며 미확인)**, 이후 5% 지속 레이크백. |
| ja | ウェルカムボーナスはありません。登録後最初の24時間は15%のレーキバック**（一部情報源では10%のRakeboost���され、未確認）**、その後は5%の継続レーキバック。（注：线上库原文含 3 个 U+FFFD 乱码字符 `���`，见 §1.8） |
| ar | لا توجد مكافأة ترحيبية؛ استرداد بنسبة 15% خلال أول 24 ساعة بعد التسجيل **(تقول بعض المصادر 10% Rakeboost — غير مؤكد)**، ثم استرداد مستمر بنسبة 5%. |
| th | ไม่มีโบนัสต้อนรับ เรคแบ็ก 15% ใน 24 ชั่วโมงแรกหลังสมัคร **(บางแหล่งข้อมูลระบุ 10% Rakeboost ซึ่งยังไม่ยืนยัน)** จากนั้นเรคแบ็กต่อเนื่อง 5% |
| es | Sin bono de bienvenida; 15% de rakeback durante las primeras 24 horas tras el registro **(algunas fuentes dicen 10% de Rakeboost, sin verificar)** y luego un 5% de rakeback continuo. |
| fr | Pas de bonus de bienvenue ; 15 % de rakeback pendant les 24 premières heures après l'inscription **(certaines sources indiquent 10 % de Rakeboost — non vérifié)**， puis 5 % de rakeback continu. |

来源文件：zh-CN/en 在 `database/seed-expansion-candidates-20261127.sql:228-229`；其余七语言在 `database/migration-021-rewards-completion.sql:225-231`；`database/migration-034-casino-rebate-cleanup-20261128.sql:143-151` 在返水清理时又把九语言 body 原样重写了一遍（含备注），备注因此被"再次确认"。Rollbit 的 title/badge/terms/disclaimer 九语言均干净，无需改。

#### 1.2.3 Cloudbet — 9 条，字段 `terms`，状态 `published`，行 id `rw-cloudbet-<locale>`（任务范围外的新发现，同类问题）

问题句在 terms 末尾："第三方网站另称首存 50 美元+ 得 150 免费旋转，未经官网证实"类表述。body 本身干净。

| 语言 | 原文（terms 全文） |
|---|---|
| en | No wagering requirements. Ends 30 days after your first bet following your first deposit, or when the cap is reached. **Some third-party sites also mention 150 free spins for a $50+ first deposit — not confirmed by the official site.** |
| zh-CN | 无流水要求；自首存后首注起 30 天或达上限时结束；**个别第三方网站另称首存 50 美元+ 得 150 免费旋转，未经官网证实。** |
| zh-TW | 無流水要求；自首存後首注起 30 天或達上限時結束；**個別第三方網站另稱首存 50 美元+ 得 150 免費旋轉，未經官網證實。** |
| ko | 베팅 요건이 없습니다. 첫 입금 후 첫 베팅부터 30일이 지나거나 상한에 도달하면 종료됩니다. **일부 제3자 사이트는 50달러 이상 첫 입금 시 150회 무료 스핀도 언급하지만, 공식 사이트에서 확인되지 않았습니다.** |
| ja | 賭け条件はありません。初回入金後の初回ベットから30日後、または上限到達時に終了します。**一部の第三者サイトでは50ドル以上の初回入金で150回フリースピンとも案内されていますが、公式サイトでは確認されていません。** |
| ar | لا توجد متطلبات رهان. وينتهي بعد 30 يومًا من أول رهان بعد إيداعك الأول أو عند بلوغ الحد الأقصى. **وتذكر بعض مواقع الطرف الثالث أيضًا 150 لفة مجانية لإيداع أول بقيمة 50 دولارًا أو أكثر — وهو أمر لم يؤكده الموقع الرسمي.** |
| th | ไม่มีข้อกำหนดเทิร์น สิ้นสุด 30 วันหลังเดิมพันครั้งแรกหลังฝากครั้งแรก หรือเมื่อถึงเพดาน **เว็บบางแห่งยังระบุว่าฝากครั้งแรก 50 ดอลลาร์ขึ้นไปได้รับฟรีสปิน 150 ครั้ง ซึ่งยังไม่ได้รับการยืนยันจากเว็บทางการ** |
| es | Sin requisitos de apuesta. Termina 30 días después de tu primera apuesta tras el primer depósito, o al alcanzar el tope. **Algunos sitios de terceros mencionan además 150 giros gratis por un primer depósito de 50 dólares o más, algo no confirmado por el sitio oficial.** |
| fr | Aucune condition de mise. Se termine 30 jours après votre premier pari suivant le premier dépôt, ou à l'atteinte du plafond. **Certains sites tiers mentionnent aussi 150 tours gratuits pour un premier dépôt de 50 dollars ou plus, ce qui n'est pas confirmé par le site officiel.** |

来源：`database/seed-platform-rewards-20261127.sql:241`（en 行）及 `database/migration-034-casino-rebate-cleanup-20261128.sql:126`（terms 重写）。

#### 1.2.4 KuCoin — 9 条，字段 `body`，状态 `pending_verification`（前台可见，带角标），行 id `rw-kucoin-<locale>`

问题句："当前上限未统一，正在核实中"类表述（700 vs 10,650/11,000 USDT 多个口径）。

| 语言 | 原文（body 全文） |
|---|---|
| en | The new-user pack follows what the Rewards Hub shows: the official Learn page says up to 700 USDT, while the sign-up page shows other figures such as 10,650 or 11,000 USDT. **The current cap is not unified and is still being verified.** Most rewards are futures trial funds or vouchers, not cash. |
| zh-CN | 新人礼包以 Rewards Hub 显示为准：官方 Learn 页称最高 700 USDT，注册页另有 10,650 / 11,000 USDT 等多个口径，**当前上限未统一，正在核实中**；大部分为期货体验金/优惠券，非现金。 |
| zh-TW | 新人禮包以 Rewards Hub 顯示為準：官方 Learn 頁稱最高 700 USDT，註冊頁另有 10,650 / 11,000 USDT 等多個口徑，**當前上限未統一，正在核實中**；大部分為期貨體驗金/優惠券，非現金。 |
| ko | 신규 사용자 패키지는 Rewards Hub에 표시된 내용을 따릅니다. 공식 Learn 페이지에는 최대 700 USDT라고 되어 있지만, 가입 페이지에는 10,650 또는 11,000 USDT 등 다른 수치가 표시됩니다. **현재 상한은 통일되지 않아 계속 확인 중이며**, 대부분의 보상은 선물 체험금 또는 바우처로 현금이 아닙니다. |
| ja | 新規ユーザーパックはRewards Hubの表示に従います。公式Learnページでは最大700 USDTとされていますが、登録ページには10,650または11,000 USDTなど異なる数字が表示されています。**現在の上限は統一されておらず確認中です。**特典の多くは先物体験金やバウチャーで、現金ではありません。 |
| ar | تتبع حزمة المستخدمين الجدد ما يعرضه Rewards Hub: تقول صفحة Learn الرسمية إن الحد الأقصى 700 USDT، بينما تعرض صفحة التسجيل أرقامًا أخرى مثل 10,650 أو 11,000 USDT. **الحد الأقصى الحالي غير موحّد وما زال قيد التحقق.** ومعظم المكافآت أموال تجريبية للعقود الآجلة أو قسائم، وليست نقدًا. |
| th | แพ็กเกจผู้ใช้ใหม่เป็นไปตามที่ Rewards Hub แสดง หน้า Learn ทางการระบุสูงสุด 700 USDT แต่หน้าสมัครแสดงตัวเลขอื่น เช่น 10,650 หรือ 11,000 USDT **เพดานปัจจุบันยังไม่เป็นเอกภาพและอยู่ระหว่างตรวจสอบ** รางวัลส่วนใหญ่เป็นเงินทดลองฟิวเจอร์สหรือคูปอง ไม่ใช่เงินสด |
| es | El paquete para usuarios nuevos sigue lo que muestra el Rewards Hub: la página oficial Learn indica hasta 700 USDT, mientras que la página de registro muestra otras cifras como 10.650 o 11.000 USDT. **El límite actual no está unificado y sigue en verificación.** La mayoría de las recompensas son fondos de prueba de futuros o cupones, no efectivo. |
| fr | Le pack pour nouveaux utilisateurs suit ce qu'affiche le Rewards Hub : la page officielle Learn indique jusqu'à 700 USDT, tandis que la page d'inscription affiche d'autres chiffres comme 10 650 ou 11 000 USDT. **Le plafond actuel n'est pas unifié et reste en cours de vérification.** La plupart des récompenses sont des fonds d'essai sur contrats à terme ou des bons, pas de l'argent liquide. |

来源：`database/seed-platform-rewards-20261127.sql:106`（en 行）。

#### 1.2.5 TokenPocket — 9 条，字段 `body`，状态 `pending_verification`（前台可见，带角标），行 id `rw-tokenpocket-<locale>`

问题句："正在核实中 / still being verified"类表述。

| 语言 | 原文（body 全文） |
|---|---|
| en | The wallet has no unified standing new-user reward. Only scattered partner giveaways and occasional TRON gas subsidies are running, **and these are still being verified.** The last verifiable event, the USDD Gas Boost, ended on Sep 28, 2026. |
| zh-CN | 钱包本体无统一常设新人奖励；仅有零散合作抽奖与 TRON Gas 补贴等不定期活动，**正在核实中**；上一可核实的 USDD Gas Boost 活动已于 2026-09-28 结束。 |
| zh-TW | 錢包本體無統一常設新人獎勵；僅有零散合作抽獎與 TRON Gas 補貼等不定期活動，**正在核實中**；上一可核實的 USDD Gas Boost 活動已於 2026-09-28 結束。 |
| ko | 이 지갑에는 통일된 상시 신규 사용자 보상이 없습니다. 산발적인 파트너 경품 행사와 간헐적인 TRON 가스 보조금만 진행 중이며 **계속 확인하고 있습니다.** 마지막으로 확인된 이벤트인 USDD Gas Boost는 2026년 9월 28일에 종료되었습니다. |
| ja | ウォレット本体には統一された常設の新規ユーザー特典はありません。散発的なパートナー抽選や不定期のTRONガス補助のみが実施されており、**確認中です。**最後に確認できたイベント「USDD Gas Boost」は2026年9月28日に終了しました。 |
| ar | لا توجد مكافأة موحّدة دائمة للمستخدمين الجدد في المحفظة نفسها. لا توجد سوى سحوبات شركاء متفرقة وإعانات غاز TRON غير منتظمة، **وما زالت قيد التحقق.** وكان آخر حدث يمكن التحقق منه، USDD Gas Boost، قد انتهى في 28 سبتمبر 2026. |
| th | ตัววอลเล็ตไม่มีรางวัลผู้ใช้ใหม่แบบถาวรที่เป็นเอกภาพ มีเพียงกิจกรรมจับรางวัลของพาร์ตเนอร์เป็นครั้งคราวและเงินอุดหนุนค่าแก๊ส TRON ที่ไม่สม่ำเสมอ **และอยู่ระหว่างตรวจสอบ** กิจกรรมล่าสุดที่ยืนยันได้คือ USDD Gas Boost ซึ่งสิ้นสุดเมื่อ 28 ก.ย. 2026 |
| es | La billetera no tiene una recompensa fija unificada para usuarios nuevos. Solo hay sorteos esporádicos de socios y subsidios ocasionales de gas de TRON, **que siguen en verificación.** El último evento verificable, el USDD Gas Boost, terminó el 28 de septiembre de 2026. |
| fr | Le portefeuille n'a pas de récompense fixe unifiée pour les nouveaux utilisateurs. Seuls des tirages partenaires épars et des subventions occasionnelles de gas TRON sont en cours, **et ils restent en cours de vérification.** Le dernier événement vérifiable, l'USDD Gas Boost, s'est terminé le 28 septembre 2026. |

来源：`database/seed-platform-rewards-20261127.sql:160`（en 行）。

#### 1.2.6 Roobet — 9 条，字段 `terms`，状态 `no_activity`（前台可见，带 "No public promotion" 角标），行 id `rw-roobet-<locale>`

问题句在 terms 末尾："第三方网站 100% 首存匹配说法与官网政策冲突，未采用"类表述。body 本身干净。

| 语言 | 原文（terms 全文） |
|---|---|
| en | Rakeback has no wagering requirement once received. Each deposit must be wagered once before withdrawal. **Third-party sites' claim of a 100% deposit match conflicts with official policy and was not used.** |
| zh-CN | Rakeback 到账后无流水要求；每笔存款提款前须下注 1 次；**第三方网站 100% 首存匹配说法与官网政策冲突，未采用。** |
| zh-TW | Rakeback 到帳後無流水要求；每筆存款提款前須下注 1 次；**第三方網站 100% 首存匹配說法與官網政策衝突，未採用。** |
| ko | Rakeback은 수령 후 베팅 요건이 없습니다. 각 입금은 출금 전에 1회 베팅해야 합니다. **제3자 사이트의 100% 입금 매치 주장은 공식 정책과 충돌하므로 사용하지 않았습니다.** |
| ja | Rakebackは受領後に賭け条件はありません。各入金は出金前に1回ベットする必要があります。**第三者サイトの100%入金マッチの主張は公式ポリシーと矛盾するため採用していません。** |
| ar | لا توجد متطلبات رهان على الاسترداد بعد استلامه. ويجب المراهنة بكل إيداع مرة واحدة قبل السحب. **ويتعارض ادعاء مواقع الطرف الثالث بمطابقة إيداع بنسبة 100% مع السياسة الرسمية ولم يُستخدم.** |
| th | Rakeback ไม่มีข้อกำหนดเทิร์นหลังได้รับ เงินฝากแต่ละยอดต้องเดิมพัน 1 ครั้งก่อนถอน **ข้ออ้างของเว็บบางแห่งเรื่องโบนัสจับคู่ฝาก 100% ขัดกับนโยบายทางการ จึงไม่ได้ใช้** |
| es | El Rakeback no tiene requisito de apuesta una vez recibido. Cada depósito debe apostarse una vez antes de retirarlo. **La afirmación de sitios de terceros de una igualación del 100 % contradice la política oficial y no se ha usado.** |
| fr | Le Rakeback n'a pas de condition de mise une fois reçu. Chaque dépôt doit être misé une fois avant le retrait. **L'affirmation des sites tiers d'une correspondance de 100 % contredit la politique officielle et n'a pas été retenue.** |

来源：`database/seed-platform-rewards-20261127.sql:268`（en 行）及 `database/migration-034-casino-rebate-cleanup-20261128.sql:153`（terms 重写）。

### 1.3 统计

| 维度 | 分布 |
|---|---|
| 总数 | **54 条**（全部前台可见） |
| 按平台 | Duelbits 9、Rollbit 9、Cloudbet 9、KuCoin 9、TokenPocket 9、Roobet 9 |
| 按语言 | 每个语言 6 条（en / zh-CN / zh-TW / ko / ja / ar / th / es / fr 各 6 条） |
| 按表 | platform_rewards 54；platform_translations **0**；platform_faqs **0** |
| 按字段 | body 36（Duelbits 9 + Rollbit 9 + KuCoin 9 + TokenPocket 9）；terms 18（Cloudbet 9 + Roobet 9）；title / badge / disclaimer / tagline / description / question / answer 均为 0 |
| 按状态 | published 27（Duelbits 9 + Rollbit 9 + Cloudbet 9）；pending_verification 18（KuCoin 9 + TokenPocket 9）；no_activity 9（Roobet 9） |
| 备注类型 | "各来源说法不一/采用某版本"（Duelbits 9）；"某说法未证实"（Rollbit 9 + Cloudbet 9）；"正在核实中"（KuCoin 9 + TokenPocket 9）；"与官方政策冲突、未采用"（Roobet 9） |

### 1.4 干净文案原则

- 冲突的内部备注不展示；核实状态只留在内部字段（`source_url` / `verified_at` / `verified_by` / 后台备注），不进 body。
- Duelbits：只保留无争议核心（500 次免费旋转、$100 免费投注、最高 50% 返水 Ace's Rewards），分阶段门槛的具体数字如无法以官方为准就删掉，结尾只留"具体条款以官方网站为准"类免责（免责已在 disclaimer 字段，无需在 body 内重复）。
- Rollbit：删掉 10% Rakeboost 的提法，只保留"无迎新奖金；首 24 小时 15% 返水，之后 5% 持续返水"。
- terms/disclaimer 均已干净、含"以官方网站为准"类免责，**不改**；title/badge 均已干净，**不改**。
- 注意：Duelbits/Rollbit 行的 `verified_at` 均为 2026-11-27、`verified_by` 为 expansion-research-20261127 / rewards-completion-20261127——即库里这些行被标为"已核实"，却含有"说法不一/未证实"备注，核验标记本身不可信，修复时同步复核 `status`/`verified_at` 的处理。

### 1.5 九语言干净文案对照表（Duelbits、Rollbit）

#### 1.5.1 Duelbits — 改 body（title/badge/terms/disclaimer 不变）

| 语言 | 改后建议（body 全文） |
|---|---|
| en | Rookie Rush: 500 free spins (released in stages, $20 minimum deposit) plus $100 in free bets (100% sports deposit match, 5x wagering) and up to 50% rakeback (Ace's Rewards). |
| zh-CN | Rookie Rush 500 次免费旋转（分阶段释放，最低存款 20 美元）+ 100 美元免费投注（100% 体育首存匹配，5 倍流水）+ 最高 50% 返水（Ace's Rewards）。 |
| zh-TW | Rookie Rush 500 次免費旋轉（分階段釋放，最低存款 20 美元）+ 100 美元免費投注（100% 體育首存匹配，5 倍流水）+ 最高 50% 返水（Ace's Rewards）。 |
| ko | Rookie Rush 무료 스핀 500회(단계별 지급, 최소 입금 20달러) + 무료 베팅 100달러(스포츠 첫 입금 100% 매치, 5배 베팅) + 최대 50% 레이크백(Ace's Rewards). |
| ja | Rookie Rushフリースピン500回（段階的に付与、最低入金20ドル）＋フリーベット100ドル（スポーツ初回入金100%マッチ、5倍の賭け条件）＋最大50%のレーキバック（Ace's Rewards）。 |
| ar | ‏Rookie Rush: ‏500 لفة مجانية (تُمنح على مراحل، حد أدنى للإيداع 20 دولارًا) + رهان مجاني بقيمة 100 دولار (مطابقة 100% لإيداع الرياضة الأول، رهان 5 أضعاف) + استرداد يصل إلى 50% (Ace's Rewards).（RTL：数字与品牌名 Rookie Rush、Ace's Rewards、$20、50% 保持 LTR 内嵌；沿用原文的 RLM（U+200F）标记方式；删除的只是末句，方向与标点结构不变） |
| th | Rookie Rush ฟรีสปิน 500 ครั้ง (ปล่อยเป็นขั้น ฝากขั้นต่ำ $20) + เดิมพันฟรี $100 (แมตช์ฝากครั้งแรกสายกีฬา 100% เทิร์น 5 เท่า) + เรคแบ็กสูงสุด 50% (Ace's Rewards) |
| es | Rookie Rush: 500 giros gratis (entrega por etapas, depósito mínimo de $20) más $100 en apuestas gratis (100% de coincidencia en el primer depósito de deportes, apuesta 5x) y hasta un 50% de rakeback (Ace's Rewards). |
| fr | Rookie Rush : 500 tours gratuits (versés par étapes, dépôt minimum de 20 $) plus 100 $ en paris gratuits (100 % de correspondance sur le premier dépôt sportif, mise 5x) et jusqu'à 50 % de rakeback (Ace's Rewards). |

#### 1.5.2 Rollbit — 改 body（title/badge/terms/disclaimer 不变）

| 语言 | 改后建议（body 全文） |
|---|---|
| en | No welcome bonus; 15% rakeback for the first 24 hours after registration, then 5% ongoing rakeback. |
| zh-CN | 无迎新奖金；注册后首 24 小时 15% 返水，之后 5% 持续返水。 |
| zh-TW | 無迎新獎金；註冊後首 24 小時 15% 返水，之後 5% 持續返水。 |
| ko | 웰컴 보너스는 없습니다. 가입 후 첫 24시간 동안 15% 레이크백, 이후 5% 지속 레이크백. |
| ja | ウェルカムボーナスはありません。登録後最初の24時間は15%のレーキバック、その後は5%の継続レーキバック。（重写同时消除 §1.8 的乱码） |
| ar | لا توجد مكافأة ترحيبية؛ استرداد بنسبة 15% خلال أول 24 ساعة بعد التسجيل، ثم استرداد مستمر بنسبة 5%. |
| th | ไม่มีโบนัสต้อนรับ เรคแบ็ก 15% ใน 24 ชั่วโมงแรกหลังสมัคร จากนั้นเรคแบ็กต่อเนื่อง 5% |
| es | Sin bono de bienvenida; 15% de rakeback durante las primeras 24 horas tras el registro y luego un 5% de rakeback continuo. |
| fr | Pas de bonus de bienvenue ; 15 % de rakeback pendant les 24 premières heures après l'inscription, puis 5 % de rakeback continu. |

### 1.6 其余四平台的处理方向（只给删除方向，完整九语言干净稿 Phase B 补）

- **Cloudbet（terms，published）**：删除 terms 末尾整句第三方 150 免费旋转备注（九语言）；body 与"最高 $2,500 现金 + 10% Rakeback"保留（待官方复核）。
- **Roobet（terms，no_activity）**：删除 terms 末尾整句"100% 首存匹配与官方政策冲突、未采用"（九语言）；body（无迎新、即时 Rakeback + 10% 提升 + 每周抽奖）保留。
- **KuCoin / TokenPocket（body，pending_verification）**：整行就是"正在核实中"的未定稿，不宜只删半句——建议官方定稿上限/活动后再重写 body 并转 `published`；在定稿前，前台角标已诚实标注"待核实"，但 body 内"正在核实中"仍应删（角标已承担该信息）。

### 1.7 无法确认的数字与需官方复核的点（未编造任何数字）

- **Duelbits**：$50/$250/$500 分阶段门槛——各来源冲突，已从干净稿删除；**只有官方复核后才能恢复具体数字**，复核前不得写回任何版本。干净稿中保留的数字（500 次免费旋转、$100 免费投注、最高 50% 返水、$20 最低存款、100% 体育首存匹配、5 倍流水、"分阶段释放"本身）均来自 2026-11-27 扩展研究，**本次未用浏览器与 Duelbits 官网（source_url: https://duelbits.io/en/referralprogram）逐项核对**，建议实施前官方复核；其中"500/$100/50%"是研究中的无争议核心，"$20/100%/5x"同样未经官网核对。
- **Rollbit**：15%/5% 返水比例保留在干净稿中，但**未经官网核对**，需官方复核；10% Rakeboost 已删（未证实）；"无迎新奖金"同样需官方复核。
- **KuCoin**：上限 700 vs 10,650/11,000 USDT 三个口径冲突，未定稿，需官方定稿。
- **Cloudbet**：150 免费旋转（首存 $50+）未经官网证实，已删；"最高 $2,500 现金 + 10% Rakeback"需官方复核。
- **Roobet**：100% 首存匹配与官方政策冲突，已删；其余 body 内容需官方复核。
- 干净稿九语言译文为基于原文的手术式删除，未引入新数字，译文准确性建议由母语复核抽查 ar/th 即可。

### 1.8 已排除的误报与附带发现

已排除（逐条全文核对过，不计入 54 条）：ESLive 翻译/FAQ en/fr/es 的 "multilingual sources / des sources en plusieurs langues" = 直播源（产品功能）；"by verifying an email" = 试用验证步骤；OnlyFans 翻译 en/es 的 "ID verification / verificación de identidad" = 年龄身份验证（KYC）；FortuneJack en terms 的 "different from the 14-day limit" = 两种有效期对比（14 天 vs 7 天，本身仍是未决问题，但文案未暴露内部备注）；Binance / BingX / CoinEx / CWallet / Kraken / Bybit / OKX 的 "identity verification / 本人确认 / 地域により異なります" = KYC 步骤或"因地区而异"的正常产品表述；NordVPN ja 翻译/FAQ 的 "ノーログポリシーを採用しています" = 采用某政策。

附带发现（与 A1 相关的数据质量问题，未计入 54 条）：
1. **Rollbit ja body 线上库含乱码**：`Rakeboost���され`（3 个 U+FFFD），源头在 `database/migration-034-casino-rebate-cleanup-20261128.sql:147` 文件本身即含乱码；重写 body 可顺带消除。另 `database/migration-021-rewards-completion.sql:225` 文件内 Rollbit zh-TW 行首为 `��迎新獎金` 乱码，但线上库该行已是正确的 `無迎新獎金`（后被 migration-034 覆盖修正）。
2. **OKX ja terms 含乱码**：`ロック��間終了後`（U+FFFD），内容本身无内部备注，不计入，但建议同批修复。
3. **Cloudbet en badge 为中文**：`最高 $2,500 现金`（en 行 badge 中文混杂），属 §2 的 badge 类问题，A1 未计入、未展开。

---

## 2. A2 — Gate.io 多语言混杂 + "brand logo" alt 文本

### 2.1 Gate.io badge 核实结果

线上 D1（`platform_rewards` JOIN `platforms`，`slug='gate-io'`，只读 SELECT）：九语言 badge 全部是 `最高 10,000+ USDT`，全部 `published`。种子文件线索属实（`database/seed-platform-rewards-20261127.sql:59-67`，九行 badge 均未翻译，只有 body/terms/disclaimer 翻了）。

- zh-TW 的 `最高 10,000+ USDT` 四字在繁简体写法相同，视觉上无问题；但 en/ko/ja/ar/th/es/fr 六门语言是明确的中英混杂。
- 渲染路径：卡片 badge 来自 `lib/rewards.ts:309 getPublishedRewardSummaries`（只读 `status='published'` 行，请求语言优先、无行回退英文行）→ `app/[locale]/apps/page.tsx:233` 与 `app/[locale]/apps/[category]/page.tsx:463` 传 `rewardBadge` → `PlatformCard.tsx:157-159` 渲染；详情页 `app/[locale]/platform/[slug]/page.tsx:386-393`（`data-testid="reward-badge"`）与首页精选奖励区 `(home)/page.tsx:550-551` 同样直出该字段。**无任何语言转换层，DB 里是什么前台就显示什么。**

### 2.2 全库 badge 中文清单及统计

- 总行数：`platform_rewards` 414 行（46 平台 × 9 语言），badge 为空 63 行（7 平台九语言全空，见 §2.4）。
- CJK 正则初筛非中文语言行：113 行；逐行人工复核后：**真正中文 91 行**，其余 22 行是正常日语（ja 专属 badge）。
- 分布：en/ko/ar/th/es/fr 各 13 行，ja 35 行（13 中文 + 22 日语）。**13 个平台在全部 7 门非中文语言里 badge 都是同一句中文**，91 行全部 `published`（113 行中唯一的 `pending_verification` 是 eslive 的 ja 行 `無料トライアル`，本身是正常日语，且卡片查询只读 published 行，不会显示）。

**中文 badge 的 13 个平台 × 语言 × 原文（全 91 行，badge 全文逐字抄自线上 D1）：**

| 平台 | en / ko / ar / th / es / fr / ja 七行原文（完全相同） |
|---|---|
| betfury | `最高 590% + 225 免费旋转` |
| betpanda | `100% 最高 1 BTC` |
| bybit | `最高 5,100 USDT` |
| cloudbet | `最高 $2,500 现金` |
| coinbase | `最高 $2,000 BTC` |
| dexsport | `体育 60% / 娱乐场 480%` |
| gate-io | `最高 10,000+ USDT` |
| metamask | `积分奖励` |
| rainbet | `250% + 60 免费旋转` |
| shuffle | `200% 最高 $2,000` |
| stake | `200% 最高 $4,000` |
| uniswap | `UNI 奖励` |
| upbit | `限时活动` |

**不需改的 22 行正常日语 ja badge**（均含假名或标准日语汉字复合词，如 `最大`）：aster `手数料還元5%`、bc-game `JB8.ai 最高のWeb3アプリコミュニティ`（注：这是 P0-3 已跟踪的占位文案问题，非语言问题）、binance `最大100ドル`、bingx `最大7,700 USDT`、bitget `最大6,000 USDT`、coinex `最大100ドル`、duelbits `フリースピン500回＋フリーベット100ドル`、dydx `手数料最大550ドル節約`、eslive `無料トライアル`、gamdom `登録後7日間15%レーキバック`、gmx `手数料割引5%〜10%`、htx `初心者タスク最大100 USDT`、hyperliquid `手数料割引4%`、lighter `スタンダードアカウント手数料0%`、mexc `最大10,000 USDT`、nordvpn `30日間返金保証`、okx `初回取引全額還元`、paradex `取引XP 5%ブースト`、phemex `最大15,000 USDT`、rollbit `登録後24時間15%レーキバック`、sportsbet `100%最大300 USDT`、surfshark `30日間返金保証`。

zh-TW 补充：13 句中 7 句的 zh-TW 行含真正简体字，需转繁体——betfury `最高 590% + 225 免費旋轉`、cloudbet `最高 $2,500 現金`、dexsport `體育 60% / 娛樂場 480%`、metamask `積分獎勵`、rainbet `250% + 60 免費旋轉`、uniswap `UNI 獎勵`、upbit `限時活動`；其余 6 句（betpanda/bybit/coinbase/gate-io/shuffle/stake）用字繁简相同，无需改。另：zh-TW badge 与 zh-CN 完全相同的共 23 平台（含数字型 badge 如 `10 USDC + 2 USDC`，属正常）。

### 2.3 九语言 badge 译文建议（13 句 × 7 门语言 + zh-TW 修正；数字/币种/百分号保留原样，Phase B 落库前请再核对各平台最新官方口径）

| 原文 | en | ko | ja | ar | th | es | fr |
|---|---|---|---|---|---|---|---|
| 最高 590% + 225 免费旋转 | Up to 590% + 225 free spins | 최대 590% + 225회 무료 스핀 | 最大590% + 225回フリースピン | حتى 590% + 225 لفة مجانية | สูงสุด 590% + ฟรีสปิน 225 ครั้ง | Hasta 590% + 225 giros gratis | Jusqu'à 590 % + 225 tours gratuits |
| 100% 最高 1 BTC | 100% up to 1 BTC | 100% 최대 1 BTC | 100% 最大1 BTC | 100% حتى 1 BTC | 100% สูงสุด 1 BTC | 100% hasta 1 BTC | 100 % jusqu'à 1 BTC |
| 最高 5,100 USDT | Up to 5,100 USDT | 최대 5,100 USDT | 最大5,100 USDT | حتى 5,100 USDT | สูงสุด 5,100 USDT | Hasta 5,100 USDT | Jusqu'à 5 100 USDT |
| 最高 $2,500 现金 | Up to $2,500 cash | 최대 $2,500 현금 | 最大$2,500現金 | حتى $2,500 نقدًا | สูงสุด $2,500 เงินสด | Hasta $2,500 en efectivo | Jusqu'à 2 500 $ en espèces |
| 最高 $2,000 BTC | Up to $2,000 in BTC | 최대 $2,000 BTC | 最大$2,000相当のBTC | حتى $2,000 بعملة BTC | สูงสุด $2,000 BTC | Hasta $2,000 en BTC | Jusqu'à 2 000 $ en BTC |
| 体育 60% / 娱乐场 480% | Sports 60% / Casino 480% | 스포츠 60% / 카지노 480% | スポーツ60% / カジノ480% | رياضة 60% / كازينو 480% | กีฬา 60% / คาสิโน 480% | Deportes 60% / Casino 480% | Sport 60 % / Casino 480 % |
| 最高 10,000+ USDT | Up to 10,000+ USDT | 최대 10,000+ USDT | 最大10,000+ USDT | حتى 10,000+ USDT | สูงสุด 10,000+ USDT | Hasta 10,000+ USDT | Jusqu'à 10 000+ USDT |
| 积分奖励 | Points rewards | 포인트 리워드 | ポイント特典 | مكافآت النقاط | รางวัลแต้ม | Recompensas por puntos | Récompenses en points |
| 250% + 60 免费旋转 | 250% + 60 free spins | 250% + 60회 무료 스핀 | 250% + 60回フリースピン | 250% + 60 لفة مجانية | 250% + ฟรีสปิน 60 ครั้ง | 250% + 60 giros gratis | 250 % + 60 tours gratuits |
| 200% 最高 $2,000 | 200% up to $2,000 | 200% 최대 $2,000 | 200% 最大$2,000 | 200% حتى $2,000 | 200% สูงสุด $2,000 | 200% hasta $2,000 | Jusqu'à 2 000 $ |
| 200% 最高 $4,000 | 200% up to $4,000 | 200% 최대 $4,000 | 200% 最大$4,000 | 200% حتى $4,000 | 200% สูงสุด $4,000 | 200% hasta $4,000 | Jusqu'à 4 000 $ |
| UNI 奖励 | UNI rewards | UNI 리워드 | UNI特典 | مكافآت UNI | รางวัล UNI | Recompensas UNI | Récompenses UNI |
| 限时活动 | Limited-time event | 한정 이벤트 | 期間限定イベント | حدث لفترة محدودة | กิจกรรมจำกัดเวลา | Evento por tiempo limitado | Événement à durée limitée |

### 2.4 brandAlt 九语言现状与修复方案

**现状：九语言全部有译文，一门都不缺。** `locales/*.json` 的 `platformCard.brandAlt`：

| 语言 | 现值 |
|---|---|
| zh-CN / zh-TW | `{name} 品牌牌` |
| en | `{name} brand logo` |
| ko | `{name} 브랜드 로고` |
| ja | `{name} ブランドロゴ` |
| ar | `شعار {name}` |
| th | `โลโก้แบรนด์ {name}` |
| es | `Logotipo de {name}` |
| fr | `Logo de {name}` |

（`locales/vi.json` 的 `platformCard` 为空，但越南语已下线、不在九语言内，与本任务无关。）

**兜底逻辑（代码事实）：**
- `lib/apps-strings.ts:96`：`brandAlt: pick(dict, "platformCard", "brandAlt", "{name} brand logo")`；`pick`（:75-83）缺 key 或空值时返回英文兜底，永不回落中文。`PlatformCard.tsx:43` 的 `DEFAULT_STRINGS.brandAlt` 同样是 `"{name} brand logo"`。
- 两处卡片调用点都传了 `strings`：`app/[locale]/apps/page.tsx:234`、`app/[locale]/apps/[category]/page.tsx:464`（`strings={cardStrings}`）。`lib/i18n.ts:139-150 getDictionary`：非中文语言缺 key 时用 en 字典合并兜底、中文语言缺 key 回落 zh-CN；字典整体加载失败则整体回落 en。
- 因此英文 "brand logo" 今天只会在以下情况露出：① 某语言字典文件将来丢了 `brandAlt` key；② 字典整体加载失败（此时全站字符串都是英文，不只 alt）；③ 将来某处渲染 `PlatformCard` 时不传 `strings`（今天没有这样的调用点）。**当前线上九语言均无此问题。**

**alt 在前台的实际表现（代码事实）：**
- 四处渲染同一模板：`PlatformCard.tsx:138`（卡片 logo）、`app/[locale]/platform/[slug]/page.tsx:216`（详情页主品牌牌）与 `:370`（详情页小品牌牌）、`app/[locale]/brand/page.tsx:119`、`(home)/page.tsx:542`（首页精选奖励区 logo）。
- `alt` 属性值 = 模板代入品牌名，如 en 页 `Gate.io brand logo`、zh-CN 页 `Gate.io 品牌牌`。平时不可见；图片加载失败时浏览器会把 alt 文本显示在图片位置；读屏器会朗读它——但卡片里 `<img>` 外层 `<Link aria-label={platform.name}>`（`PlatformCard.tsx:134-138`），链接名已是品牌名，紧接着又是 `<h2>` 品牌名，alt 再读一遍 "xx brand logo" 是重复信息；SEO 上 alt 里的品牌名有索引价值，"brand logo/品牌牌" 后缀无关键词价值。

**修复方案：alt 改为仅品牌名**（与用户 2026-11-30 04:34 P0 指令已定方向 "logo alt 仅品牌名" 一致）：
- 改法：四处 `alt={fmt(cardStrings.brandAlt, { name: platform.name })}` 改为 `alt={platform.name}`，`platformCard.brandAlt` key 可随之废弃（或保留 key 但九语言统一改为 `{name}`，效果相同；前者更干净，顺带消除两处英文兜底常量）。
- 理由：① logo 在上下文中已有链接 `aria-label` + 标题品牌名双重标识，图片本身是装饰性/重复性信息，按 WCAG 惯例，毗邻文字已完整标识时 alt 宜简短、去后缀；严格装饰性做法甚至可用 `alt=""`，但品牌名 alt 能保留图片搜索索引且与用户已定方向一致，是两者间的最佳平衡。② 彻底消除 "brand logo" 模板及其中英文兜底，九语言不再需要维护这句译文。③ 若保留模板翻译方案，现成的九语言译文（如上表）本身是正确的、无需重翻——但这会保留无实际收益的翻译负担和兜底风险。
- 注：若用户坚持保留模板翻译方案，九语言译文见上表，无需重翻。

### 2.5 同类扫描清单

**A. `platform_rewards` 其余字段（title/body/terms/cta_label/disclaimer）：非中文语言零中文。** 414 行中 CJK 命中只出现在 ja（title 43 行、body/terms/disclaimer 各 46 行、cta 38 行），其中 8 个无假名的汉字标题（aster `手数料還元`、dydx `手数料割引`、gmx `取引手数料割引`、hyperliquid `取引手数料割引`、imtoken `特典`、lighter `手数料割引`、pancakeswap `特典`、paradex `XP特典`）是标准日语短标题写法，非中文。此表干净。

**B. `platform_translations.tagline`：英文兜底 150 行（最大同类问题）。** ko/ja/th/es/fr 各 30 行与 en 行逐字相同，即未翻译的英文 tagline；ar 0 行、description 0 行（description 九语言全已翻译）。30 平台：1inch、aster、bc-game、betfury、betpanda、binance、bitget、bk8、bybit、cloudbet、coinbase、cwallet、dexsport、gate-io、gmx、hyperliquid、imtoken、kraken、kucoin、metamask、okx、pancakeswap、rainbet、roobet、shuffle、stake、thrill、tokenpocket、uniswap、upbit（其中 bk8、gmgn 已下线，实际在售 28 家；另 gmgn 除 en 外各语言均无翻译行）。示例：es/ja/ko/th/fr 的 1inch tagline 均为 `DEX aggregator`。机制：`lib/content.ts:360-380 mapPlatformRow` 用 `t_tagline || platforms.tagline`，翻译行存在但内容是英文时直接采用，无二次校验。

**C. `platform_translations` zh-TW 缺行 31 平台 → zh-TW 显示英文 tagline。** 缺 zh-TW 行的平台（25 行 vs 其他语言 55–56 行）：1inch、aster、bc-game、betfury、betpanda、binance、bitget、bk8、bybit、cloudbet、coinbase、cwallet、dexsport、gate-io、gmgn、gmx、hyperliquid、imtoken、kraken、kucoin、metamask、okx、pancakeswap、rainbet、roobet、shuffle、stake、thrill、tokenpocket、uniswap、upbit。机制：`LEFT JOIN … AND t.status='published'` 无行时 `mapPlatformRow` 回落 `platforms.tagline`；这 31 家的基础 tagline 均为英文（14 家中文基础 tagline 的平台——bingx、coinex、duelbits、dydx、fortunejack、gamdom、htx、jupiter、lighter、mexc、paradex、phemex、rollbit、sportsbet——都有 zh-TW 行，不在此列）。注：zh-TW 与 zh-CN 共用中文原文是 `lib/platform-i18n.ts:23` 注明的现行口径，description 在 zh-TW 走中文原文无问题，只有 tagline 是英文外露。另 zh-TW body/terms/tagline/description 其余内容繁体转换正确（初筛用的简体字表误含了 `首/非/面` 等繁简同形字，复核后确认 0 真简体字残留；只有 badge 的 7 句是真简体字，见 §2.2）。

**D. `locales/*.json` 缺译 key：0。** 九语言叶 key 均为 552 个，与 zh-CN 完全一致，无缺 key；en/ko/ar/th/es/fr 字典 0 含中文字符；ja 的 CJK 均为正常日语（3 处"简体字"命中 `会/国` 是误报，二字在日语中正常使用）；zh-TW 字典 0 真简体字（59 处与 zh-CN 相同的值均为繁简同形字）。

**E. 字典内英文原文未翻（与 en 值逐字相同，非品牌术语的部分）：** fr 最多 27 处，含真实缺口——`explorer.direction`=`Direction`、`explorer.page`=`Page {page}`、`explorer.tabsTxs`/`txCount`=`Transactions`、`explorer.txType`=`Type`、`notifications.title`/`label`=`Notifications`、`apps.tags`=`Tags`、`market.source`=`Source`、`platform.rewardSource`=`Source`、`account.notifications`=`Notifications`、`nav.admin`=`Admin`、`nav.sites`=`Sites`；es 15 处（含 `nav.admin`=`Admin`、`community.tagsPlaceholder`=`Web3, airdrop`）；ar 10 处、ko 12 处、ja 11 处、th 11 处、zh-TW 12 处——其余各语言共有的相同项多为有意保留的品牌术语（`CEX`、`Chain DEX`、`Crypto Casino`、`Web3 App`、`JB8 Web3 Partners`、`18+`、`Token`、`123456`、`JB8.ai Favicon`），不建议"翻译"；另 ar/es/fr/zh-TW 的 `brand.categoryHeading`=`{label} ({count})` 与 en 相同，属半角括号标点未本地化的小缺口（zh-CN 为 `（{count}件）`）。

**F. 分类 chip 文案：干净。** `category` 组（cex/dex/casino/fun-web）与 `categoryDesc` 组九语言全部已翻译，无中文直出、无英文兜底（`lib/apps-strings.ts:81-93 categoryLabel/categoryDescription` 的回落分支今天走不到）。

**G. 标签与 Fun Web 子类目：干净。** `tag_translations` 16 标签 × 9 语言全齐；`fun_web_subcategory_translations` 4 子类目 × 9 语言全齐（`lib/tags.ts:58-61` 的英文回退与 `lib/fun-web-subcategories.ts` 的 `nameFallback` 机制今天均无触发条件）。

**H. 其余 DB 现状（非语言问题，但与卡片显示相关）：** ① 7 平台九语言 badge 全空——1inch、imtoken、kucoin、pancakeswap、roobet、thrill、tokenpocket（63 行），卡片/详情页/首页均按条件渲染，空 badge 不占位、不报错；② 8 平台 `cta_label` 九语言全空——1inch、eslive、imtoken、kucoin、pancakeswap、roobet、thrill、tokenpocket（72 行），详情页有兜底 `platform/[slug]/page.tsx:457`（`cta_label || t(dict,"platform.claimReward","Claim reward")`），前台无破损，只是无定制按钮文案；③ `platforms` 基础 tagline 14 行为中文（§2.5-C 所列），今天因各语言均有已发布翻译行而不会露出，仅为潜在回退风险（`platform_translations` 467 行 status 全部为 published，无 draft 行）。

**方法说明**：全部只读 D1（`scripts/d1-exec.py --command "SELECT …"`）；日语/繁体判定是逐行人工复核的结果（假名 presence + 简体独有字 `费/转/现/积/奖/励/时/动/体/娱/乐` 等），`首/非/面/会/国` 等繁简日共用字不计为泄漏。

---

## 3. A3 — 合规披露位置 + 地区限制

### 3.1 逐页实测结果（线上 HTML + RSC payload，6 页全部 HTTP 200）

核查时间 2026-11-30 约 04:34–04:40 CST；方式 curl 拉取线上 HTML + 文本抽取 + RSC payload 交叉验证；未做真实浏览器渲染验证（以 HTML 为准）；未登录、未点击任何外部官网链接。

#### 3.1.1 `/en/apps`（列表页）——奖励卡片附近完全没有披露

- 每张卡片只显示：品牌牌、名称、简介、`Reward / <奖励标题> / <徽章>` 一行、分类 chip、星级/评价数/浏览/热度/点击、`View details`。奖励行附近无 18+、无风险提示、无联盟披露、无地区提示。
- **18+ 徽章代码存在但线上不渲染**：`PlatformCard.tsx:210-214` 有 `isAdult → 红色 "18+" chip`，但实测整页 `border-red-400` 出现 0 次；RSC payload 显示 BC.GAME `"isAdult":false`。原因见 §3.2：赌场在 D1 里 `is_adult=0`，只有 fun-web 才为 true。
- 全页唯一的合规文字在**页脚最底部**（与所有奖励卡片距离最远）：
  > "Risk disclosure: crypto asset prices are highly volatile and you may lose money. Nothing on this site constitutes investment advice. Crypto Casino content is only for users who meet the legal age requirement in your jurisdiction (usually 18+, 21+ in some regions); please follow local laws and participate responsibly."
  页脚同时有链接：Risk Disclosure、Affiliate Disclosure、Disclaimer 等，但都在页脚。
- 附带确认：BC.GAME 卡片徽章仍是占位文案 `JB8.ai Best Web3 App Community`（与 P0 已知问题一致）；Gate.io 等卡片奖励行无任何披露。

#### 3.1.2 赌场详情页（duelbits / rollbit / stake / bc-game，四页结构完全相同）

页面自上而下顺序：头部（分类 chip + 简介 + Visit platform 按钮）→ 广告位 D → **Rewards 奖励卡** → Eligibility → How to use → Risk disclosure → FAQ → 相关平台 → 页脚。

- **奖励卡片内/正下方：没有 18+、无风险、无联盟、无地区提示。** 奖励卡内只有：标题、评分、徽章、body、terms、`Last verified: 11/27/2026`、Source 链接、`Claim reward` 按钮（直链官网，`rel="noopener noreferrer"`，**无 sponsored**）、卡片末尾一行 `Specific offers are subject to the official website.`——这是全卡唯一贴近奖励的披露句，且只有"以官网为准"一层意思。
- **18+ 合规区代码存在但线上不渲染**：`app/[locale]/platform/[slug]/page.tsx:313-348` 的 `fun-web-compliance` 区块只在 `isAdult` 时渲染；实测 4 个赌场页 `fun-web-compliance` 命中 0 次，`Adults only` 在渲染文本中 0 次（仅出现在 RSC 字典 payload 里）。
- **离奖励卡最近的合规文字在两个 section 之后**（不在卡片附近）：
  - Eligibility（奖励卡下两个 section）：`"1. Age: only users aged 18 or older may take part; minors may not register or bet."` / `"3. Regional limits: online gambling is prohibited in some countries and regions; the service area is per the official terms, and users in restricted regions may not take part."`
  - Risk disclosure：`"Gambling is addictive and carries a high risk of loss — you may lose your entire stake. Please play responsibly and within your means. ... Minors and users in restricted regions may not take part; ..."`
- **FAQ 里的 "仅限18+合规地区用户"不在卡片附近**（在 Risk disclosure 之后，距奖励卡约 3 个 section）。原文（四家赌场一致）：
  > "Can you use Duelbits?" → "Only for users aged 18+ in compliant regions. This page contains affiliate commission links, which do not affect the platform's independent, objective ranking. Please follow your local laws and regulations."
  （Stake / Rollbit / BC.GAME 同句，仅换平台名。）
- **⚠️ 发现一处前后矛盾（需修，不在本次任务范围）：** FAQ 称 "This page contains affiliate commission links"，但同一页实测：`Visit platform` 与 `Claim reward` 均直链官网（duelbits.io / rollbit.com / stake.com / bc.game），`rel` 无 sponsored；页面头部小字写的是反向声明 `"This link goes directly to the platform's official website and carries no Affiliate tracking; ..."`。即 FAQ 的联盟说法与实际链接状态不符（当前无真实 Affiliate 链接，见 MEMORY）。全页唯一的 `rel="... sponsored"` 出现在**站内广告**上（Top-5 文章广告链回本站文章页），与平台出站无关。

#### 3.1.3 `/en/platform/gate-io`（交易所对照页）

- 奖励卡结构同赌场页，卡片内/正下方同样无 18+/风险/联盟/地区提示，只有 `Specific offers are subject to the official website.`；徽章仍是中文 `最高 10,000+ USDT`。
- Eligibility 第 3 条有年龄+地区句（`"3. Age and region: you must be of legal age in your jurisdiction and located in a region the platform serves; restricted regions are per the official terms..."`），Risk disclosure 为交易风险段（`"Crypto asset prices are highly volatile and can fall sharply; leveraged and futures trading magnify losses..."`），同样在奖励卡两个 section 之后。
- **FAQ 差异**：Gate.io 的 "Can you use Gate.io?" 只有 `"Only for users aged 18+ in compliant regions. Please follow your local laws and regulations."`，**没有**联盟佣金那句（与四家赌场不一致）。
- 页脚风险行与赌场页相同（含 Crypto Casino 的 18+/21+ 句，即使本页是交易所）。

**第一部分结论：奖励卡片"就近"披露目前为零。** 18+/风险/联盟/地区四要素只出现在：详情页奖励卡下方 2–3 个 section 的 Eligibility / Risk disclosure / FAQ，以及全站页脚。列表页则只有页脚一行。

### 3.2 代码核查结论（只读 grep / 读文件）

| 核查项 | 结论 |
|---|---|
| **Geo / 地区拦截** | **没有。** 仓库根目录无 `middleware.ts`（仅 `.open-next/middleware` 构建产物）。`cf-ipcountry` 只用于统计：`app/api/track/pageview/route.ts:39` 取国家码记流量、`app/admin/traffic/page.tsx:286` 展示；`cf-connecting-ip` 只用于限流/IP 封禁（`app/api/admin/translate/route.ts:25`、`app/api/track/click/route.ts:19`、`lib/reviews.ts:159`）。 |
| **受限地区列表 / 配置** | **没有。** `regions_excluded` / `restricted_regions` / `blocked_countries` / `allowed_countries` 在 `app/ lib/ components/ public/locales/ migrations/` 全仓 **0 命中**。地区信息只存在于文案模板里（如 `lib/detail-sections.ts:126` Kraken 的 UK/CA/CH/AR/AU 排除、`:772-780` 赌场通用模板），不是结构化数据、不可后台配置。 |
| **年龄确认 / Age Gate** | **没有。** `age confirm / AgeGate / confirmAge` 等 **0 命中**；无任何拦截式弹窗。 |
| **出站点击前提示** | **没有。** `app/[locale]/platform/[slug]/TrackOutbound.tsx:1-33` 是普通 `<a target="_blank">`，点击仅发 `/api/track/click` 统计（失败不阻塞），**立即跳转，无确认、无中间页**。 |
| **18+ 徽章与合规区（代码有、线上赌场不生效）** | `app/[locale]/apps/PlatformCard.tsx:31,46,210-214`（卡片底部 chip 行）；`app/[locale]/platform/[slug]/page.tsx:190`（详情页顶部徽章）、`:313-348`（合规区）。但开关 `isAdult` 来自 `lib/content.ts:383`：`is_adult === 1 || (is_adult == null && category === "fun-web")`——赌场 `is_adult=0` 故为 false，合规区与徽章只对 fun-web 成人站生效。 |
| **联盟披露页** | **有，但只在法律页，不在卡片旁。** `lib/legal-content.ts:467` 起 `affiliate-disclosure` 九语言正文（en 首句："Some platform links on this site are affiliate links: when you register or trade through such a link, we may receive a commission paid by the partner. You do not pay any extra fee for this."），经 `app/[locale]/legal/[page]/page.tsx` 渲染，`components/Footer.tsx:31` 挂页脚链接。 |
| **出站链接 rel** | `app/[locale]/platform/[slug]/page.tsx:267-288,450-458`：`sponsored` 只在 `hasAffiliate`（有真实 Affiliate 链接）时加；当前无真实 Affiliate 链接，线上全部出站链接均为 `rel="noopener noreferrer"`，**无 `nofollow`**。 |
| **IP 封禁（社区）** | 与本任务无关但避免混淆：社区有用户封禁 + IP 写操作封禁（`lib/content.ts` / `app/[locale]/community/_components/errorText.ts:69` "Posting from this network is restricted."），那是发帖权限，不是地区访问限制。 |

### 3.3 方案 (a)：赌场优惠卡片就近披露文案（九语言，各一行）

**放置位置（建议，不实施）：** 列表页放在 `PlatformCard.tsx` 奖励行（约 `:175-187`）正下方；详情页放在奖励卡 `data-testid="reward-card"` 内、徽章/body 下方或现有 `reward.disclaimer` 行（`page.tsx:466`）处。走词典（`locales/*.json`）而非硬编码；仅赌场卡片显示，交易所卡片用不含博彩句的变体（见末尾注）。

- **en:** 18+ only · For users in compliant regions only · This page may contain affiliate links — we may earn a commission at no extra cost to you · Offers subject to the official site · Gambling involves risk, please play responsibly.
- **zh-CN:** 仅限18+ · 仅限合规地区用户 · 本页可能包含联盟链接，我们可能因此获得佣金，您无需支付额外费用 · 具体优惠以官方网站为准 · 博彩有风险，请理性参与。
- **zh-TW:** 僅限18+ · 僅限合規地區用戶 · 本頁可能包含聯盟連結，我們可能因此獲得佣金，您無需支付額外費用 · 具體優惠以官方網站為準 · 博彩有風險，請理性參與。
- **ko:** 18세 이상만 이용 가능 · 합법 지역 사용자만 해당 · 본 페이지에는 제휴 링크가 포함될 수 있으며, 이를 통해 수수료를 받을 수 있습니다(추가 비용 없음) · 실제 혜택은 공식 사이트 기준 · 도박에는 위험이 따르니 책임감 있게 이용하세요.
- **ja:** 18歳以上限定 · 対象は法令を遵守できる地域のユーザーのみ · 本ページにはアフィリエイトリンクが含まれる場合があり、手数料を受け取ることがあります（追加費用なし） · 特典の詳細は公式サイトに準拠 · ギャンブルにはリスクがあります。責任あるプレイを。
- **ar:** للبالغين (18+) فقط · للمستخدمين في المناطق الملتزمة بالقانون فقط · قد تحتوي هذه الصفحة على روابط تابعة وقد نتلقى عمولة دون أي تكلفة إضافية عليك · العروض الفعلية وفق الموقع الرسمي · المقامرة تنطوي على مخاطر، العب بمسؤولية.
- **th:** เฉพาะผู้ที่มีอายุ 18 ปีขึ้นไป · เฉพาะผู้ใช้ในพื้นที่ที่ถูกกฎหมายเท่านั้น · หน้านี้อาจมีลิงก์ Affiliate ซึ่งเราอาจได้รับค่าคอมมิชชันโดยคุณไม่ต้องจ่ายเพิ่ม · สิทธิประโยชน์จริงยึดตามเว็บไซต์ทางการ · การพนันมีความเสี่ยง โปรดเล่นอย่างมีความรับผิดชอบ
- **es:** Solo mayores de 18 años · Solo para usuarios de regiones donde sea legal · Esta página puede contener enlaces de afiliación: podríamos recibir una comisión sin coste adicional para ti · Las ofertas reales son las del sitio oficial · El juego conlleva riesgo, juega con responsabilidad.
- **fr:** 18 ans et plus uniquement · Réservé aux utilisateurs des régions où c'est légal · Cette page peut contenir des liens d'affiliation : nous pouvons recevoir une commission sans frais supplémentaires pour vous · Les offres réelles sont celles du site officiel · Le jeu comporte des risques, jouez de manière responsable.

**两点配套提醒（不实施，仅供决策）：** (1) 披露中的"联盟链接"句应与 `hasAffiliate` 联动——当前无真实 Affiliate 链接时，照实应显示"无联盟追踪"版或隐藏该分句，否则会与 FAQ 现状一样出现"声称有联盟链接、实际直链官网"的矛盾；FAQ 那句也应同步修正。(2) 交易所卡片建议去掉最后一句博彩风险，改用"交易有风险"分句；文案需经母语者/法务复核，本稿仅为草稿。

### 3.4 方案 (b)：地区限制机制——两种做法对比（供用户选，不擅自决定）

#### 方案一：后台可配的受限地区文案 + 出站点击提示（展示层，不拦截）

- **做法：** D1 新增受限地区数据（全局 + 按平台覆盖，存国家/地区码与官方来源链接）+ 后台 CRUD；前台在赌场奖励卡下方显示"受限地区：美国、英国……"（数据来自官方条款，需逐条核实来源）；点击 Visit/Claim 出站时弹一次确认框（重申 18+、地区合规、联盟属性、风险，点"继续前往"才跳转）。同时把 `rel` 按 `hasAffiliate` 补 `sponsored nofollow`。
- **成本：** 开发量小（约 1–2 天：1 个 migration + 后台 1 个管理页 + `TrackOutbound` 加确认弹窗 + 词典 9 语言）；**零外部依赖**；无新增费用。
- **误伤风险：** 几乎为零（不拦截任何人，只多一次点击确认；可做"今日不再提示"降低打扰）。
- **残留风险：** 无强制力，受限地区用户仍可点进；文案准确性依赖人工维护，平台改条款后需跟进更新，否则会展示过期地区名单。

#### 方案二：真做 geo 拦截（IP 地理定位 + 拦截页）

- **做法：** 利用 Cloudflare Workers 免费提供的 `cf-ipcountry` 请求头（已在 `app/api/track/pageview/route.ts:39` 使用，无需另购服务）+ D1 受限地区表（全局默认 + 按平台覆盖）+ 后台配置；在页面/路由层判断：命中受限地区时，赌场详情页与出站按钮改为拦截页（说明原因、列出依据、不提供跳转），并记录拦截日志（不记个人身份）。
- **成本：** 开发量中（约 3–5 天：数据模型 + 后台配置页 + 拦截逻辑与拦截页 + 9 语言文案 + 绕过/测试用例）；依赖 Cloudflare 的 `cf-ipcountry`（免费、已可用；注意缺失时返回 `XX`，需定好缺省策略：放行还是拦截）；无新增费用，但需持续维护地区表。
- **误伤风险：** **中高**——VPN/代理/企业出口 IP 会导致国家判定错误（人在合规地区被误拦、人在受限地区被放行）；Cloudflare 头缺失或错误分类时需兜底；拦截页体验差可能损失正常流量；不同平台受限名单不同，配错一条即错拦整站。
- **残留风险：** IP 定位不等于法律合规（不能替代平台自身的 geo-block 与 KYC）；需注意与既定规则的边界：**拦截只用于合规地区限制，绝不用于语言判定**（语言仍只按浏览器语言，V3.8 补充确认）。

#### 对比小结

| 维度 | 方案一（文案+点击提示） | 方案二（真 geo 拦截） |
|---|---|---|
| 合规力度 | 弱（提示、无强制） | 强（事前拦截） |
| 开发量 | 1–2 天 | 3–5 天 |
| 外部依赖/费用 | 无 | Cloudflare 免费头（已有） |
| 误伤正常用户 | 几乎无 | 中高（VPN/出口 IP/误判） |
| 维护负担 | 地区文案人工更新 | 地区表 + 误拦申诉处理 |
| 建议顺序 | 可先做，立刻补齐"就近披露"缺口 | 用户确认要强合规后再做；可与方案一叠加 |

**另注（与本轮并行的用户指令有关）：** 2026-11-30 04:34 的 15 项优化第 4 项已提到"首次进赌场/优惠弹年龄确认，按 IP 地区屏蔽受限地区"，方向与方案二一致，但那是另一轮实施排队中的任务；本次只做审计与方案对比，**未做任何实施决定**，请用户在方案一/方案二（或两者叠加）中选定。

**未核实 / 需后续确认**：未做真实浏览器渲染验证（仅 curl HTML + RSC payload）；移动端 H5 上的卡片间距与弹窗表现未测；未核实各平台真实受限地区名单（需逐家查官网条款，Duelbits/Stake 等名单各不相同，不能共用一套）；FAQ 联盟句与实际直链官网的矛盾、Gate.io FAQ 缺联盟句，建议随披露上线一并修正（属内容修复，非本次实施）。

---

## 4. A4 — SEO 管理后台一期实施设计

### 4.1 现状核查摘要

#### 4.1.1 `app/admin/seo/page.tsx` — 确认：只是"语言 SEO"，不是 SEO 后台

- Client Component（`"use client"`，第 1 行），共 3 个 Section，无任何 `seo_*` 写接口。
- 翻译任务：`GET /api/admin/translations`（第 76–82 行，状态/目标语言筛选 + 分页），失败任务重试 `POST /api/admin/translate/{id}/retry`（第 95 行）；术语表：`GET/POST/PATCH/DELETE /api/admin/glossary[/:term]`（第 43–73 行），改动记审计，受保护术语翻译时不得改动。
- 第 153–165 行"九语言与 SEO（hreflang / sitemap）"只是 9 个 `/{locale}` 外链 + `/sitemap.xml`、`/robots.txt` 外链，无管理功能。文案称"元信息（标题/描述）随各语言文案发布同步"——实际无此接线，title/description 由 layout 硬编码（见 §4.1.3）。
- 无子路由：`app/admin/seo/` 下仅 `page.tsx` 一个文件。

#### 4.1.2 `app/sitemap.ts` / `app/robots.ts` / `lib/site-config.ts`

| 文件 | 关键行 | 现状结论 |
|---|---|---|
| `app/sitemap.ts` | 全文件；`dynamic = "force-dynamic"`（第 12 行） | 9 语言 ×（首页 + `/apps` + 4 类目 `cex/dex/casino/fun-web` + `/community` + **仅 1 篇硬编码文章** `top-5-asian-online-casinos-2026` + 全部平台详情），每条带全语言 `alternates`。缺陷：① 文章非全量（`/articles` 索引页及其他 CMS 文章未收录）；② `lastModified` 全是 `now`（第 26 行），无真实 `updated_at`；③ 平台 slug 只取 `getPlatforms("zh-CN")`（第 24 行）；④ 无"可索引"过滤规则（靠硬编码排除，`/explorer`、`/search` 未收录是碰巧正确，无规则保障）。P0 轮正在改此文件。 |
| `app/robots.ts` | 第 5–14 行 | 静态：`allow: /`，`disallow: ["/admin", "/api"]`，sitemap 指向 `${SITE_URL}/sitemap.xml`。不读 D1，无后台可配项；**未禁 `/explorer/result`、`/search`、`/account`、带参 URL**。 |
| `lib/site-config.ts` | 全文件约 700 行 | **无任何 SEO 函数**。可复用的只有模式：`getSetting(db, key)` 读 `system_settings`（第 316 行起）、`siteTextFallbackLocales()` 语言回退链（第 350 行，中文只出现在中文页链里）、`getBrandThemeCached` 等 React `cache()` 去重模式、`parseBrandTheme`/`parseLanguageSettings` 的"逐字段校验清洗、损坏回默认"写法。`SITE_URL` 不在此文件，在 layout 里。 |

#### 4.1.3 `app/[locale]/layout.tsx` 的 `generateMetadata` 与 canonical/hreflang 分布

**全站 `generateMetadata` 只有 3 处**（`grep -rn generateMetadata app/ lib/`）：

| 位置 | 行 | 输出内容 |
|---|---|---|
| `app/layout.tsx:15-20` | 静态 `metadata` | 中文标题"JB8.ai 全球 Web3 综合门户"+中文描述，无 canonical；另 `<html lang="zh-CN">` 硬编码（第 28 行，9 语言页皆然，为已知遗留问题）。 |
| `app/[locale]/layout.tsx:47-96` | 唯一的全站级动态 metadata | `title` = `site_texts home:hero_title` 或词典 `hero.title`；`description` 同理 hero_subtitle；`alternates.canonical = ${SITE_URL}/${locale}`（第 87 行）；`languages` = 9 语言各指 `/${l}`（首页）。**即：除文章页外全站所有页面继承同一份首页 title/description、canonical 指向 `/{locale}` 首页、hreflang 指向各语言首页**——与用户所述"canonical 全指向 /en"一致（在 en 下即指向 `/en`）。`SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://jb8.ai"`（第 44–45 行）；`wrangler.toml:55` 已设为 `https://jb8-ai.tronglanh39.workers.dev`，`.env.example:33` 仍是已死的 `https://jb8.ai`。 |
| `app/[locale]/articles/[slug]/page.tsx:50-138` | 唯一正确自写 meta 的页面 | CMS `seo_title`/`meta_description` + 自引用 canonical + 全语言 hreflang + OpenGraph article；但三处分支（CMS/非生产 mock/未发布）各写一份 `alternates`，重复且易漂移。 |
| `app/[locale]/articles/page.tsx:14-20` | 列表页 | 仅 title + 自引用 canonical，无 description/hreflang 全量。 |

**无 `generateMetadata` 的页面**（全部继承 layout 的首页 meta）：首页、`/apps`、`/apps/[type]`、`/platform/[slug]`（`revalidate = 60`，无 meta）、`/community`、`/explorer`（`force-dynamic`）、`/explorer/result`、`/search`、`/legal/[page]`、`/brand`、`/account`、`/login`。
**全站无一处 `robots: noindex`，无一处 `AggregateRating` JSON-LD**（grep 均为 0 命中）。`explorer/result` 的 noindex + 不进 sitemap 均未实现（目前仅靠 sitemap 未收录）。

**P0 轮正在改的 SEO 相关文件（未提交，只读描述）**：`app/[locale]/layout.tsx`、`app/sitemap.ts`、`app/admin/seo/page.tsx`、`app/[locale]/platform/[slug]/page.tsx`、`app/[locale]/explorer/page.tsx`、`app/[locale]/explorer/result/page.tsx` 等。`layout.tsx` 的 diff 主要是 `revalidate = 60`、并行取数、品牌/语言设置接入，**canonical 行未动**——P0-1 的修复尚未落到这棵树上（或在 P0 轮后续提交中）。Phase B 开工前必须等 P0 合并后 rebase，`generateMetadata` 是直接冲突点。

#### 4.1.4 现有 admin 后台结构

- **路由**（`app/admin/`）：一级页 `page`(总览)、`users`、`platforms`（+ 子页 `rewards/`）、`communities`、`community`、`sites`、`articles`（+ `[id]`、`[id]/review`、`new`、`keywords`、`stats`、`topics`）、`ads`、`traffic`、`affiliate`、`chains`、`seo`（仅 `page.tsx`）、`audit`、`settings`、`content`、`display-overrides`、`leaderboard`、`popup`、`reviews`、`tags`、`notifications`、`login`、`setup`。另 `AdminShell.tsx`、`client.tsx`、`ui.tsx` 共用。
- **菜单**：`lib/admin.ts:20-46` 的 `ADMIN_MENU`（seo 项第 35 行：`{ slug: "seo", label: "语言 SEO", href: "/admin/seo", icon: "语", description: "翻译、标题、描述、hreflang、sitemap" }`）；`app/admin/AdminShell.tsx:24` 拼 `FULL_MENU = ADMIN_MENU + V38_MENU`，`isActive` 用 `pathname.startsWith(href + "/")`（第 112–113 行）——**`/admin/seo/*` 子路由无需改 Shell 即可自动高亮**。客户端凭 `/api/admin/auth/me` 验会话。
- **鉴权**：服务端唯一口径 `lib/auth.ts:94 requireAdmin(permission?)`（D1 + PBKDF2 + `admin_sessions`），角色 5 种（`lib/role-permissions.ts:16-22`）：`super_admin(*)`、`operator`、`ad_operator`、`editor`、`analyst`。**无 `"seo"` 权限键**——现有 `/admin/seo` 靠 `operator`/`editor` 的 `"translations"` 权限覆盖；一期须新增 `"seo"` 键并授权（`operator`+`editor` 写，`analyst` 不应有）。
- **审计**：真实口径 `lib/audit.ts writeAudit()` → `audit_logs` 表（`database/d1-schema.sql:313-326`：`id, actor_id, actor_email, action, entity, entity_id, before_json, after_json, ip, created_at`，索引在 `(entity, created_at)` 与 `(actor_email, created_at)`）。写接口约定见 `app/api/admin/_lib.ts`：统一信封 `{ok,data}`、一律 `requireAdmin + writeAudit`、并有 `revalidateHome()` / `revalidatePlatformDetail(slug)` 主动失效模式（一期照抄）。注意 `lib/admin.ts:78-94` 还有个内存占位 `auditLog()`，**不得使用**。
- **SEO 邻接资产**：`lib/cms-articles.ts:254 validateSeo()`（seo_title 必填 ≤70 字、meta 必填 ≤160 字、h1 必填、keywords 1–10、longtail ≤10、FAQ、图片 alt 必填）——一期复用为模板/覆盖校验；`cms_article_translations` 已有 `seo_title/meta_description/h1` 列；`translation_jobs`、`glossary` 两表支撑现有 `/admin/seo`；`platform_rewards` 已有 `verified/verified_at/source_url`（migration-011，据 2026-11-30 04:34 备忘核对）。

#### 4.1.5 D1 现状

- 迁移编号：`database/migration-002` … `migration-043`，其中 **`migration-028 缺号`**（027 后直接 029），`001` 是 `database/d1-schema.sql`（非 `migration-001`），另有独立命名空间 `database/cms/migration-001-articles.sql`。**下一个可用编号：`migration-044`**（028 空缺原因未查到，不得擅自回填复用，044 最安全）。
- **不存在任何 `seo_*` 表**（全库 grep `seo_` 仅命中 `cms_article_translations.seo_title` / `meta_description` 及相关代码）。
- 现有表（与本设计相关的）：`platforms`、`platform_translations`、`platform_rewards`、`platform_faqs`、`platform_detail_sections`、`platform_tags`、`tags`、`tag_translations`、`cms_articles`、`cms_article_translations`、`community_posts`、`nav_items`、`page_layouts`、`site_texts`、`system_settings`、`translation_jobs`、`glossary`、`admin_users`、`admin_sessions`、`audit_logs`、`traffic_events`、`uploads`。另 `database/schema.sql` 里的 `public.*` 表是旧 Supabase schema 遗留，D1 不用。

#### 4.1.6 其他前置事实

- **无 KV 绑定**：`wrangler.toml` 只有 `[[d1_databases]] binding = "DB"`，无 `kv_namespaces`。任务书所说的"KV/边缘缓存 TTL 60s"是**待新建的前提条件，不是既有设施**（见 §4.3.4）。
- **无重定向落点**：`next.config.ts` 无 `redirects`；`proxy.ts`（中间件）已因 OpenNext cookie 崩溃删除。`seo_redirects` 的执行点须另行设计（见 §4.3.5）。
- **与 2026-11-30 04:34 新增 15 项优化指令的重叠**：第 11 项（每页独立 title/description 120–160 字 + OG/Twitter + hreflang + canonical + JSON-LD + sitemap/robots）与 P0-1 及 SEO 一期**是同一套工作，复用本设计的 `getSeo`，不另起一套**；第 2 项（`verified` 门控）为 M7 禁词规则提供数据源；第 3 项（i18n 全走字典、缺失 key CI 检查）为 M7 语言混杂规则提供上游防线；第 12 项日期格式化、第 13/14 项 Lighthouse/axe 不在一期范围内。

---

### 4.2 一期目标与非目标

- **一期目标**（按用户规格 §5）：M1、M2、M3、M4（robots/sitemap/参数规范化）、M6 + 前台接入。后台可管全局 SEO 设置、页面模板、页面级覆盖、robots/sitemap/参数规范化与重定向，有草稿→发布→预览→60 秒内生效→审计可回滚的闭环，前台全部页面经唯一入口 `getSeo()` 出 meta，页面禁自写 meta。
- **非目标（一期不做）**：M7 体检引擎完整版（只做 5 条规则的只读复现脚本，见 §4.4）、M5 结构化数据可视化编辑（只保留 §4.3.2 的 JSON-LD 组装与 AggregateRating 门控）、M8–M14。
- **保留现有页**：`/admin/seo` 翻译任务 + 术语表原样保留，改为 SEO 总览/入口页；新增子路由，不删现有功能。菜单 label 由"语言 SEO"改为"SEO 管理"，href 不变。

### 4.3 一期实施设计

#### 4.3.1 数据模型

**一期迁移 `database/migration-044-seo-phase1.sql`（唯一一个一期迁移）新建 4 张表**；`seo_audit_runs` / `seo_issues` / `seo_index_log` 字段先定稿、建表留待二期迁移（045）；`seo_audit_trail` 不建物理表，复用 `audit_logs`。

**`seo_settings`（M1 全局设置，单行 `id = 'global'`）**

| 字段 | 类型/约束 | 说明 |
|---|---|---|
| `id` | TEXT PK，固定 `'global'` | 单行 |
| `site_name` | TEXT NOT NULL DEFAULT 'JB8.ai' | 模板变量 `{{siteName}}` 来源 |
| `default_title_template` | TEXT NOT NULL DEFAULT '{{pageTitle}} \| {{siteName}}' | 无模板/覆盖时的兜底标题 |
| `default_description` | TEXT NOT NULL DEFAULT '' | 兜底描述（为空时用页面派生描述） |
| `title_separator` | TEXT NOT NULL DEFAULT '\|' | 模板变量 `{{sep}}` |
| `default_og_image` | TEXT NOT NULL DEFAULT '' | 无页面图时的 OG 图，须为站内路径或 https |
| `robots_txt_extra` | TEXT NOT NULL DEFAULT '' | 追加到 robots.txt 的人工规则（每行一条），经校验后才生效 |
| `sitemap_enabled` | INTEGER NOT NULL DEFAULT 1 | 0 = sitemap 返回空（应急开关） |
| `noindex_paths_json` | TEXT NOT NULL DEFAULT '[]' | 强制 noindex 的路径前缀数组，如 `["/explorer/result", "/search", "/account", "/login"]` |
| `param_canonical_rules_json` | TEXT NOT NULL DEFAULT '[]' | 参数规范化规则：strip 参数名数组，如 `["utm_source","utm_medium","utm_campaign","fbclid","gclid"]`；命中时 canonical 去参 |
| `updated_at` | TEXT NOT NULL DEFAULT (datetime('now')) | |
| `updated_by` | TEXT NOT NULL DEFAULT '' | 管理员 email |

**`seo_templates`（M2 模板：每 `page_type × locale` 一行）**

| 字段 | 类型/约束 | 说明 |
|---|---|---|
| `id` | TEXT PK（`newId('seo_tpl')`） | |
| `page_type` | TEXT NOT NULL（CHECK：`home, apps, apps_category, platform, article, article_list, community, explorer, explorer_result, search, legal, brand`） | 与 `getSeo` 的 `pageType` 同一枚举 |
| `locale` | TEXT NOT NULL（9 语言 CHECK） | |
| `title_template` | TEXT NOT NULL DEFAULT '' | 变量见 §4.3.2；空 = 不用模板，走派生 |
| `description_template` | TEXT NOT NULL DEFAULT '' | 同上 |
| `keywords` | TEXT NOT NULL DEFAULT '' | 逗号分隔，≤10 个 |
| `og_title_template` / `og_description_template` | TEXT NOT NULL DEFAULT '' | 空 = 跟随 title/description |
| `canonical_pattern` | TEXT NOT NULL DEFAULT '' | 空 = 自引用当前路径；仅允许相对路径模板 |
| `robots` | TEXT NOT NULL DEFAULT 'index,follow'（CHECK：`index,follow / noindex,follow / noindex,nofollow`） | 模板级 robots |
| `status` | TEXT NOT NULL DEFAULT 'draft'（CHECK：`draft / published`） | 仅 published 行生效 |
| `updated_at` / `updated_by` | 同上 | |
| UNIQUE | `(page_type, locale, status)` | 同一语言同一类型最多一行草稿 + 一行已发布 |

**`seo_overrides`（M3 页面级覆盖：每 `path` 一行，path 含语言前缀）**

| 字段 | 类型/约束 | 说明 |
|---|---|---|
| `id` | TEXT PK（`newId('seo_ovr')`） | |
| `page_type` | TEXT NOT NULL（同上枚举） | |
| `entity_slug` | TEXT NOT NULL DEFAULT '' | 平台 slug / 文章 slug / 类目等；整类页为空 |
| `locale` | TEXT NOT NULL（9 语言 CHECK） | |
| `path` | TEXT NOT NULL（如 `/en/platform/binance`） | 规范化后存（去尾斜杠、去 strip 参数）；UNIQUE |
| `title` / `description` / `keywords` | TEXT，title ≤70 字、description ≤160 字（复用 `validateSeo` 口径） | 空字段 = 该字段不覆盖、继续向下合并 |
| `canonical_override` | TEXT NOT NULL DEFAULT '' | 空 = 自引用；非空须为本站同路径或空（跨站 canonical 一律拒绝） |
| `og_image` | TEXT NOT NULL DEFAULT '' | 站内路径或 https |
| `noindex` | INTEGER NOT NULL DEFAULT 0 | 1 = 该页 noindex 且不进 sitemap |
| `status` / `reason` | `draft/published`；`reason` TEXT（必填，审计用） | 发布须填 reason |
| `updated_at` / `updated_by` | 同上 | |
| `deleted_at` | TEXT NULL | 软删标记（见 §4.3.3 M3 行） |

与现有表关系：`entity_slug` 为逻辑外键（不设 FK 约束，平台/文章删改不级联——SEO 覆盖行随 `path` 失效由 M7 规则"覆盖指向 404"在二期检出；一期删除平台/文章时不自动清覆盖行，sitemap 过滤时以 `platforms.active=1 AND deleted_at IS NULL` / `cms_articles.status='published'` 为准）。

**`seo_redirects`（M6 重定向）**

| 字段 | 类型/约束 | 说明 |
|---|---|---|
| `id` | TEXT PK（`newId('seo_red')`） | |
| `source_path` | TEXT NOT NULL，UNIQUE | 规范化后存（去尾斜杠、去参、必须以 `/` 开头、必须含语言前缀或为 `all` 语言通配——二选一，写时校验） |
| `target_path` | TEXT NOT NULL | 本站相对路径或 https 外链；本站路径须存在（写时做存在性提示，不硬拦） |
| `status_code` | INTEGER NOT NULL DEFAULT 301（CHECK：`301 / 302`） | |
| `locale_scope` | TEXT NOT NULL DEFAULT 'all' | `all` 或某一 locale |
| `active` | INTEGER NOT NULL DEFAULT 1 | 0 = 停用（保留记录） |
| `reason` / `created_by` / `created_at` / `updated_at` | TEXT | reason 必填 |

防环校验（写时）：target 不得等于 source、不得指向另一条 redirect 的 source 形成链（超过 1 跳即警告，超过 2 跳拒绝）。

**`seo_audit_runs` / `seo_issues` / `seo_index_log`（二期建表，字段先定稿）**

- `seo_audit_runs`：`id` PK，`trigger`（`manual / scheduled / publish`），`scope_json`（本次覆盖的 page_type/path 列表），`started_at`，`finished_at`，`status`（`running / done / failed`），`summary_json`（按严重度计数 + 规则计数），`created_by`。
- `seo_issues`：`id` PK，`run_id`（逻辑 FK → `seo_audit_runs.id`），`rule_id`（如 `R1-internal-note`），`severity`（`error / warning / info`），`page_type`，`path`，`locale`，`message`，`evidence_json`（命中片段 + 截图/HTML 摘录上限 2KB），`suggestion`，`status`（`open / fixed / ignored`），`detected_at`，`resolved_at`。
- `seo_index_log`（M5/M10）：`id` PK，`path`，`locale`，`action`（`submitted / indexed / excluded / error`），`source`（`sitemap / manual / search_console`），`detail_json`，`created_at`。

**`seo_audit_trail`——复用现有 `audit_logs`，不建表**

- 写路径一律走 `lib/audit.ts writeAudit()`，`entity` 取值：`seo_settings` / `seo_templates` / `seo_overrides` / `seo_redirects`，`action` 取值：`seo.create / seo.update / seo.publish / seo.unpublish / seo.delete / seo.rollback`，`before_json` / `after_json` 存完整行 JSON（回滚即读 `before_json` 写回）。
- 读路径：`/admin/audit` 现有列表按 `entity LIKE 'seo_%'` 筛选即可；SEO 页内嵌"最近改动"用同一查询（`WHERE entity LIKE 'seo_%' ORDER BY created_at DESC LIMIT 20`）。
- 若二期审计量证明 `audit_logs` 成为热点，再拆独立表，字段与 `audit_logs` 同构 + `seo_entity_id`、`diff_json` 两列——一期不做。

#### 4.3.2 M1/M2/M3/M4/M6 后台路由与 API 设计

菜单：`/admin/seo` 改为总览页（保留翻译任务 + 术语表两个 Section 不动，下方新增 M1–M6 入口卡片 + 最近 SEO 审计 20 条）；`lib/admin.ts:35` seo 项 label 改为"SEO 管理"。

| 模块 | 后台路由（新增，不删现有页） | API（`app/api/admin/seo/*`，一律 `requireAdmin("seo") + writeAudit`，信封 `{ok,data}`） |
|---|---|---|
| M1 全局设置 | `/admin/seo/settings` | `GET /api/admin/seo/settings`；`PUT /api/admin/seo/settings`（全字段校验：模板须含 `{{siteName}}` 或显式确认；`noindex_paths_json` / `param_canonical_rules_json` 须为合法 JSON 数组；非法值 400 + 字段级错误） |
| M2 模板 | `/admin/seo/templates`（按 page_type × locale 表格 + 行内编辑） | `GET /api/admin/seo/templates?page_type&locale&status`；`POST /api/admin/seo/templates`；`PUT /api/admin/seo/templates/:id`；`POST /api/admin/seo/templates/:id/publish` 与 `/unpublish`（发布时校验变量齐全，缺失变量拒绝发布并列出缺失项） |
| M3 页面覆盖 | `/admin/seo/pages`（按 page_type/locale/path 搜索，筛选 noindex/draft，显示生效来源：覆盖/模板/派生） | `GET /api/admin/seo/overrides?path&page_type&locale&status`；`POST /api/admin/seo/overrides`；`PUT /api/admin/seo/overrides/:id`；`DELETE /api/admin/seo/overrides/:id`（软删：`status='deleted'` + `deleted_at`）；`POST /api/admin/seo/overrides/:id/publish\|unpublish` |
| M4 robots/sitemap/参数/重定向 | `/admin/seo/robots`（robots.txt 实时预览 + `robots_txt_extra` 编辑 + sitemap 条目数/最近更新 + 参数规则编辑）；`/admin/seo/redirects` | `GET /api/admin/seo/robots-preview`（返回渲染后的 robots.txt 文本）；`GET /api/admin/seo/sitemap-preview?locale`（返回条目清单 + 排除原因）；`GET/POST/PUT/DELETE /api/admin/seo/redirects[/:id]`（写时做 §4.3.1 防环校验）；参数规则随 M1 的 settings 接口保存 |
| M6 发布与预览 | 各模块页内"发布/预览"按钮 + `/admin/seo/preview`（调试页） | `POST /api/seo/preview`（**须 `requireAdmin("seo")`**，公开预览会泄漏草稿；入参 `{pageType, slug?, locale, draft?: {title, description, ...}}`，返回 `getSeo` 完整结果 + `warnings[]`（变量缺失/长度超限/未翻译回退）；不写库）；`POST /api/admin/seo/publish`（通用发布确认口：入参 `{entity, id}`，翻 `status` + 写审计 + 调 `revalidateSeo()`）；`POST /api/admin/seo/rollback/:auditId`（读 `audit_logs.before_json` 写回 + 写一条 `seo.rollback` 审计） |

共用：`app/api/admin/_lib.ts` 新增 `revalidateSeo(paths: string[])`——对每个受影响的 `/{locale}{path}` 调 `revalidatePath(path, "page")` 与 `revalidatePath(path, "layout")`（照抄现有 `revalidateHome` / `revalidatePlatformDetail` 模式，失败不抛错）；发布接口成功后必调。

权限：`lib/role-permissions.ts` 新增 `"seo"` 键 + `PERMISSION_LABELS["seo"] = "SEO 管理"`；`operator` 与 `editor` 得 `"seo"`，`ad_operator` / `analyst` 不得（analyst 只读看总览页的翻译区现状不变）。

#### 4.3.3 前台 `getSeo()` 接入

**唯一入口（新文件 `lib/seo.ts`，页面禁自写 meta）**

```ts
// lib/seo.ts（新建）
export type SeoPageType = "home" | "apps" | "apps_category" | "platform" | "article" | "article_list" | "community" | "explorer" | "explorer_result" | "search" | "legal" | "brand";
export interface SeoInput { pageType: SeoPageType; slug?: string; locale: Locale; path: string; }
export interface SeoResult { title: string; description: string; keywords?: string; canonical: string; hreflang: Record<Locale, string>; robots: string; og: { title: string; description: string; image: string; type: "website" | "article"; url: string }; twitter: { card: "summary_large_image"; title: string; description: string; image: string }; jsonLd?: Record<string, unknown>[]; }
export async function getSeo(db: D1Like | null, input: SeoInput): Promise<SeoResult>
```

- **合并优先级（高→低）**：① `seo_overrides` 已发布行（exact `path` + locale，字段级合并：空字段继续向下）；② `seo_templates` 已发布行（`pageType × locale`，变量填充）；③ 实体派生（平台：`platform_translations` 的 name/tagline；文章：`cms_article_translations.seo_title/meta_description`；类目：类目名 + 站名）；④ `seo_settings` 全局默认模板；⑤ 硬编码兜底（`"JB8.ai"` + 英文描述，永不为空、永不输出 `{{var}}` 原文）。
- **语言回退**：复用 `lib/site-config.ts siteTextFallbackLocales()`（目标语言 → en；zh-TW → zh-CN → en；中文只在中文页链里）。模板/覆盖缺失目标语言行时按链回退，并在结果 `warnings` 里标记（供 M7 R5 检出）。
- **变量注册表**（`lib/seo.ts` 内 `SEO_VARIABLES: Record<SeoPageType, string[]>`）：`home: {{siteName}}`；`platform: {{platformName}} {{category}} {{siteName}}`；`article: {{articleTitle}} {{siteName}}`；`apps_category: {{categoryName}} {{siteName}}`；其余 `{{siteName}}`。**变量缺失处理**：填充值为空时该变量连同相邻分隔符一并去掉（如 `"Binance | JB8.ai"` 缺 category 时不得留下 `" | JB8.ai"` 残段）；模板引用未注册变量时发布拒绝、预览警告；渲染后仍含 `{{` 的一律视为 bug，`getSeo` 抛错前回退到全局默认并记 `seo_issues`（二期）/ 当前记 `console.error`（一期）。
- **长度**：title 目标 ≤60 字、description 120–160 字（04:34 第 11 项口径）；超限不截断、不拒绝发布，只在预览与 M7 里警告——但沿用 `validateSeo` 的硬上限（title ≤70、description ≤160）做写时校验。

**接入点（generateMetadata + 根 layout）**

- `app/[locale]/layout.tsx generateMetadata` 改为：只输出**首页**的 `getSeo({pageType:"home"})`，不再作为全站默认；其余页面各自 `generateMetadata` 调 `getSeo`。`alternates.canonical` 与 `languages` 一律取 `getSeo` 返回值，layout 不再手写 `languages` 映射。
- 逐页接入清单：`app/[locale]/(home)/page.tsx`（home）、`app/[locale]/apps/page.tsx`（apps）、`app/[locale]/apps/[type]/page.tsx`（apps_category）、`app/[locale]/platform/[slug]/page.tsx`（platform，新增 `generateMetadata`）、`app/[locale]/articles/[slug]/page.tsx`（article，删三处手写 `alternates`，CMS `seo_title` 改为 `getSeo` 的派生输入）、`app/[locale]/articles/page.tsx`（article_list）、`app/[locale]/community/page.tsx`（community）、`app/[locale]/explorer/page.tsx`（explorer）、`app/[locale]/explorer/result/page.tsx`（explorer_result：`robots: "noindex, nofollow"`，不进 sitemap）、`app/[locale]/search/page.tsx`（search：noindex）、`app/[locale]/legal/[page]/page.tsx`（legal）、`app/[locale]/brand/page.tsx`（brand）、`/account`、`/login`（noindex，不进 sitemap）。
- **JSON-LD**：由 `getSeo` 统一组装，页面只负责渲染 `<script type="application/ld+json">`：`Organization`（首页）+ `BreadcrumbList`（详情/列表页）+ `Article`（文章页，用 CMS `publish_at/updated_at/author`）+ `FAQPage`（有 FAQ 的平台/文章页）。**`AggregateRating` 门控**：评论数 <5 的平台不输出 `AggregateRating`——此为 P0-2 的既定规则，`getSeo` 只消费评论聚合结果（`platform_reviews` 聚合），不重复实现计数逻辑；P0-2 未落地前，`getSeo` 对所有平台暂不输出 `AggregateRating`（宁缺勿假）。
- **禁令**：一期之后页面禁止自写 `title`/`description`/`alternates`/`openGraph` 对象；`app/layout.tsx:15` 的静态中文 metadata 改为仅保留 `metadataBase`（待实施时确认 Next.js 要求），title/description 收归 `getSeo`。

**robots / sitemap 前台化（M4）**

- `app/robots.ts` 改为读 `seo_settings`：基础规则 `allow: /` + `disallow: ["/admin", "/api", ...noindex_paths_json]` + `robots_txt_extra` 逐行校验（只允许 `Allow/Disallow/User-agent` 开头的行，其余丢弃并记警告）+ `sitemap`。`sitemap_enabled=0` 时 robots 仍输出但去掉 sitemap 行。
- `app/sitemap.ts` 改为：① 文章全量（`cms_articles` 已发布 × 9 语言，替代硬编码单篇）；② 平台只含 `active=1 AND deleted_at IS NULL`；③ 过滤 `seo_overrides.noindex=1` 的 path 与 `noindex_paths_json` 前缀；④ `lastModified` 取实体 `updated_at`（平台/文章表均有 `updated_at`；首页/列表页取对应内容最新 `updated_at`，无则 `now`）；⑤ `/explorer/result`、`/search`、`/account`、`/login` 永不收录。`alternatesFor` 保留。

**缓存与 60 秒生效**

- 主路径（无 KV 也能工作）：`getSeo` 用 React `cache()` 按请求去重（与 `getSiteTexts` 同模式）+ 各页现有 `revalidate = 60` + 发布时 `revalidateSeo()` 主动 `revalidatePath`。此路径 60 秒 SLA 已有现成先例（`app/api/admin/_lib.ts` 的 `revalidateHome` 注释）。
- KV（可选增强，须用户决策）：新增 `wrangler.toml` 的 `[[kv_namespaces]] binding = "SEO_CACHE"`（免费层），键 `seo:{locale}:{path}`，TTL 60 秒；发布时删对应键；`getSeo` 先读 KV、未命中读 D1 并回填。**前置条件**：KV 绑定须部署验证，且须确认 OpenNext 在 Workers 下对 KV 绑定的读取方式；未验证前不得把 KV 写进关键路径。**一期默认交付无 KV 的主路径**，KV 作为验收通过后的可选追加项。

**重定向执行点（M6）**

- 因 `proxy.ts` 已删除且 `next.config.ts` 无 redirects、静态 redirects 需重新部署且与 D1 双源，**一期执行点定为 `app/[locale]/layout.tsx` 顶部**：渲染前按规范化路径查 `seo_redirects`（`active=1`，`locale_scope` 匹配），命中即 `redirect(target, statusCode)`（Next.js `redirect()` 发 307/308——须核实：若 `redirect()` 不能发 301，改用 `app/[locale]/layout.tsx` 内 `permanentRedirect()`；实施时以 Next 16 文档为准）。查询走 React `cache()` + 60 秒段缓存，未命中结果同样缓存（避免每请求一查）；仅当 `source_path` 前缀匹配时才查表（先用内存中的前缀集合过滤——前缀集合由 `seo_redirects` 的 `source_path` 首段构成，随 `revalidateSeo` 失效）。

#### 4.3.4 M7 体检规则（先行定义，须能复现本次三处 bug）

> 完整 M7 引擎（`lib/seo-audit.ts`、定时跑批、`seo_audit_runs/issues` 表、后台体检页）是**二期**。一期交付一条只读复现脚本 `tests/seo-audit-rules.test.ts`（跑 9 语言关键页的实时渲染 HTML，不写库、不发请求到生产），使以下 5 条规则在二期引擎里原样复用。

| 规则 | 严重度 | 检测方法 | 修复建议 | 复现对象 |
|---|---|---|---|---|
| R1 `internal-note-leak` 内部备注禁词 | error | 对 9 语言渲染后的 title / description / 奖励 body / badge / FAQ 做禁词表正则扫描。禁词表（可后台增补，存 `seo_settings` 扩展键或 M7 规则表）：`Sources differ`、`unverified`、`some sources say`、`待核实`、`未核实`、`内部备注`、`TODO`、`placeholder`、`TBD`。大小写不敏感，命中即记 `evidence`（前后 40 字）。 | 删除备注句，改为已核实文案；或将该字段下线；联动 04:34 第 2 项：`platform_rewards.verified=0` 的奖励不上首页、不进奖励精选 | Duelbits 九语言 body 尾句 `Sources differ…$50/$250/$500 version`；Rollbit `(some sources say 10% Rakeboost — unverified)` 等价词 |
| R2 `mixed-language` 语言混杂 | error | 按 locale 的期望文字系检测：非 CJK 语言页（en/es/fr/th/ar）出现 `\p{Script=Han}` 即命中；ko/ja 页出现 Han 字符时须在白名单内（品牌名、术语表受保护词）；ar 页出现 Han/Cyrillic 即命中。白名单 = `glossary` 受保护术语 + 平台 `brand_name` 原文。逐字段检测（badge/按钮/标题/描述分开记）。 | 缺失翻译的字段走翻译任务补齐，未补齐前回退 en 并标 warning，**不得直接露中文**；联动 04:34 第 3 项（i18n 全走字典、缺失 key CI 检查） | Gate.io 九语言 badge 全是中文"最高 10,000+ USDT"；91 行中文 badge；150 行英文 tagline |
| R3 `canonical-not-self` canonical 非自引用 | error | 爬取可索引 URL 全集，解析 `<link rel="canonical">`，规范化后（去尾斜杠、去 strip 参数）必须等于自身 URL；不等即命中，`evidence` 为实际 canonical 值。 | `getSeo` 生成自引用 canonical；跨语言 canonical 只能指向同页其他语言版（即 hreflang），不得指向首页 | 全站 canonical 指向 `/{locale}` 首页（P0-1 现象） |
| R4 `duplicate-title-description` 重复 title/description | error | 同一爬取集内，对规范化后的 title / description 分别做精确去重（去首尾空格、折叠空白后哈希），出现 ≥2 个 URL 共享同一 title 或同一 description 即成组命中。 | 每页经 `getSeo` 独立 title/description；模板变量须含页面区分字段（平台名/slug、文章 slug） | 全站继承 layout 同一首页 title/description |
| R5 `untranslated-badge-alt` badge/alt 未翻译 | warning | ① 图片 `alt` 含兜底模板 `"brand logo"`（正则 `(?i)brand logo`）或与 `alt === platform name` 不符；② badge 文本与当前 locale 字典/翻译行比对：badge 文本 == 源语言（zh-CN）文本且 locale ≠ zh 即命中；③ badge 文本命中 R1 禁词表时升级为 error。 | alt 只写品牌名（联动 04:34 第 3 项）；badge 缺失翻译时回退 en + 标 warning，不露中文 | `PlatformCard.tsx:43`、`lib/apps-strings.ts:96` 的 `"{name} brand logo"` 兜底 |

### 4.4 二期 / 三期范围与依赖（只列范围，不展开）

- **二期 — M5 结构化数据**：`seo_audit_runs` / `seo_issues` / `seo_index_log` 建表（迁移 045）、JSON-LD 可视化编辑 + 校验、AggregateRating 门控后台开关；依赖 M1–M4 + `getSeo`。
- **二期 — M7 体检**：`seo_audit_runs` / `seo_issues` 建表、规则引擎 `lib/seo-audit.ts`（R1–R5 + 扩展规则）、后台体检页 `/admin/seo/audit`（跑批触发、问题列表、忽略/修复流转）、定时 cron（频率二期定）；依赖 M1–M4 + M6（须有真实线上 meta 可审计）。
- **二期 — M11 UGC 与社区 SEO**：帖子 slug 规则、中文标签 URL 改 slug、帖子收录策略、低质量帖自动 noindex、用户外链 `rel="ugc nofollow"`；依赖 M2/M3（模板与覆盖先行）。
- **二期 — M12 区块浏览器 SEO**：`/explorer/result` 默认 noindex（已在一期落地）、热门地址/交易/币种白名单页面、热门币种/链聚合落地页；依赖 M4。
- **二期 — M14 权限、审计与发布**：角色 Admin/Editor/Viewer 细化、草稿/发布两态 + diff 预览、发布后清 CDN 缓存（Cloudflare Cache Purge 按 URL/Tag）、预发布环境默认 noindex + 环境标识；依赖 M1–M4 + `audit_logs` 复用。
- **三期 — M8 内容与内链助手 / M9 Core Web Vitals / M10 搜索引擎数据与收录 / M13 仪表盘与告警**：内容以用户规格原文为准；依赖一期 + 二期全部模块（M1–M7）先行落地。

### 4.5 一期验收标准（按用户 §6）

1. canonical 自引用：可索引页逐页核查，`canonical == 自身 URL`（去参/去尾斜杠后），0 例外。
2. hreflang 互指：任一语言页的 9 条 hreflang 均指向同页其他语言版，且反向互指成立（抽查 + 全量脚本）。
3. 0 重复 title/description：全量可索引 URL 的 title、description 各自去重后无重复组（R4 脚本 0 命中）。
4. sitemap 只含可索引 200 页：逐条请求 sitemap 全部 URL，状态 200 且 `robots` 非 noindex；`/explorer/result`、`/search`、`/account`、`/login` 不在 sitemap 内。
5. `explorer/result` noindex 且不在 sitemap：响应头/meta 含 `noindex`，sitemap 无此路径。
6. 评论不足无 `AggregateRating`：评论 <5 的平台页 JSON-LD 无 `AggregateRating` 字段；≥5 的有且 `reviewCount` 与聚合一致（依赖 P0-2 的聚合口径）。
7. 后台改 title 60 秒内生效且审计可回滚：后台改任意已发布覆盖的 title，前台 ≤60 秒可见新值；`audit_logs` 有 `seo.update/publish` 记录且 `before_json` 可一键回滚。
8. 体检复现三处 bug：§4.3.4 的 R1/R2/R5 脚本在修复前对 Duelbits/Rollbit 文案、Gate.io badge、`brand logo` alt 各至少 1 条命中，修复后 0 命中；R3/R4 在 P0-1 修复前命中、修复后 0 命中。
9. 单元测试：`getSeo` 合并优先级（覆盖 > 模板 > 派生 > 全局 > 兜底）5 层各有断言；变量缺失回退（缺值去分隔符、不留 `{{var}}`）；`validateSeo` 复用（title ≤70、description ≤160）。
10. E2E：发布 → 前台生效全流程（改模板/覆盖 → 发布 → 前台 meta 变化 ≤60 秒），覆盖 9 语言抽查 + ar RTL 页 meta 正常。

**本轮三处内容修复的验收（附加）：**
- A1：线上九语言复查 0 命中内部备注（R1 脚本 0 命中，54 条全清；含 Cloudbet/KuCoin/TokenPocket/Roobet 36 条）。
- A2：Gate.io badge 九语言正确（13 平台 × 9 语言 badge 全翻，91 行全清；zh-TW 7 句简体字转繁体）；brandAlt 九语言正确（四处渲染点 alt 均为品牌名，无 "brand logo" 兜底残留）；tagline 150 行 + zh-TW 缺行 31 平台另行排期（见 §5）。
- A3：每张赌场优惠卡片旁有就近披露（列表页 + 详情页，九语言，见 §3.3 文案）；FAQ 联盟句与实际链接状态一致（修正或联动 `hasAffiliate`）。

### 4.6 一期实施估计

- **新建文件（15）**：`database/migration-044-seo-phase1.sql`；`lib/seo.ts`；后台页 5 个：`app/admin/seo/settings/page.tsx`、`templates/page.tsx`、`pages/page.tsx`、`robots/page.tsx`、`redirects/page.tsx`（+ 共用 `SeoForm` 组件 1 个，计入页内或 `app/admin/seo/ui.tsx`）；API 约 10 个 route 文件：`app/api/admin/seo/settings/route.ts`、`templates/route.ts`、`templates/[id]/route.ts`、`overrides/route.ts`、`overrides/[id]/route.ts`、`redirects/route.ts`、`redirects/[id]/route.ts`、`robots-preview/route.ts`、`sitemap-preview/route.ts`、`publish/route.ts`、`rollback/[auditId]/route.ts`、`app/api/seo/preview/route.ts`；测试 2 个：`tests/seo-phase1.test.ts`、`tests/seo-audit-rules.test.ts`；设计文档 `docs/drafts/seo-admin-phase1-design.md`（本文）。
- **修改文件（12）**：`app/admin/seo/page.tsx`（改总览 + 保留翻译/术语区）；`lib/admin.ts`（菜单 label）；`lib/role-permissions.ts`（新增 `"seo"` 键）；`app/api/admin/_lib.ts`（+ `revalidateSeo()`）；`app/[locale]/layout.tsx`（`generateMetadata` 改调 `getSeo` home + 重定向执行点）；`app/[locale]/articles/[slug]/page.tsx`、`app/[locale]/articles/page.tsx`（改调 `getSeo`，删手写 alternates）；`app/sitemap.ts`、`app/robots.ts`（读 D1）；`app/[locale]/platform/[slug]/page.tsx`（新增 `generateMetadata` + JSON-LD 渲染）；其余 9 个页面的 `generateMetadata` 接入（apps、apps/[type]、community、explorer、explorer/result、search、legal、brand、account/login——按页计 9 处小改）；`lib/cms-articles.ts`（`validateSeo` 扩展变量占位符校验，可选）。
- **迁移**：1 个（044，新建 4 表 + 种子行：`seo_settings` 单行默认值 + 9 语言 × 12 page_type 的空模板行（draft）+ `noindex_paths_json` 默认值）。
- **测试清单**：单元（`getSeo` 5 层合并、变量缺失回退、canonical 规范化、参数 strip、重定向防环校验、`validateSeo` 复用）；API（各 CRUD + 权限拒绝 + 审计写入 + 回滚 + 预览须登录）；E2E（发布→前台 ≤60 秒、robots/sitemap 快照、noindex 抽查、9 语言抽查）；回归（现有翻译/术语页不动、`tsc`、`eslint`、生产构建、`tests/` 全量）。

### 4.7 风险与待确认（Phase B 开工前）

1. **P0 轮冲突**：`app/[locale]/layout.tsx` 的 `generateMetadata` 与 `app/sitemap.ts` 正在 P0 轮手里，Phase B 须等 P0 合并后 rebase，不得并行改同一函数。
2. **M1–M6 映射**：本设计按用户规格原文 §1–§6 对齐；若 Phase B 发现原文定义与本映射冲突，以原文为准。
3. **KV 决策**：一期默认无 KV 主路径（§4.3.3）；如用户坚持 KV，需新增 `kv_namespaces` 绑定并部署验证。
4. **`redirect()` 的 301 语义**：Next 16 的 `redirect()` / `permanentRedirect()` 在 OpenNext Workers 下的实际状态码须实施时以文档 + 实测为准。
5. **028 空缺**：迁移号跳号原因未查到，一期用 044，不回填 028。
6. **`app/layout.tsx` 的 `<html lang="zh-CN">` 硬编码与静态中文 metadata**：一期只收 title/description 进 `getSeo`；`lang` 属性修复属布局级改动，列为一期外观察项（P0 或后续轮处理）。

---

## 5. 一期实施计划（文件清单、迁移、API、测试、验收）

### 5.1 内容修复先行清单（Phase B 第一批，数据修复，不依赖 SEO 后台 UI）

| 批次 | 内容 | 规模 | 依据 |
|---|---|---|---|
| C1 | Duelbits / Rollbit body 干净文案落库（九语言） | 18 行 | §1.5 对照表 |
| C2 | Cloudbet / Roobet terms 末句删除（九语言） | 18 行 | §1.6 删除方向（完整九语言干净稿 Phase B 补） |
| C3 | KuCoin / TokenPocket body 重写（九语言，官方定稿后） | 18 行 | §1.6（需官方先定稿上限/活动） |
| C4 | 13 平台 badge 九语言翻译落库 + zh-TW 7 句转繁体 | 91 + 7 行 | §2.3 译文表（落库前再核对各平台最新官方口径） |
| C5 | brandAlt 改为仅品牌名（四处渲染点 + 废弃 key） | 4 处代码 | §2.4 |
| C6 | 赌场卡片就近披露行（列表页 + 详情页，九语言词典） | 2 处代码 + 9 语言词典 | §3.3 文案 |
| C7 | FAQ 联盟句修正（4 家赌场）+ Gate.io FAQ 一致性 | 5 平台 × 9 语言 | §3.1.2 矛盾点；与 `hasAffiliate` 联动 |
| C8 | 乱码修复：Rollbit ja body、OKX ja terms | 2 行 | §1.8 |
| C9（另行排期） | tagline 150 行翻译 + zh-TW 缺行 31 平台补齐 + 字典英文残留约 98 处甄别翻译 | 150 行 + 31 平台 + 约 98 处 | §2.5-B/C/E；工作量大，建议单独一轮，不阻塞 C1–C8 |

### 5.2 SEO 后台一期实施顺序

1. 迁移 044（4 表 + 种子行）→ 线上 D1 应用 + `npm run db:check-migrations` 自检。
2. `lib/seo.ts`（`getSeo` + 变量注册表 + 合并优先级）+ 单元测试 `tests/seo-phase1.test.ts`。
3. 后台 API（settings/templates/overrides/redirects/preview/publish/rollback）+ 权限 `"seo"` 键。
4. 后台页面（settings/templates/pages/robots/redirects + 总览页改版，保留翻译/术语区）。
5. 前台接入：`generateMetadata` 逐页改调 `getSeo`；`robots.ts` / `sitemap.ts` 读 D1；重定向执行点（layout 顶部）。
6. 体检复现脚本 `tests/seo-audit-rules.test.ts`（R1–R5），修复前命中、修复后 0 命中。
7. 本地验证（`tsc`、`eslint`、生产构建、`tests/` 全量）→ 部署 → 线上验证（§4.5 十条 + §4.5 附加三条）。

### 5.3 Phase B 可以立即开工的前提条件

1. **P0 轮已验收合并**：`app/[locale]/layout.tsx` 的 `generateMetadata`、`app/sitemap.ts`、`app/[locale]/platform/[slug]/page.tsx` 等冲突文件已定稿；Phase B 开工前 rebase 到 P0 后的 HEAD，确认 `canonical` 行的最终状态。
2. **用户确认三项决策**：(a) 地区限制做方案一、方案二还是两者叠加（§3.4）；(b) KV 缓存做还是不做（§4.3.3，默认不做）；(c) tagline 150 行 + zh-TW 缺行 31 平台是否进本轮（建议另行排期，见 §5.1 C9）。
3. **官方复核完成**：Duelbits 分阶段门槛、Rollbit 15%/5%、KuCoin 上限、Cloudbet 150 免费旋转等数字（§1.7），否则 C1–C3 只能按"删除备注、保留无争议核心"落库，不得写回任何争议数字。
4. **迁移号确认**：044 可用（028 空缺不回填）；部署流程按 `docs/DEPLOY_CLOUDFLARE.md` §10.2（先应用迁移再部署 + 自检）。

### 5.4 未核实项（诚实记录）

- 未做真实浏览器渲染验证（A3 仅 curl HTML + RSC payload；A1/A2 仅 D1 + 代码）；移动端 H5 卡片间距与弹窗表现未测。
- 未核实各平台真实受限地区名单（需逐家查官网条款，不能共用一套）。
- 未用浏览器与 Duelbits/Rollbit 等官网逐项核对奖励数字（§1.7）。
- `redirect()` / `permanentRedirect()` 在 Next 16 + OpenNext 下的实际状态码、KV 绑定在 Workers 下的读取方式，均未实测。
- M1–M14 规格原文以用户任务书为准；A4 子代理未见原文时做的映射推断已在本稿中按原文重新对齐。
