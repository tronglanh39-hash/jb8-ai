/**
 * 赌场返佣清理 migration-034 + 内容丰富 migration-035（2026-11-28，用户 04:23 决定）实测：
 * 15 家赌场介绍与 FAQ Q1 全语言无返佣/佣金/分成词；Q2 披露句 135 行保留；
 * 奖励免责小字 135 行保留；奖励窄口径检查器 0 命中；新增 FAQ Q4 126 行。
 * 内存 D1（node:sqlite）：seedIfEmpty + seed-platform-faqs.sql + migration-022 两遍
 * + migration-027 两遍 + seed-platform-rewards + migration-021
 * + seed-expansion-candidates + migration-033 两遍；种子已同步改写，
 * 故先把 5 家介绍（zh-CN/en）与 7 个奖励格恢复为旧口径，再应用 034/035 两遍。
 * 只用本地库，不动线上 D1，不改奖励行以外的任何数据。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const { db, makeD1 } = await import("./fake-d1");

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"];
const CASINOS = [
  "bc-game", "betfury", "betpanda", "cloudbet", "dexsport", "duelbits",
  "fortunejack", "gamdom", "rainbet", "rollbit", "roobet", "shuffle",
  "sportsbet", "stake", "thrill",
];
const HIT = ["duelbits", "fortunejack", "gamdom", "rollbit", "sportsbet"];
/** Q1 一致性断言豁免的 9 家 Betting 平台（与 f-group-expansion 同款清单）：
 * 种子 FAQ 已由迁移 083/084 改成专属描述，migration-013 翻译行仍是旧模板句——
 * 有意不一致，migration-013 是历史文件不改。仅豁免本文件 Q1 一致性断言的等值比对。 */
const Q1_BETTING_EXEMPT = [
  "bc-game", "betfury", "betpanda", "rainbet", "roobet", "shuffle", "thrill", "stake", "cloudbet",
];
const Q4_SLUGS = CASINOS.filter((s) => s !== "dexsport");
const FUNWEB = ["missav", "pornhub", "xvideos", "xnxx", "xhamster", "eslive", "nordvpn", "surfshark"];

/** 各语言 Q2 披露句特征片段（与 tests/faq-q2-disclosure-20261128.test.ts 的 DISC 一致）。 */
const DISC: Record<string, string> = {
  "zh-CN": "联盟佣金链接",
  "zh-TW": "聯盟佣金連結",
  en: "affiliate commission links",
  ko: "제휴 수수료 링크",
  ja: "アフィリエイトリンクが含まれています",
  ar: "روابط عمولة تابعة",
  th: "ค่าคอมมิชชันพันธมิตร",
  es: "comisión de afiliados",
  fr: "commission d'affiliation",
};

/** 赌场 Q2 旧答案模板（保留，不动；与 Q2 测试的 OLD_ANS 一致）。 */
const Q2_ANS: Record<string, string> = {
  "zh-CN": "仅限18+合规地区用户。本页包含联盟佣金链接，但不影响平台的独立客观排名。请遵守当地法律法规。",
  "zh-TW": "僅限18+合規地區用戶。本頁包含聯盟佣金連結，但不影響平台的獨立客觀排名。請遵守當地法律法規。",
  en: "Only for users aged 18+ in compliant regions. This page contains affiliate commission links, which do not affect the platform's independent, objective ranking. Please follow your local laws and regulations.",
  ko: "18세 이상이며 규정을 준수하는 지역의 사용자만 이용할 수 있습니다. 이 페이지에는 제휴 수수료 링크가 포함되어 있지만, 플랫폼의 독립적이고 객관적인 순위에는 영향을 주지 않습니다. 현지 법규를 준수해 주세요.",
  ja: "18歳以上で、法令に適合する地域のユーザーのみご利用いただけます。本ページにはアフィリエイトリンクが含まれていますが、プラットフォームの独立した客観的なランキングには影響しません。現地の法令を遵守してください。",
  ar: "للمستخدمين البالغين 18 عامًا فأكثر في المناطق المتوافقة مع القوانين فقط. تحتوي هذه الصفحة على روابط عمولة تابعة، لكنها لا تؤثر على التصنيف المستقل والموضوعي للمنصة. يُرجى الالتزام بالقوانين واللوائح المحلية.",
  th: "สำหรับผู้ใช้ที่มีอายุ 18 ปีขึ้นไปในพื้นที่ที่ถูกต้องตามกฎหมายเท่านั้น หน้านี้มีลิงก์ค่าคอมมิชชันพันธมิตร แต่ไม่มีผลต่อการจัดอันดับที่เป็นอิสระและเป็นกลางของแพลตฟอร์ม โปรดปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น",
  es: "Solo para usuarios mayores de 18 años en regiones donde su uso es legal. Esta página contiene enlaces de comisión de afiliados, que no afectan la clasificación independiente y objetiva de la plataforma. Respeta las leyes y normativas locales.",
  fr: "Réservé aux utilisateurs de 18 ans et plus dans les régions conformes à la loi. Cette page contient des liens de commission d'affiliation, qui n'affectent pas le classement indépendant et objectif de la plateforme. Veuillez respecter les lois et réglementations locales.",
};


/** Q4 答案结尾句（九语言；与 migration-035 一致）。 */
const Q4_CLOSING: Record<string, string> = {
  "zh-CN": "具体活动与条款以官方网站为准。",
  "zh-TW": "具體活動與條款以官方網站為準。",
  "en": "See the official website for current activities and terms.",
  "ko": "구체적인 프로모션과 약관은 공식 웹사이트를 확인하세요.",
  "ja": "具体的なプロモーションと規約は公式サイトをご確認ください。",
  "ar": "راجع الموقع الرسمي للاطلاع على العروض والشروط الحالية.",
  "th": "ดูกิจกรรมและข้อกำหนดปัจจุบันได้ที่เว็บไซต์ทางการ",
  "es": "Consulta el sitio web oficial para ver las promociones y los términos vigentes.",
  "fr": "Consultez le site officiel pour les promotions et les conditions en vigueur.",
};

/** Q4 问题模板（九语言；{n} 为平台展示名，与 migration-035 一致）。 */
const Q4_QUESTIONS: Record<string, string> = {
  "zh-CN": "{n} 有哪些持续活动、VIP 或赛事？",
  "zh-TW": "{n} 有哪些持續活動、VIP 或賽事？",
  en: "What ongoing promotions, VIP perks or tournaments does {n} offer?",
  ko: "{n}의 지속 프로모션, VIP 혜택, 토너먼트에는 어떤 것이 있나요?",
  ja: "{n}にはどのような継続プロモーション、VIP特典、トーナメントがありますか？",
  ar: "ما العروض المستمرة ومزايا VIP والبطولات التي يقدمها {n}؟",
  th: "{n} มีโปรโมชันต่อเนื่อง สิทธิประโยชน์ VIP และทัวร์นาเมนต์อะไรบ้าง",
  es: "¿Qué promociones continuas, ventajas VIP o torneos ofrece {n}?",
  fr: "Quelles promotions continues, quels avantages VIP ou tournois {n} propose-t-il?",
};

/** Q4 平台展示名。 */
const Q4_NAMES: Record<string, string> = {
  "bc-game": "BC.GAME",
  "betfury": "BetFury",
  "betpanda": "Betpanda",
  "cloudbet": "Cloudbet",
  "duelbits": "Duelbits",
  "fortunejack": "FortuneJack",
  "gamdom": "Gamdom",
  "rainbet": "Rainbet",
  "rollbit": "Rollbit",
  "roobet": "Roobet",
  "shuffle": "Shuffle",
  "sportsbet": "Sportsbet.io",
  "stake": "Stake",
  "thrill": "Thrill",
};

/** 恢复用的旧介绍（zh-CN/en，线上 D1 实查值；Q1 旧答案 = 旧介绍）。 */
const OLD_INTRO: Record<string, Record<string, [string, string]>> = {
  "duelbits": {
    "zh-CN": ["加密娱乐场与体育博彩平台，5,000+ 游戏，推荐与合作伙伴计划并行。", "加密娱乐场与体育博彩平台，提供 4,000–5,000+ 游戏；推荐计划与专业合作伙伴计划并行，专业计划 RevShare 20%–40%。"],
    "en": ["加密娱乐场与体育博彩平台，5,000+ 游戏，推荐与合作伙伴计划并行。", "A crypto casino and sportsbook offering 4,000–5,000+ games; its refer-a-friend program and professional Duelbits Partners program (RevShare 20%–40%) run in parallel."],
  },
  "fortunejack": {
    "zh-CN": ["老牌比特币娱乐场与体育博彩平台，2014 年成立，合作伙伴返佣最高 70%。", "2014 年成立的老牌比特币娱乐场与体育博彩平台；合作伙伴计划 RevShare 最高 70%（首月），无负结转。"],
    "en": ["老牌比特币娱乐场与体育博彩平台，2014 年成立，合作伙伴返佣最高 70%。", "A long-running Bitcoin casino and sportsbook founded in 2014; its partner program pays RevShare up to 70% in the first month with no negative carryover."],
  },
  "gamdom": {
    "zh-CN": ["加密娱乐场平台，联盟计划固定 40% 净收益分成，无负结转。", "加密娱乐场平台；联盟计划固定 40% 净收益分成，无负结转，按月结算；站内推荐返佣为 house edge 的 10%–20%。"],
    "en": ["加密娱乐场平台，联盟计划固定 40% 净收益分成，无负结转。", "A crypto casino; its affiliate program pays a flat 40% net revenue share with no negative carryover and monthly payouts; in-account referrals pay 10%–20% of the house edge."],
  },
  "rollbit": {
    "zh-CN": ["加密娱乐场与 1000 倍杠杆交易平台，推荐返佣为 house edge 的 10%。", "加密娱乐场与交易平台，提供 10,000+ 娱乐场游戏与最高 1000 倍杠杆期货；站内推荐返佣为被推荐人下注 house edge 的 10%。"],
    "en": ["加密娱乐场与 1000 倍杠杆交易平台，推荐返佣为 house edge 的 10%。", "A crypto casino and trading platform with 10,000+ casino games and futures up to 1000x leverage; its in-account referral pays 10% of the house edge on referred wagers."],
  },
  "sportsbet": {
    "zh-CN": ["加密体育博彩与娱乐场平台，2016 年成立，联盟返佣最高 35%。", "Yolo Group 旗下加密体育博彩与娱乐场平台，2016 年成立；联盟计划经 Partners.io 运营，RevShare 最高 35%。"],
    "en": ["加密体育博彩与娱乐场平台，2016 年成立，联盟返佣最高 35%。", "A crypto sportsbook and casino operated by Yolo Group, founded in 2016; its affiliate program runs via Partners.io with RevShare up to 35%."],
  },
};

/** 恢复用的新介绍逐字期望（zh-CN/en，migration-034 改后值）。 */
const NEW_INTRO: Record<string, Record<string, [string, string]>> = {
  "duelbits": {
    "zh-CN": ["加密娱乐场与体育博彩平台，5,000+ 游戏，迎新免费旋转与返水奖励。", "加密娱乐场与体育博彩平台，提供 4,000–5,000+ 游戏；新人活动 Rookie Rush 含 500 次免费旋转与 100 美元免费投注，另有 Ace's Rewards 返水奖励。"],
    "en": ["A crypto casino and sportsbook with 5,000+ games, welcome free spins and rakeback rewards.", "A crypto casino and sportsbook offering 4,000–5,000+ games; the Rookie Rush new-player offer includes 500 free spins and a $100 free bet, plus Ace's Rewards rakeback."],
  },
  "fortunejack": {
    "zh-CN": ["老牌比特币娱乐场与体育博彩平台，2014 年成立，迎新免费旋转与免费投注。", "2014 年成立的老牌比特币娱乐场与体育博彩平台；娱乐场迎新分 4 项任务，免费旋转共最高 5,000 次，体育免费投注最高 200 美元。"],
    "en": ["A long-running Bitcoin casino and sportsbook founded in 2014, with welcome free spins and free bets.", "A long-running Bitcoin casino and sportsbook founded in 2014; the casino welcome offer spans 4 missions with up to 5,000 free spins in total, and the sports free bet goes up to $200."],
  },
  "gamdom": {
    "zh-CN": ["加密娱乐场平台，注册 7 天 15% 返水。", "加密娱乐场平台；注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求）。"],
    "en": ["A crypto casino with 15% rakeback for 7 days after registration.", "A crypto casino; new players get 15% rakeback for the first 7 days after registration (activate within 6 hours of signing up; no wagering requirement on rakeback)."],
  },
  "rollbit": {
    "zh-CN": ["加密娱乐场与 1000 倍杠杆交易平台，首日 15% 返水。", "加密娱乐场与交易平台，提供 10,000+ 娱乐场游戏与最高 1000 倍杠杆期货；注册后首 24 小时 15% 返水，之后 5% 持续返水。"],
    "en": ["A crypto casino and 1000x leverage trading platform with 15% rakeback on day one.", "A crypto casino and trading platform with 10,000+ casino games and futures up to 1000x leverage; new accounts get 15% rakeback for the first 24 hours after registration, then 5% ongoing rakeback."],
  },
  "sportsbet": {
    "zh-CN": ["加密体育博彩与娱乐场平台，2016 年成立，首存 100% 最高 300 USDT。", "Yolo Group 旗下加密体育博彩与娱乐场平台，2016 年成立；首存 100% 匹配最高 300 USDT（体育或娱乐场）。"],
    "en": ["A crypto sportsbook and casino founded in 2016, with a 100% first-deposit match up to 300 USDT.", "A crypto sportsbook and casino operated by Yolo Group, founded in 2016; the first deposit is matched 100% up to 300 USDT (sports or casino)."],
  },
};

/** 恢复用的旧奖励格 [slug, locale, field, old]。 */
const OLD_REWARDS: Array<[string, string, string, string]> = [
  ["gamdom", "zh-CN", "body", "注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求）；联盟计划固定 40% 净收益分成，无负结转。"],
  ["rollbit", "en", "body", "No welcome bonus; 15% rakeback for the first 24 hours after registration (some sources say 10% Rakeboost — unverified), then 5% ongoing rakeback; in-account referrals pay 10% of the house edge on referred wagers."],
  ["cloudbet", "zh-CN", "terms", "无流水要求；自首存后首注起 30 天或达上限时结束；个别联盟站另称首存 50 美元+ 得 150 免费旋转，未经官网证实。"],
  ["roobet", "en", "terms", "Rakeback has no wagering requirement once received. Each deposit must be wagered once before withdrawal. Affiliate sites' claim of a 100% deposit match conflicts with official policy and was not used."],
  ["stake", "zh-CN", "body", "联盟站专属：用码 SICOM 可得 200% 首存匹配，最高 4,000 美元（最低存款 10 美元，须注册后 24 小时内领取）；官网无传统首存匹配，另有 Rakeback 与 VIP 体系。"],
  ["stake", "en", "terms", "Wagering 40x (deposit + bonus), to be completed within 30 days. The bonus figures follow affiliate-site reporting; see the official website for details."],
  ["shuffle", "zh-CN", "body", "联盟站专属：用码 CORG 可得 200% 首存匹配，最高 2,000 美元（最低存款 20 美元）；官网标准为 100% 最高 1,000 美元。"],
];

/** 保留的用户向返水行抽查 [slug, locale, field, 须含子串]。 */
const KEEPS: Array<[string, string, string, string]> = [
  ["betpanda", "zh-CN", "body", "\u6bcf\u5468\u8fd4\u73b0 10%"],
  ["bc-game", "ar", "body", "360%"],
  ["duelbits", "ar", "body", "50%"],
  ["thrill", "ar", "body", "\u0627\u0633\u062a\u0631\u062f\u0627\u062f \u0641\u0648\u0631\u064a"],
  ["rollbit", "ar", "badge", "15%"],
];

const ACCENT: Record<string, string> = {
  à: "a", á: "a", â: "a", ã: "a", ä: "a", å: "a",
  è: "e", é: "e", ê: "e", ë: "e",
  ì: "i", í: "i", î: "i", ï: "i",
  ò: "o", ó: "o", ô: "o", õ: "o", ö: "o",
  ù: "u", ú: "u", û: "u", ü: "u",
  ý: "y", ÿ: "y", ñ: "n", ç: "c",
};

function normalize(text: string): string {
  return text
    .split("")
    .map((c) => ACCENT[c] ?? c)
    .join("")
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[–—]/g, "-");
}

/** 介绍/FAQ 检查器：与 tests/rebate-cleanup-20261128.test.ts 的 rebateViolations 逐字一致。 */
const HARD: RegExp[] = [
  /返佣|佣金|分成|分润|联盟|推荐|返利|次级|聯盟|推薦|傭/,
  /rebate|commission|affiliate|referral|referrer|revshare|fee[\s-]?share|revenue[\s-]?share|cashback|partner program|sub-affiliate/,
  /리베이트|커미션|제휴|추천|파트너 프로그램|앰배서더/,
  /リベート|コミッション|アフィリエイト|紹介プログラム|紹介収益|紹介報酬|パートナープログラム|アンバサダー/,
  /عمولة|الإحالة|برنامج الإحالة|التابعين|برنامج الشركاء/,
  /คอมมิชชัน|คอมมิชชั่น|โปรแกรมพันธมิตร|โปรแกรมแนะนำ|ส่วนแบ่งค่าธรรมเนียม|แบ่งรายได้|รางวัลแนะนำ/,
  /afiliad|recomend|repart|cashback|programa (?:global )?de socios|embajadores/,
  /affiliation|parrainage|remboursement|retrocommission|programme de partenaires|programme d'ambassadeurs/,
];

const GATED: Array<[string, RegExp]> = [
  ["수수료", /제휴|추천|파트너|수익 배분|수익배분/],
  ["報酬", /アフィリエイト|紹介|パートナー/],
  ["حصة", /الإحالة|الإيرادات|الشريك|التابع/],
  ["รายได้", /แนะนำ|พันธมิตร|แบ่ง|ส่วนแบ่ง/],
  ["comision", /afiliad|recomend|repart|participacion|ingresos|socios|embajadores/],
  ["commission", /affiliation|parrainage|part des revenus|partenaires|ambassadeur/],
  ["remise", /affiliation|parrainage|part des revenus/],
];

export function rebateViolations(text: string): string[] {
  const n = normalize(text);
  const out: string[] = [];
  for (const rx of HARD) {
    const m = rx.exec(n);
    if (m) out.push(m[0]);
  }
  for (const [word, gate] of GATED) {
    if (n.includes(word) && gate.test(n)) out.push(`${word}+context`);
  }
  return out;
}

/** 奖励窄口径检查器：只禁推荐人分成侧表述；用户向返水/返现/rakeback 不计入。 */
const RW_HARD: RegExp[] = [
  /返佣|佣金|分成|分润|联盟|推荐计划|推荐奖励|推荐返佣|合作伙伴|次级|RevShare|聯盟|推薦/,
  /commission|affiliate|referral|referrer|revshare|revenue share|fee share|partner program|sub-affiliate/,
  /제휴|추천 프로그램|추천인|추천 수익|수익 배분|파트너 프로그램/,
  /アフィリエイト|紹介プログラム|紹介収益|紹介報酬|レベニューシェア|パートナープログラム/,
  /عمولة|الإحالة|برنامج الإحالة|التابعين|برنامج الشركاء|حصة الإيرادات/,
  /คอมมิชชัน|คอมมิชชั่น|โปรแกรมพันธมิตร|โปรแกรมแนะนำ|แบ่งรายได้|ส่วนแบ่งค่าธรรมเนียม/,
  /afiliad|recomend|repart|programa de socios|participacion en los ingresos/,
  /affiliation|parrainage|programme de partenaires|partage des revenus|commission/,
];

export function rewardViolations(text: string): string[] {
  const n = normalize(text);
  const out: string[] = [];
  for (const rx of RW_HARD) {
    const m = rx.exec(n);
    if (m) out.push(m[0]);
  }
  return out;
}

type TextRow = { slug: string; locale: string; field: string; text: string };

/** 恢复旧口径前的快照（beforeAll 内记录，供“恢复本身忠实”断言用）。 */
const before034Intro = new Map<string, string>();
const before034Rewards = new Map<string, string>();
/** 迁移前免责小字快照（种子值；ko 行结尾为西文句号，与 lib/rewards.ts 默认文案的全角句号有一字之差，属既有种子与代码默认值的不一致，本轮不改）。 */
const beforeDisclaimers = new Map<string, string>();

describe("赌场返佣清理 migration-034 / 内容丰富 migration-035（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-006-platform-rewards.sql")); // platform_faqs / platform_rewards 表
    db.exec(read("database/migration-011-rewards-traceability.sql")); // rewards source_url 等列
    db.exec(read("database/migration-012-detail-sections.sql")); // 022 §3 前置
    db.exec(read("database/migration-019-funweb-subcategories.sql")); // J 组同款前置
    const { seedIfEmpty } = await import("@/lib/d1");
    await seedIfEmpty(makeD1(db)); // 43 家平台 + zh-CN 翻译行
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('fun-web', 'Fun Web')").run();
    for (const [i, slug] of FUNWEB.entries()) {
      db.prepare(
        "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES (?, ?, ?, 'fun-web', ?, ?)",
      ).run(`t-${slug}`, slug, slug, `https://example.com/${slug}`, (i + 1) * 10);
    }
    db.exec(read("database/migration-016-tags.sql")); // 022 §4 前置（平台行落库后）
    db.exec(read("database/migration-013-platform-i18n-seed.sql")); // 11 家非 022 赌场 × 7 语言翻译行
    db.exec(read("database/seed-platform-faqs.sql")); // 29 家 × 9 语言 × 3 条 = 783 行
    db.exec(read("database/migration-022-content-enrichment.sql"));
    db.exec(read("database/migration-022-content-enrichment.sql"));
    db.exec(read("database/migration-027-rebate-cleanup-20261128.sql"));
    db.exec(read("database/migration-027-rebate-cleanup-20261128.sql"));
    db.exec(read("database/seed-platform-rewards-20261127.sql")); // 28 家 × 9 语言奖励行
    db.exec(read("database/seed-platform-rewards-bcgame.sql")); // bc-game 奖励 9 行（单独文件）
    db.exec(read("database/migration-021-rewards-completion.sql")); // gamdom/rollbit 奖励 7 语言
    db.exec(read("database/seed-expansion-candidates-20261127.sql")); // cand 行 + FAQ + gamdom/rollbit en/zh-CN 奖励
    db.exec(read("database/migration-033-faq-q2-disclosure-removal-20261128.sql"));
    db.exec(read("database/migration-033-faq-q2-disclosure-removal-20261128.sql"));

    // 恢复旧口径，模拟线上 D1 迁移前状态（种子文件本身已改干净）。
    for (const slug of HIT) {
      for (const loc of ["zh-CN", "en"]) {
        const [tag, desc] = OLD_INTRO[slug][loc];
        before034Intro.set(`${slug}/${loc}/tagline`, tag);
        before034Intro.set(`${slug}/${loc}/description`, desc);
        before034Intro.set(`${slug}/${loc}/Q1`, desc);
        if (loc === "zh-CN") {
          db.prepare("UPDATE platforms SET tagline = ?, description = ? WHERE slug = ?").run(tag, desc, slug);
        } else {
          db.prepare(
            "UPDATE platform_translations SET tagline = ?, description = ? WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = ?",
          ).run(tag, desc, slug, loc);
        }
        db.prepare("UPDATE platform_faqs SET answer = ? WHERE id = ?").run(desc, `faq-${slug}-${loc}-1`);
      }
    }
    for (const [slug, loc, field, old] of OLD_REWARDS) {
      before034Rewards.set(`${slug}/${loc}/${field}`, old);
      db.prepare(`UPDATE platform_rewards SET ${field} = ? WHERE id = ?`).run(old, `rw-${slug}-${loc}`);
    }

    // 快照迁移前免责小字（种子值）。
    for (const r of db
      .prepare(
        "SELECT p.slug AS slug, r.locale AS locale, r.disclaimer AS disclaimer FROM platform_rewards r JOIN platforms p ON p.id = r.platform_id WHERE p.category = 'casino'",
      )
      .all() as Array<{ slug: string; locale: string; disclaimer: string }>) {
      beforeDisclaimers.set(`${r.slug}/${r.locale}`, r.disclaimer);
    }

    // 应用 migration-034 / 035 各两遍：验证有效 + 幂等。
    db.exec(read("database/migration-034-casino-rebate-cleanup-20261128.sql"));
    db.exec(read("database/migration-034-casino-rebate-cleanup-20261128.sql"));
    db.exec(read("database/migration-035-casino-content-enrichment-20261128.sql"));
    db.exec(read("database/migration-035-casino-content-enrichment-20261128.sql"));
  });

  function introRows(): TextRow[] {
    const rows = db
      .prepare(
        "SELECT p.slug AS slug, p.tagline AS tagline, p.description AS description FROM platforms p WHERE p.category = 'casino'",
      )
      .all() as Array<{ slug: string; tagline: string; description: string }>;
    const out: TextRow[] = [];
    for (const r of rows) {
      out.push({ slug: r.slug, locale: "zh-CN", field: "platforms.tagline", text: r.tagline });
      out.push({ slug: r.slug, locale: "zh-CN", field: "platforms.description", text: r.description });
    }
    const trs = db
      .prepare(
        "SELECT p.slug AS slug, t.locale AS locale, t.tagline AS tagline, t.description AS description FROM platform_translations t JOIN platforms p ON p.id = t.platform_id WHERE p.category = 'casino'",
      )
      .all() as Array<{ slug: string; locale: string; tagline: string; description: string }>;
    for (const r of trs) {
      out.push({ slug: r.slug, locale: r.locale, field: "translations.tagline", text: r.tagline });
      out.push({ slug: r.slug, locale: r.locale, field: "translations.description", text: r.description });
    }
    return out;
  }

  function faq1Rows(): TextRow[] {
    const rows = db
      .prepare(
        "SELECT p.slug AS slug, f.locale AS locale, f.answer AS answer FROM platform_faqs f JOIN platforms p ON p.id = f.platform_id WHERE p.category = 'casino' AND f.sort_order = 1",
      )
      .all() as Array<{ slug: string; locale: string; answer: string }>;
    return rows.map((r) => ({ slug: r.slug, locale: r.locale, field: "faqs.Q1", text: r.answer }));
  }

  it("检查器本身：旧口径样本命中，奖励窄口径不误判用户向返水", () => {
    const positive = [
      "联盟返佣最高 50%。",
      "affiliate commission of up to 50%",
      "Le programme d'affiliation verse jusqu'à 60 % de commission.",
      "第二季聯盟計劃最高 25%。",
    ];
    for (const t of positive) expect(rebateViolations(t).length, t).toBeGreaterThan(0);
    const rewardPositive = [
      "联盟计划固定 40% 净收益分成，无负结转。",
      "the affiliate program pays a flat 40% net revenue share with no negative carryover.",
      "站内推荐返佣为被推荐人下注 house edge 的 10%。",
      "奖励数字为联盟站口径",
    ];
    for (const t of rewardPositive) expect(rewardViolations(t).length, t).toBeGreaterThan(0);
    const neutral = [
      "注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求）。",
      "15% rakeback for the first 7 days after registration.",
      "每周返现 10% 与每周四 20% Reload",
      "Jupiter 卡消费 2% 返现。",
    ];
    for (const t of neutral) {
      expect(rebateViolations(t), t).toEqual([]);
      expect(rewardViolations(t), t).toEqual([]);
    }
  });

  it("恢复本身忠实：恢复的 30 格介绍 + 7 格奖励在迁移前确实命中检查器", () => {
    for (const [k, v] of before034Intro) {
      expect(rebateViolations(v).length, k).toBeGreaterThan(0);
    }
    for (const [k, v] of before034Rewards) {
      expect(rewardViolations(v).length, k).toBeGreaterThan(0);
    }
    expect(before034Intro.size).toBe(5 * 2 * 3);
    expect(before034Rewards.size).toBe(7);
  });

  it("A 清单：15 家介绍（基表 + 翻译）与 FAQ Q1 全语言无返佣/佣金/分成词", () => {
    const trCount = (
      db.prepare(
        "SELECT COUNT(*) AS n FROM platform_translations t JOIN platforms p ON p.id = t.platform_id WHERE p.category = 'casino'",
      ).get() as { n: number }
    ).n;
    expect(trCount).toBe(15 + 5 * 8 + 10 * 7); // zh-CN 15 行 + 022 的 5 家 × 8 语言 + 013 的 10 家 × 7 语言（bk8 7 行无平台行） = 125 行
    const intros = introRows();
    expect(intros.length).toBe(15 * 2 + 125 * 2);
    const badIntro = intros.filter((r) => rebateViolations(r.text).length > 0);
    expect(badIntro.map((r) => `${r.slug}/${r.locale}/${r.field}:${rebateViolations(r.text).join(",")}`)).toEqual([]);

    const faqs = faq1Rows();
    expect(faqs.length).toBe(15 * 9);
    const badFaq = faqs.filter((r) => rebateViolations(r.text).length > 0);
    expect(badFaq.map((r) => `${r.slug}/${r.locale}:${rebateViolations(r.text).join(",")}`)).toEqual([]);

    // 恢复过的 5 家 zh-CN/en 介绍逐字等于新文本（证明 034 确实改写，而非种子本来干净）。
    for (const slug of HIT) {
      for (const loc of ["zh-CN", "en"]) {
        const [tag, desc] = NEW_INTRO[slug][loc];
        if (loc === "zh-CN") {
          const row = db.prepare("SELECT tagline, description FROM platforms WHERE slug = ?").get(slug) as {
            tagline: string;
            description: string;
          };
          expect(row.tagline, `${slug}/zh-CN tagline`).toBe(tag);
          expect(row.description, `${slug}/zh-CN description`).toBe(desc);
        } else {
          const row = db
            .prepare(
              "SELECT tagline, description FROM platform_translations WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = ?",
            )
            .get(slug, loc) as { tagline: string; description: string };
          expect(row.tagline, `${slug}/en tagline`).toBe(tag);
          expect(row.description, `${slug}/en description`).toBe(desc);
        }
        const faq = db.prepare("SELECT answer FROM platform_faqs WHERE id = ?").get(`faq-${slug}-${loc}-1`) as {
          answer: string;
        };
        expect(faq.answer, `${slug}/${loc} Q1`).toBe(desc);
      }
    }
  });

  it("en tagline 已补译：15 家 en tagline 均不含 CJK", () => {
    const cjk = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;
    for (const slug of CASINOS) {
      const row = db
        .prepare(
          "SELECT tagline FROM platform_translations WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = 'en'",
        )
        .get(slug) as { tagline: string };
      expect(row?.tagline, `${slug}/en tagline`).toBeTruthy();
      expect(row.tagline, `${slug}/en tagline 仍为中文`).not.toMatch(cjk);
    }
  });

  it("Q1 答案与介绍译文一致（J 组同款规则，非 zh-CN 语言；9 家 Betting 平台豁免等值比对——种子 FAQ 已由迁移 083/084 接管，migration-013 为历史文件；缺翻译行时回退基表介绍）", () => {
    for (const slug of CASINOS) {
      for (const loc of LOCALES.filter((l) => l !== "zh-CN")) {
        const faq = db
          .prepare(
            "SELECT answer FROM platform_faqs WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = ? AND sort_order = 1",
          )
          .get(slug, loc) as { answer: string };
        const tr = db
          .prepare(
            "SELECT description FROM platform_translations WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = ?",
          )
          .get(slug, loc) as { description: string } | undefined;
        const desc = tr?.description ??
          (db.prepare("SELECT description FROM platforms WHERE slug = ?").get(slug) as { description: string })
            .description;
        expect(faq?.answer, `${slug}/${loc} Q1`).toBeTruthy();
        // 豁免：9 家 Betting 平台只验答案非空，不验与 migration-013 旧模板句等值。
        if (Q1_BETTING_EXEMPT.includes(slug)) continue;
        expect(faq.answer, `${slug}/${loc} Q1`).toBe(desc);
      }
    }
  });

  it("B 披露句保留：15 家 Q2 135 行披露句仍在，答案逐字等于旧模板", () => {
    const rows = db
      .prepare(
        "SELECT p.slug AS slug, f.locale AS locale, f.answer AS answer FROM platform_faqs f JOIN platforms p ON p.id = f.platform_id WHERE p.category = 'casino' AND f.sort_order = 2",
      )
      .all() as Array<{ slug: string; locale: string; answer: string }>;
    expect(rows.length).toBe(15 * 9);
    for (const r of rows) {
      expect(r.answer, `${r.slug}/${r.locale} 披露句`).toContain(DISC[r.locale]);
      expect(r.answer, `${r.slug}/${r.locale} 答案`).toBe(Q2_ANS[r.locale]);
    }
  });

  it("C 免责小字保留：15 家奖励 135 行 disclaimer 非空，且迁移前后一字未变", () => {
    const rows = db
      .prepare(
        "SELECT p.slug AS slug, r.locale AS locale, r.disclaimer AS disclaimer FROM platform_rewards r JOIN platforms p ON p.id = r.platform_id WHERE p.category = 'casino'",
      )
      .all() as Array<{ slug: string; locale: string; disclaimer: string }>;
    expect(rows.length).toBe(15 * 9);
    expect(beforeDisclaimers.size).toBe(15 * 9);
    for (const r of rows) {
      expect(r.disclaimer, `${r.slug}/${r.locale} disclaimer 为空`).toBeTruthy();
      expect(r.disclaimer, `${r.slug}/${r.locale} disclaimer 被改动`).toBe(beforeDisclaimers.get(`${r.slug}/${r.locale}`));
    }
  });

  it("D 奖励：135 行窄口径检查器 0 命中；用户向返水行仍在；恢复格已改写", () => {
    const rows = db
      .prepare(
        "SELECT p.slug AS slug, r.locale AS locale, r.title AS title, r.body AS body, r.terms AS terms, r.badge AS badge FROM platform_rewards r JOIN platforms p ON p.id = r.platform_id WHERE p.category = 'casino'",
      )
      .all() as Array<{ slug: string; locale: string; title: string; body: string; terms: string; badge: string }>;
    expect(rows.length).toBe(15 * 9);
    const bad: string[] = [];
    for (const r of rows) {
      for (const [field, text] of [
        ["title", r.title],
        ["body", r.body],
        ["terms", r.terms],
        ["badge", r.badge],
      ] as Array<[string, string]>) {
        const v = rewardViolations(text);
        if (v.length > 0) bad.push(`${r.slug}/${r.locale}/${field}:${v.join(",")}`);
      }
    }
    expect(bad).toEqual([]);
    // 用户向返水/返现行仍在（非推荐人佣金，按清理边界保留）。
    for (const [slug, loc, field, sub] of KEEPS) {
      const row = rows.find((r) => r.slug === slug && r.locale === loc) as unknown as Record<string, string>;
      expect(row?.[field], `${slug}/${loc}/${field} 保留行缺失`).toContain(sub);
    }
    // 恢复过的 7 格已改写为新文本（逐字）。
    for (const [slug, loc, field] of OLD_REWARDS) {
      const row = db.prepare(`SELECT ${field} FROM platform_rewards WHERE id = ?`).get(`rw-${slug}-${loc}`) as Record<
        string,
        string
      >;
      expect(row[field], `${slug}/${loc}/${field} 未改写`).not.toBe(before034Rewards.get(`${slug}/${loc}/${field}`));
      expect(rewardViolations(row[field]), `${slug}/${loc}/${field}`).toEqual([]);
    }
  });

  it("E 新增 Q4：14 家 × 9 语言 = 126 行，dexsport 无 Q4，问题与结尾句正确", () => {
    const rows = db
      .prepare(
        "SELECT p.slug AS slug, f.locale AS locale, f.question AS question, f.answer AS answer, f.sort_order AS sort_order, f.status AS status FROM platform_faqs f JOIN platforms p ON p.id = f.platform_id WHERE p.category = 'casino' AND f.sort_order = 4",
      )
      .all() as Array<{ slug: string; locale: string; question: string; answer: string; sort_order: number; status: string }>;
    expect(rows.length).toBe(14 * 9);
    for (const slug of Q4_SLUGS) {
      const rs = rows.filter((r) => r.slug === slug);
      expect(rs.length, `${slug} Q4 行数`).toBe(9);
      for (const r of rs) {
        expect(r.sort_order, `${slug}/${r.locale} sort_order`).toBe(4);
        expect(r.status, `${slug}/${r.locale} status`).toBe("published");
        expect(r.question, `${slug}/${r.locale} 问题模板`).toBe(
          Q4_QUESTIONS[r.locale].replace("{n}", Q4_NAMES[slug]),
        );
        expect(r.answer, `${slug}/${r.locale} 结尾句`).toContain(Q4_CLOSING[r.locale]);
        expect(rebateViolations(r.question), `${slug}/${r.locale} Q4 问题`).toEqual([]);
        expect(rebateViolations(r.answer), `${slug}/${r.locale} Q4 答案`).toEqual([]);
      }
    }
    const dex = db
      .prepare(
        "SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'dexsport') AND sort_order = 4",
      )
      .get() as { n: number };
    expect(dex.n).toBe(0);
    // 问题模板抽查。
    const stakeZh = rows.find((r) => r.slug === "stake" && r.locale === "zh-CN");
    expect(stakeZh?.question).toBe("Stake 有哪些持续活动、VIP 或赛事？");
    const stakeEn = rows.find((r) => r.slug === "stake" && r.locale === "en");
    expect(stakeEn?.question).toBe("What ongoing promotions, VIP perks or tournaments does Stake offer?");
  });

  it("F 种子与迁移文件静态核查：赌场介绍/FAQ/奖励行干净（Q2 与注释除外）", () => {
    const hitsSlug = (line: string, slug: string) =>
      line.includes(`'cand_${slug}'`) ||
      line.includes(`slug = '${slug}'`) ||
      line.includes(`('${slug}',`) ||
      line.includes(`faq-${slug}-`) ||
      line.includes(`rw-${slug}-`);
    const unq = (line: string) => line.replace(/''/g, "'");
    // 介绍/FAQ 文件：介绍检查器；跳过注释、奖励行、FAQ Q2/Q3 行。
    for (const f of [
      "database/seed.sql",
      "database/migration-022-content-enrichment.sql",
      "database/seed-expansion-candidates-20261127.sql",
    ]) {
      const lines = read(f).split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = unq(lines[i]);
        if (line.trimStart().startsWith("--")) continue;
        if (line.includes("platform_rewards")) continue;
        if (/faq-[a-z0-9-]+-[a-z]{2}(?:-[A-Z]{2})?-[23]/.test(line)) continue;
        if (!CASINOS.some((s) => hitsSlug(line, s))) continue;
        expect(rebateViolations(line), `${f}:${i + 1}`).toEqual([]);
      }
    }
    // 奖励文件：窄口径检查器，只查内容字段（title/body/terms/badge/disclaimer），
    // 不查 source_url 等元数据列（duelbits 来源 URL 含 referralprogram，属来源记录而非文案）。
    const litRe = /'((?:[^']|'')*)'/g;
    const contentFields = (line: string): string[] => {
      const lits = [...line.matchAll(litRe)].map((m) => m[1].replace(/''/g, "'"));
      // rewards 行字面量顺序：id, slug, locale, title, body, terms, cta, badge, disclaimer, …
      return [lits[3], lits[4], lits[5], lits[7], lits[8]].filter((x): x is string => typeof x === "string");
    };
    for (const f of [
      "database/migration-021-rewards-completion.sql",
      "database/seed-platform-rewards-20261127.sql",
      "database/seed-platform-rewards-bcgame.sql",
    ]) {
      const lines = read(f).split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.trimStart().startsWith("--")) continue;
        if (!line.includes("platform_rewards")) continue;
        if (!CASINOS.some((s) => hitsSlug(line, s))) continue;
        for (const text of contentFields(line)) {
          expect(rewardViolations(text), `${f}:${i + 1}`).toEqual([]);
        }
      }
    }
    // migration-034：§1–§3 介绍检查器，§4 奖励检查器；跳过注释行。
    {
      const lines = read("database/migration-034-casino-rebate-cleanup-20261128.sql").split("\n");
      let updates = 0;
      for (let i = 0; i < lines.length; i++) {
        const line = unq(lines[i]);
        if (line.trimStart().startsWith("--")) continue;
        if (!line.startsWith("UPDATE")) continue;
        updates++;
        if (line.startsWith("UPDATE platform_rewards")) {
          expect(rewardViolations(line), `034:${i + 1}`).toEqual([]);
        } else {
          expect(rebateViolations(line), `034:${i + 1}`).toEqual([]);
        }
        expect(line, `034:${i + 1} 不应含 Q2`).not.toContain("sort_order = 2");
      }
      expect(updates).toBe(5 + 45 + 45 + 54); // §1 5 + §2 45 + §3 45 + §4 54
    }
    // migration-035：介绍检查器；跳过注释行；135 条 INSERT，全部 sort_order=4。
    {
      const lines = read("database/migration-035-casino-content-enrichment-20261128.sql").split("\n");
      let inserts = 0;
      for (let i = 0; i < lines.length; i++) {
        const line = unq(lines[i]);
        if (line.trimStart().startsWith("--")) continue;
        if (!line.startsWith("INSERT OR IGNORE INTO platform_faqs")) continue;
        inserts++;
        expect(line, `035:${i + 1}`).toContain(", 4, 'published'");
        expect(line, `035:${i + 1} 不应含 dexsport`).not.toContain("dexsport");
        expect(rebateViolations(line), `035:${i + 1}`).toEqual([]);
      }
      expect(inserts).toBe(15 * 9);
    }
  });
});
