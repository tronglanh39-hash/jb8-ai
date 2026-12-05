/**
 * JB8.ai — 平台详情页三区内容（D 组，2026-11-27，migration-012）。
 *
 * 补盘点 docs/INVENTORY_GAP_31PLATFORMS.md §4.2 缺失的三个区：
 * 参与条件（eligibility）、操作指引（guide）、风险披露（risk）。
 * 新需求文档 §3.3 七区模板中，条款说明（区 4）保留在
 * platform_rewards.terms（奖励卡条款），不在此表另建区，见详情页注释。
 *
 * 内容分三层，优先级 DB 行 > 平台覆盖 > 类别共享模板：
 * 1. DB 行：platform_detail_sections（后台可编辑，F 组接线），已发布行优先；
 * 2. 平台覆盖：PLATFORM_DETAIL_OVERRIDES（个别平台的已核实事实，
 *   目前只写 zh-CN + en，其余七语言译文在 docs/i18n-patch-d.json，
 *   待总协调人合并；覆盖只改 body，标题沿用类别模板标题）；
 * 3. 类别共享模板：DETAIL_SECTION_TEMPLATES（CEX / Chain DEX /
 *   Crypto Casino 各一套三区文本，全九语言；按平台类别配置，
 *   不把交易所奖励字段机械套到 DEX / Casino）。
 *
 * 模板不逐平台逐语言种 DB 行（30 家 × 9 语言 × 3 区 = 810 行），
 * 而是代码层兜底（与 lib/rewards.ts DEFAULT_DISCLAIMERS、
 * lib/platform-i18n.ts 代码翻译表同一做法）；后台一旦写入某平台
 * 某语言某区的行，该行即覆盖模板，前台立即生效。
 *
 * 回退规则（沿用 lib/rewards.ts 的公开读取规则）：请求语言无已发布行 →
 * 只回退英文，并标注 translation_status='fallback_en' /
 * fallback_locale='en' / machine_translated=true；英文也没有 →
 * 该区不渲染（不编造、不回退中文）。三区按区独立回退，不整组回退。
 *
 * GMGN 已取消（用户 2026-11-27 大扩容指令）：不给它写任何内容，
 * 类别模板与平台覆盖均不对 gmgn 生效（TEMPLATE_EXCLUDED_SLUGS），
 * 即使它仍在 platforms 表中，前台也不渲染三区。
 *
 * 未知信息写“待核实”：模板中凡涉及须以官方为准、本站未核实的
 * 具体事实（地区限制、具体限额等），均写明以官方页面为准 /
 * 标注为待核实，不编造数字。
 *
 * J 组 2026-11-27（migration-022）：Fun Web 之前无任何模板（category 只有
 * 'fun-web'），详情页三区为空；新增 adult-video / sports-live / vpn 三类模板
 * （各九语言）与 FUN_WEB_TEMPLATE_CATEGORY 映射，ESLive 试用条件另有 DB 行
 * （database/migration-022-content-enrichment.sql §3）；新 14 家逐家覆盖 6 家
 * （dydx / jupiter / lighter / paradex / rollbit / phemex，各一区九语言），
 * 其余区继续走 CEX / DEX / Casino 类别模板。
 */
import { LOCALES, type Locale } from "./i18n";
import type { D1Like } from "./d1";
import { isMissingColumnError } from "./d1";

export const DETAIL_SECTIONS = ["eligibility", "guide", "risk"] as const;

/** 2026-12-01：操作指引（guide）与风险披露（risk）两区删除，不在详情页渲染。
 * 仅渲染层过滤；DB 行、模板与 lib 读取函数保持不变（既有测试仍断言三区齐全）。 */
export const REMOVED_DETAIL_SECTIONS: readonly string[] = ["guide", "risk"];

export function isVisibleDetailSection(section: string): boolean {
 return !REMOVED_DETAIL_SECTIONS.includes(section);
}
export type DetailSection = (typeof DETAIL_SECTIONS)[number];

/** 详情页三区的类别模板只分六类：CEX / Chain DEX / Crypto Casino /
 * Fun Web 成人视频 / Fun Web 体育直播 / Fun Web VPN（J 组 2026-11-27 新增后三类）。 */
export type DetailSectionCategory = "cex" | "dex" | "casino" | "adult-video" | "sports-live" | "vpn";

export type DetailSectionTranslationStatus = "native" | "fallback_en";

export interface PlatformDetailSection {
 id: string;
 platform_id: string;
 locale: string;
 section: DetailSection;
 title: string;
 body: string;
 sort_order: number;
 status: string;
 /** 到期日（YYYY-MM-DD，migration-029 F3）：为 null = 不过期；到期后前台不展示（后台仍可见、可编辑）。 */
 expires_at: string | null;
 /** 内容来源：db = 后台写入的行；override = 平台个别覆盖；template = 类别共享模板。 */
 source: "db" | "override" | "template";
 /** 公开读取才有：native = 请求语言原文；fallback_en = 回退英文并标注。 */
 translation_status: DetailSectionTranslationStatus;
 fallback_locale: string | null;
 machine_translated: boolean;
}

export interface DetailSectionText {
 title: string;
 body: string;
}

/** 已取消的平台：类别模板与平台覆盖均不生效，只读 DB 行（无行即不渲染）。 */
export const TEMPLATE_EXCLUDED_SLUGS = ["gmgn"] as const;

/**
 * Fun Web 站点 slug → 模板类别（J 组，2026-11-27）。
 * platforms.category 对 Fun Web 只有一个值 'fun-web'，模板须按子类目再分三类：
 * 成人视频站 → adult-video；ESLive 体育直播 → sports-live；VPN → vpn。
 * 未列出的 Fun Web slug 无模板，只读 DB 行（与 GMGN 同款处理，不编造）。
 * 归属依据：migration-019 子类目（adult-video / sports-live / vpn）。
 */
export const FUN_WEB_TEMPLATE_CATEGORY: Record<string, DetailSectionCategory> = {
 missav: "adult-video",
 pornhub: "adult-video",
 xvideos: "adult-video",
 xnxx: "adult-video",
 xhamster: "adult-video",
 eslive: "sports-live",
 nordvpn: "vpn",
 surfshark: "vpn",
};

/** 模板类别解析：Fun Web 按 slug 查表，其余分类直接取用；未知分类返回空串（无模板）。 */
export function resolveTemplateCategory(
 category: string | null | undefined,
 slug: string,
): DetailSectionCategory {
 if (category === "fun-web") return FUN_WEB_TEMPLATE_CATEGORY[slug] ?? ("" as DetailSectionCategory);
 return (category ?? "") as DetailSectionCategory;
}

/** 覆盖行九语言齐全（zh-CN + en 由 D 组写入；其余七语言译文来自
 * docs/i18n-patch-d.json 的 detail_section_overrides，G 组 2026-11-27 合并入此表）。 */
export const PLATFORM_DETAIL_OVERRIDES: Record<
 string,
 Partial<Record<Locale, Partial<Record<DetailSection, string>>>>
> = {
 // Kraken：官方条款明确写“18 岁以上或当地成年年龄”（其余 CEX 官方页未单独写
 // 18+，模板只写“当地成年年龄”，不自行添加）；奖励条件与地区限制、30 天
 // 提款冻结均来自 2026-11-27 奖励核查（docs/REWARDS_RESEARCH_20261127.md §5）。
 kraken: {
  "zh-CN": {
   eligibility:
    "1. 年龄：须年满 18 岁或达到当地成年年龄（以 Kraken 官方条款为准）。\n2. 身份验证：须完成 Intermediate 级身份验证方可参与奖励活动。\n3. 奖励条件（以官方活动页为准）：法币入金不少于 100 美元，且合格现货交易不少于 100 美元。\n4. 地区限制：英国、加拿大、瑞士、阿根廷、澳大利亚居民不合资格；美国缅因州、纽约州、华盛顿州、佛罗里达州除外，具体以官方条款为准。\n5. 奖励到账后 30 天内不可提现（提款冻结），以官方条款为准。",
  },
  en: {
   eligibility:
    "1. Age: you must be 18 or older, or of legal age in your jurisdiction (per Kraken's official terms).\n2. Identity verification: Intermediate-level verification is required to take part in reward promotions.\n3. Reward conditions (per the official promotion page): a fiat deposit of at least $100 and at least $100 in eligible spot trading.\n4. Regional limits: residents of the UK, Canada, Switzerland, Argentina and Australia are not eligible; Maine, New York, Washington and Florida are excluded in the US. See the official terms for details.\n5. Rewards cannot be withdrawn for 30 days after they are credited (withdrawal hold), per the official terms.",
  },
  ja: {
   eligibility:
    "1. 年齢：18歳以上、またはお住まいの地域の成年年齢に達している必要があります（Kraken公式規約に準拠）。\n2. 本人確認：特典キャンペーンへの参加にはIntermediateレベルの本人確認の完了が必要です。\n3. 特典条件（公式キャンペーンページに準拠）：法定通貨の入金100ドル以上、および適格な現物取引100ドル以上。\n4. 地域制限：英国、カナダ、スイス、アルゼンチン、オーストラリアの居住者は対象外です。米国ではメイン州、ニューヨーク州、ワシントン州、フロリダ州が除外されます。詳細は公式規約をご確認ください。\n5. 特典は付与後30日間は出金できません（出金保留）。公式規約に準拠します。",
  },
  ko: {
   eligibility:
    "1. 연령: 만 18세 이상이거나 현지 법정 성년 연령 이상이어야 합니다(Kraken 공식 약관 기준).\n2. 신원 인증: 보상 프로모션에 참여하려면 Intermediate 수준의 신원 인증을 완료해야 합니다.\n3. 보상 조건(공식 프로모션 페이지 기준): 법정화폐 입금 100달러 이상 및 적격 현물 거래 100달러 이상.\n4. 지역 제한: 영국, 캐나다, 스위스, 아르헨티나, 호주 거주자는 참여할 수 없으며, 미국에서는 메인주, 뉴욕주, 워싱턴주, 플로리다주가 제외됩니다. 자세한 내용은 공식 약관을 참조하세요.\n5. 보상은 지급 후 30일 동안 출금할 수 없습니다(출금 보류). 공식 약관을 기준으로 합니다.",
  },
  "zh-TW": {
   eligibility:
    "1. 年齡：須年滿 18 歲或達到當地成年年齡（以 Kraken 官方條款為準）。\n2. 身份驗證：須完成 Intermediate 級身份驗證方可參與獎勵活動。\n3. 獎勵條件（以官方活動頁為準）：法幣入金不少於 100 美元，且合格現貨交易不少於 100 美元。\n4. 地區限制：英國、加拿大、瑞士、阿根廷、澳大利亞居民不合資格；美國緬因州、紐約州、華盛頓州、佛羅里達州除外，具體以官方條款為準。\n5. 獎勵到帳後 30 天內不可提現（提款凍結），以官方條款為準。",
  },
  th: {
   eligibility:
    "1. อายุ: ต้องมีอายุ 18 ปีขึ้นไป หรือบรรลุนิติภาวะตามกฎหมายท้องถิ่น (ตามข้อกำหนดทางการของ Kraken)\n2. ยืนยันตัวตน: ต้องยืนยันตัวตนระดับ Intermediate ให้เรียบร้อยจึงจะเข้าร่วมกิจกรรมรางวัลได้\n3. เงื่อนไขรางวัล (ตามหน้ากิจกรรมทางการ): ฝากเงินเฟียตไม่น้อยกว่า 100 ดอลลาร์ และเทรดสปอตที่มีคุณสมบัติไม่น้อยกว่า 100 ดอลลาร์\n4. ข้อจำกัดด้านภูมิภาค: ผู้อยู่อาศัยในสหราชอาณาจักร แคนาดา สวิตเซอร์แลนด์ อาร์เจนตินา และออสเตรเลียไม่มีคุณสมบัติ รัฐเมน นิวยอร์ก วอชิงตัน และฟลอริดาในสหรัฐอเมริกายกเว้น โปรดดูข้อกำหนดทางการสำหรับรายละเอียด\n5. รางวัลถอนไม่ได้ภายใน 30 วันหลังได้รับ (ระงับการถอน) ตามข้อกำหนดทางการ",
  },
  es: {
   eligibility:
    "1. Edad: debes tener 18 años o más, o la mayoría de edad legal en tu jurisdicción (según las condiciones oficiales de Kraken).\n2. Verificación de identidad: se requiere verificación de nivel Intermediate para participar en las promociones de recompensas.\n3. Condiciones de la recompensa (según la página oficial de la promoción): un depósito en moneda fiduciaria de al menos 100 dólares y al menos 100 dólares en operaciones al contado elegibles.\n4. Límites regionales: los residentes del Reino Unido, Canadá, Suiza, Argentina y Australia no son elegibles; en EE. UU. quedan excluidos Maine, Nueva York, Washington y Florida. Consulta las condiciones oficiales para más detalles.\n5. Las recompensas no se pueden retirar durante los 30 días posteriores a su abono (retención de retiros), según las condiciones oficiales.",
  },
  fr: {
   eligibility:
    "1. Âge : vous devez avoir 18 ans ou plus, ou avoir l'âge légal dans votre juridiction (selon les conditions officielles de Kraken).\n2. Vérification d'identité : une vérification de niveau Intermediate est requise pour participer aux offres de récompenses.\n3. Conditions de la récompense (selon la page officielle de l'offre) : un dépôt en monnaie fiduciaire d'au moins 100 dollars et au moins 100 dollars de trading au comptant éligible.\n4. Limites régionales : les résidents du Royaume-Uni, du Canada, de la Suisse, de l'Argentine et de l'Australie ne sont pas éligibles ; dans le cas des États-Unis, le Maine, New York, Washington et la Floride sont exclus. Voir les conditions officielles pour plus de détails.\n5. Les récompenses ne peuvent pas être retirées pendant 30 jours après leur versement (blocage des retraits), selon les conditions officielles.",
  },
  ar: {
   eligibility:
    "1. العمر: يجب أن تكون في سن 18 عامًا أو أكثر، أو قد بلغت سن الرشد في منطقتك (وفق شروط Kraken الرسمية).\n2. التحقق من الهوية: يجب إكمال التحقق من الهوية من المستوى المتوسط (Intermediate) للمشاركة في عروض المكافآت.\n3. شروط المكافأة (وفق صفحة العرض الرسمية): إيداع بالعملة الورقية لا يقل عن 100 دولار، وتداول فوري مؤهل لا يقل عن 100 دولار.\n4. القيود الإقليمية: لا يحق لسكان المملكة المتحدة وكندا وسويسرا والأرجنتين وأستراليا المشاركة؛ وتُستثنى في الولايات المتحدة ولايات مين ونيويورك وواشنطن وفلوريدا. راجع الشروط الرسمية للتفاصيل.\n5. لا يمكن سحب المكافآت خلال 30 يومًا من إضافتها (تجميد السحب)، وفق الشروط الرسمية.",
  },
 },
 // Gate.io：50 USDT 持仓券解锁条件与活动任务来自 2026-11-27 奖励核查
 // （docs/REWARDS_RESEARCH_20261127.md §9，来源 gate.com 官方公告，
 // 活动期 2026-11-20 至 2026-12-04 UTC）。
 "gate-io": {
  "zh-CN": {
   guide:
    "1. 通过活动页报名（Join Now），并先完成身份验证。\n2. 下载 Gate App 并首次登录。\n3. 首存不少于 50 USDT 并持有 24 小时。\n4. 按活动页完成任务：首笔期货交易量不少于 200 USDT、首笔 CFD 交易量不少于 500 USDT、首笔 Convert 交易不少于 10 USDT。\n5. 50 USDT 持仓券须交易至少 5,000 USDT 方可解锁使用；奖励先到先得，发完即止。活动期限与全部条件以官方公告为准（本次核实活动：2026-11-20 至 2026-12-04 UTC）。",
  },
  en: {
   guide:
    "1. Sign up on the promotion page (Join Now) and complete identity verification first.\n2. Download the Gate App and log in for the first time.\n3. Make a first deposit of at least 50 USDT and hold it for 24 hours.\n4. Complete the tasks on the promotion page: first futures trading volume of at least 200 USDT, first CFD trading volume of at least 500 USDT, and first Convert trade of at least 10 USDT.\n5. The 50 USDT position voucher can only be unlocked after trading at least 5,000 USDT; rewards are first come, first served until they run out. The promotion period and full conditions are per the official announcement (verified promotion: 2026-11-20 to 2026-12-04 UTC).",
  },
  ja: {
   guide:
    "1. キャンペーンページで申し込み（Join Now）し、まず本人確認を完了します。\n2. Gateアプリをダウンロードして初めてログインします。\n3. 初回入金50 USDT以上を行い、24時間保有します。\n4. キャンペーンページのタスクを完了します。初の先物取引量200 USDT以上、初のCFD取引量500 USDT以上、初のConvert取引10 USDT以上。\n5. 50 USDTポジションバウチャーは、5,000 USDT以上の取引で解除して使用できます。特典は先着順で、なくなり次第終了です。キャンペーン期間とすべての条件は公式発表に準じます（確認済みキャンペーン：2026-11-20〜2026-12-04 UTC）。",
  },
  ko: {
   guide:
    "1. 프로모션 페이지에서 신청(Join Now)하고 먼저 신원 인증을 완료하세요.\n2. Gate 앱을 다운로드하고 처음 로그인하세요.\n3. 첫 입금 50 USDT 이상을 하고 24시간 보유하세요.\n4. 프로모션 페이지의 과제를 완료하세요. 첫 선물 거래량 200 USDT 이상, 첫 CFD 거래량 500 USDT 이상, 첫 Convert 거래 10 USDT 이상.\n5. 50 USDT 포지션 바우처는 5,000 USDT 이상 거래해야 잠금 해제되어 사용할 수 있습니다. 보상은 선착순으로 소진 시까지 제공됩니다. 프로모션 기간과 전체 조건은 공식 공지를 기준으로 합니다(확인된 프로모션: 2026-11-20~2026-12-04 UTC).",
  },
  "zh-TW": {
   guide:
    "1. 通過活動頁報名（Join Now），並先完成身份驗證。\n2. 下載 Gate App 並首次登入。\n3. 首存不少於 50 USDT 並持有 24 小時。\n4. 按活動頁完成任務：首筆期貨交易量不少於 200 USDT、首筆 CFD 交易量不少於 500 USDT、首筆 Convert 交易不少於 10 USDT。\n5. 50 USDT 持倉券須交易至少 5,000 USDT 方可解鎖使用；獎勵先到先得，發完即止。活動期限與全部條件以官方公告為準（本次核實活動：2026-11-20 至 2026-12-04 UTC）。",
  },
  th: {
   guide:
    "1. สมัครผ่านหน้ากิจกรรม (Join Now) และยืนยันตัวตนให้เรียบร้อยก่อน\n2. ดาวน์โหลดแอป Gate และเข้าสู่ระบบครั้งแรก\n3. ฝากครั้งแรกไม่น้อยกว่า 50 USDT และถือไว้ 24 ชั่วโมง\n4. ทำภารกิจตามหน้ากิจกรรมให้ครบ: ปริมาณเทรดฟิวเจอร์สครั้งแรกไม่น้อยกว่า 200 USDT ปริมาณเทรด CFD ครั้งแรกไม่น้อยกว่า 500 USDT และเทรด Convert ครั้งแรกไม่น้อยกว่า 10 USDT\n5. คูปองโพซิชัน 50 USDT จะปลดล็อกใช้ได้หลังเทรดไม่น้อยกว่า 5,000 USDT รางวัลมีจำนวนจำกัด มาก่อนได้ก่อน ระยะเวลากิจกรรมและเงื่อนไขทั้งหมดเป็นไปตามประกาศทางการ (กิจกรรมที่ยืนยันแล้ว: 2026-11-20 ถึง 2026-12-04 UTC)",
  },
  es: {
   guide:
    "1. Inscríbete en la página de la promoción (Join Now) y completa primero la verificación de identidad.\n2. Descarga la app de Gate e inicia sesión por primera vez.\n3. Haz un primer depósito de al menos 50 USDT y mantenlo durante 24 horas.\n4. Completa las tareas de la página de la promoción: primer volumen de futuros de al menos 200 USDT, primer volumen de CFD de al menos 500 USDT y primera operación Convert de al menos 10 USDT.\n5. El cupón de posición de 50 USDT solo se puede desbloquear tras operar al menos 5 000 USDT; las recompensas son por orden de llegada hasta agotar existencias. El periodo de la promoción y todas las condiciones son los del anuncio oficial (promoción verificada: del 2026-11-20 al 2026-12-04 UTC).",
  },
  fr: {
   guide:
    "1. Inscrivez-vous sur la page de l'offre (Join Now) et effectuez d'abord la vérification d'identité.\n2. Téléchargez l'application Gate et connectez-vous pour la première fois.\n3. Effectuez un premier dépôt d'au moins 50 USDT et conservez-le pendant 24 heures.\n4. Accomplissez les tâches de la page de l'offre : premier volume de trading de contrats à terme d'au moins 200 USDT, premier volume de CFD d'au moins 500 USDT et première opération Convert d'au moins 10 USDT.\n5. Le bon de position de 50 USDT ne peut être débloqué qu'après avoir tradé au moins 5 000 USDT ; les récompenses sont attribuées par ordre d'arrivée jusqu'à épuisement. La période de l'offre et l'ensemble des conditions sont ceux de l'annonce officielle (offre vérifiée : du 2026-11-20 au 2026-12-04 UTC).",
  },
  ar: {
   guide:
    "1. سجّل في صفحة العرض (Join Now) وأكمل التحقق من الهوية أولًا.\n2. نزّل تطبيق Gate وسجّل الدخول لأول مرة.\n3. قم بإيداع أول لا يقل عن 50 USDT واحتفظ به لمدة 24 ساعة.\n4. أكمل المهام الواردة في صفحة العرض: أول حجم تداول للعقود الآجلة لا يقل عن 200 USDT، وأول حجم تداول للعقود مقابل الفروقات (CFD) لا يقل عن 500 USDT، وأول عملية تحويل (Convert) لا تقل عن 10 USDT.\n5. لا يمكن فك قفل قسيمة المركز بقيمة 50 USDT واستخدامها إلا بعد تداول ما لا يقل عن 5,000 USDT؛ والمكافآت بأسبقية الحضور حتى نفاد الكمية. فترة العرض وجميع الشروط وفق الإعلان الرسمي (العرض الذي تم التحقق منه: 2026-11-20 إلى 2026-12-04 UTC).",
  },
 },
 // BC.GAME：流水 40x–45x、最低存款约 10 美元来自 2026-11-26 核查
 // （第三方评测；database/seed-platform-rewards-bcgame.sql）。
 "bc-game": {
  "zh-CN": {
   risk:
    "加密资产价格波动剧烈，投注资金可能损失全部本金。BC.GAME 新用户奖励附带 40x–45x 流水要求，未满足流水前奖金与相关盈利可能无法提现；已解锁的 BCD 没有有效期。最低存款约 10 美元。仅限 18 岁及以上用户参与；请理性投注、量力而行，遵守所在地区的法律法规。",
  },
  en: {
   risk:
    "Crypto asset prices are highly volatile, and you may lose your entire stake. The BC.GAME new-player bonus carries a 40x–45x wagering requirement: bonus funds and related winnings may not be withdrawable until it is met; unlocked BCD never expires. The minimum deposit is around $10. Only users aged 18 or older may take part. Bet responsibly, within your means, and follow the laws of your region.",
  },
  ja: {
   risk:
    "暗号資産の価格は変動が激しく、ベット資金の全額を失う可能性があります。BC.GAMEの新規プレイヤーボーナスには40x〜45xの賭け条件が付いており、条件を満たすまでボーナスと関連する勝利金は出金できません。解除済みのBCDに有効期限はありません。最低入金額は約10ドルです。18歳以上のユーザーのみ参加できます。責任を持って無理のない範囲でベットし、お住まいの地域の法令を遵守してください。",
  },
  ko: {
   risk:
    "암호화폐 가격은 변동성이 매우 커 베팅 자금 전부를 잃을 수 있습니다. BC.GAME 신규 플레이어 보너스에는 40x–45x 베팅 요건이 적용되며, 요건을 충족하기 전에는 보너스와 관련 당첨금을 출금할 수 없습니다. 잠금 해제된 BCD에는 유효기간이 없습니다. 최소 입금액은 약 10달러입니다. 만 18세 이상만 참여할 수 있습니다. 책임감 있게, 감당할 수 있는 범위 내에서 베팅하고 현지 법규를 준수하세요.",
  },
  "zh-TW": {
   risk:
    "加密資產價格波動劇烈，投注資金可能損失全部本金。BC.GAME 新用戶獎勵附帶 40x–45x 流水要求，未滿足流水前獎金與相關盈利可能無法提現；已解鎖的 BCD 沒有效期。最低存款約 10 美元。僅限 18 歲及以上用戶參與；請理性投注、量力而行，遵守所在地區的法律法規。",
  },
  th: {
   risk:
    "ราคาสินทรัพย์คริปโทผันผวนรุนแรง เงินเดิมพันอาจเสียทั้งหมด โบนัสผู้เล่นใหม่ของ BC.GAME มีข้อกำหนดยอดเทิร์น 40x–45x เงินโบนัสและเงินรางวัลที่เกี่ยวข้องอาจถอนไม่ได้จนกว่าจะทำตามเงื่อนไขครบ BCD ที่ปลดล็อกแล้วไม่มีวันหมดอายุ ยอดฝากขั้นต่ำประมาณ 10 ดอลลาร์ เฉพาะผู้ที่มีอายุ 18 ปีขึ้นไปเท่านั้นที่เข้าร่วมได้ โปรดเดิมพันอย่างมีความรับผิดชอบตามกำลังของตนเอง และปฏิบัติตามกฎหมายในพื้นที่ของคุณ",
  },
  es: {
   risk:
    "Los precios de los criptoactivos son muy volátiles y puedes perder toda tu apuesta. El bono para nuevos jugadores de BC.GAME conlleva un requisito de apuesta de 40x a 45x: los fondos del bono y las ganancias asociadas pueden no ser retirables hasta cumplirlo; el BCD desbloqueado no caduca. El depósito mínimo es de unos 10 dólares. Solo pueden participar usuarios de 18 años o más. Apuesta con responsabilidad, dentro de tus posibilidades, y cumple la legislación de tu región.",
  },
  fr: {
   risk:
    "Les prix des crypto-actifs sont très volatils et vous pouvez perdre l'intégralité de votre mise. Le bonus de bienvenue de BC.GAME est assorti d'une condition de mise de 40x à 45x : les fonds bonus et les gains associés peuvent ne pas être retirables avant son accomplissement ; le BCD débloqué n'expire jamais. Le dépôt minimum est d'environ 10 dollars. Seuls les utilisateurs de 18 ans ou plus peuvent participer. Pariez de manière responsable, selon vos moyens, et respectez la législation de votre région.",
  },
  ar: {
   risk:
    "أسعار الأصول المشفّرة شديدة التقلب، وقد تخسر كامل مبلغ رهانك. تحمل مكافأة BC.GAME للاعبين الجدد متطلب رهان يتراوح بين 40x و45x: فقد لا تكون أموال المكافأة والأرباح المرتبطة بها قابلة للسحب قبل استيفائه؛ وBCD المُحرَّرة لا تنتهي صلاحيتها. الحد الأدنى للإيداع نحو 10 دولارات. يُسمح بالمشاركة فقط لمن هم في سن 18 عامًا أو أكثر. راهن بمسؤولية وفي حدود إمكانياتك، والتزم بقوانين منطقتك.",
  },
 },
 // J 组 2026-11-27：dydx 逐家覆盖（已核实事实；其余区走类别模板）。
 "dydx": {
  "zh-CN": {
   eligibility:
    "1. 钱包：须自备兼容的加密钱包连接使用，无需注册平台账号。\n2. 交易品种：仅提供永续合约交易（无现货交易），以 USDC 链上结算。\n3. 地区限制：美国、加拿大等受限地区不可用，具体以官方说明为准。\n4. 年龄：须达到当地成年年龄，并遵守当地法律法规。",
  },
  "zh-TW": {
   eligibility:
    "1. 錢包：須自備相容的加密錢包連接使用，無需註冊平台帳號。\n2. 交易品種：僅提供永續合約交易（無現貨交易），以 USDC 鏈上結算。\n3. 地區限制：美國、加拿大等受限地區不可用，具體以官方說明為準。\n4. 年齡：須達到當地成年年齡，並遵守當地法律法規。",
  },
  "en": {
   eligibility:
    "1. Wallet: connect with your own compatible crypto wallet; no platform account is needed.\n2. Products: perpetuals trading only (no spot trading), settled on-chain in USDC.\n3. Regional limits: restricted regions such as the US and Canada cannot use it; see the official notes for details.\n4. Age: you must be of legal age in your jurisdiction, and follow your local laws and regulations.",
  },
  "ko": {
   eligibility:
    "1. 지갑: 호환되는 암호화폐 지갑을 직접 연결해 사용하세요. 플랫폼 계정은 필요하지 않습니다.\n2. 거래 상품: 무기한 선물 거래만 제공합니다(현물 거래 없음). 온체인 USDC로 정산됩니다.\n3. 지역 제한: 미국, 캐나다 등 제한 지역에서는 이용할 수 없습니다. 자세한 내용은 공식 안내를 참조하세요.\n4. 연령: 현지 법정 성년 연령 이상이어야 하며, 현지 법규를 준수해야 합니다.",
  },
  "ja": {
   eligibility:
    "1. ウォレット：対応する暗号資産ウォレットを自分で接続して利用します。プラットフォームのアカウント登録は不要です。\n2. 取引商品：無期限先物取引のみを提供します（現物取引はありません）。オンチェーンのUSDCで決済されます。\n3. 地域制限：米国、カナダなどの制限地域では利用できません。詳細は公式の案内をご確認ください。\n4. 年齢：お住まいの地域の成年年齢に達している必要があり、現地の法令を遵守してください。",
  },
  "ar": {
   eligibility:
    "1. المحفظة: اتصل بمحفظة عملات مشفّرة متوافقة خاصة بك؛ ولا حاجة لحساب على المنصة.\n2. المنتجات: تداول العقود الدائمة فقط (دون تداول فوري)، ويُسوَّى على السلسلة بعملة USDC.\n3. القيود الإقليمية: لا يمكن استخدامها في المناطق المقيدة مثل الولايات المتحدة وكندا؛ راجع الملاحظات الرسمية للتفاصيل.\n4. العمر: يجب أن تكون قد بلغت سن الرشد في منطقتك، وأن تلتزم بالقوانين واللوائح المحلية.",
  },
  "th": {
   eligibility:
    "1. กระเป๋าเงิน: เชื่อมต่อด้วยกระเป๋าเงินคริปโทที่รองรับของคุณเอง ไม่ต้องสมัครบัญชีบนแพลตฟอร์ม\n2. ผลิตภัณฑ์: ให้บริการเฉพาะเทรดสัญญาไม่จำกัดอายุ (ไม่มีเทรดสปอต) ชำระบนเชนด้วย USDC\n3. ข้อจำกัดด้านภูมิภาค: ภูมิภาคที่ถูกจำกัด เช่น สหรัฐอเมริกาและแคนาดา ใช้งานไม่ได้ โปรดดูประกาศทางการสำหรับรายละเอียด\n4. อายุ: ต้องบรรลุนิติภาวะตามกฎหมายท้องถิ่น และปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น",
  },
  "es": {
   eligibility:
    "1. Cartera: conéctate con tu propia cartera de criptomonedas compatible; no necesitas una cuenta en la plataforma.\n2. Productos: solo trading de perpetuos (sin trading al contado), liquidado en cadena en USDC.\n3. Límites regionales: las regiones restringidas, como EE. UU. y Canadá, no pueden usarla; consulta las notas oficiales para más detalles.\n4. Edad: debes tener la mayoría de edad legal en tu jurisdicción y cumplir las leyes y normativas locales.",
  },
  "fr": {
   eligibility:
    "1. Portefeuille : connectez-vous avec votre propre portefeuille crypto compatible ; aucun compte sur la plateforme n'est nécessaire.\n2. Produits : trading de contrats perpétuels uniquement (pas de trading au comptant), réglé on-chain en USDC.\n3. Limites régionales : les régions restreintes, comme les États-Unis et le Canada, ne peuvent pas l'utiliser ; consultez les notes officielles pour plus de détails.\n4. Âge : vous devez avoir l'âge légal dans votre juridiction et respecter les lois et réglementations locales.",
  },
 },
 // J 组 2026-11-27：jupiter 逐家覆盖（已核实事实；其余区走类别模板）。
 "jupiter": {
  "zh-CN": {
   guide:
    "1. 在官方页面连接 Solana 钱包，核对网址谨防钓鱼网站。\n2. 选择要兑换的代币与数量，聚合器自动比较多家 DEX 的报价与路由。\n3. 确认滑点与手续费后在钱包内签名，等待 Solana 链上确认。\n4. 首次使用某代币须先授权；交易失败时 Gas 费一般不退还。",
  },
  "zh-TW": {
   guide:
    "1. 在官方頁面連接 Solana 錢包，核對網址謹防釣魚網站。\n2. 選擇要兌換的代幣與數量，聚合器自動比較多家 DEX 的報價與路由。\n3. 確認滑點與手續費後在錢包內簽名，等待 Solana 鏈上確認。\n4. 首次使用某代幣須先授權；交易失敗時 Gas 費一般不退還。",
  },
  "en": {
   guide:
    "1. Connect your Solana wallet on the official page, and double-check the URL to avoid phishing sites.\n2. Choose the token and amount to swap; the aggregator automatically compares quotes and routes across multiple DEXs.\n3. Confirm the slippage and fees, sign in your wallet, and wait for confirmation on Solana.\n4. The first time you use a token you must first approve it; gas fees are generally not refunded if a transaction fails.",
  },
  "ko": {
   guide:
    "1. 공식 페이지에서 Solana 지갑을 연결하고, 피싱 사이트를 피하기 위해 URL을 다시 확인하세요.\n2. 교환할 토큰과 수량을 선택하세요. 애그리게이터가 여러 DEX의 가격과 경로를 자동으로 비교합니다.\n3. 슬리피지와 수수료를 확인한 뒤 지갑에서 서명하고 Solana 온체인 확인을 기다리세요.\n4. 토큰을 처음 사용할 때는 먼저 승인해야 합니다. 거래가 실패해도 가스비는 일반적으로 환불되지 않습니다.",
  },
  "ja": {
   guide:
    "1. 公式ページでSolanaウォレットを接続し、フィッシングサイトを避けるためURLを確認します。\n2. 交換するトークンと数量を選びます。アグリゲーターが複数のDEXの価格とルートを自動で比較します。\n3. スリッページと手数料を確認してウォレットで署名し、Solana上での承認を待ちます。\n4. トークンを初めて使う際は、まず承認が必要です。取引に失敗してもガス代は通常返金されません。",
  },
  "ar": {
   guide:
    "1. اربط محفظة Solana الخاصة بك على الصفحة الرسمية، وتحقّق من الرابط لتجنب مواقع التصيد.\n2. اختر العملة والكمية المراد مبادلتهما؛ ويقارن المُجمِّع تلقائيًا بين الأسعار والمسارات في عدة منصات لامركزية.\n3. أكّد الانزلاق السعري والرسوم ووقّع في محفظتك، وانتظر التأكيد على سلسلة Solana.\n4. عند استخدام عملة لأول مرة يجب اعتمادها أولًا؛ ورسوم الغاز لا تُسترد عادةً إذا فشلت المعاملة.",
  },
  "th": {
   guide:
    "1. เชื่อมต่อกระเป๋าเงิน Solana ในหน้าเว็บไซต์ทางการ และตรวจสอบ URL เพื่อหลีกเลี่ยงเว็บฟิชชิง\n2. เลือกโทเคนและจำนวนที่ต้องการแลกเปลี่ยน ตัวรวบรวมจะเปรียบเทียบราคาและเส้นทางจาก DEX หลายแห่งโดยอัตโนมัติ\n3. ยืนยัน Slippage และค่าธรรมเนียม แล้วลงนามในกระเป๋าเงิน รอการยืนยันบน Solana\n4. การใช้โทเคนครั้งแรกต้องอนุมัติก่อน หากธุรกรรมล้มเหลว โดยทั่วไปค่า Gas จะไม่ได้รับคืน",
  },
  "es": {
   guide:
    "1. Conecta tu billetera de Solana en la página oficial y verifica la URL para evitar sitios de phishing.\n2. Elige el token y la cantidad a intercambiar; el agregador compara automáticamente las cotizaciones y rutas de varios DEX.\n3. Confirma el deslizamiento y las comisiones, firma en tu billetera y espera la confirmación en Solana.\n4. La primera vez que uses un token debes aprobarlo antes; las comisiones de gas no suelen reembolsarse si la transacción falla.",
  },
  "fr": {
   guide:
    "1. Connectez votre portefeuille Solana sur la page officielle et vérifiez l'URL pour éviter les sites d'hameçonnage.\n2. Choisissez le token et le montant à échanger ; l'agrégateur compare automatiquement les cours et les itinéraires de plusieurs DEX.\n3. Confirmez le slippage et les frais, signez dans votre portefeuille et attendez la confirmation sur Solana.\n4. La première utilisation d'un token exige d'abord une approbation ; les frais de gaz ne sont généralement pas remboursés en cas d'échec de la transaction.",
  },
 },
 // J 组 2026-11-27：lighter 逐家覆盖（已核实事实；其余区走类别模板）。
 "lighter": {
  "zh-CN": {
   eligibility:
    "1. 钱包：须自备兼容的加密钱包连接使用，无需注册平台账号。\n2. 交易品种：提供永续合约与现货交易，基于自研二层网络的零知识证明技术，2025 年 10 月主网上线。\n3. 资产：钱包中须持有对应资产与少量原生代币用于支付 Gas 费。\n4. 地区与年龄：部分地区可能受限，以官方说明为准；须达到当地成年年龄。",
  },
  "zh-TW": {
   eligibility:
    "1. 錢包：須自備相容的加密錢包連接使用，無需註冊平台帳號。\n2. 交易品種：提供永續合約與現貨交易，基於自研二層網絡的零知識證明技術，2025 年 10 月主網上線。\n3. 資產：錢包中須持有對應資產與少量原生代幣用於支付 Gas 費。\n4. 地區與年齡：部分地區可能受限，以官方說明為準；須達到當地成年年齡。",
  },
  "en": {
   eligibility:
    "1. Wallet: connect with your own compatible crypto wallet; no platform account is needed.\n2. Products: perpetuals and spot trading, built on its own Layer 2 network using zero-knowledge proofs; the mainnet launched in October 2025.\n3. Assets: your wallet must hold the relevant assets plus a small amount of the native token to pay gas fees.\n4. Region and age: some regions may be restricted, per the official notes; you must be of legal age in your jurisdiction.",
  },
  "ko": {
   eligibility:
    "1. 지갑: 호환되는 암호화폐 지갑을 직접 연결해 사용하세요. 플랫폼 계정은 필요하지 않습니다.\n2. 거래 상품: 무기한 선물 및 현물 거래를 제공하며, 자체 개발한 레이어 2 네트워크의 영지식 증명 기술을 기반으로 합니다. 메인넷은 2025년 10월에 출시되었습니다.\n3. 자산: 지갑에 해당 자산과 가스비로 사용할 소량의 네이티브 토큰이 있어야 합니다.\n4. 지역 및 연령: 일부 지역은 제한될 수 있습니다. 공식 안내를 기준으로 하며, 현지 법정 성년 연령 이상이어야 합니다.",
  },
  "ja": {
   eligibility:
    "1. ウォレット：対応する暗号資産ウォレットを自分で接続して利用します。プラットフォームのアカウント登録は不要です。\n2. 取引商品：無期限先物取引と現物取引を提供し、自社開発のレイヤー2ネットワーク上のゼロ知識証明技術に基づきます。メインネットは2025年10月にローンチしました。\n3. 資産：ウォレットには対象資産と、ガス代用の少量のネイティブトークンが必要です。\n4. 地域と年齢：一部の地域では制限される場合があります。公式の案内に準じ、現地の成年年齢に達している必要があります。",
  },
  "ar": {
   eligibility:
    "1. المحفظة: اتصل بمحفظة عملات مشفّرة متوافقة خاصة بك؛ ولا حاجة لحساب على المنصة.\n2. المنتجات: تداول العقود الدائمة والتداول الفوري، مبنية على شبكة طبقة ثانية خاصة بها باستخدام إثباتات المعرفة الصفرية؛ وأُطلقت شبكتها الرئيسية في أكتوبر 2025.\n3. الأصول: يجب أن تحتوي محفظتك على الأصول المعنية وكمية صغيرة من العملة الأصلية لدفع رسوم الغاز.\n4. المنطقة والعمر: قد تكون بعض المناطق مقيدة، وفق الملاحظات الرسمية؛ ويجب أن تكون قد بلغت سن الرشد في منطقتك.",
  },
  "th": {
   eligibility:
    "1. กระเป๋าเงิน: เชื่อมต่อด้วยกระเป๋าเงินคริปโทที่รองรับของคุณเอง ไม่ต้องสมัครบัญชีบนแพลตฟอร์ม\n2. ผลิตภัณฑ์: เทรดสัญญาไม่จำกัดอายุและสปอต สร้างบนเครือข่ายเลเยอร์ 2 ที่พัฒนาขึ้นเองโดยใช้ Zero-Knowledge Proof เมนเน็ตเปิดตัวในเดือนตุลาคม 2025\n3. สินทรัพย์: กระเป๋าต้องมีสินทรัพย์ที่เกี่ยวข้องและโทเคนหลักจำนวนเล็กน้อยสำหรับจ่ายค่า Gas\n4. ภูมิภาคและอายุ: บางภูมิภาคอาจถูกจำกัด โปรดดูประกาศทางการ ต้องบรรลุนิติภาวะตามกฎหมายท้องถิ่น",
  },
  "es": {
   eligibility:
    "1. Cartera: conéctate con tu propia cartera de criptomonedas compatible; no necesitas una cuenta en la plataforma.\n2. Productos: trading de perpetuos y al contado, construido sobre su propia red de capa 2 con pruebas de conocimiento cero; la red principal se lanzó en octubre de 2025.\n3. Activos: tu cartera debe tener los activos correspondientes y una pequeña cantidad del token nativo para pagar el gas.\n4. Región y edad: algunas regiones pueden estar restringidas, según las notas oficiales; debes tener la mayoría de edad legal en tu jurisdicción.",
  },
  "fr": {
   eligibility:
    "1. Portefeuille : connectez-vous avec votre propre portefeuille crypto compatible ; aucun compte sur la plateforme n'est nécessaire.\n2. Produits : trading de contrats perpétuels et au comptant, construit sur son propre réseau de couche 2 utilisant des preuves à divulgation nulle de connaissance ; le réseau principal a été lancé en octobre 2025.\n3. Actifs : votre portefeuille doit contenir les actifs concernés ainsi qu'une petite quantité du token natif pour payer le gaz.\n4. Région et âge : certaines régions peuvent être restreintes, selon les notes officielles ; vous devez avoir l'âge légal dans votre juridiction.",
  },
 },
 // J 组 2026-11-27：paradex 逐家覆盖（已核实事实；其余区走类别模板）。
 "paradex": {
  "zh-CN": {
   eligibility:
    "1. 钱包：须自备兼容的加密钱包连接使用，无需注册平台账号。\n2. 交易品种：仅提供永续合约交易，运行于 Starknet 生态，2023 年上线。\n3. 资产：钱包中须持有对应资产与少量原生代币用于支付 Gas 费。\n4. 地区与年龄：部分地区可能受限，以官方说明为准；须达到当地成年年龄。",
  },
  "zh-TW": {
   eligibility:
    "1. 錢包：須自備相容的加密錢包連接使用，無需註冊平台帳號。\n2. 交易品種：僅提供永續合約交易，運行於 Starknet 生態，2023 年上線。\n3. 資產：錢包中須持有對應資產與少量原生代幣用於支付 Gas 費。\n4. 地區與年齡：部分地區可能受限，以官方說明為準；須達到當地成年年齡。",
  },
  "en": {
   eligibility:
    "1. Wallet: connect with your own compatible crypto wallet; no platform account is needed.\n2. Products: perpetuals trading only, running in the Starknet ecosystem; launched in 2023.\n3. Assets: your wallet must hold the relevant assets plus a small amount of the native token to pay gas fees.\n4. Region and age: some regions may be restricted, per the official notes; you must be of legal age in your jurisdiction.",
  },
  "ko": {
   eligibility:
    "1. 지갑: 호환되는 암호화폐 지갑을 직접 연결해 사용하세요. 플랫폼 계정은 필요하지 않습니다.\n2. 거래 상품: 무기한 선물 거래만 제공하며, Starknet 생태계에서 운영됩니다. 2023년에 출시되었습니다.\n3. 자산: 지갑에 해당 자산과 가스비로 사용할 소량의 네이티브 토큰이 있어야 합니다.\n4. 지역 및 연령: 일부 지역은 제한될 수 있습니다. 공식 안내를 기준으로 하며, 현지 법정 성년 연령 이상이어야 합니다.",
  },
  "ja": {
   eligibility:
    "1. ウォレット：対応する暗号資産ウォレットを自分で接続して利用します。プラットフォームのアカウント登録は不要です。\n2. 取引商品：無期限先物取引のみを提供し、Starknetエコシステム上で稼働しています。2023年にローンチしました。\n3. 資産：ウォレットには対象資産と、ガス代用の少量のネイティブトークンが必要です。\n4. 地域と年齢：一部の地域では制限される場合があります。公式の案内に準じ、現地の成年年齢に達している必要があります。",
  },
  "ar": {
   eligibility:
    "1. المحفظة: اتصل بمحفظة عملات مشفّرة متوافقة خاصة بك؛ ولا حاجة لحساب على المنصة.\n2. المنتجات: تداول العقود الدائمة فقط، ويعمل ضمن منظومة Starknet؛ وأُطلق في عام 2023.\n3. الأصول: يجب أن تحتوي محفظتك على الأصول المعنية وكمية صغيرة من العملة الأصلية لدفع رسوم الغاز.\n4. المنطقة والعمر: قد تكون بعض المناطق مقيدة، وفق الملاحظات الرسمية؛ ويجب أن تكون قد بلغت سن الرشد في منطقتك.",
  },
  "th": {
   eligibility:
    "1. กระเป๋าเงิน: เชื่อมต่อด้วยกระเป๋าเงินคริปโทที่รองรับของคุณเอง ไม่ต้องสมัครบัญชีบนแพลตฟอร์ม\n2. ผลิตภัณฑ์: ให้บริการเฉพาะเทรดสัญญาไม่จำกัดอายุ ดำเนินการในระบบนิเวศ Starknet เปิดตัวในปี 2023\n3. สินทรัพย์: กระเป๋าต้องมีสินทรัพย์ที่เกี่ยวข้องและโทเคนหลักจำนวนเล็กน้อยสำหรับจ่ายค่า Gas\n4. ภูมิภาคและอายุ: บางภูมิภาคอาจถูกจำกัด โปรดดูประกาศทางการ ต้องบรรลุนิติภาวะตามกฎหมายท้องถิ่น",
  },
  "es": {
   eligibility:
    "1. Cartera: conéctate con tu propia cartera de criptomonedas compatible; no necesitas una cuenta en la plataforma.\n2. Productos: solo trading de perpetuos, en el ecosistema de Starknet; lanzado en 2023.\n3. Activos: tu cartera debe tener los activos correspondientes y una pequeña cantidad del token nativo para pagar el gas.\n4. Región y edad: algunas regiones pueden estar restringidas, según las notas oficiales; debes tener la mayoría de edad legal en tu jurisdicción.",
  },
  "fr": {
   eligibility:
    "1. Portefeuille : connectez-vous avec votre propre portefeuille crypto compatible ; aucun compte sur la plateforme n'est nécessaire.\n2. Produits : trading de contrats perpétuels uniquement, dans l'écosystème Starknet ; lancé en 2023.\n3. Actifs : votre portefeuille doit contenir les actifs concernés ainsi qu'une petite quantité du token natif pour payer le gaz.\n4. Région et âge : certaines régions peuvent être restreintes, selon les notes officielles ; vous devez avoir l'âge légal dans votre juridiction.",
  },
 },
 // J 组 2026-11-27：rollbit 逐家覆盖（已核实事实；其余区走类别模板）。
 "rollbit": {
  "zh-CN": {
   guide:
    "1. 注册账号并完成身份验证。\n2. 入金：选择支持的加密货币充值，确认最低入金与到账时间。\n3. 娱乐场：选择游戏或投注项目，下注前确认赔率与投注额；奖励留意流水要求与有效期。\n4. 杠杆交易：除娱乐场外，Rollbit 另提供最高 1000 倍杠杆的期货交易，杠杆会放大亏损，请先了解规则再参与。\n5. 提现：满足流水与验证要求后申请提现，首次提现可能需要额外审核。",
  },
  "zh-TW": {
   guide:
    "1. 註冊帳號並完成身份驗證。\n2. 入金：選擇支援的加密貨幣充值，確認最低入金與到帳時間。\n3. 娛樂場：選擇遊戲或投注項目，下注前確認賠率與投注額；獎勵留意流水要求與有效期。\n4. 槓桿交易：除娛樂場外，Rollbit 另提供最高 1000 倍槓桿的期貨交易，槓桿會放大虧損，請先了解規則再參與。\n5. 提現：滿足流水與驗證要求後申請提現，首次提現可能需要額外審核。",
  },
  "en": {
   guide:
    "1. Create an account and complete identity verification.\n2. Deposit: top up with a supported cryptocurrency, and check the minimum deposit and arrival time.\n3. Casino: pick a game or betting market, and confirm the odds and stake before placing a bet; note the wagering requirements and expiry on bonuses.\n4. Leveraged trading: besides the casino, Rollbit also offers futures trading with up to 1000x leverage. Leverage magnifies losses, so learn the rules before taking part.\n5. Withdraw: apply once the wagering and verification requirements are met; a first withdrawal may need extra review.",
  },
  "ko": {
   guide:
    "1. 계정을 만들고 신원 인증을 완료하세요.\n2. 입금: 지원하는 암호화폐로 충전하고 최소 입금액과 입금 소요 시간을 확인하세요.\n3. 카지노: 게임이나 베팅 종목을 선택하고, 베팅 전에 배당률과 베팅 금액을 확인하세요. 보너스의 베팅 요건과 유효기간을 확인하세요.\n4. 레버리지 거래: 카지노 외에도 Rollbit은 최대 1000배 레버리지 선물 거래를 제공합니다. 레버리지는 손실을 확대하므로, 참여 전에 규칙을 먼저 숙지하세요.\n5. 출금: 베팅 요건과 인증 요건을 충족한 뒤 출금을 신청하세요. 첫 출금은 추가 심사가 필요할 수 있습니다.",
  },
  "ja": {
   guide:
    "1. アカウントを作成し、本人確認を完了します。\n2. 入金：対応する暗号資産でチャージし、最低入金額と着金時間を確かめます。\n3. カジノ：ゲームやベット対象を選び、ベット前にオッズとベット額を確認します。ボーナスの賭け条件と有効期限に注意します。\n4. レバレッジ取引：カジノのほか、Rollbitは最大1000倍レバレッジの先物取引も提供しています。レバレッジは損失を拡大しますので、参加前にルールを理解してください。\n5. 出金：賭け条件と認証要件を満たしてから出金を申請します。初回出金は追加審査が必要な場合があります。",
  },
  "ar": {
   guide:
    "1. أنشئ حسابًا وأكمل التحقق من الهوية.\n2. الإيداع: اشحن رصيدك بعملة مشفّرة مدعومة، وتحقّق من الحد الأدنى للإيداع ووقت الوصول.\n3. الكازينو: اختر لعبة أو سوق مراهنة، وتأكد من الاحتمالات وقيمة الرهان قبل المراهنة؛ وانتبه إلى متطلبات الرهان وتاريخ انتهاء المكافآت.\n4. التداول بالرافعة المالية: إضافة إلى الكازينو، تقدم Rollbit أيضًا تداول العقود الآجلة برافعة مالية تصل إلى 1000 ضعف. والرافعة المالية تضخّم الخسائر، لذا تعرّف على القواعد قبل المشاركة.\n5. السحب: قدّم طلبًا بعد استيفاء متطلبات الرهان والتحقق؛ وقد يحتاج السحب الأول إلى مراجعة إضافية.",
  },
  "th": {
   guide:
    "1. สร้างบัญชีและยืนยันตัวตนให้เรียบร้อย\n2. ฝากเงิน: เติมเงินด้วยคริปโทที่รองรับ และตรวจสอบยอดฝากขั้นต่ำกับเวลาที่เงินเข้า\n3. คาสิโน: เลือกเกมหรือตลาดเดิมพัน และยืนยันอัตราต่อรองกับยอดเดิมพันก่อนวางเดิมพัน โปรดดูข้อกำหนดยอดเทิร์นกับวันหมดอายุของโบนัส\n4. เทรดเลเวอเรจ: นอกจากคาสิโนแล้ว Rollbit ยังให้บริการเทรดฟิวเจอร์สเลเวอเรจสูงสุด 1000 เท่า เลเวอเรจจะขยายผลขาดทุน โปรดทำความเข้าใจกฎก่อนเข้าร่วม\n5. ถอนเงิน: ยื่นขอถอนหลังทำตามข้อกำหนดยอดเทิร์นและการยืนยันแล้ว การถอนครั้งแรกอาจต้องตรวจสอบเพิ่มเติม",
  },
  "es": {
   guide:
    "1. Crea una cuenta y completa la verificación de identidad.\n2. Depósito: recarga con una criptomoneda admitida y revisa el depósito mínimo y el tiempo de llegada.\n3. Casino: elige un juego o mercado de apuestas y confirma las cuotas y la apuesta antes de apostar; ten en cuenta los requisitos de apuesta y la caducidad de los bonos.\n4. Trading apalancado: además del casino, Rollbit también ofrece trading de futuros con apalancamiento de hasta 1000x. El apalancamiento amplifica las pérdidas, así que aprende las reglas antes de participar.\n5. Retiro: solicítalo cuando cumplas los requisitos de apuesta y verificación; el primer retiro puede necesitar una revisión adicional.",
  },
  "fr": {
   guide:
    "1. Créez un compte et effectuez la vérification d'identité.\n2. Dépôt : rechargez avec une cryptomonnaie prise en charge et vérifiez le dépôt minimum et le délai de réception.\n3. Casino : choisissez un jeu ou un marché de paris et confirmez les cotes et la mise avant de parier ; notez les conditions de mise et la date d'expiration des bonus.\n4. Trading à effet de levier : outre le casino, Rollbit propose aussi du trading de contrats à terme avec un effet de levier pouvant atteindre 1000x. L'effet de levier amplifie les pertes, alors familiarisez-vous avec les règles avant de participer.\n5. Retrait : demandez-le une fois les conditions de mise et de vérification remplies ; un premier retrait peut nécessiter un contrôle supplémentaire.",
  },
 },
 // J 组 2026-11-27：phemex 逐家覆盖（已核实事实；其余区走类别模板）。
 "phemex": {
  "zh-CN": {
   risk:
    "加密资产价格波动剧烈，可能出现大幅亏损；杠杆与合约交易会放大亏损，甚至损失全部本金。Phemex 于 2025 年 1 月曾发生约 8,500 万美元安全事件，请以官方说明与储备证明为准，谨慎评估平台风险。中心化平台存在运营、技术与合规风险，资产存放于平台期间由平台托管。请仅使用可承受损失的资金参与，并遵守所在地区的法律法规。",
  },
  "zh-TW": {
   risk:
    "加密資產價格波動劇烈，可能出現大幅虧損；槓桿與合約交易會放大虧損，甚至損失全部本金。Phemex 於 2025 年 1 月曾發生約 8,500 萬美元安全事件，請以官方說明與儲備證明為準，謹慎評估平台風險。中心化平台存在營運、技術與合規風險，資產存放於平台期間由平台託管。請僅使用可承受損失的資金參與，並遵守所在地區的法律法規。",
  },
  "en": {
   risk:
    "Crypto asset prices are highly volatile and can fall sharply; leveraged and futures trading magnify losses and can wipe out your entire principal. Phemex suffered a security incident of around $85 million in January 2025; judge the platform's risk carefully against the official statements and proof of reserves. Centralized platforms carry operational, technical and compliance risks, and assets held on the platform are in its custody. Only use funds you can afford to lose, and follow the laws of your region.",
  },
  "ko": {
   risk:
    "암호화폐 가격은 변동성이 매우 커 큰 손실이 발생할 수 있으며, 레버리지·선물 거래는 손실을 확대해 원금 전부를 잃을 수 있습니다. Phemex는 2025년 1월에 약 8,500만 달러 규모의 보안 사고를 겪었습니다. 공식 발표와 준비금 증명을 기준으로 플랫폼 리스크를 신중히 평가하세요. 중앙화 플랫폼에는 운영·기술·규제 리스크가 있으며, 플랫폼에 보관 중인 자산은 플랫폼이 수탁합니다. 잃어도 되는 자금으로만 참여하고 현지 법규를 준수하세요.",
  },
  "ja": {
   risk:
    "暗号資産の価格は変動が激しく、大きな損失が生じる可能性があります。レバレッジ・先物取引は損失を拡大し、元本の全額を失うこともあります。Phemexは2025年1月に約8,500万ドル規模のセキュリティインシデントを経験しました。公式発表と準備金証明を基に、プラットフォームのリスクを慎重に評価してください。中央集権型プラットフォームには運営・技術・コンプライアンス上のリスクがあり、預けた資産はプラットフォームが保管します。失ってもよい資金の範囲で参加し、お住まいの地域の法令を遵守してください。",
  },
  "ar": {
   risk:
    "أسعار الأصول المشفّرة شديدة التقلب وقد تتعرض لخسائر كبيرة؛ والتداول بالرافعة المالية والعقود الآجلة يضخّم الخسائر وقد يؤدي إلى خسارة كامل رأس المال. وقد تعرضت Phemex لحادث أمني بقيمة نحو 85 مليون دولار في يناير 2025؛ فقم بتقييم مخاطر المنصة بعناية استنادًا إلى البيانات الرسمية وإثبات الاحتياطيات. تحمل المنصات المركزية مخاطر تشغيلية وتقنية ومخاطر امتثال، وتكون الأصول المودعة لديها في عهدتها. استخدم فقط الأموال التي يمكنك تحمّل خسارتها، والتزم بقوانين منطقتك.",
  },
  "th": {
   risk:
    "ราคาสินทรัพย์คริปโทผันผวนรุนแรงและอาจขาดทุนหนัก การเทรดแบบเลเวอเรจและฟิวเจอร์สจะขยายผลขาดทุนและอาจทำให้เสียเงินต้นทั้งหมด Phemex เคยเกิดเหตุการณ์ด้านความปลอดภัยมูลค่าประมาณ 85 ล้านดอลลาร์ในเดือนมกราคม 2025 โปรดประเมินความเสี่ยงของแพลตฟอร์มอย่างรอบคอบโดยอ้างอิงประกาศทางการและหลักฐานเงินสำรอง แพลตฟอร์มแบบรวมศูนย์มีความเสี่ยงด้านการดำเนินงาน เทคโนโลยี และการปฏิบัติตามกฎระเบียบ และสินทรัพย์ที่ฝากไว้อยู่ภายใต้การดูแลของแพลตฟอร์ม โปรดใช้เฉพาะเงินที่พร้อมจะเสียได้ และปฏิบัติตามกฎหมายในพื้นที่ของคุณ",
  },
  "es": {
   risk:
    "Los precios de los criptoactivos son muy volátiles y pueden caer bruscamente; el trading con apalancamiento y los futuros amplifican las pérdidas y pueden acabar con todo el capital. Phemex sufrió un incidente de seguridad de unos 85 millones de dólares en enero de 2025; evalúa con cuidado el riesgo de la plataforma a partir de los comunicados oficiales y de la prueba de reservas. Las plataformas centralizadas conllevan riesgos operativos, técnicos y de cumplimiento, y los activos depositados quedan bajo su custodia. Usa solo fondos cuya pérdida puedas asumir y cumple la legislación de tu región.",
  },
  "fr": {
   risk:
    "Les prix des crypto-actifs sont très volatils et peuvent chuter fortement ; le trading à effet de levier et les contrats à terme amplifient les pertes et peuvent faire perdre l'intégralité du capital. Phemex a subi un incident de sécurité d'environ 85 millions de dollars en janvier 2025 ; évaluez soigneusement le risque de la plateforme à partir des communications officielles et de la preuve de réserves. Les plateformes centralisées comportent des risques opérationnels, techniques et de conformité, et les actifs déposés sont sous leur garde. N'utilisez que des fonds dont vous pouvez assumer la perte et respectez la législation de votre région.",
  },
  // ru（2026-11-30 俄语轮）：按专题淡化口径——中性短句，不写事件时间/金额/细节，不编造。
  ru: {
   risk:
    "Цены криптоактивов крайне волатильны, возможны крупные убытки; торговля с кредитным плечом и контрактами увеличивает убытки вплоть до потери всей суммы. Оценивайте надёжность платформы по официальным данным и соблюдайте законы вашего региона.",
  },
 },
};

/**
 * 类别共享模板：CEX / Chain DEX / Crypto Casino 各一套三区文本，全九语言；
 * J 组 2026-11-27 另增 Fun Web 三类（adult-video / sports-live / vpn，各九语言）。
 * ru 一期不译（2026-11-30 俄语轮决定，二期随内容走）：内层类型为
 * Partial<Record<Locale, …>>，ru 缺省时读路径（getTemplateSection /
 * getPlatformDetailSections）回退 en；事实性表述与九语言版一致。
 */
export const DETAIL_SECTION_TEMPLATES: Record<
 DetailSectionCategory,
 Partial<Record<Locale, Record<DetailSection, DetailSectionText>>>
> = {
 cex: {
  "zh-CN": {
   eligibility: {
    title: "参与条件",
    body: "1. 注册账号：使用邮箱或手机号注册，并开启安全验证。\n2. 身份验证：须完成平台要求的身份验证（KYC），方可入金与交易；各等级限额以官方页面为准。\n3. 年龄与地区：须达到当地成年年龄，且位于平台服务地区内；受限地区以官方条款为准，未核实的信息标注为待核实。\n4. 奖励领取（如有）：须满足奖励活动页注明的入金、交易等条件，具体以官方活动页面为准。",
   },
   guide: {
    title: "操作指引",
    body: "1. 注册账号并完成身份验证。\n2. 入金：通过法币通道或链上充值转入资产，确认到账后再交易。\n3. 交易：在交易页面选择交易对，下单前核对价格、数量与手续费。\n4. 提现：提现前确认地址与网络无误，首次提现建议先小额测试。\n5. 奖励（如有）：按奖励活动页的步骤操作，奖励到账与解锁条件以官方页面为准。",
   },
   risk: {
    title: "风险披露",
    body: "加密资产价格波动剧烈，可能出现大幅亏损；杠杆与合约交易会放大亏损，甚至损失全部本金。中心化平台存在运营、技术与合规风险，资产存放于平台期间由平台托管。请仅使用可承受损失的资金参与，并遵守所在地区的法律法规。",
   },
  },
  "zh-TW": {
   eligibility: {
    title: "參與條件",
    body: "1. 註冊帳號：使用電子郵件或手機號碼註冊，並開啟安全驗證。\n2. 身份驗證：須完成平台要求的身份驗證（KYC），方可入金與交易；各等級限額以官方頁面為準。\n3. 年齡與地區：須達到當地成年年齡，且位於平台服務地區內；受限地區以官方條款為準，未核實的資訊標註為待核實。\n4. 獎勵領取（如有）：須滿足獎勵活動頁註明的入金、交易等條件，具體以官方活動頁面為準。",
   },
   guide: {
    title: "操作指引",
    body: "1. 註冊帳號並完成身份驗證。\n2. 入金：通過法幣通道或鏈上充值轉入資產，確認到帳後再交易。\n3. 交易：在交易頁面選擇交易對，下單前核對價格、數量與手續費。\n4. 提現：提現前確認地址與網路無誤，首次提現建議先小額測試。\n5. 獎勵（如有）：按獎勵活動頁的步驟操作，獎勵到帳與解鎖條件以官方頁面為準。",
   },
   risk: {
    title: "風險披露",
    body: "加密資產價格波動劇烈，可能出現大幅虧損；槓桿與合約交易會放大虧損，甚至損失全部本金。中心化平台存在營運、技術與合規風險，資產存放於平台期間由平台託管。請僅使用可承受損失的資金參與，並遵守所在地區的法律法規。",
   },
  },
  en: {
   eligibility: {
    title: "Eligibility",
    body: "1. Sign up: register with an email address or phone number and turn on security verification.\n2. Identity verification: complete the platform's identity verification (KYC) before you can deposit and trade; limits for each level are per the official website.\n3. Age and region: you must be of legal age in your jurisdiction and located in a region the platform serves; restricted regions are per the official terms, and unverified details are marked as pending verification.\n4. Rewards (if any): meet the deposit, trading and other conditions stated on the official promotion page.",
   },
   guide: {
    title: "How to use",
    body: "1. Sign up and complete identity verification.\n2. Deposit: fund your account through a fiat channel or an on-chain deposit, and confirm the funds have arrived before trading.\n3. Trade: pick a trading pair and double-check the price, amount and fees before placing an order.\n4. Withdraw: confirm the address and network before withdrawing; test with a small amount first.\n5. Rewards (if any): follow the steps on the official promotion page; crediting and unlock conditions are per the official website.",
   },
   risk: {
    title: "Risk disclosure",
    body: "Crypto asset prices are highly volatile and can fall sharply; leveraged and futures trading magnify losses and can wipe out your entire principal. Centralized platforms carry operational, technical and compliance risks, and assets held on the platform are in its custody. Only use funds you can afford to lose, and follow the laws of your region.",
   },
  },
  ko: {
   eligibility: {
    title: "참여 조건",
    body: "1. 회원가입: 이메일 또는 휴대폰 번호로 가입하고 보안 인증을 설정하세요.\n2. 신원 인증: 입금과 거래를 하려면 플랫폼이 요구하는 신원 인증(KYC)을 완료해야 합니다. 등급별 한도는 공식 웹사이트를 기준으로 합니다.\n3. 연령 및 지역: 현지 법정 성년 연령 이상이어야 하며 플랫폼 서비스 지역 안에 있어야 합니다. 제한 지역은 공식 약관을 따르며, 확인되지 않은 정보는 확인 중으로 표시합니다.\n4. 보상(있는 경우): 공식 프로모션 페이지에 명시된 입금·거래 등 조건을 충족해야 합니다.",
   },
   guide: {
    title: "이용 방법",
    body: "1. 가입하고 신원 인증을 완료하세요.\n2. 입금: 법정화폐 채널 또는 온체인 입금으로 자산을 입금하고, 입금이 확인된 뒤 거래하세요.\n3. 거래: 거래 페이지에서 거래 쌍을 선택하고 주문 전에 가격·수량·수수료를 확인하세요.\n4. 출금: 출금 전에 주소와 네트워크를 확인하고, 첫 출금은 소액으로 테스트하는 것이 좋습니다.\n5. 보상(있는 경우): 공식 프로모션 페이지의 단계에 따라 진행하세요. 지급 및 잠금 해제 조건은 공식 웹사이트를 기준으로 합니다.",
   },
   risk: {
    title: "위험 고지",
    body: "암호화폐 가격은 변동성이 매우 커 큰 손실이 발생할 수 있으며, 레버리지·선물 거래는 손실을 확대해 원금 전부를 잃을 수 있습니다. 중앙화 플랫폼에는 운영·기술·규제 리스크가 있으며, 플랫폼에 보관 중인 자산은 플랫폼이 수탁합니다. 잃어도 되는 자금으로만 참여하고 현지 법규를 준수하세요.",
   },
  },
  ja: {
   eligibility: {
    title: "参加条件",
    body: "1. アカウント登録：メールアドレスまたは電話番号で登録し、セキュリティ認証を有効にしてください。\n2. 本人確認：入金・取引にはプラットフォーム所定の本人確認（KYC）の完了が必要です。各レベルの上限は公式サイトに準じます。\n3. 年齢と地域：お住まいの地域の成年年齢に達し、プラットフォームのサービス対象地域内である必要があります。制限地域は公式規約に準じ、未確認の情報は「確認中」と表示します。\n4. 特典（ある場合）：公式キャンペーンページに記載された入金・取引等の条件を満たす必要があります。",
   },
   guide: {
    title: "操作ガイド",
    body: "1. アカウントを登録し、本人確認を完了します。\n2. 入金：法定通貨チャネルまたはオンチェーン入金で資産を入金し、着金を確認してから取引します。\n3. 取引：取引ページで取引ペアを選び、注文前に価格・数量・手数料を確認します。\n4. 出金：出金前にアドレスとネットワークを確認し、初回は少額でテストすることをおすすめします。\n5. 特典（ある場合）：公式キャンペーンページの手順に従ってください。付与・解除条件は公式サイトに準じます。",
   },
   risk: {
    title: "リスク開示",
    body: "暗号資産の価格は変動が激しく、大きな損失が生じる可能性があります。レバレッジ・先物取引は損失を拡大し、元本の全額を失うこともあります。中央集権型プラットフォームには運営・技術・コンプライアンス上のリスクがあり、預けた資産はプラットフォームが保管します。失ってもよい資金の範囲で参加し、お住まいの地域の法令を遵守してください。",
   },
  },
  ar: {
   eligibility: {
    title: "شروط المشاركة",
    body: "1. التسجيل: سجّل باستخدام بريدك الإلكتروني أو رقم هاتفك وفعّل التحقق الأمني.\n2. التحقق من الهوية: يجب إكمال التحقق من الهوية (KYC) الذي تطلبه المنصة قبل الإيداع والتداول؛ وحدود كل مستوى وفق الموقع الرسمي.\n3. العمر والمنطقة: يجب أن تكون قد بلغت سن الرشد في منطقتك وأن تكون داخل منطقة خدمة المنصة؛ والمناطق المقيدة وفق الشروط الرسمية، وتُعلَّم المعلومات غير المؤكدة بأنها قيد التحقق.\n4. المكافآت (إن وجدت): يجب استيفاء شروط الإيداع والتداول وغيرها الواردة في صفحة العرض الرسمية.",
   },
   guide: {
    title: "دليل الاستخدام",
    body: "1. سجّل وأكمل التحقق من الهوية.\n2. الإيداع: موّل حسابك عبر قناة العملات الورقية أو إيداع على السلسلة، وتأكد من وصول الأموال قبل التداول.\n3. التداول: اختر زوج التداول وتحقّق من السعر والكمية والرسوم قبل تنفيذ الأمر.\n4. السحب: تحقّق من العنوان والشبكة قبل السحب، وجرّب مبلغًا صغيرًا أول مرة.\n5. المكافآت (إن وجدت): اتبع خطوات صفحة العرض الرسمية؛ وشروط الإضافة وفك القفل وفق الموقع الرسمي.",
   },
   risk: {
    title: "الإفصاح عن المخاطر",
    body: "أسعار الأصول المشفّرة شديدة التقلب وقد تتعرض لخسائر كبيرة؛ والتداول بالرافعة المالية والعقود الآجلة يضخّم الخسائر وقد يؤدي إلى خسارة كامل رأس المال. تحمل المنصات المركزية مخاطر تشغيلية وتقنية ومخاطر امتثال، وتكون الأصول المودعة لديها في عهدتها. استخدم فقط الأموال التي يمكنك تحمّل خسارتها، والتزم بقوانين منطقتك.",
   },
  },
  th: {
   eligibility: {
    title: "เงื่อนไขการเข้าร่วม",
    body: "1. สมัครบัญชี: ลงทะเบียนด้วยอีเมลหรือเบอร์โทรศัพท์ และเปิดการยืนยันความปลอดภัย\n2. ยืนยันตัวตน: ต้องยืนยันตัวตน (KYC) ตามที่แพลตฟอร์มกำหนดก่อนจึงจะฝากและเทรดได้ วงเงินแต่ละระดับเป็นไปตามเว็บไซต์ทางการ\n3. อายุและภูมิภาค: ต้องบรรลุนิติภาวะตามกฎหมายท้องถิ่นและอยู่ในภูมิภาคที่แพลตฟอร์มให้บริการ ภูมิภาคที่ถูกจำกัดเป็นไปตามข้อกำหนดทางการ ข้อมูลที่ยังไม่ยืนยันจะแสดงว่าอยู่ระหว่างตรวจสอบ\n4. รางวัล (ถ้ามี): ต้องทำตามเงื่อนไขการฝาก การเทรด และอื่น ๆ ที่ระบุไว้ในหน้ากิจกรรมทางการ",
   },
   guide: {
    title: "วิธีใช้งาน",
    body: "1. สมัครบัญชีและยืนยันตัวตนให้เรียบร้อย\n2. ฝากเงิน: เติมเงินผ่านช่องทางเงินเฟียตหรือโอนออนเชน และยืนยันว่าเงินเข้าแล้วก่อนเทรด\n3. เทรด: เลือกคู่เทรดในหน้าซื้อขาย และตรวจสอบราคา จำนวน และค่าธรรมเนียมก่อนส่งคำสั่ง\n4. ถอนเงิน: ตรวจสอบที่อยู่และเครือข่ายก่อนถอน การถอนครั้งแรกแนะนำให้ทดสอบด้วยยอดเล็กก่อน\n5. รางวัล (ถ้ามี): ทำตามขั้นตอนในหน้ากิจกรรมทางการ เงื่อนไขการรับและปลดล็อกรางวัลเป็นไปตามเว็บไซต์ทางการ",
   },
   risk: {
    title: "การเปิดเผยความเสี่ยง",
    body: "ราคาสินทรัพย์คริปโทผันผวนรุนแรงและอาจขาดทุนหนัก การเทรดแบบเลเวอเรจและฟิวเจอร์สจะขยายผลขาดทุนและอาจทำให้เสียเงินต้นทั้งหมด แพลตฟอร์มแบบรวมศูนย์มีความเสี่ยงด้านการดำเนินงาน เทคโนโลยี และการปฏิบัติตามกฎระเบียบ และสินทรัพย์ที่ฝากไว้อยู่ภายใต้การดูแลของแพลตฟอร์ม โปรดใช้เฉพาะเงินที่พร้อมจะเสียได้ และปฏิบัติตามกฎหมายในพื้นที่ของคุณ",
   },
  },
  es: {
   eligibility: {
    title: "Requisitos",
    body: "1. Registro: regístrate con un correo electrónico o un número de teléfono y activa la verificación de seguridad.\n2. Verificación de identidad: completa la verificación de identidad (KYC) que exige la plataforma antes de depositar y operar; los límites de cada nivel son los del sitio web oficial.\n3. Edad y región: debes tener la mayoría de edad legal en tu jurisdicción y estar en una región donde la plataforma preste servicio; las regiones restringidas son las de las condiciones oficiales, y los datos sin verificar se marcan como pendientes de verificación.\n4. Recompensas (si las hay): cumple las condiciones de depósito, operaciones y demás indicadas en la página oficial de la promoción.",
   },
   guide: {
    title: "Guía de uso",
    body: "1. Regístrate y completa la verificación de identidad.\n2. Depósito: ingresa fondos por un canal de moneda fiduciaria o con un depósito en cadena, y confirma que llegaron antes de operar.\n3. Operaciones: elige un par de trading y revisa el precio, la cantidad y las comisiones antes de enviar la orden.\n4. Retiro: confirma la dirección y la red antes de retirar; prueba primero con un importe pequeño.\n5. Recompensas (si las hay): sigue los pasos de la página oficial de la promoción; las condiciones de abono y desbloqueo son las del sitio web oficial.",
   },
   risk: {
    title: "Advertencia de riesgos",
    body: "Los precios de los criptoactivos son muy volátiles y pueden caer bruscamente; el trading con apalancamiento y los futuros amplifican las pérdidas y pueden acabar con todo el capital. Las plataformas centralizadas conllevan riesgos operativos, técnicos y de cumplimiento, y los activos depositados quedan bajo su custodia. Usa solo fondos cuya pérdida puedas asumir y cumple la legislación de tu región.",
   },
  },
  fr: {
   eligibility: {
    title: "Conditions de participation",
    body: "1. Inscription : inscrivez-vous avec une adresse e-mail ou un numéro de téléphone et activez la vérification de sécurité.\n2. Vérification d'identité : effectuez la vérification d'identité (KYC) exigée par la plateforme avant de déposer et de trader ; les plafonds de chaque niveau sont ceux du site officiel.\n3. Âge et région : vous devez avoir l'âge légal dans votre juridiction et vous trouver dans une région desservie par la plateforme ; les régions restreintes sont celles des conditions officielles, et les informations non vérifiées sont marquées comme en attente de vérification.\n4. Récompenses (le cas échéant) : remplissez les conditions de dépôt, de trading et autres indiquées sur la page officielle de l'offre.",
   },
   guide: {
    title: "Guide d'utilisation",
    body: "1. Inscrivez-vous et effectuez la vérification d'identité.\n2. Dépôt : alimentez votre compte via un canal en monnaie fiduciaire ou un dépôt on-chain, et confirmez la réception des fonds avant de trader.\n3. Trading : choisissez une paire et vérifiez le prix, le montant et les frais avant de passer l'ordre.\n4. Retrait : vérifiez l'adresse et le réseau avant de retirer ; testez d'abord avec un petit montant.\n5. Récompenses (le cas échéant) : suivez les étapes de la page officielle de l'offre ; les conditions de versement et de déblocage sont celles du site officiel.",
   },
   risk: {
    title: "Divulgation des risques",
    body: "Les prix des crypto-actifs sont très volatils et peuvent chuter fortement ; le trading à effet de levier et les contrats à terme amplifient les pertes et peuvent faire perdre l'intégralité du capital. Les plateformes centralisées comportent des risques opérationnels, techniques et de conformité, et les actifs déposés sont sous leur garde. N'utilisez que des fonds dont vous pouvez assumer la perte et respectez la législation de votre région.",
   },
  },
 },
 dex: {
  "zh-CN": {
   eligibility: {
    title: "参与条件",
    body: "1. 钱包：须自备兼容的加密钱包，无需在平台注册账号。\n2. 资产与网络：钱包中须持有对应链的资产，以及少量原生代币用于支付 Gas 费。\n3. 身份验证：去中心化交易一般不要求 KYC，但聚合器或法币通道可能另有要求，以实际页面为准。\n4. 地区：部分前端界面可能对个别地区受限，以官方说明为准；未核实的信息标注为待核实。",
   },
   guide: {
    title: "操作指引",
    body: "1. 连接钱包：在官方页面连接钱包，核对网址与合约地址，谨防钓鱼网站。\n2. 选择交易对与数量，并设置可接受的滑点。\n3. 在钱包内确认 Gas 费后签名；首次使用某代币须先授权合约额度。\n4. 等待链上确认；交易失败时 Gas 费一般不退还。\n5. 钱包类应用：请离线备份助记词或私钥，切勿截图或发给任何人。",
   },
   risk: {
    title: "风险披露",
    body: "去中心化交易为非托管模式，资产由用户自行保管，助记词或私钥丢失无法找回。智能合约存在漏洞与被攻击风险；新发行代币可能流动性不足、价格被操纵，甚至存在跑路风险。链上交易不可逆，滑点与 Gas 费会随网络拥堵变化。请先小额测试，核对合约地址后再大额操作。",
   },
  },
  "zh-TW": {
   eligibility: {
    title: "參與條件",
    body: "1. 錢包：須自備相容的加密錢包，無需在平台註冊帳號。\n2. 資產與網路：錢包中須持有對應鏈的資產，以及少量原生代幣用於支付 Gas 費。\n3. 身份驗證：去中心化交易一般不要求 KYC，但聚合器或法幣通道可能另有要求，以實際頁面為準。\n4. 地區：部分前端介面可能對個別地區受限，以官方說明為準；未核實的資訊標註為待核實。",
   },
   guide: {
    title: "操作指引",
    body: "1. 連接錢包：在官方頁面連接錢包，核對網址與合約地址，謹防釣魚網站。\n2. 選擇交易對與數量，並設定可接受的滑點。\n3. 在錢包內確認 Gas 費後簽名；首次使用某代幣須先授權合約額度。\n4. 等待鏈上確認；交易失敗時 Gas 費一般不退還。\n5. 錢包類應用：請離線備份助記詞或私鑰，切勿截圖或發給任何人。",
   },
   risk: {
    title: "風險披露",
    body: "去中心化交易為非託管模式，資產由用戶自行保管，助記詞或私鑰遺失無法找回。智能合約存在漏洞與被攻擊風險；新發行代幣可能流動性不足、價格被操縱，甚至存在跑路風險。鏈上交易不可逆，滑點與 Gas 費會隨網路壅塞變化。請先小額測試，核對合約地址後再大額操作。",
   },
  },
  en: {
   eligibility: {
    title: "Eligibility",
    body: "1. Wallet: bring your own compatible crypto wallet; no platform account is needed.\n2. Assets and network: your wallet must hold assets on the relevant chain, plus a small amount of the native token to pay gas fees.\n3. Identity verification: decentralized trading generally does not require KYC, though aggregators or fiat on-ramps may have their own requirements — see the actual page.\n4. Region: some front-ends may restrict certain regions; see the official notes, and unverified details are marked as pending verification.",
   },
   guide: {
    title: "How to use",
    body: "1. Connect your wallet on the official page, and double-check the URL and contract address to avoid phishing sites.\n2. Choose a trading pair and amount, and set an acceptable slippage.\n3. Confirm the gas fee in your wallet and sign; the first time you use a token you must first approve the contract allowance.\n4. Wait for on-chain confirmation; gas fees are generally not refunded if a transaction fails.\n5. Wallet apps: back up your seed phrase or private key offline, and never screenshot it or send it to anyone.",
   },
   risk: {
    title: "Risk disclosure",
    body: "Decentralized trading is non-custodial: you hold your own assets, and a lost seed phrase or private key cannot be recovered. Smart contracts carry bug and exploit risks; newly issued tokens may have thin liquidity, manipulated prices, or even be rug pulls. On-chain transactions are irreversible, and slippage and gas fees vary with network congestion. Test with a small amount first and verify the contract address before moving larger sums.",
   },
  },
  ko: {
   eligibility: {
    title: "참여 조건",
    body: "1. 지갑: 호환되는 암호화폐 지갑을 직접 준비하세요. 플랫폼 계정은 필요하지 않습니다.\n2. 자산 및 네트워크: 지갑에 해당 체인의 자산과 가스비로 사용할 소량의 네이티브 토큰이 있어야 합니다.\n3. 신원 인증: 탈중앙화 거래는 일반적으로 KYC를 요구하지 않지만, 애그리게이터나 법정화폐 온램프는 별도 요구사항이 있을 수 있으니 실제 페이지를 확인하세요.\n4. 지역: 일부 프런트엔드는 특정 지역을 제한할 수 있습니다. 공식 안내를 확인하고, 확인되지 않은 정보는 확인 중으로 표시합니다.",
   },
   guide: {
    title: "이용 방법",
    body: "1. 공식 페이지에서 지갑을 연결하고, 피싱 사이트를 피하기 위해 URL과 컨트랙트 주소를 다시 확인하세요.\n2. 거래 쌍과 수량을 선택하고 허용 가능한 슬리피지를 설정하세요.\n3. 지갑에서 가스비를 확인한 뒤 서명하세요. 토큰을 처음 사용할 때는 컨트랙트 허용 한도를 먼저 승인해야 합니다.\n4. 온체인 확인을 기다리세요. 거래가 실패해도 가스비는 일반적으로 환불되지 않습니다.\n5. 지갑 앱: 시드 구문 또는 개인 키는 오프라인으로 백업하고, 스크린샷을 찍거나 타인에게 보내지 마세요.",
   },
   risk: {
    title: "위험 고지",
    body: "탈중앙화 거래는 비수탁 방식입니다. 자산은 본인이 직접 보관하며, 시드 구문이나 개인 키를 잃으면 복구할 수 없습니다. 스마트 컨트랙트에는 취약점과 해킹 위험이 있으며, 신규 발행 토큰은 유동성이 부족하거나 가격이 조작되거나 러그풀 위험이 있습니다. 온체인 거래는 되돌릴 수 없으며, 슬리피지와 가스비는 네트워크 혼잡도에 따라 달라집니다. 먼저 소액으로 테스트하고 컨트랙트 주소를 확인한 뒤 큰 금액을 움직이세요.",
   },
  },
  ja: {
   eligibility: {
    title: "参加条件",
    body: "1. ウォレット：対応する暗号資産ウォレットを自分で用意してください。プラットフォームのアカウント登録は不要です。\n2. 資産とネットワーク：ウォレットには対象チェーンの資産と、ガス代用の少量のネイティブトークンが必要です。\n3. 本人確認：分散型取引では一般にKYCは不要ですが、アグリゲーターや法定通貨のオンランプでは別途要件がある場合があります。実際のページをご確認ください。\n4. 地域：一部のフロントエンドでは特定地域が制限される場合があります。公式の案内をご確認ください。未確認の情報は「確認中」と表示します。",
   },
   guide: {
    title: "操作ガイド",
    body: "1. 公式ページでウォレットを接続し、フィッシングサイトを避けるためURLとコントラクトアドレスを確認します。\n2. 取引ペアと数量を選び、許容できるスリッページを設定します。\n3. ウォレットでガス代を確認して署名します。トークンを初めて使う際は、コントラクトの利用限度額を先に承認する必要があります。\n4. オンチェーンの承認を待ちます。取引に失敗してもガス代は通常返金されません。\n5. ウォレットアプリ：シードフレーズや秘密鍵はオフラインでバックアップし、スクリーンショットを撮ったり他人に送ったりしないでください。",
   },
   risk: {
    title: "リスク開示",
    body: "分散型取引は非カストディ型です。資産はユーザー自身が保管し、シードフレーズや秘密鍵を紛失すると復旧できません。スマートコントラクトには脆弱性や攻撃のリスクがあり、新規発行トークンは流動性不足や価格操作、ラグプルのおそれがあります。オンチェーン取引は取り消せず、スリッページとガス代はネットワークの混雑状況で変動します。まず少額でテストし、コントラクトアドレスを確認してから大きな金額を動かしてください。",
   },
  },
  ar: {
   eligibility: {
    title: "شروط المشاركة",
    body: "1. المحفظة: جهّز محفظة عملات مشفّرة متوافقة بنفسك؛ ولا حاجة لحساب على المنصة.\n2. الأصول والشبكة: يجب أن تحتوي محفظتك على أصول السلسلة المعنية، وكمية صغيرة من العملة الأصلية لدفع رسوم الغاز.\n3. التحقق من الهوية: التداول اللامركزي لا يتطلب KYC عادةً، لكن المجمّعات أو بوابات العملات الورقية قد تكون لها متطلبات خاصة — راجع الصفحة الفعلية.\n4. المنطقة: قد تقيّد بعض الواجهات مناطق معينة؛ راجع الملاحظات الرسمية، وتُعلَّم المعلومات غير المؤكدة بأنها قيد التحقق.",
   },
   guide: {
    title: "دليل الاستخدام",
    body: "1. اربط محفظتك على الصفحة الرسمية، وتحقّق من الرابط وعنوان العقد لتجنب مواقع التصيد.\n2. اختر زوج التداول والكمية، وحدّد انزلاقًا سعريًا مقبولًا.\n3. أكّد رسوم الغاز في محفظتك ووقّع؛ وعند استخدام عملة لأول مرة يجب أولًا اعتماد حد العقد.\n4. انتظر التأكيد على السلسلة؛ ورسوم الغاز لا تُسترد عادةً إذا فشلت المعاملة.\n5. تطبيقات المحافظ: احتفظ بنسخة احتياطية من عبارة الاسترداد أو المفتاح الخاص دون اتصال بالإنترنت، ولا تلتقط لها لقطة شاشة ولا ترسلها لأي شخص.",
   },
   risk: {
    title: "الإفصاح عن المخاطر",
    body: "التداول اللامركزي غير وصائي: تحتفظ بأصولك بنفسك، وعبارة الاسترداد أو المفتاح الخاص المفقود لا يمكن استرجاعه. تحمل العقود الذكية مخاطر الثغرات والاختراق؛ وقد تعاني العملات حديثة الإصدار من سيولة ضعيفة أو تلاعب بالأسعار أو حتى خطر الانسحاب المفاجئ (rug pull). معاملات السلسلة لا رجعة فيها، ويتغير الانزلاق السعري ورسوم الغاز مع ازدحام الشبكة. جرّب مبلغًا صغيرًا أولًا وتحقّق من عنوان العقد قبل تحويل مبالغ أكبر.",
   },
  },
  th: {
   eligibility: {
    title: "เงื่อนไขการเข้าร่วม",
    body: "1. กระเป๋าเงิน: เตรียมกระเป๋าเงินคริปโทที่รองรับด้วยตนเอง ไม่ต้องสมัครบัญชีบนแพลตฟอร์ม\n2. สินทรัพย์และเครือข่าย: กระเป๋าต้องมีสินทรัพย์บนเชนที่เกี่ยวข้อง และโทเคนหลักจำนวนเล็กน้อยสำหรับจ่ายค่า Gas\n3. ยืนยันตัวตน: การเทรดแบบกระจายศูนย์โดยทั่วไปไม่ต้องใช้ KYC แต่ตัวรวบรวมหรือช่องทางเงินเฟียตอาจมีข้อกำหนดเพิ่มเติม โปรดดูหน้าจริง\n4. ภูมิภาค: ส่วนหน้าบางส่วนอาจจำกัดบางภูมิภาค โปรดดูประกาศทางการ ข้อมูลที่ยังไม่ยืนยันจะแสดงว่าอยู่ระหว่างตรวจสอบ",
   },
   guide: {
    title: "วิธีใช้งาน",
    body: "1. เชื่อมต่อกระเป๋าเงินในหน้าเว็บไซต์ทางการ และตรวจสอบ URL กับที่อยู่สัญญาเพื่อหลีกเลี่ยงเว็บฟิชชิง\n2. เลือกคู่เทรดและจำนวน พร้อมตั้งค่า Slippage ที่ยอมรับได้\n3. ยืนยันค่า Gas ในกระเป๋าแล้วลงนาม การใช้โทเคนครั้งแรกต้องอนุมัติวงเงินของสัญญาก่อน\n4. รอการยืนยันบนเชน หากธุรกรรมล้มเหลว โดยทั่วไปค่า Gas จะไม่ได้รับคืน\n5. แอปกระเป๋าเงิน: สำรอง Seed Phrase หรือ Private Key แบบออฟไลน์ ห้ามแคปหน้าจอหรือส่งให้ผู้อื่น",
   },
   risk: {
    title: "การเปิดเผยความเสี่ยง",
    body: "การเทรดแบบกระจายศูนย์เป็นแบบไม่ฝากทรัพย์สินไว้กับตัวกลาง คุณดูแลสินทรัพย์เอง หาก Seed Phrase หรือ Private Key หายจะกู้คืนไม่ได้ สัญญาอัจฉริยะมีความเสี่ยงจากช่องโหว่และการโจมตี โทเคนที่ออกใหม่อาจมีสภาพคล่องต่ำ ราคาถูกปั่น หรือเสี่ยง Rug Pull ธุรกรรมบนเชนย้อนกลับไม่ได้ และ Slippage กับค่า Gas จะเปลี่ยนตามความแออัดของเครือข่าย โปรดทดสอบด้วยยอดเล็กก่อน และตรวจสอบที่อยู่สัญญาก่อนโอนยอดใหญ่",
   },
  },
  es: {
   eligibility: {
    title: "Requisitos",
    body: "1. Cartera: trae tu propia cartera de criptomonedas compatible; no necesitas una cuenta en la plataforma.\n2. Activos y red: tu cartera debe tener activos de la cadena correspondiente y una pequeña cantidad del token nativo para pagar el gas.\n3. Verificación de identidad: el trading descentralizado por lo general no exige KYC, aunque los agregadores o las rampas de fiat pueden tener sus propios requisitos; consulta la página real.\n4. Región: algunas interfaces pueden restringir ciertas regiones; consulta las notas oficiales, y los datos sin verificar se marcan como pendientes de verificación.",
   },
   guide: {
    title: "Guía de uso",
    body: "1. Conecta tu cartera en la página oficial y verifica la URL y la dirección del contrato para evitar sitios de phishing.\n2. Elige un par de trading y una cantidad, y fija un deslizamiento aceptable.\n3. Confirma la comisión de gas en tu cartera y firma; la primera vez que uses un token debes aprobar antes el límite del contrato.\n4. Espera la confirmación en cadena; las comisiones de gas no suelen reembolsarse si la transacción falla.\n5. Apps de cartera: guarda tu frase semilla o clave privada sin conexión y nunca la captures en pantalla ni la compartas con nadie.",
   },
   risk: {
    title: "Advertencia de riesgos",
    body: "El trading descentralizado es no custodiado: tú guardas tus activos, y una frase semilla o clave privada perdida no se puede recuperar. Los contratos inteligentes conllevan riesgos de errores y exploits; los tokens recién emitidos pueden tener poca liquidez, precios manipulados o incluso ser un rug pull. Las transacciones en cadena son irreversibles, y el deslizamiento y el gas varían con la congestión de la red. Prueba primero con un importe pequeño y verifica la dirección del contrato antes de mover sumas mayores.",
   },
  },
  fr: {
   eligibility: {
    title: "Conditions de participation",
    body: "1. Portefeuille : apportez votre propre portefeuille crypto compatible ; aucun compte sur la plateforme n'est nécessaire.\n2. Actifs et réseau : votre portefeuille doit contenir des actifs de la chaîne concernée, ainsi qu'une petite quantité du token natif pour payer le gaz.\n3. Vérification d'identité : le trading décentralisé n'exige généralement pas de KYC, même si les agrégateurs ou les rampes fiat peuvent avoir leurs propres exigences ; consultez la page concernée.\n4. Région : certaines interfaces peuvent restreindre des régions ; consultez les notes officielles, et les informations non vérifiées sont marquées comme en attente de vérification.",
   },
   guide: {
    title: "Guide d'utilisation",
    body: "1. Connectez votre portefeuille sur la page officielle et vérifiez l'URL et l'adresse du contrat pour éviter les sites d'hameçonnage.\n2. Choisissez une paire et un montant, puis définissez un slippage acceptable.\n3. Confirmez les frais de gaz dans votre portefeuille et signez ; la première utilisation d'un token exige d'abord d'approuver la limite du contrat.\n4. Attendez la confirmation on-chain ; les frais de gaz ne sont généralement pas remboursés en cas d'échec de la transaction.\n5. Applications de portefeuille : sauvegardez votre phrase de récupération ou clé privée hors ligne, et ne la capturez jamais en image ni ne la communiquez à quiconque.",
   },
   risk: {
    title: "Divulgation des risques",
    body: "Le trading décentralisé est non dépositaire : vous conservez vos actifs, et une phrase de récupération ou une clé privée perdue ne peut pas être récupérée. Les contrats intelligents comportent des risques de failles et d'exploits ; les tokens nouvellement émis peuvent manquer de liquidité, voir leur prix manipulé, voire s'avérer être un rug pull. Les transactions on-chain sont irréversibles, et le slippage ainsi que les frais de gaz varient avec la congestion du réseau. Testez d'abord avec un petit montant et vérifiez l'adresse du contrat avant de déplacer des sommes plus importantes.",
   },
  },
 },
 casino: {
  "zh-CN": {
   eligibility: {
    title: "参与条件",
    body: "1. 年龄：仅限 18 岁及以上用户参与，未成年人不得注册与投注。\n2. 注册与验证：须注册账号，部分平台要求完成身份验证方可提现。\n3. 地区限制：部分国家与地区禁止在线博彩，服务范围以官方条款为准；受限地区用户不得参与。\n4. 奖励：奖励与免费旋转等须满足流水、投注额等条件，具体以官方活动页面为准。",
   },
   guide: {
    title: "操作指引",
    body: "1. 注册账号并完成身份验证。\n2. 入金：选择支持的加密货币充值，确认最低入金与到账时间。\n3. 选择游戏或投注项目，下注前确认赔率与投注额。\n4. 奖励：按活动页步骤领取，留意流水要求与有效期。\n5. 提现：满足流水与验证要求后申请提现，首次提现可能需要额外审核。",
   },
   risk: {
    title: "风险披露",
    body: "博彩具有成瘾性与高亏损风险，可能损失全部投注资金，请理性参与、量力而行。加密资产价格波动会影响投注资金的实际价值。奖励通常附带流水要求，未达要求前奖金与相关盈利可能无法提现。未成年人与受限地区用户不得参与；如出现无法自控的情况，请使用平台的自我限制工具或寻求专业帮助。",
   },
  },
  "zh-TW": {
   eligibility: {
    title: "參與條件",
    body: "1. 年齡：僅限 18 歲及以上用戶參與，未成年人不得註冊與投注。\n2. 註冊與驗證：須註冊帳號，部分平台要求完成身份驗證方可提現。\n3. 地區限制：部分國家與地區禁止線上博彩，服務範圍以官方條款為準；受限地區用戶不得參與。\n4. 獎勵：獎勵與免費旋轉等須滿足流水、投注額等條件，具體以官方活動頁面為準。",
   },
   guide: {
    title: "操作指引",
    body: "1. 註冊帳號並完成身份驗證。\n2. 入金：選擇支援的加密貨幣充值，確認最低入金與到帳時間。\n3. 選擇遊戲或投注項目，下注前確認賠率與投注額。\n4. 獎勵：按活動頁步驟領取，留意流水要求與有效期。\n5. 提現：滿足流水與驗證要求後申請提現，首次提現可能需要額外審核。",
   },
   risk: {
    title: "風險披露",
    body: "博彩具有成癮性與高虧損風險，可能損失全部投注資金，請理性參與、量力而行。加密資產價格波動會影響投注資金的實際價值。獎勵通常附帶流水要求，未達要求前獎金與相關盈利可能無法提現。未成年人與受限地區用戶不得參與；如出現無法自控的情況，請使用平台的自我限制工具或尋求專業幫助。",
   },
  },
  en: {
   eligibility: {
    title: "Eligibility",
    body: "1. Age: only users aged 18 or older may take part; minors may not register or bet.\n2. Registration and verification: you must create an account, and some platforms require identity verification before withdrawals.\n3. Regional limits: online gambling is prohibited in some countries and regions; the service area is per the official terms, and users in restricted regions may not take part.\n4. Rewards: bonuses, free spins and similar offers require wagering, betting volume or other conditions — see the official promotion page.",
   },
   guide: {
    title: "How to use",
    body: "1. Create an account and complete identity verification.\n2. Deposit: top up with a supported cryptocurrency, and check the minimum deposit and arrival time.\n3. Pick a game or betting market, and confirm the odds and stake before placing a bet.\n4. Rewards: claim them by following the promotion page, and note the wagering requirements and expiry.\n5. Withdraw: apply once the wagering and verification requirements are met; a first withdrawal may need extra review.",
   },
   risk: {
    title: "Risk disclosure",
    body: "Gambling is addictive and carries a high risk of loss — you may lose your entire stake. Please play responsibly and within your means. Crypto price swings affect the real value of your stake. Bonuses usually carry wagering requirements: bonus funds and related winnings may not be withdrawable until they are met. Minors and users in restricted regions may not take part; if you feel unable to stay in control, use the platform's self-limit tools or seek professional help.",
   },
  },
  ko: {
   eligibility: {
    title: "참여 조건",
    body: "1. 연령: 만 18세 이상만 참여할 수 있으며, 미성년자는 가입과 베팅이 불가합니다.\n2. 가입 및 인증: 계정을 만들어야 하며, 일부 플랫폼은 출금 전 신원 인증을 요구합니다.\n3. 지역 제한: 일부 국가와 지역에서는 온라인 도박이 금지됩니다. 서비스 지역은 공식 약관을 따르며, 제한 지역 사용자는 참여할 수 없습니다.\n4. 보상: 보너스·무료 스핀 등은 베팅 요건, 베팅액 등 조건을 충족해야 하며, 자세한 내용은 공식 프로모션 페이지를 확인하세요.",
   },
   guide: {
    title: "이용 방법",
    body: "1. 계정을 만들고 신원 인증을 완료하세요.\n2. 입금: 지원하는 암호화폐로 충전하고 최소 입금액과 입금 소요 시간을 확인하세요.\n3. 게임이나 베팅 종목을 선택하고, 베팅 전에 배당률과 베팅 금액을 확인하세요.\n4. 보상: 프로모션 페이지의 단계에 따라 수령하고, 베팅 요건과 유효기간을 확인하세요.\n5. 출금: 베팅 요건과 인증 요건을 충족한 뒤 출금을 신청하세요. 첫 출금은 추가 심사가 필요할 수 있습니다.",
   },
   risk: {
    title: "위험 고지",
    body: "도박은 중독성과 높은 손실 위험이 있으며, 베팅 금액 전부를 잃을 수 있습니다. 책임감 있게, 감당할 수 있는 범위 내에서 참여하세요. 암호화폐 가격 변동은 베팅 자금의 실제 가치에 영향을 줍니다. 보너스에는 보통 베팅 요건이 붙으며, 요건을 충족하기 전에는 보너스와 관련 당첨금을 출금할 수 없습니다. 미성년자와 제한 지역 사용자는 참여할 수 없습니다. 스스로 통제하기 어렵다고 느껴지면 플랫폼의 자기 제한 도구를 이용하거나 전문가의 도움을 받으세요.",
   },
  },
  ja: {
   eligibility: {
    title: "参加条件",
    body: "1. 年齢：18歳以上のユーザーのみ参加できます。未成年者は登録・ベットできません。\n2. 登録と認証：アカウントの作成が必要で、一部のプラットフォームでは出金前に本人確認が求められます。\n3. 地域制限：一部の国・地域ではオンラインギャンブルが禁止されています。サービス対象地域は公式規約に準じ、制限地域のユーザーは参加できません。\n4. 特典：ボーナスやフリースピン等には賭け条件・ベット額などの条件があり、詳細は公式キャンペーンページをご確認ください。",
   },
   guide: {
    title: "操作ガイド",
    body: "1. アカウントを作成し、本人確認を完了します。\n2. 入金：対応する暗号資産でチャージし、最低入金額と着金時間を確かめます。\n3. ゲームやベット対象を選び、ベット前にオッズとベット額を確認します。\n4. 特典：キャンペーンページの手順で受け取り、賭け条件と有効期限に注意します。\n5. 出金：賭け条件と認証要件を満たしてから出金を申請します。初回出金は追加審査が必要な場合があります。",
   },
   risk: {
    title: "リスク開示",
    body: "ギャンブルには依存性と高い損失リスクがあり、ベット資金の全額を失う可能性があります。責任を持って、無理のない範囲でご参加ください。暗号資産の価格変動はベット資金の実質価値に影響します。ボーナスには通常賭け条件が付き、条件を満たすまでボーナスと関連する勝利金は出金できません。未成年者と制限地域のユーザーは参加できません。自制が難しいと感じた場合は、プラットフォームの自己制限ツールを利用するか、専門機関にご相談ください。",
   },
  },
  ar: {
   eligibility: {
    title: "شروط المشاركة",
    body: "1. العمر: يُسمح بالمشاركة فقط لمن هم في سن 18 عامًا أو أكثر؛ ولا يجوز للقاصرين التسجيل أو المراهنة.\n2. التسجيل والتحقق: يجب إنشاء حساب، وتشترط بعض المنصات إكمال التحقق من الهوية قبل السحب.\n3. القيود الإقليمية: المقامرة عبر الإنترنت محظورة في بعض البلدان والمناطق؛ ونطاق الخدمة وفق الشروط الرسمية، ولا يجوز للمستخدمين في المناطق المقيدة المشاركة.\n4. المكافآت: تتطلب المكافآت واللفات المجانية وما شابهها استيفاء متطلبات الرهان وحجم المراهنة وغيرها — راجع صفحة العرض الرسمية.",
   },
   guide: {
    title: "دليل الاستخدام",
    body: "1. أنشئ حسابًا وأكمل التحقق من الهوية.\n2. الإيداع: اشحن رصيدك بعملة مشفّرة مدعومة، وتحقّق من الحد الأدنى للإيداع ووقت الوصول.\n3. اختر لعبة أو سوق مراهنة، وتأكد من الاحتمالات وقيمة الرهان قبل المراهنة.\n4. المكافآت: احصل عليها باتباع خطوات صفحة العرض، وانتبه إلى متطلبات الرهان وتاريخ الانتهاء.\n5. السحب: قدّم طلبًا بعد استيفاء متطلبات الرهان والتحقق؛ وقد يحتاج السحب الأول إلى مراجعة إضافية.",
   },
   risk: {
    title: "الإفصاح عن المخاطر",
    body: "المقامرة إدمانية وتنطوي على خطر خسارة مرتفع — وقد تخسر كامل مبلغ رهانك. العب بمسؤولية وفي حدود إمكانياتك. تؤثر تقلبات أسعار العملات المشفّرة في القيمة الحقيقية لمبلغ رهانك. تحمل المكافآت عادةً متطلبات رهان: فقد لا تكون أموال المكافأة والأرباح المرتبطة بها قابلة للسحب قبل استيفائها. لا يجوز للقاصرين والمستخدمين في المناطق المقيدة المشاركة؛ وإذا شعرت بعدم القدرة على ضبط النفس، فاستخدم أدوات التقييد الذاتي في المنصة أو اطلب مساعدة مختصة.",
   },
  },
  th: {
   eligibility: {
    title: "เงื่อนไขการเข้าร่วม",
    body: "1. อายุ: เฉพาะผู้ที่มีอายุ 18 ปีขึ้นไปเท่านั้นที่เข้าร่วมได้ ผู้เยาว์ห้ามสมัครและเดิมพัน\n2. สมัครและยืนยันตัวตน: ต้องสร้างบัญชี และบางแพลตฟอร์มกำหนดให้ยืนยันตัวตนก่อนถอนเงิน\n3. ข้อจำกัดด้านภูมิภาค: การพนันออนไลน์ถูกห้ามในบางประเทศและภูมิภาค ขอบเขตการให้บริการเป็นไปตามข้อกำหนดทางการ ผู้ใช้ในภูมิภาคที่ถูกจำกัดห้ามเข้าร่วม\n4. รางวัล: โบนัส ฟรีสปิน และข้อเสนออื่น ๆ ต้องทำตามเงื่อนไขยอดเทิร์น ยอดเดิมพัน และอื่น ๆ โปรดดูหน้ากิจกรรมทางการ",
   },
   guide: {
    title: "วิธีใช้งาน",
    body: "1. สร้างบัญชีและยืนยันตัวตนให้เรียบร้อย\n2. ฝากเงิน: เติมเงินด้วยคริปโทที่รองรับ และตรวจสอบยอดฝากขั้นต่ำกับเวลาที่เงินเข้า\n3. เลือกเกมหรือตลาดเดิมพัน และยืนยันอัตราต่อรองกับยอดเดิมพันก่อนวางเดิมพัน\n4. รางวัล: รับตามขั้นตอนในหน้ากิจกรรม และดูข้อกำหนดยอดเทิร์นกับวันหมดอายุ\n5. ถอนเงิน: ยื่นขอถอนหลังทำตามข้อกำหนดยอดเทิร์นและการยืนยันแล้ว การถอนครั้งแรกอาจต้องตรวจสอบเพิ่มเติม",
   },
   risk: {
    title: "การเปิดเผยความเสี่ยง",
    body: "การพนันมีความเสี่ยงติดและเสี่ยงขาดทุนสูง คุณอาจเสียเงินเดิมพันทั้งหมด โปรดเล่นอย่างมีความรับผิดชอบและตามกำลังของตนเอง ความผันผวนของราคาคริปโทส่งผลต่อมูลค่าที่แท้จริงของเงินเดิมพัน โบนัสมักมีข้อกำหนดยอดเทิร์น เงินโบนัสและเงินรางวัลที่เกี่ยวข้องอาจถอนไม่ได้จนกว่าจะทำตามเงื่อนไขครบ ผู้เยาว์และผู้ใช้ในภูมิภาคที่ถูกจำกัดห้ามเข้าร่วม หากรู้สึกควบคุมตนเองไม่ได้ โปรดใช้เครื่องมือจำกัดตนเองของแพลตฟอร์มหรือขอความช่วยเหลือจากผู้เชี่ยวชาญ",
   },
  },
  es: {
   eligibility: {
    title: "Requisitos",
    body: "1. Edad: solo pueden participar usuarios de 18 años o más; los menores no pueden registrarse ni apostar.\n2. Registro y verificación: debes crear una cuenta, y algunas plataformas exigen verificación de identidad antes de los retiros.\n3. Límites regionales: el juego en línea está prohibido en algunos países y regiones; el área de servicio es la de las condiciones oficiales, y los usuarios de regiones restringidas no pueden participar.\n4. Recompensas: los bonos, giros gratis y ofertas similares exigen requisitos de apuesta, volumen apostado u otras condiciones; consulta la página oficial de la promoción.",
   },
   guide: {
    title: "Guía de uso",
    body: "1. Crea una cuenta y completa la verificación de identidad.\n2. Depósito: recarga con una criptomoneda admitida y revisa el depósito mínimo y el tiempo de llegada.\n3. Elige un juego o mercado de apuestas y confirma las cuotas y la apuesta antes de apostar.\n4. Recompensas: reclámalas siguiendo la página de la promoción y ten en cuenta los requisitos de apuesta y la caducidad.\n5. Retiro: solicítalo cuando cumplas los requisitos de apuesta y verificación; el primer retiro puede necesitar una revisión adicional.",
   },
   risk: {
    title: "Advertencia de riesgos",
    body: "El juego es adictivo y conlleva un alto riesgo de pérdida: puedes perder toda tu apuesta. Juega con responsabilidad y dentro de tus posibilidades. La volatilidad de las criptomonedas afecta al valor real de tu apuesta. Los bonos suelen llevar requisitos de apuesta: los fondos del bono y las ganancias asociadas pueden no ser retirables hasta cumplirlos. Los menores y los usuarios de regiones restringidas no pueden participar; si sientes que pierdes el control, usa las herramientas de autolimitación de la plataforma o busca ayuda profesional.",
   },
  },
  fr: {
   eligibility: {
    title: "Conditions de participation",
    body: "1. Âge : seuls les utilisateurs de 18 ans ou plus peuvent participer ; les mineurs ne peuvent ni s'inscrire ni parier.\n2. Inscription et vérification : vous devez créer un compte, et certaines plateformes exigent une vérification d'identité avant les retraits.\n3. Limites régionales : les jeux d'argent en ligne sont interdits dans certains pays et régions ; la zone de service est celle des conditions officielles, et les utilisateurs des régions restreintes ne peuvent pas participer.\n4. Récompenses : les bonus, tours gratuits et offres similaires exigent des conditions de mise, de volume parié ou autres ; consultez la page officielle de l'offre.",
   },
   guide: {
    title: "Guide d'utilisation",
    body: "1. Créez un compte et effectuez la vérification d'identité.\n2. Dépôt : rechargez avec une cryptomonnaie prise en charge et vérifiez le dépôt minimum et le délai de réception.\n3. Choisissez un jeu ou un marché de paris et confirmez les cotes et la mise avant de parier.\n4. Récompenses : réclamez-les en suivant la page de l'offre, en tenant compte des conditions de mise et de la date d'expiration.\n5. Retrait : demandez-le une fois les conditions de mise et de vérification remplies ; un premier retrait peut nécessiter un contrôle supplémentaire.",
   },
   risk: {
    title: "Divulgation des risques",
    body: "Le jeu est addictif et comporte un risque élevé de perte : vous pouvez perdre l'intégralité de votre mise. Jouez de manière responsable et selon vos moyens. La volatilité des cryptomonnaies affecte la valeur réelle de votre mise. Les bonus sont généralement assortis de conditions de mise : les fonds bonus et les gains associés peuvent ne pas être retirables avant leur accomplissement. Les mineurs et les utilisateurs des régions restreintes ne peuvent pas participer ; si vous sentez que vous perdez le contrôle, utilisez les outils d'autolimitation de la plateforme ou demandez l'aide d'un professionnel.",
   },
  },
 },
 "adult-video": {
  "zh-CN": {
   eligibility: {
    title: "参与条件",
    body: "1. 年龄：仅限 18 岁及以上成年人使用，未成年人不得访问与使用。\n2. 地区：成人内容在部分国家与地区受限或被禁止，使用前请确认当地法律法规。\n3. 账号：多数内容无需注册即可观看；注册账号（如提供）须年满 18 岁。\n4. 合规：本站仅收录面向成年人的合法内容，严禁任何非法内容。",
   },
   guide: {
    title: "操作指引",
    body: "1. 打开官方页面，选择分类或使用搜索找到想观看的内容。\n2. 无需注册即可观看多数视频；注册账号可使用收藏等附加功能（如提供）。\n3. 部分站点提供付费订阅（如 Premium），价格与权益以官方页面为准。\n4. 观看时请注意隐私保护，避免在公共设备上登录个人账号。",
   },
   risk: {
    title: "风险披露",
    body: "成人内容仅面向 18 岁及以上成年人，未成年人不得访问。请遵守当地法律法规，成人内容在部分地区受限或被禁止。观看时请注意保护个人隐私与设备安全，勿向任何人提供个人敏感信息；如遇疑似非法内容，请通过官方渠道举报。本站仅作导航与介绍，不对第三方站点的具体内容负责。",
   },
  },
  "zh-TW": {
   eligibility: {
    title: "參與條件",
    body: "1. 年齡：僅限 18 歲及以上成年人使用，未成年人不得訪問與使用。\n2. 地區：成人內容在部分國家與地區受限或被禁止，使用前請確認當地法律法規。\n3. 帳號：多數內容無需註冊即可觀看；註冊帳號（如提供）須年滿 18 歲。\n4. 合規：本站僅收錄面向成年人的合法內容，嚴禁任何非法內容。",
   },
   guide: {
    title: "操作指引",
    body: "1. 打開官方頁面，選擇分類或使用搜尋找到想觀看的內容。\n2. 無需註冊即可觀看多數影片；註冊帳號可使用收藏等附加功能（如提供）。\n3. 部分站點提供付費訂閱（如 Premium），價格與權益以官方頁面為準。\n4. 觀看時請注意隱私保護，避免在公共設備上登入個人帳號。",
   },
   risk: {
    title: "風險披露",
    body: "成人內容僅面向 18 歲及以上成年人，未成年人不得訪問。請遵守當地法律法規，成人內容在部分地區受限或被禁止。觀看時請注意保護個人隱私與設備安全，勿向任何人提供個人敏感資訊；如遇疑似非法內容，請通過官方管道舉報。本站僅作導航與介紹，不對第三方站點的具體內容負責。",
   },
  },
  "en": {
   eligibility: {
    title: "Eligibility",
    body: "1. Age: adults only (18+). Minors may not access or use this site.\n2. Region: adult content is restricted or prohibited in some countries and regions; check your local laws before use.\n3. Account: most content is viewable without registration; registering an account (where offered) requires you to be 18 or older.\n4. Compliance: this site only lists lawful content intended for adults; any illegal content is strictly prohibited.",
   },
   guide: {
    title: "How to use",
    body: "1. Open the official page and pick a category or use search to find what you want to watch.\n2. Most videos can be watched without registration; a registered account unlocks extra features such as favorites (where offered).\n3. Some sites offer paid subscriptions (such as Premium); prices and benefits are per the official website.\n4. Protect your privacy while watching, and avoid signing in to personal accounts on shared devices.",
   },
   risk: {
    title: "Risk disclosure",
    body: "Adult content is for adults aged 18 and over only; minors may not access it. Follow your local laws: adult content is restricted or prohibited in some regions. Protect your personal privacy and device security while watching, and never share sensitive personal information with anyone. If you come across content that appears illegal, report it through the official channel. This site only provides navigation and introductions and is not responsible for the specific content of third-party sites.",
   },
  },
  "ko": {
   eligibility: {
    title: "참여 조건",
    body: "1. 연령: 성인 전용(18+)입니다. 미성년자는 접근하거나 이용할 수 없습니다.\n2. 지역: 성인 콘텐츠는 일부 국가와 지역에서 제한되거나 금지되어 있습니다. 이용하기 전에 현지 법규를 확인하세요.\n3. 계정: 대부분의 콘텐츠는 가입 없이 시청할 수 있습니다. 계정 등록(제공되는 경우)은 만 18세 이상이어야 합니다.\n4. 규정 준수: 본 사이트는 성인을 대상으로 한 합법적인 콘텐츠만 소개하며, 불법 콘텐츠는 엄격히 금지됩니다.",
   },
   guide: {
    title: "이용 방법",
    body: "1. 공식 페이지를 열고 카테고리를 선택하거나 검색을 이용해 보고 싶은 콘텐츠를 찾으세요.\n2. 대부분의 동영상은 가입 없이 시청할 수 있습니다. 계정을 등록하면 즐겨찾기 등 추가 기능을 이용할 수 있습니다(제공되는 경우).\n3. 일부 사이트는 유료 구독(예: Premium)을 제공합니다. 가격과 혜택은 공식 웹사이트를 기준으로 합니다.\n4. 시청 시 개인정보 보호에 유의하고, 공용 기기에서 개인 계정에 로그인하지 마세요.",
   },
   risk: {
    title: "위험 고지",
    body: "성인 콘텐츠는 만 18세 이상 성인만을 대상으로 하며, 미성년자는 접근할 수 없습니다. 현지 법규를 준수하세요. 성인 콘텐츠는 일부 지역에서 제한되거나 금지되어 있습니다. 시청 시 개인정보와 기기 보안을 보호하고, 민감한 개인정보를 누구에게도 제공하지 마세요. 불법으로 보이는 콘텐츠를 발견하면 공식 채널을 통해 신고하세요. 본 사이트는 안내와 소개만을 제공하며, 제3자 사이트의 구체적인 콘텐츠에 대해 책임지지 않습니다.",
   },
  },
  "ja": {
   eligibility: {
    title: "参加条件",
    body: "1. 年齢：成人専用（18+）です。未成年者はアクセス・利用できません。\n2. 地域：アダルトコンテンツは一部の国・地域で制限または禁止されています。利用前に現地の法令を確認してください。\n3. アカウント：ほとんどのコンテンツは登録なしで視聴できます。アカウント登録（提供されている場合）は18歳以上であることが必要です。\n4. コンプライアンス：本サイトは成人向けの合法的なコンテンツのみを紹介し、違法なコンテンツは厳禁です。",
   },
   guide: {
    title: "操作ガイド",
    body: "1. 公式ページを開き、カテゴリを選ぶか検索を使って見たいコンテンツを探します。\n2. ほとんどの動画は登録なしで視聴できます。アカウントを登録すると、お気に入りなどの追加機能が利用できます（提供されている場合）。\n3. 一部のサイトでは有料サブスクリプション（Premiumなど）を提供しています。料金と特典は公式サイトに準じます。\n4. 視聴中はプライバシー保護に注意し、共用デバイスで個人アカウントにログインしないでください。",
   },
   risk: {
    title: "リスク開示",
    body: "アダルトコンテンツは18歳以上の成人のみを対象とし、未成年者はアクセスできません。現地の法令を遵守してください。アダルトコンテンツは一部の地域で制限または禁止されています。視聴中は個人のプライバシーとデバイスの安全を守り、機微な個人情報を誰にも提供しないでください。違法と思われるコンテンツを見つけた場合は、公式の窓口から通報してください。本サイトは案内と紹介のみを行い、第三者サイトの具体的なコンテンツについて責任を負いません。",
   },
  },
  "ar": {
   eligibility: {
    title: "شروط المشاركة",
    body: "1. العمر: للبالغين فقط (18+). لا يجوز للقاصرين الوصول إلى هذا الموقع أو استخدامه.\n2. المنطقة: المحتوى الخاص بالبالغين مقيد أو محظور في بعض البلدان والمناطق؛ تحقق من القوانين المحلية قبل الاستخدام.\n3. الحساب: معظم المحتوى قابل للمشاهدة دون تسجيل؛ ويتطلب تسجيل حساب (حيثما كان متاحًا) أن تكون في سن 18 عامًا أو أكثر.\n4. الامتثال: يعرض هذا الموقع فقط المحتوى القانوني المخصص للبالغين؛ ويُحظر تمامًا أي محتوى غير قانوني.",
   },
   guide: {
    title: "دليل الاستخدام",
    body: "1. افتح الصفحة الرسمية واختر فئة أو استخدم البحث للعثور على ما تريد مشاهدته.\n2. يمكن مشاهدة معظم الفيديوهات دون تسجيل؛ ويتيح الحساب المسجل مزايا إضافية مثل المفضلة (حيثما كانت متاحة).\n3. تقدم بعض المواقع اشتراكات مدفوعة (مثل Premium)؛ والأسعار والمزايا وفق الموقع الرسمي.\n4. احمِ خصوصيتك أثناء المشاهدة، وتجنب تسجيل الدخول إلى حساباتك الشخصية على الأجهزة المشتركة.",
   },
   risk: {
    title: "الإفصاح عن المخاطر",
    body: "المحتوى الخاص بالبالغين مخصص للبالغين من سن 18 عامًا فأكثر فقط؛ ولا يجوز للقاصرين الوصول إليه. التزم بالقوانين المحلية: فالمحتوى الخاص بالبالغين مقيد أو محظور في بعض المناطق. احمِ خصوصيتك الشخصية وأمن جهازك أثناء المشاهدة، ولا تشارك أي معلومات شخصية حساسة مع أي شخص. وإذا صادفت محتوى يبدو غير قانوني، فأبلغ عنه عبر القناة الرسمية. يقدم هذا الموقع الإرشاد والتعريف فقط، ولا يتحمل مسؤولية المحتوى المحدد لمواقع الطرف الثالث.",
   },
  },
  "th": {
   eligibility: {
    title: "เงื่อนไขการเข้าร่วม",
    body: "1. อายุ: สำหรับผู้ใหญ่เท่านั้น (18+) ผู้เยาว์ห้ามเข้าถึงและใช้งานเว็บไซต์นี้\n2. ภูมิภาค: เนื้อหาสำหรับผู้ใหญ่ถูกจำกัดหรือห้ามในบางประเทศและภูมิภาค โปรดตรวจสอบกฎหมายท้องถิ่นก่อนใช้งาน\n3. บัญชี: เนื้อหาส่วนใหญ่รับชมได้โดยไม่ต้องสมัคร การสมัครบัญชี (ถ้ามี) ต้องมีอายุ 18 ปีขึ้นไป\n4. การปฏิบัติตามกฎหมาย: เว็บไซต์นี้แนะนำเฉพาะเนื้อหาที่ถูกกฎหมายสำหรับผู้ใหญ่เท่านั้น ห้ามเนื้อหาผิดกฎหมายโดยเด็ดขาด",
   },
   guide: {
    title: "วิธีใช้งาน",
    body: "1. เปิดหน้าเว็บไซต์ทางการ เลือกหมวดหมู่หรือใช้การค้นหาเพื่อหาเนื้อหาที่ต้องการรับชม\n2. วิดีโอส่วนใหญ่รับชมได้โดยไม่ต้องสมัคร การสมัครบัญชีจะปลดล็อกฟีเจอร์เพิ่มเติม เช่น รายการโปรด (ถ้ามี)\n3. บางเว็บไซต์มีบริการสมัครสมาชิกแบบชำระเงิน (เช่น Premium) ราคาและสิทธิประโยชน์เป็นไปตามเว็บไซต์ทางการ\n4. โปรดระวังความเป็นส่วนตัวขณะรับชม และหลีกเลี่ยงการเข้าสู่ระบบบัญชีส่วนตัวบนอุปกรณ์สาธารณะ",
   },
   risk: {
    title: "การเปิดเผยความเสี่ยง",
    body: "เนื้อหาสำหรับผู้ใหญ่มีไว้สำหรับผู้ที่มีอายุ 18 ปีขึ้นไปเท่านั้น ผู้เยาว์ห้ามเข้าถึง โปรดปฏิบัติตามกฎหมายท้องถิ่น เนื้อหาสำหรับผู้ใหญ่ถูกจำกัดหรือห้ามในบางภูมิภาค ขณะรับชมโปรดปกป้องความเป็นส่วนตัวและความปลอดภัยของอุปกรณ์ อย่าให้ข้อมูลส่วนบุคคลที่ละเอียดอ่อนแก่ผู้ใด หากพบเนื้อหาที่ดูเหมือนผิดกฎหมาย โปรดรายงานผ่านช่องทางทางการ เว็บไซต์นี้ให้ข้อมูลนำทางและแนะนำเท่านั้น ไม่รับผิดชอบต่อเนื้อหาเฉพาะของเว็บไซต์บุคคลที่สาม",
   },
  },
  "es": {
   eligibility: {
    title: "Requisitos",
    body: "1. Edad: solo para adultos (18+). Los menores no pueden acceder a este sitio ni usarlo.\n2. Región: el contenido para adultos está restringido o prohibido en algunos países y regiones; consulta las leyes locales antes de usarlo.\n3. Cuenta: la mayoría del contenido se puede ver sin registrarse; registrar una cuenta (donde se ofrezca) exige tener 18 años o más.\n4. Cumplimiento: este sitio solo recoge contenido lícito dirigido a adultos; cualquier contenido ilegal está estrictamente prohibido.",
   },
   guide: {
    title: "Guía de uso",
    body: "1. Abre la página oficial y elige una categoría o usa la búsqueda para encontrar lo que quieres ver.\n2. La mayoría de los vídeos se pueden ver sin registrarse; una cuenta registrada desbloquea funciones adicionales, como favoritos (donde se ofrezcan).\n3. Algunos sitios ofrecen suscripciones de pago (como Premium); los precios y beneficios son los del sitio web oficial.\n4. Protege tu privacidad mientras miras y evita iniciar sesión en cuentas personales en dispositivos compartidos.",
   },
   risk: {
    title: "Advertencia de riesgos",
    body: "El contenido para adultos es solo para mayores de 18 años; los menores no pueden acceder a él. Respeta las leyes locales: el contenido para adultos está restringido o prohibido en algunas regiones. Protege tu privacidad personal y la seguridad de tu dispositivo mientras miras, y no compartas nunca información personal sensible con nadie. Si encuentras contenido que parezca ilegal, denúncialo por el canal oficial. Este sitio solo ofrece navegación e introducciones y no se responsabiliza del contenido concreto de los sitios de terceros.",
   },
  },
  "fr": {
   eligibility: {
    title: "Conditions de participation",
    body: "1. Âge : réservé aux adultes (18+). Les mineurs ne peuvent ni accéder à ce site ni l'utiliser.\n2. Région : le contenu pour adultes est restreint ou interdit dans certains pays et régions ; vérifiez la législation locale avant utilisation.\n3. Compte : la plupart des contenus sont visibles sans inscription ; créer un compte (lorsque c'est proposé) exige d'avoir 18 ans ou plus.\n4. Conformité : ce site ne recense que des contenus licites destinés aux adultes ; tout contenu illégal est strictement interdit.",
   },
   guide: {
    title: "Guide d'utilisation",
    body: "1. Ouvrez la page officielle et choisissez une catégorie ou utilisez la recherche pour trouver ce que vous voulez regarder.\n2. La plupart des vidéos sont visibles sans inscription ; un compte inscrit débloque des fonctions supplémentaires, comme les favoris (lorsque c'est proposé).\n3. Certains sites proposent des abonnements payants (comme Premium) ; les prix et avantages sont ceux du site officiel.\n4. Protégez votre vie privée pendant le visionnage et évitez de vous connecter à vos comptes personnels sur des appareils partagés.",
   },
   risk: {
    title: "Divulgation des risques",
    body: "Le contenu pour adultes est réservé aux adultes de 18 ans et plus ; les mineurs ne peuvent pas y accéder. Respectez la législation locale : le contenu pour adultes est restreint ou interdit dans certaines régions. Protégez votre vie privée et la sécurité de votre appareil pendant le visionnage, et ne communiquez jamais d'informations personnelles sensibles à qui que ce soit. Si vous tombez sur un contenu qui semble illégal, signalez-le par le canal officiel. Ce site ne fournit que de la navigation et des présentations et n'est pas responsable du contenu précis des sites tiers.",
   },
  },
 },
 "sports-live": {
  "zh-CN": {
   eligibility: {
    title: "参与条件",
    body: "1. 观看：无需注册即可观看多数直播；部分场次或功能可能需要注册账号。\n2. 免费试用（如提供）：新用户按官方页面验证邮箱或 Telegram 可获得免费试用，具体时长以官方页面为准。\n3. 订阅：试用结束后如需继续观看，须按官方页面订阅相应套餐，价格与权益以官方页面为准。\n4. 地区：部分赛事直播可能因转播权原因在个别地区受限，以官方说明为准。",
   },
   guide: {
    title: "操作指引",
    body: "1. 打开官方页面，选择想观看的体育赛事与直播源。\n2. 新用户按官方页面完成验证（如验证邮箱或 Telegram）以领取免费试用。\n3. 选择多语种直播源观看；如遇卡顿，可切换线路或检查网络连接。\n4. 试用结束前请在官方页面确认订阅方式与是否自动续费，避免产生非预期扣费。",
   },
   risk: {
    title: "风险披露",
    body: "体育赛事直播的转播权归赛事方与版权方所有，请仅通过官方渠道观看，勿使用盗版来源。免费试用与订阅的价格、时长与续费规则以官方页面为准，订阅前请确认是否自动续费。网络状况会影响直播流畅度；请遵守当地法律法规。",
   },
  },
  "zh-TW": {
   eligibility: {
    title: "參與條件",
    body: "1. 觀看：無需註冊即可觀看多數直播；部分場次或功能可能需要註冊帳號。\n2. 免費試用（如提供）：新用戶按官方頁面驗證電子郵件或 Telegram 可獲得免費試用，具體時長以官方頁面為準。\n3. 訂閱：試用結束後如需繼續觀看，須按官方頁面訂閱相應套餐，價格與權益以官方頁面為準。\n4. 地區：部分賽事直播可能因轉播權原因在個別地區受限，以官方說明為準。",
   },
   guide: {
    title: "操作指引",
    body: "1. 打開官方頁面，選擇想觀看的體育賽事與直播源。\n2. 新用戶按官方頁面完成驗證（如驗證電子郵件或 Telegram）以領取免費試用。\n3. 選擇多語種直播源觀看；如遇卡頓，可切換線路或檢查網路連接。\n4. 試用結束前請在官方頁面確認訂閱方式與是否自動續費，避免產生非預期扣費。",
   },
   risk: {
    title: "風險披露",
    body: "體育賽事直播的轉播權歸賽事方與版權方所有，請僅通過官方管道觀看，勿使用盜版來源。免費試用與訂閱的價格、時長與續費規則以官方頁面為準，訂閱前請確認是否自動續費。網路狀況會影響直播流暢度；請遵守當地法律法規。",
   },
  },
  "en": {
   eligibility: {
    title: "Eligibility",
    body: "1. Watching: most live streams can be watched without registration; some matches or features may require an account.\n2. Free trial (where offered): new users can get a free trial by verifying an email address or Telegram as stated on the official page; the exact duration is per the official page.\n3. Subscription: after the trial ends, continued watching requires a subscription to the relevant plan on the official page; prices and benefits are per the official page.\n4. Region: some event streams may be restricted in certain regions for broadcasting-rights reasons, per the official notes.",
   },
   guide: {
    title: "How to use",
    body: "1. Open the official page and choose the sports event and stream source you want to watch.\n2. New users should complete the verification stated on the official page (such as verifying an email address or Telegram) to claim the free trial.\n3. Pick a multilingual stream source to watch; if playback stutters, switch lines or check your network connection.\n4. Before the trial ends, confirm the subscription method and whether it auto-renews on the official page, to avoid unexpected charges.",
   },
   risk: {
    title: "Risk disclosure",
    body: "Broadcasting rights for live sports belong to the event organizers and rights holders. Please watch only through official channels and do not use pirated sources. The price, duration and renewal rules of free trials and subscriptions are per the official page; confirm whether auto-renewal applies before subscribing. Network conditions affect streaming smoothness. Please follow your local laws and regulations.",
   },
  },
  "ko": {
   eligibility: {
    title: "참여 조건",
    body: "1. 시청: 대부분의 생중계는 가입 없이 시청할 수 있습니다. 일부 경기나 기능은 계정이 필요할 수 있습니다.\n2. 무료 체험(제공되는 경우): 신규 사용자는 공식 페이지에 안내된 대로 이메일 또는 Telegram을 인증하면 무료 체험을 이용할 수 있습니다. 정확한 기간은 공식 페이지를 기준으로 합니다.\n3. 구독: 체험이 끝난 뒤 계속 시청하려면 공식 페이지에서 해당 요금제를 구독해야 합니다. 가격과 혜택은 공식 페이지를 기준으로 합니다.\n4. 지역: 일부 경기 중계는 중계권 문제로 특정 지역에서 제한될 수 있습니다. 공식 안내를 기준으로 합니다.",
   },
   guide: {
    title: "이용 방법",
    body: "1. 공식 페이지를 열고 보고 싶은 스포츠 경기와 중계 소스를 선택하세요.\n2. 신규 사용자는 공식 페이지에 안내된 인증(이메일 또는 Telegram 인증)을 완료해 무료 체험을 받으세요.\n3. 다국어 중계 소스를 선택해 시청하세요. 끊김이 발생하면 회선을 바꾸거나 네트워크 연결을 확인하세요.\n4. 체험이 끝나기 전에 공식 페이지에서 구독 방법과 자동 갱신 여부를 확인해 예상치 못한 요금이 발생하지 않도록 하세요.",
   },
   risk: {
    title: "위험 고지",
    body: "스포츠 생중계의 중계권은 대회 주최 측과 권리자에게 있습니다. 공식 채널을 통해서만 시청하고 불법 복제 소스를 이용하지 마세요. 무료 체험과 구독의 가격·기간·갱신 규칙은 공식 페이지를 기준으로 하며, 구독 전에 자동 갱신 여부를 확인하세요. 네트워크 상태에 따라 중계가 원활하지 않을 수 있습니다. 현지 법규를 준수해 주세요.",
   },
  },
  "ja": {
   eligibility: {
    title: "参加条件",
    body: "1. 視聴：ほとんどのライブ配信は登録なしで視聴できます。一部の試合や機能ではアカウントが必要な場合があります。\n2. 無料トライアル（提供されている場合）：新規ユーザーは公式ページの案内に従い、メールアドレスまたはTelegramを認証することで無料トライアルを利用できます。具体的な期間は公式ページに準じます。\n3. サブスクリプション：トライアル終了後に引き続き視聴するには、公式ページで該当プランを購読する必要があります。料金と特典は公式ページに準じます。\n4. 地域：一部の大会中継は放映権の関係で特定の地域で制限される場合があります。公式の案内に準じます。",
   },
   guide: {
    title: "操作ガイド",
    body: "1. 公式ページを開き、見たいスポーツの試合と配信ソースを選びます。\n2. 新規ユーザーは公式ページの案内に従い、認証（メールアドレスまたはTelegramの認証）を完了して無料トライアルを受け取ります。\n3. 多言語の配信ソースを選んで視聴します。カクつく場合は回線を切り替えるか、ネットワーク接続を確認します。\n4. トライアル終了前に、公式ページで購読方法と自動更新の有無を確認し、予期せぬ課金を避けてください。",
   },
   risk: {
    title: "リスク開示",
    body: "スポーツライブ配信の放映権は大会主催者と権利者に帰属します。公式チャネルからのみ視聴し、海賊版ソースは利用しないでください。無料トライアルとサブスクリプションの料金・期間・更新ルールは公式ページに準じます。購読前に自動更新の有無を確認してください。ネットワーク状況により配信がスムーズでない場合があります。現地の法令を遵守してください。",
   },
  },
  "ar": {
   eligibility: {
    title: "شروط المشاركة",
    body: "1. المشاهدة: يمكن مشاهدة معظم البثوث المباشرة دون تسجيل؛ وقد تتطلب بعض المباريات أو المزايا حسابًا.\n2. التجربة المجانية (حيثما كانت متاحة): يمكن للمستخدمين الجدد الحصول على تجربة مجانية عبر التحقق من البريد الإلكتروني أو Telegram وفق ما هو موضح في الصفحة الرسمية؛ والمدة الدقيقة وفق الصفحة الرسمية.\n3. الاشتراك: بعد انتهاء التجربة، تتطلب مواصلة المشاهدة الاشتراك في الخطة المناسبة عبر الصفحة الرسمية؛ والأسعار والمزايا وفق الصفحة الرسمية.\n4. المنطقة: قد تكون بعض بثوث الفعاليات مقيدة في مناطق معينة لأسباب تتعلق بحقوق البث، وفق الملاحظات الرسمية.",
   },
   guide: {
    title: "دليل الاستخدام",
    body: "1. افتح الصفحة الرسمية واختر الحدث الرياضي ومصدر البث الذي تريد مشاهدته.\n2. على المستخدمين الجدد إكمال التحقق الموضح في الصفحة الرسمية (مثل التحقق من البريد الإلكتروني أو Telegram) للحصول على التجربة المجانية.\n3. اختر مصدر بث متعدد اللغات للمشاهدة؛ وإذا حدث تقطيع، فبدّل الخط أو تحقق من اتصالك بالشبكة.\n4. قبل انتهاء التجربة، تأكد من طريقة الاشتراك وما إذا كان يتجدد تلقائيًا عبر الصفحة الرسمية، لتجنب رسوم غير متوقعة.",
   },
   risk: {
    title: "الإفصاح عن المخاطر",
    body: "تعود حقوق بث الرياضة المباشرة إلى منظمي الفعاليات وأصحاب الحقوق. يُرجى المشاهدة عبر القنوات الرسمية فقط وعدم استخدام مصادر مقرصنة. أسعار التجارب المجانية والاشتراكات ومددها وقواعد تجديدها وفق الصفحة الرسمية؛ وتأكد مما إذا كان التجديد التلقائي ساريًا قبل الاشتراك. تؤثر حالة الشبكة في سلاسة البث. يُرجى الالتزام بالقوانين واللوائح المحلية.",
   },
  },
  "th": {
   eligibility: {
    title: "เงื่อนไขการเข้าร่วม",
    body: "1. การรับชม: ถ่ายทอดสดส่วนใหญ่รับชมได้โดยไม่ต้องสมัคร บางแมตช์หรือฟีเจอร์อาจต้องใช้บัญชี\n2. ทดลองใช้ฟรี (ถ้ามี): ผู้ใช้ใหม่สามารถรับสิทธิ์ทดลองใช้ฟรีได้โดยยืนยันอีเมลหรือ Telegram ตามที่ระบุไว้ในหน้าเว็บไซต์ทางการ ระยะเวลาที่แน่ชัดเป็นไปตามหน้าเว็บไซต์ทางการ\n3. การสมัครสมาชิก: หลังทดลองใช้หมด หากต้องการรับชมต่อต้องสมัครแพ็กเกจที่เกี่ยวข้องในหน้าเว็บไซต์ทางการ ราคาและสิทธิประโยชน์เป็นไปตามหน้าเว็บไซต์ทางการ\n4. ภูมิภาค: การถ่ายทอดสดบางรายการอาจถูกจำกัดในบางภูมิภาคด้วยเหตุผลด้านลิขสิทธิ์การถ่ายทอด โปรดดูประกาศทางการ",
   },
   guide: {
    title: "วิธีใช้งาน",
    body: "1. เปิดหน้าเว็บไซต์ทางการ เลือกการแข่งขันกีฬาและแหล่งถ่ายทอดสดที่ต้องการรับชม\n2. ผู้ใช้ใหม่ทำการยืนยันตามที่ระบุไว้ในหน้าเว็บไซต์ทางการ (เช่น ยืนยันอีเมลหรือ Telegram) เพื่อรับสิทธิ์ทดลองใช้ฟรี\n3. เลือกแหล่งถ่ายทอดสดหลายภาษาเพื่อรับชม หากกระตุกให้ลองเปลี่ยนสายสัญญาณหรือตรวจสอบการเชื่อมต่อเครือข่าย\n4. ก่อนทดลองใช้หมด โปรดยืนยันวิธีการสมัครสมาชิกและการต่ออายุอัตโนมัติในหน้าเว็บไซต์ทางการ เพื่อหลีกเลี่ยงค่าใช้จ่ายที่ไม่คาดคิด",
   },
   risk: {
    title: "การเปิดเผยความเสี่ยง",
    body: "ลิขสิทธิ์การถ่ายทอดสดกีฬาทางโทรทัศน์เป็นของฝ่ายจัดการแข่งขันและผู้ถือลิขสิทธิ์ โปรดรับชมผ่านช่องทางทางการเท่านั้น อย่าใช้แหล่งที่ละเมิดลิขสิทธิ์ ราคา ระยะเวลา และกฎการต่ออายุของการทดลองใช้ฟรีและการสมัครสมาชิกเป็นไปตามหน้าเว็บไซต์ทางการ โปรดยืนยันว่ามีการต่ออายุอัตโนมัติหรือไม่ก่อนสมัครสมาชิก สภาพเครือข่ายส่งผลต่อความลื่นไหลของการถ่ายทอดสด โปรดปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น",
   },
  },
  "es": {
   eligibility: {
    title: "Requisitos",
    body: "1. Visualización: la mayoría de las retransmisiones en directo se pueden ver sin registrarse; algunos partidos o funciones pueden requerir una cuenta.\n2. Prueba gratuita (donde se ofrezca): los nuevos usuarios pueden obtener una prueba gratuita verificando un correo electrónico o Telegram, según se indique en la página oficial; la duración exacta es la de la página oficial.\n3. Suscripción: al terminar la prueba, para seguir viendo hay que suscribirse al plan correspondiente en la página oficial; los precios y beneficios son los de la página oficial.\n4. Región: algunas retransmisiones pueden estar restringidas en ciertas regiones por motivos de derechos de emisión, según las notas oficiales.",
   },
   guide: {
    title: "Guía de uso",
    body: "1. Abre la página oficial y elige el evento deportivo y la fuente de retransmisión que quieres ver.\n2. Los nuevos usuarios deben completar la verificación indicada en la página oficial (como verificar un correo electrónico o Telegram) para obtener la prueba gratuita.\n3. Elige una fuente multilingüe para ver el evento; si la reproducción se entrecorta, cambia de línea o revisa tu conexión.\n4. Antes de que termine la prueba, confirma en la página oficial el método de suscripción y si se renueva automáticamente, para evitar cargos inesperados.",
   },
   risk: {
    title: "Advertencia de riesgos",
    body: "Los derechos de retransmisión del deporte en directo pertenecen a los organizadores de los eventos y a los titulares de los derechos. Mira solo por canales oficiales y no uses fuentes piratas. El precio, la duración y las normas de renovación de las pruebas gratuitas y las suscripciones son los de la página oficial; confirma si hay renovación automática antes de suscribirte. Las condiciones de la red afectan a la fluidez de la retransmisión. Respeta las leyes y normativas locales.",
   },
  },
  "fr": {
   eligibility: {
    title: "Conditions de participation",
    body: "1. Visionnage : la plupart des diffusions en direct sont visibles sans inscription ; certains matchs ou certaines fonctions peuvent exiger un compte.\n2. Essai gratuit (lorsqu'il est proposé) : les nouveaux utilisateurs peuvent obtenir un essai gratuit en vérifiant une adresse e-mail ou Telegram, comme indiqué sur la page officielle ; la durée exacte est celle de la page officielle.\n3. Abonnement : à la fin de l'essai, pour continuer à regarder, il faut souscrire à l'offre correspondante sur la page officielle ; les prix et avantages sont ceux de la page officielle.\n4. Région : certaines diffusions d'événements peuvent être restreintes dans certaines régions pour des raisons de droits de diffusion, selon les notes officielles.",
   },
   guide: {
    title: "Guide d'utilisation",
    body: "1. Ouvrez la page officielle et choisissez l'événement sportif et la source de diffusion que vous voulez regarder.\n2. Les nouveaux utilisateurs doivent effectuer la vérification indiquée sur la page officielle (par exemple vérifier une adresse e-mail ou Telegram) pour obtenir l'essai gratuit.\n3. Choisissez une source multilingue pour regarder ; si la lecture saccade, changez de ligne ou vérifiez votre connexion.\n4. Avant la fin de l'essai, confirmez sur la page officielle le mode d'abonnement et le renouvellement automatique, pour éviter des frais inattendus.",
   },
   risk: {
    title: "Divulgation des risques",
    body: "Les droits de diffusion du sport en direct appartiennent aux organisateurs des événements et aux titulaires des droits. Veuillez regarder uniquement par les canaux officiels et ne pas utiliser de sources piratées. Le prix, la durée et les règles de renouvellement des essais gratuits et des abonnements sont ceux de la page officielle ; vérifiez s'il y a un renouvellement automatique avant de vous abonner. L'état du réseau affecte la fluidité de la diffusion. Veuillez respecter les lois et réglementations locales.",
   },
  },
 },
 "vpn": {
  "zh-CN": {
   eligibility: {
    title: "参与条件",
    body: "1. 订阅：须在官方页面订阅套餐后使用，一个账号可同时保护的设备数量以官方页面为准。\n2. 系统：须使用官方客户端或官方支持的系统版本，下载请认准官方渠道。\n3. 合法使用：VPN 在多数国家合法，但个别国家限制或禁止使用，使用前请确认当地法律法规。\n4. 年龄：须达到当地成年年龄，并遵守当地法律法规。",
   },
   guide: {
    title: "操作指引",
    body: "1. 在官方页面订阅套餐并下载官方客户端，认准官方渠道，谨防仿冒软件。\n2. 登录账号，连接服务器；可按官方说明选择就近或指定地区的服务器。\n3. 连接成功后流量经加密通道传输；如连接失败，可切换服务器或协议（以官方说明为准）。\n4. 订阅到期前请在官方页面确认续费方式，避免服务中断或非预期扣费。",
   },
   risk: {
    title: "风险披露",
    body: "VPN 可加密上网流量、隐藏 IP 地址，但不能保证绝对匿名与绝对安全；请勿将其用于任何违法活动。个别国家限制或禁止使用 VPN，违规使用可能面临法律后果，请使用前确认当地法律法规。免费或来路不明的 VPN 可能记录甚至出售用户数据，请仅使用官方渠道的正规服务。服务可用性、速度与服务器覆盖以官方页面为准。",
   },
  },
  "zh-TW": {
   eligibility: {
    title: "參與條件",
    body: "1. 訂閱：須在官方頁面訂閱套餐後使用，一個帳號可同時保護的設備數量以官方頁面為準。\n2. 系統：須使用官方客戶端或官方支援的系統版本，下載請認準官方管道。\n3. 合法使用：VPN 在多數國家合法，但個別國家限制或禁止使用，使用前請確認當地法律法規。\n4. 年齡：須達到當地成年年齡，並遵守當地法律法規。",
   },
   guide: {
    title: "操作指引",
    body: "1. 在官方頁面訂閱套餐並下載官方客戶端，認準官方管道，謹防仿冒軟體。\n2. 登入帳號，連接伺服器；可按官方說明選擇就近或指定地區的伺服器。\n3. 連接成功後流量經加密通道傳輸；如連接失敗，可切換伺服器或協議（以官方說明為準）。\n4. 訂閱到期前請在官方頁面確認續費方式，避免服務中斷或非預期扣費。",
   },
   risk: {
    title: "風險披露",
    body: "VPN 可加密上網流量、隱藏 IP 位址，但不能保證絕對匿名與絕對安全；請勿將其用於任何違法活動。個別國家限制或禁止使用 VPN，違規使用可能面臨法律後果，請使用前確認當地法律法規。免費或來路不明的 VPN 可能記錄甚至出售用戶資料，請僅使用官方管道的正規服務。服務可用性、速度與伺服器覆蓋以官方頁面為準。",
   },
  },
  "en": {
   eligibility: {
    title: "Eligibility",
    body: "1. Subscription: you must subscribe to a plan on the official page before use; the number of devices one account can protect at the same time is per the official page.\n2. System: use the official client or an officially supported system version, downloaded from an official channel.\n3. Lawful use: VPNs are legal in most countries, but a few restrict or ban their use; check your local laws before use.\n4. Age: you must be of legal age in your jurisdiction, and follow your local laws and regulations.",
   },
   guide: {
    title: "How to use",
    body: "1. Subscribe to a plan on the official page and download the official client from an official channel; beware of imitation software.\n2. Sign in and connect to a server; follow the official notes to pick a nearby server or one in a specific region.\n3. Once connected, your traffic travels through an encrypted tunnel; if the connection fails, switch servers or protocols (per the official notes).\n4. Before your subscription expires, confirm the renewal method on the official page to avoid service interruption or unexpected charges.",
   },
   risk: {
    title: "Risk disclosure",
    body: "A VPN can encrypt your internet traffic and hide your IP address, but it cannot guarantee absolute anonymity or absolute security; never use it for any unlawful activity. A few countries restrict or ban VPN use, and unlawful use may carry legal consequences — check your local laws before use. Free or unknown VPNs may log or even sell user data; only use a legitimate service from an official channel. Availability, speed and server coverage are per the official website.",
   },
  },
  "ko": {
   eligibility: {
    title: "참여 조건",
    body: "1. 구독: 이용 전에 공식 페이지에서 요금제를 구독해야 합니다. 하나의 계정으로 동시에 보호할 수 있는 기기 수는 공식 페이지를 기준으로 합니다.\n2. 시스템: 공식 클라이언트 또는 공식 지원 시스템 버전을 사용하세요. 다운로드는 공식 채널에서 받으세요.\n3. 합법적 사용: VPN은 대부분의 국가에서 합법이지만, 일부 국가에서는 사용을 제한하거나 금지합니다. 사용 전에 현지 법규를 확인하세요.\n4. 연령: 현지 법정 성년 연령 이상이어야 하며, 현지 법규를 준수해야 합니다.",
   },
   guide: {
    title: "이용 방법",
    body: "1. 공식 페이지에서 요금제를 구독하고 공식 채널에서 공식 클라이언트를 다운로드하세요. 모조 소프트웨어에 주의하세요.\n2. 로그인한 뒤 서버에 연결하세요. 공식 안내에 따라 가까운 서버나 특정 지역의 서버를 선택할 수 있습니다.\n3. 연결되면 트래픽이 암호화된 터널을 통해 전송됩니다. 연결에 실패하면 서버나 프로토콜을 바꾸세요(공식 안내 기준).\n4. 구독이 만료되기 전에 공식 페이지에서 갱신 방법을 확인해 서비스 중단이나 예상치 못한 요금을 피하세요.",
   },
   risk: {
    title: "위험 고지",
    body: "VPN은 인터넷 트래픽을 암호화하고 IP 주소를 숨길 수 있지만, 절대적인 익명성이나 절대적인 보안을 보장하지는 않습니다. 어떠한 불법 활동에도 사용하지 마세요. 일부 국가에서는 VPN 사용을 제한하거나 금지하며, 위법한 사용은 법적 결과를 초래할 수 있으니 사용 전에 현지 법규를 확인하세요. 무료이거나 출처가 불분명한 VPN은 사용자 데이터를 기록하거나 판매할 수 있습니다. 공식 채널의 정식 서비스만 이용하세요. 서비스 이용 가능 여부, 속도, 서버 범위는 공식 웹사이트를 기준으로 합니다.",
   },
  },
  "ja": {
   eligibility: {
    title: "参加条件",
    body: "1. サブスクリプション：利用前に公式ページでプランを購読する必要があります。1つのアカウントで同時に保護できるデバイス数は公式ページに準じます。\n2. システム：公式クライアントまたは公式サポート対象のシステムバージョンを利用し、ダウンロードは公式チャネルから行ってください。\n3. 合法な利用：VPNはほとんどの国で合法ですが、一部の国では利用が制限または禁止されています。利用前に現地の法令を確認してください。\n4. 年齢：お住まいの地域の成年年齢に達している必要があり、現地の法令を遵守してください。",
   },
   guide: {
    title: "操作ガイド",
    body: "1. 公式ページでプランを購読し、公式チャネルから公式クライアントをダウンロードします。偽のソフトウェアにご注意ください。\n2. アカウントにログインしてサーバーに接続します。公式の案内に従い、最寄りのサーバーまたは指定地域のサーバーを選ぶことができます。\n3. 接続が成功すると、トラフィックは暗号化されたトンネルを通って送信されます。接続に失敗した場合は、サーバーまたはプロトコルを切り替えてください（公式の案内に準じます）。\n4. サブスクリプションの期限が切れる前に、公式ページで更新方法を確認し、サービスの中断や予期せぬ課金を避けてください。",
   },
   risk: {
    title: "リスク開示",
    body: "VPNはインターネットトラフィックを暗号化し、IPアドレスを隠すことができますが、絶対的な匿名性や絶対的な安全性を保証するものではありません。いかなる違法行為にも使用しないでください。一部の国ではVPNの利用が制限または禁止されており、違法な利用は法的責任を伴う場合があります。利用前に現地の法令を確認してください。無料または出所不明のVPNはユーザーデータを記録したり販売したりする恐れがあります。公式チャネルの正規サービスのみをご利用ください。サービスの利用可否、速度、サーバーの範囲は公式サイトに準じます。",
   },
  },
  "ar": {
   eligibility: {
    title: "شروط المشاركة",
    body: "1. الاشتراك: يجب الاشتراك في خطة عبر الصفحة الرسمية قبل الاستخدام؛ وعدد الأجهزة التي يمكن لحساب واحد حمايتها في الوقت نفسه وفق الصفحة الرسمية.\n2. النظام: استخدم العميل الرسمي أو إصدار نظام مدعوم رسميًا، ونزّله من قناة رسمية.\n3. الاستخدام القانوني: الشبكات الافتراضية الخاصة (VPN) قانونية في معظم الدول، لكن بعض الدول تقيّد استخدامها أو تحظره؛ تحقق من القوانين المحلية قبل الاستخدام.\n4. العمر: يجب أن تكون قد بلغت سن الرشد في منطقتك، وأن تلتزم بالقوانين واللوائح المحلية.",
   },
   guide: {
    title: "دليل الاستخدام",
    body: "1. اشترك في خطة عبر الصفحة الرسمية ونزّل العميل الرسمي من قناة رسمية؛ واحذر من البرامج المقلدة.\n2. سجّل الدخول واتصل بخادم؛ واتبع الملاحظات الرسمية لاختيار خادم قريب أو في منطقة محددة.\n3. بعد نجاح الاتصال، تمر حركة المرور عبر نفق مشفّر؛ وإذا فشل الاتصال، فبدّل الخادم أو البروتوكول (وفق الملاحظات الرسمية).\n4. قبل انتهاء اشتراكك، تأكد من طريقة التجديد عبر الصفحة الرسمية لتجنب انقطاع الخدمة أو رسوم غير متوقعة.",
   },
   risk: {
    title: "الإفصاح عن المخاطر",
    body: "يمكن لشبكة VPN تشفير حركة مرورك على الإنترنت وإخفاء عنوان IP الخاص بك، لكنها لا تضمن إخفاء الهوية المطلق أو الأمان المطلق؛ ولا تستخدمها أبدًا في أي نشاط غير قانوني. تقيّد بعض الدول استخدام VPN أو تحظره، وقد تترتب على الاستخدام غير القانوني تبعات قانونية — تحقق من القوانين المحلية قبل الاستخدام. قد تقوم شبكات VPN المجانية أو مجهولة المصدر بتسجيل بيانات المستخدمين أو حتى بيعها؛ فاستخدم فقط خدمة شرعية من قناة رسمية. التوفر والسرعة وتغطية الخوادم وفق الموقع الرسمي.",
   },
  },
  "th": {
   eligibility: {
    title: "เงื่อนไขการเข้าร่วม",
    body: "1. การสมัครสมาชิก: ต้องสมัครแพ็กเกจในหน้าเว็บไซต์ทางการก่อนใช้งาน จำนวนอุปกรณ์ที่หนึ่งบัญชีปกป้องได้พร้อมกันเป็นไปตามหน้าเว็บไซต์ทางการ\n2. ระบบ: ใช้ไคลเอนต์ทางการหรือเวอร์ชันระบบที่รองรับอย่างเป็นทางการ ดาวน์โหลดจากช่องทางทางการเท่านั้น\n3. การใช้งานที่ถูกกฎหมาย: VPN ถูกกฎหมายในประเทศส่วนใหญ่ แต่มีบางประเทศที่จำกัดหรือห้ามใช้ โปรดตรวจสอบกฎหมายท้องถิ่นก่อนใช้งาน\n4. อายุ: ต้องบรรลุนิติภาวะตามกฎหมายท้องถิ่น และปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น",
   },
   guide: {
    title: "วิธีใช้งาน",
    body: "1. สมัครแพ็กเกจในหน้าเว็บไซต์ทางการและดาวน์โหลดไคลเอนต์ทางการจากช่องทางทางการ ระวังซอฟต์แวร์เลียนแบบ\n2. เข้าสู่ระบบและเชื่อมต่อเซิร์ฟเวอร์ เลือกเซิร์ฟเวอร์ใกล้เคียงหรือในภูมิภาคที่ต้องการตามคำแนะนำทางการ\n3. เมื่อเชื่อมต่อสำเร็จ ข้อมูลจะส่งผ่านช่องทางเข้ารหัส หากเชื่อมต่อไม่สำเร็จ ให้ลองเปลี่ยนเซิร์ฟเวอร์หรือโปรโตคอล (ตามคำแนะนำทางการ)\n4. ก่อนสมาชิกหมดอายุ โปรดยืนยันวิธีการต่ออายุในหน้าเว็บไซต์ทางการ เพื่อหลีกเลี่ยงการหยุดชะงักของบริการหรือค่าใช้จ่ายที่ไม่คาดคิด",
   },
   risk: {
    title: "การเปิดเผยความเสี่ยง",
    body: "VPN สามารถเข้ารหัสข้อมูลอินเทอร์เน็ตและซ่อนที่อยู่ IP ของคุณได้ แต่ไม่รับประกันความไม่ระบุตัวตนหรือความปลอดภัยอย่างสมบูรณ์ ห้ามใช้เพื่อกิจกรรมผิดกฎหมายใด ๆ บางประเทศจำกัดหรือห้ามใช้ VPN การใช้งานที่ผิดกฎหมายอาจมีผลทางกฎหมาย โปรดตรวจสอบกฎหมายท้องถิ่นก่อนใช้งาน VPN ฟรีหรือที่ไม่ทราบที่มาอาจบันทึกหรือขายข้อมูลผู้ใช้ โปรดใช้เฉพาะบริการที่ถูกกฎหมายจากช่องทางทางการเท่านั้น ความพร้อมใช้งาน ความเร็ว และการครอบคลุมของเซิร์ฟเวอร์เป็นไปตามเว็บไซต์ทางการ",
   },
  },
  "es": {
   eligibility: {
    title: "Requisitos",
    body: "1. Suscripción: debes suscribirte a un plan en la página oficial antes de usarlo; el número de dispositivos que una cuenta puede proteger a la vez es el de la página oficial.\n2. Sistema: usa el cliente oficial o una versión del sistema con soporte oficial, descargado desde un canal oficial.\n3. Uso legal: las VPN son legales en la mayoría de los países, pero algunos restringen o prohíben su uso; consulta las leyes locales antes de usarla.\n4. Edad: debes tener la mayoría de edad legal en tu jurisdicción y cumplir las leyes y normativas locales.",
   },
   guide: {
    title: "Guía de uso",
    body: "1. Suscríbete a un plan en la página oficial y descarga el cliente oficial desde un canal oficial; ten cuidado con el software de imitación.\n2. Inicia sesión y conéctate a un servidor; sigue las notas oficiales para elegir un servidor cercano o de una región concreta.\n3. Una vez conectado, tu tráfico viaja por un túnel cifrado; si la conexión falla, cambia de servidor o de protocolo (según las notas oficiales).\n4. Antes de que caduque tu suscripción, confirma el método de renovación en la página oficial para evitar interrupciones del servicio o cargos inesperados.",
   },
   risk: {
    title: "Advertencia de riesgos",
    body: "Una VPN puede cifrar tu tráfico de internet y ocultar tu dirección IP, pero no puede garantizar un anonimato absoluto ni una seguridad absoluta; no la uses nunca para ninguna actividad ilícita. Algunos países restringen o prohíben el uso de VPN, y el uso ilícito puede acarrear consecuencias legales; consulta las leyes locales antes de usarla. Las VPN gratuitas o de origen desconocido pueden registrar o incluso vender los datos de los usuarios; usa solo un servicio legítimo de un canal oficial. La disponibilidad, la velocidad y la cobertura de servidores son las del sitio web oficial.",
   },
  },
  "fr": {
   eligibility: {
    title: "Conditions de participation",
    body: "1. Abonnement : vous devez souscrire à une offre sur la page officielle avant utilisation ; le nombre d'appareils qu'un compte peut protéger en même temps est celui de la page officielle.\n2. Système : utilisez le client officiel ou une version du système officiellement prise en charge, téléchargée depuis un canal officiel.\n3. Usage légal : les VPN sont légaux dans la plupart des pays, mais certains en restreignent ou en interdisent l'usage ; vérifiez la législation locale avant utilisation.\n4. Âge : vous devez avoir l'âge légal dans votre juridiction et respecter les lois et réglementations locales.",
   },
   guide: {
    title: "Guide d'utilisation",
    body: "1. Souscrivez à une offre sur la page officielle et téléchargez le client officiel depuis un canal officiel ; méfiez-vous des logiciels d'imitation.\n2. Connectez-vous et connectez-vous à un serveur ; suivez les notes officielles pour choisir un serveur proche ou dans une région précise.\n3. Une fois connecté, votre trafic transite par un tunnel chiffré ; si la connexion échoue, changez de serveur ou de protocole (selon les notes officielles).\n4. Avant l'expiration de votre abonnement, confirmez le mode de renouvellement sur la page officielle pour éviter toute interruption de service ou des frais inattendus.",
   },
   risk: {
    title: "Divulgation des risques",
    body: "Un VPN peut chiffrer votre trafic internet et masquer votre adresse IP, mais il ne peut garantir ni un anonymat absolu ni une sécurité absolue ; ne l'utilisez jamais pour une activité illicite. Certains pays restreignent ou interdisent l'usage des VPN, et un usage illicite peut entraîner des conséquences juridiques ; vérifiez la législation locale avant utilisation. Les VPN gratuits ou d'origine inconnue peuvent enregistrer voire vendre les données des utilisateurs ; utilisez uniquement un service légitime provenant d'un canal officiel. La disponibilité, la vitesse et la couverture des serveurs sont celles du site officiel.",
   },
  },
 },
};

/* ------------------------------------------------------------------ */
/* 读取层                                */
/* ------------------------------------------------------------------ */

/** 到期判断（F3，C5）：expires_at 为 YYYY-MM-DD；当日仍展示，从次日起（UTC 日期）过期。空值/非法值 = 不过期。 */
export function isDetailSectionExpired(expiresAt: string | null | undefined, today = new Date().toISOString().slice(0, 10)): boolean {
 if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return false;
 return expiresAt < today;
}

/** F3：日期字段校验（YYYY-MM-DD 且为真实日期），空串/缺省 = 不过期。 */
export function isValidExpiryDate(value: string | null | undefined): boolean {
 if (!value) return true;
 if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
 const d = new Date(`${value}T00:00:00Z`);
 return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function withFallback(
 row: {
  id: string;
  platform_id: string;
  locale: string;
  section: DetailSection;
  title: string | null;
  body: string;
  sort_order: number;
  status: string;
  expires_at: string | null;
 },
 requestedLocale: string,
 source: "db" | "override" | "template",
 titleFallback: string,
): PlatformDetailSection {
 const isNative = row.locale === requestedLocale;
 return {
  id: row.id,
  platform_id: row.platform_id,
  locale: row.locale,
  section: row.section,
  title: row.title ?? titleFallback,
  body: row.body,
  sort_order: row.sort_order,
  status: row.status,
  expires_at: row.expires_at ?? null,
  source,
  translation_status: isNative ? "native" : "fallback_en",
  fallback_locale: isNative ? null : row.locale,
  // 回退英文时前台须标注，绝不悄悄展示。
  machine_translated: !isNative,
 };
}

async function resolvePlatform(
 db: D1Like,
 slugOrId: string,
): Promise<{ id: string; slug: string; category: string } | null> {
 const row = await db
  .prepare("SELECT id, slug, category FROM platforms WHERE (slug = ? OR id = ?) AND deleted_at IS NULL")
  .bind(slugOrId, slugOrId)
  .first<{ id: string; slug: string; category: string }>();
 return row ?? null;
}

function readDbSection(
 db: D1Like,
 platformId: string,
 locale: string,
 section: DetailSection,
): Promise<{
 id: string;
 platform_id: string;
 locale: string;
 section: DetailSection;
 title: string | null;
 body: string;
 sort_order: number;
 status: string;
 expires_at: string | null;
} | null> {
 const base =
  "SELECT id, platform_id, locale, section, title, body, sort_order, status";
 const where =
  "FROM platform_detail_sections WHERE platform_id = ? AND locale = ? AND section = ? AND status = 'published'";
 type Row = {
  id: string;
  platform_id: string;
  locale: string;
  section: DetailSection;
  title: string | null;
  body: string;
  sort_order: number;
  status: string;
  expires_at: string | null;
 };
 const filter = (row: Row | null): Row | null =>
  row && isDetailSectionExpired(row.expires_at) ? null : row;
 return (async () => {
  try {
   const row = await db
    .prepare(`${base}, expires_at ${where}`)
    .bind(platformId, locale, section)
    .first<Row>();
   return filter(row);
  } catch (e) {
   // F3（C5 兼容）：旧库无 expires_at 列（migration-029 未应用）时回退
   // 到无该列的查询，expires_at 视为 NULL（不过期），不 500。
   if (!isMissingColumnError(e)) throw e;
   const row = await db
    .prepare(`${base} ${where}`)
    .bind(platformId, locale, section)
    .first<Omit<Row, "expires_at">>();
   return filter(row ? { ...row, expires_at: null } : null);
  }
 })();
}

/**
 * DB 层公开读取：某平台的三区已发布行，按区独立回退英文并标注。
 * 请求语言无行 → 只回退 en；英文也没有 → 该区缺失（返回数组中无此区）。
 * 供前台与测试使用；F 组后台写接口直接写表，不经过本函数。
 */
export async function getPlatformDetailSections(
 db: D1Like,
 slugOrId: string,
 locale: string,
): Promise<PlatformDetailSection[]> {
 const platform = await resolvePlatform(db, slugOrId);
 if (!platform) return [];
 const wanted: Locale = (LOCALES as readonly string[]).includes(locale) ? (locale as Locale) : "en";
 const out: PlatformDetailSection[] = [];
 for (const section of DETAIL_SECTIONS) {
  const titleFallback = DETAIL_SECTION_TEMPLATES[platform.category as DetailSectionCategory]?.[wanted]?.[section]?.title
   ?? DETAIL_SECTION_TEMPLATES[platform.category as DetailSectionCategory]?.en?.[section]?.title
   ?? section;
  let row = await readDbSection(db, platform.id, wanted, section);
  if (!row && wanted !== "en") row = await readDbSection(db, platform.id, "en", section);
  if (row) out.push(withFallback(row, wanted, "db", titleFallback));
 }
 return out;
}

/** 类别模板取文：请求语言 → en；都没有返回 null（不编造）。 */
export function getTemplateSection(
 category: string,
 locale: string,
 section: DetailSection,
): { text: DetailSectionText; locale: Locale } | null {
 const cat = DETAIL_SECTION_TEMPLATES[category as DetailSectionCategory];
 if (!cat) return null;
 const wanted = (LOCALES as readonly string[]).includes(locale) ? (locale as Locale) : "en";
 if (cat[wanted]?.[section]) return { text: cat[wanted][section], locale: wanted };
 if (wanted !== "en" && cat.en?.[section]) return { text: cat.en[section], locale: "en" };
 return null;
}

/** 平台覆盖取文：请求语言 → en；都没有返回 null。 */
export function getOverrideSection(
 slug: string,
 locale: string,
 section: DetailSection,
): { body: string; locale: Locale } | null {
 const bySlug = PLATFORM_DETAIL_OVERRIDES[slug];
 if (!bySlug) return null;
 const wanted = (LOCALES as readonly string[]).includes(locale) ? (locale as Locale) : "en";
 const body = bySlug[wanted]?.[section] ?? (wanted !== "en" ? bySlug.en?.[section] : undefined);
 if (!body) return null;
 return { body, locale: (bySlug[wanted]?.[section] ? wanted : "en") as Locale };
}

function toSectionRow(
 platformId: string,
 slug: string,
 section: DetailSection,
 sortOrder: number,
 text: DetailSectionText,
 textLocale: Locale,
 requestedLocale: string,
 source: "override" | "template",
): PlatformDetailSection {
 const isNative = textLocale === requestedLocale;
 return {
  id: `${source}-${slug}-${section}-${textLocale}`,
  platform_id: platformId,
  locale: textLocale,
  section,
  title: text.title,
  body: text.body,
  sort_order: sortOrder,
  status: "published",
  expires_at: null,
  source,
  translation_status: isNative ? "native" : "fallback_en",
  fallback_locale: isNative ? null : textLocale,
  machine_translated: !isNative,
 };
}

/**
 * 前台详情页入口：DB 行 > 平台覆盖 > 类别共享模板，按区独立解析。
 * db 为 null（D1 不可用）时跳过 DB 层，只用覆盖 + 模板；
 * category 为空或不在六类中（Fun Web 未列入映射表的 slug 亦然）、或 slug 为 GMGN 时，只返回 DB 行
 * （GMGN 无行即返回空数组，前台不渲染三区）。
 * 返回顺序固定为 eligibility / guide / risk。
 */
export async function getDetailSectionsForPlatform(
 db: D1Like | null,
 slugOrId: string,
 locale: string,
 category: string | null | undefined,
): Promise<PlatformDetailSection[]> {
 const wanted: Locale = (LOCALES as readonly string[]).includes(locale) ? (locale as Locale) : "en";
 const slug = slugOrId;
 const excluded = (TEMPLATE_EXCLUDED_SLUGS as readonly string[]).includes(slug);
 let platformId = "";
 let dbRows: PlatformDetailSection[] = [];
 if (db) {
  const platform = await resolvePlatform(db, slugOrId).catch(() => null);
  if (platform) {
   platformId = platform.id;
   dbRows = await getPlatformDetailSections(db, platform.id, wanted).catch(() => []);
  }
 }
 const cat = resolveTemplateCategory(category, slug);
 const hasTemplate = !excluded && Boolean(DETAIL_SECTION_TEMPLATES[cat]);
 if (!hasTemplate) return dbRows;
 const out: PlatformDetailSection[] = [];
 for (const [index, section] of DETAIL_SECTIONS.entries()) {
  const dbRow = dbRows.find((r) => r.section === section);
  if (dbRow) {
   out.push(dbRow);
   continue;
  }
  // 平台覆盖（只改 body，标题沿用类别模板标题）。
  const override = getOverrideSection(slug, wanted, section);
  if (override) {
   const template = getTemplateSection(cat, wanted, section);
   out.push(
    toSectionRow(
     platformId,
     slug,
     section,
     index,
     { title: template?.text.title ?? section, body: override.body },
     override.locale,
     wanted,
     "override",
    ),
   );
   continue;
  }
  const template = getTemplateSection(cat, wanted, section);
  if (template) {
   out.push(toSectionRow(platformId, slug, section, index, template.text, template.locale, wanted, "template"));
  }
 }
 return out;
}

/* ------------------------------------------------------------------ */
/* W-C（2026-11-30，五阶段整改 W-3）：详情页统一标准                     */
/* ------------------------------------------------------------------ */
/**
 * 结构化事实 / 奖金固定字段 / 问答式 About / 官方外链检查。
 *
 * 数据口径（核对 2026-11-30，见 docs/BATCH2_WC_20261130.md §2）：
 * - platforms 表只有 slug / name / category / tagline / description /
 *   official_url / affiliate_url / backup_url / brand_color / logo /
 *   is_adult / featured / sort_order / active / created_at / updated_at，
 *   没有支持链 / 语言 / 地区限制 / 功能特点列；platform_rewards 表只有
 *   title / body / terms / badge / disclaimer / status / source_url /
 *   verified_at / verified_by / expires_at / amount / currency /
 *   qualifier，没有流水 / 最低存款 / 最高提现 / 适用游戏 / 适用人群列。
 * - 因此本节的 builder 只消费调用方传入的已核实值；凡无来源的字段一律
 *   返回 value: null（前台写明“未提供”，不编数、不从静态种子偷取）。
 *   静态种子 lib/data/platforms.ts 的 chains 仅覆盖部分平台且 D1 路径
 *   并不读取它，故不在此用作事实来源；补列 + 回填方案见报告 §5。
 * - 评分一律由调用方传入 getEffectiveRating 的返回值原样（本模块不调
 *   它、不假设默认值；W-D 包正在改它的口径）。
 */

export type PlatformFactKey =
 | "category"
 | "chains"
 | "languages"
 | "regions"
 | "features"
 | "rating"
 | "updated";

export interface PlatformFactRow {
 key: PlatformFactKey;
 /** null = 该字段无已核实数据，前台写明缺失，不编数。 */
 value: string | string[] | null;
 /** regions 行：有参与条件区时不复述正文，只指向该区（锚点 #detail-eligibility）。 */
 pointsToEligibility?: boolean;
}

export interface BuildPlatformFactsInput {
 categoryName: string;
 /** D1 平台标签名（lib/content 的 platform.tags，已按页面语言本地化）。 */
 tags: string[];
 /** 仅当调用方持有已核实的支持链时传入；当前 D1 无此列，调用方不传即缺失。 */
 chains?: string[] | null;
 /** 仅当调用方持有已核实的平台支持语言时传入；当前 D1 无此列。 */
 languages?: string[] | null;
 /** 参与条件区（eligibility）是否存在：存在时地区限制行指向该区。 */
 hasEligibilitySection: boolean;
 /** 调用方按页面语言格式化后的更新日期；null = 无可展示的更新时间。 */
 updatedLabel: string | null;
 /** getEffectiveRating 返回的 rating 原样；null = 无有效评分。 */
 rating: number | null;
}

function cleanList(values: string[] | null | undefined): string[] | null {
 if (!values) return null;
 const out = values.map((v) => v.trim()).filter(Boolean);
 return out.length > 0 ? Array.from(new Set(out)) : null;
}

/**
 * 空字段判定（2026-12-01 删除“暂未提供”类空字段）：值为空（null / 空白 /
 * 空数组）或本身就是占位文案时视为缺失，详情页渲染时整行不显示。
 * 占位文案覆盖十语言词典的 platform.factMissing / platform.aboutNotAvailable
 *（见 locales/*.json，下方为归一化后的整句：去首尾空白、去尾标点、小写），
 * 以及用户点名的四种写法；含占位短语的整句（如 "Not available yet.
 * Please check the official website."）同样视为占位。真实内容不受影响：
 * 判定只认整句相等，或包含用户点名的四个短语之一。
 */
const EMPTY_PLACEHOLDER_TEXTS: ReadonlySet<string> = new Set([
 // platform.factMissing（十语言）
 "暂未提供",
 "暫未提供",
 "not provided yet",
 "未提供",
 "아직 제공되지 않음",
 "aún no disponible",
 "non communiqué pour le moment",
 "пока не указано",
 "ยังไม่มีข้อมูล",
 "غير متوفر بعد",
 // platform.aboutNotAvailable（十语言）
 "暂无资料，请以官方网站为准",
 "暫無資料，請以官方網站為準",
 "not available yet. please check the official website",
 "未提供です。公式サイトをご確認ください",
 "아직 제공되지 않았습니다. 공식 웹사이트를 확인해 주세요",
 "aún no disponible. consulta el sitio web oficial",
 "non disponible pour le moment. consultez le site officiel",
 "пока нет данных. проверьте официальный сайт",
 "ยังไม่มีข้อมูล โปรดตรวจสอบเว็บไซต์ทางการ",
 "غير متوفر بعد. يُرجى مراجعة الموقع الرسمي",
]);

/** 用户点名的四个占位短语：出现在值中即视为占位（不论前后有无其他文字）。 */
const PLACEHOLDER_MARKERS: readonly string[] = [
 "暂未提供",
 "暫未提供",
 "not provided yet",
 "not available yet",
 "请查看官网",
];

export function isEmptyDisplayValue(value: string | string[] | null | undefined): boolean {
 if (value === null || value === undefined) return true;
 if (Array.isArray(value)) return value.every((v) => isEmptyDisplayValue(v));
 const text = value.trim();
 if (!text) return true;
 const normalized = text.replace(/[。.!？?]+$/, "").trim().toLowerCase();
 if (EMPTY_PLACEHOLDER_TEXTS.has(normalized)) return true;
 const lower = text.toLowerCase();
 return PLACEHOLDER_MARKERS.some((m) => lower.includes(m.toLowerCase()));
}

/**
 * 详情页可见行过滤（2026-12-01）：builder 返回的行原样保留（缺失仍为
 * null，W-C 测试不断言渲染），页面只渲染过滤后的行；以后 builder 新增
 * 字段也走同一过滤，自动适用。仍保留的行：指向参与条件区的锚点行、
 * 奖励已结束行、About 中带链接 / 指向参与条件区 / 带奖励状态的行。
 */
export function visiblePlatformFacts(rows: PlatformFactRow[]): PlatformFactRow[] {
 return rows.filter(
  (row) => row.pointsToEligibility || !isEmptyDisplayValue(row.value),
 );
}

export function visibleBonusFacts(rows: BonusFactRow[]): BonusFactRow[] {
 return rows.filter((row) => row.ended || !isEmptyDisplayValue(row.value));
}

export function visibleAboutQa(items: AboutQaItem[]): AboutQaItem[] {
 return items.filter(
  (item) =>
   (item.kind === "link" && item.href) ||
   item.pointsToEligibility ||
   item.rewardState !== undefined ||
   !isEmptyDisplayValue(item.answer),
 );
}

export function visibleFaqs<T extends { answer: string | null }>(faqs: T[]): T[] {
 return faqs.filter((f) => !isEmptyDisplayValue(f.answer));
}

/** 详情页结构化事实（W-3）：固定七行，逐项核对、有就显示、没有就写明缺失。 */
export function buildPlatformFacts(input: BuildPlatformFactsInput): PlatformFactRow[] {
 return [
  { key: "category", value: input.categoryName },
  { key: "chains", value: cleanList(input.chains) },
  { key: "languages", value: cleanList(input.languages) },
  {
   key: "regions",
   value: null,
   pointsToEligibility: input.hasEligibilitySection,
  },
  { key: "features", value: cleanList(input.tags) },
  {
   key: "rating",
   value: input.rating === null ? null : `${input.rating.toFixed(1)} / 5`,
  },
  { key: "updated", value: input.updatedLabel },
 ];
}

export type BonusFactKey =
 | "audience"
 | "wagering"
 | "minDeposit"
 | "maxCashout"
 | "gameTypes"
 | "validUntil";

export interface BonusFactRow {
 key: BonusFactKey;
 /** null = 该字段无已核实数据，前台写明缺失，不编数。 */
 value: string | null;
 /** 奖励已结束时 validUntil 行显示“已结束”，而非日期或缺失。 */
 ended?: boolean;
}

export interface BuildBonusFactsInput {
 /** 平台 is_adult：true 时适用人群为 18+（migration-015 的 18+ 标记为准）。 */
 isAdult: boolean;
 /** 奖励行（platform_rewards）：null = 本平台无已发布奖励。 */
 reward: { expires_at: string | null; status: string } | null;
 /** 调用方按页面语言格式化后的到期日；null = 未注明到期日。 */
 expiresLabel: string | null;
}

/** 奖金卡固定字段（W-3，对标 Chipy 奖金卡）：六行固定，缺失写明、不编数。
 * 当前 D1 只有 expires_at 能填 validUntil、只有 is_adult 能填 audience；
 * 流水 / 最低存款 / 最高提现 / 适用游戏均无结构化列，一律返回 null，
 * 待报告 §5 的 platform_rewards.bonus_facts_json 列落地后再填。 */
export function buildBonusFacts(input: BuildBonusFactsInput): BonusFactRow[] {
 const ended = input.reward?.status === "ended";
 return [
  { key: "audience", value: input.isAdult ? "18+" : null },
  { key: "wagering", value: null },
  { key: "minDeposit", value: null },
  { key: "maxCashout", value: null },
  { key: "gameTypes", value: null },
  { key: "validUntil", value: ended ? null : input.expiresLabel, ended },
 ];
}

export type AboutQaKind = "text" | "link" | "missing";

export interface AboutQaItem {
 id: string;
 /** 词典 key（platform.aboutQ*），调用方用 t() 取文、fmt() 填 {name}。 */
 questionKey: string;
 answer: string | null;
 kind: AboutQaKind;
 /** kind 为 link 时的外链目标（官网地址原样，不改目标）。 */
 href?: string | null;
 /** regions 行：有参与条件区时答案为指向该区的锚点链接。 */
 pointsToEligibility?: boolean;
 /** rewards 行：奖励为 ended / no_activity 时的狀態，调用方用既有词典 key 渲染。 */
 rewardState?: "ended" | "no_activity";
}

export interface BuildAboutQaInput {
 name: string;
 description: string;
 categoryName: string;
 officialUrl: string;
 /** 官网域名（调用方由 officialUrl 解析；解析失败时传原串）。 */
 officialHost: string;
 /** 已发布奖励标题；无奖励时传 null。 */
 rewardTitle: string | null;
 /** 奖励状态：published / pending_verification / ended / no_activity / null（无奖励）。 */
 rewardStatus: string | null;
 hasEligibilitySection: boolean;
 /** 调用方按页面语言格式化后的最后核验日期；null = 未核验。 */
 verifiedLabel: string | null;
}

/** 问答式 About（W-3，对标 CMC 问答式 About）：答案只用已核实字段；
 * 创始人 / 上线时间 / 费率在 D1 中无字段，一律返回 missing（前台写明
 * 暂无资料、以官方为准），不编造。顺序：可答的在前，暂无资料的在后。 */
export function buildAboutQa(input: BuildAboutQaInput): AboutQaItem[] {
 const desc = input.description.trim();
 const items: AboutQaItem[] = [
  {
   id: "what-is",
   questionKey: "platform.aboutQWhatIs",
   answer: desc || null,
   kind: desc ? "text" : "missing",
  },
  {
   id: "category",
   questionKey: "platform.aboutQCategory",
   answer: input.categoryName,
   kind: "text",
  },
  {
   id: "official-website",
   questionKey: "platform.aboutQOfficial",
   answer: input.officialUrl ? input.officialHost : null,
   kind: input.officialUrl ? "link" : "missing",
   href: input.officialUrl || null,
  },
  {
   id: "rewards",
   questionKey: "platform.aboutQRewards",
   answer:
    input.rewardStatus === "published" || input.rewardStatus === "pending_verification"
     ? input.rewardTitle
     : null,
   kind:
    (input.rewardStatus === "published" || input.rewardStatus === "pending_verification") &&
    input.rewardTitle
     ? "text"
     : "missing",
   rewardState:
    input.rewardStatus === "ended"
     ? "ended"
     : input.rewardStatus === "no_activity"
       ? "no_activity"
       : undefined,
  },
  {
   id: "regions",
   questionKey: "platform.aboutQRegions",
   answer: null,
   kind: "missing",
   pointsToEligibility: input.hasEligibilitySection,
  },
  {
   id: "founders",
   questionKey: "platform.aboutQFounders",
   answer: null,
   kind: "missing",
  },
  {
   id: "launched",
   questionKey: "platform.aboutQLaunched",
   answer: null,
   kind: "missing",
  },
  {
   id: "fees",
   questionKey: "platform.aboutQFees",
   answer: null,
   kind: "missing",
  },
  {
   id: "last-verified",
   questionKey: "platform.aboutQVerified",
   answer: input.verifiedLabel,
   kind: input.verifiedLabel ? "text" : "missing",
  },
 ];
 return items;
}

/** 详情页事实区需要的平台行元数据（D1 现有列，不新增）：
 * updated_at（更新时间）与 backup_url（后台“备用链接”，admin 可编辑）。
 * 查不到行或列缺失时返回 null，前台按缺失处理，绝不 500。 */
export async function getPlatformFactsMeta(
 db: D1Like | null,
 slug: string,
): Promise<{ updatedAt: string | null; backupUrl: string | null } | null> {
 if (!db) return null;
 try {
  const row = await db
   .prepare(
    "SELECT updated_at, backup_url FROM platforms WHERE slug = ? AND deleted_at IS NULL",
   )
   .bind(slug)
   .first<{ updated_at: string | null; backup_url: string | null }>();
  if (!row) return null;
  return { updatedAt: row.updated_at ?? null, backupUrl: row.backup_url ?? null };
 } catch {
  return null;
 }
}

export interface OfficialLinkItem {
 /** official = 官网主链接；backup = 后台“备用链接”。 */
 kind: "official" | "backup";
 url: string;
 /** 展示用域名；解析失败时回退完整 URL。 */
 host: string;
}

/** 官方外链清单（W-3）：官网 + 备用链接（有才列出、不同才列出），
 * 目标原样，不改链接、不加 UTM、不走 Affiliate 跳转。 */
export function buildOfficialLinks(input: {
 officialUrl: string;
 backupUrl: string | null;
}): OfficialLinkItem[] {
 const toHost = (url: string): string => {
  try {
   return new URL(url).hostname;
  } catch {
   return url;
  }
 };
 const out: OfficialLinkItem[] = [];
 const official = (input.officialUrl || "").trim();
 if (official) out.push({ kind: "official", url: official, host: toHost(official) });
 const backup = (input.backupUrl || "").trim();
 if (backup && backup !== official) {
  out.push({ kind: "backup", url: backup, host: toHost(backup) });
 }
 return out;
}

export type ExternalLinkStatus = "ok" | "unreachable" | "unverified";

export interface ExternalLinkCheck {
 url: string;
 status: ExternalLinkStatus;
}

function isHttpUrl(url: string): boolean {
 try {
  const u = new URL(url);
  return u.protocol === "http:" || u.protocol === "https:";
 } catch {
  return false;
 }
}

/**
 * 官方外链逐条点通（W-3，展示与有效性标注，不改链接目标）。
 * Server Component 侧调用：HEAD 请求、跟随跳转、超时即放过（默认 2000ms，
 * 见 Next.js fetching 指南：未缓存的 fetch 会阻塞渲染，故必须设上限且
 * 失败时回落为 unverified，绝不让外链检查拖垮页面或导致 500）。
 * 状态语义（诚实标注，不把“未验证”说成“失效”）：
 * - ok：2xx / 3xx；
 * - unreachable：404 / 410（资源已不在）或连接/DNS 失败；
 * - unverified：非 http(s)、超时、其它 4xx/5xx（可能为对方反爬/限流）、
 *   或 HEAD 不被接受等无法定论的情况。
 * 回退逻辑（失效链接走备用链接/503）是 W-E 的，本函数只做标注。 */
export async function checkExternalLink(
 url: string,
 fetchImpl: typeof fetch = fetch,
 timeoutMs = 2000,
): Promise<ExternalLinkCheck> {
 if (!isHttpUrl(url)) return { url, status: "unverified" };
 try {
  const res = await fetchImpl(url, {
   method: "HEAD",
   redirect: "follow",
   signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status >= 200 && res.status < 400) return { url, status: "ok" };
  if (res.status === 404 || res.status === 410) return { url, status: "unreachable" };
  return { url, status: "unverified" };
 } catch (e) {
  // 超时（AbortSignal.timeout 抛 TimeoutError）≠ 失效：对方慢也可能超时。
  if (e instanceof Error && e.name === "TimeoutError") return { url, status: "unverified" };
  return { url, status: "unreachable" };
 }
}
