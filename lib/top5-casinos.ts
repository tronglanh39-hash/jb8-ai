/**
 * JB8.ai 专题《2026年亚洲五大在线赌场》— 前端内容与逻辑层。
 *
 * 宣传口径（2026-11-28 用户改写定稿）：约 3,600 字短稿，不排名、不打分，
 * 不写用户数、市场份额或绝对排名；平博888 (Pinnacle888) 与 MK体育 (MK Sports)
 * 按用户给定双语名展示；阿拉维斯球衣赞助只写俱乐部级，不写成联赛级。
 * 正文以九语言稿件 docs/drafts/top5-asian-casinos-2026*.json 为准
 * （CMS 入库后以前台 CMS 翻译为准）；本文件 mock 只在无 D1（本地开发/
 * 构建期）时兜底本专题 slug，线上 D1 存在时不用 mock。
 * FAQ、比较表、趋势、参考资料、资料卡均已随改写删除，不再渲染；
 * FAQPage 结构化数据只在 FAQ 非空时输出（新稿 FAQ 为空，只剩 Article
 * 与 BreadcrumbList 两段）。
 *
 * 数据来源优先级：CMS（cms_articles + 翻译表，后台组建字段）> 本文件 mock。
 * 字段约定（与后台组一致）：
 *   文章级 JSON：brand_links_json、related_articles_json、update_log_json
 *   翻译级 JSON：subtitle、sponsor_images_json
 * 字段未就绪（旧库缺列）时读路径回退 mock/默认值，绝不 500（见 lib/cms-store.ts
 * getTop5ExtraFields）。
 */

import { LOCALES } from "./i18n";

export const TOP5_SLUG = "top-5-asian-online-casinos-2026";
export const TOP5_CATEGORY = "casino-review";

export const TOP5_BRAND_KEYS = ["m88", "bk8", "fun88", "pinnacle", "mk"] as const;
export type Top5BrandKey = (typeof TOP5_BRAND_KEYS)[number];

export const TOP5_BRAND_NAMES: Record<Top5BrandKey, string> = {
  m88: "M88",
  bk8: "BK8",
  fun88: "FUN88",
  pinnacle: "平博888",
  mk: "MK体育",
};

/** 品牌官网公开链接默认值。BK8 一律 bk8.io；MK 官网为用户 2026-11-30 确认的 mkusdt.com。 */
export const TOP5_DEFAULT_BRAND_LINKS: Record<Top5BrandKey, string> = {
  m88: "https://www.m88.io/",
  bk8: "https://bk8.io/",
  fun88: "https://global.fun88.com/",
  pinnacle: "https://www.pinnacle.com/",
  mk: "https://mkusdt.com/",
};

/** SEO 标题 / 描述 / 关键词 —— zh-CN 为任务书给定准确值，一字不改。 */
export const TOP5_SEO_ZH_CN = {
  title: "2026年亚洲五大在线赌场评测：M88、BK8、FUN88、平博与MK体育",
  description:
    "深入评测2026年亚洲五大在线娱乐品牌，分析M88、BK8、FUN88、平博与MK体育的品牌发展、体育赞助、支持地区、货币及市场趋势。",
  keywords: [
    "2026年亚洲在线赌场",
    "亚洲在线赌场评测",
    "M88",
    "BK8",
    "FUN88",
    "平博",
    "Pinnacle",
    "MK体育",
    "阿拉维斯赞助",
    "亚洲体育博彩",
  ],
} as const;

export interface Top5Seo {
  title: string;
  description: string;
  keywords: string[];
}

/** 十语言 SEO（标题/描述/关键词均为本文件人工撰写，非机翻批量生成；品牌名与牌照号等专名不翻译；ru 行 2026-11-30 俄语轮补，AI 初稿待母语审校）。 */
export const TOP5_SEO: Record<string, Top5Seo> = {
  "zh-CN": { ...TOP5_SEO_ZH_CN, keywords: [...TOP5_SEO_ZH_CN.keywords] },
  "zh-TW": {
    title: "2026年亞洲五大線上賭場評測：M88、BK8、FUN88、平博與MK體育",
    description:
      "深入評測2026年亞洲五大線上娛樂品牌，分析M88、BK8、FUN88、平博與MK體育的品牌發展、體育贊助、支持地區、貨幣及市場趨勢。",
    keywords: ["2026年亞洲線上賭場", "亞洲線上賭場評測", "M88", "BK8", "FUN88", "平博", "Pinnacle", "MK體育", "阿拉維斯贊助", "亞洲體育博彩"],
  },
  en: {
    title: "Top 5 Asian Online Casinos 2026: M88, BK8, FUN88, Pinnacle & MK Sports Reviewed",
    description:
      "In-depth review of the five biggest Asian online entertainment brands in 2026 — M88, BK8, FUN88, Pinnacle and MK Sports: brand history, sports sponsorships, regions, currencies and market trends.",
    keywords: ["top Asian online casinos 2026", "Asian online casino review", "M88", "BK8", "FUN88", "Pinnacle", "MK Sports", "Alaves sponsorship", "Asian sports betting"],
  },
  ja: {
    title: "2026年アジアのオンラインカジノTOP5を徹底レビュー：M88・BK8・FUN88・Pinnacle・MK体育",
    description:
      "2026年のアジア主要オンラインエンターテインメントブランド5社（M88、BK8、FUN88、Pinnacle、MK体育）の歴史、スポーツスポンサーシップ、対応地域、通貨、市場トレンドを詳しく解説します。",
    keywords: ["2026年アジアオンラインカジノ", "アジアオンラインカジノレビュー", "M88", "BK8", "FUN88", "Pinnacle", "MK体育", "アラベススポンサー", "アジアスポーツベッティング"],
  },
  ko: {
    title: "2026년 아시아 5대 온라인 카지노 리뷰: M88, BK8, FUN88, 피나클, MK스포츠",
    description:
      "2026년 아시아 주요 온라인 엔터테인먼트 브랜드 5곳(M88, BK8, FUN88, 피나클, MK스포츠)의 브랜드 역사, 스포츠 스폰서십, 지원 지역, 통화, 시장 트렌드를 심층 분석합니다.",
    keywords: ["2026년 아시아 온라인 카지노", "아시아 온라인 카지노 리뷰", "M88", "BK8", "FUN88", "Pinnacle", "MK스포츠", "알라베스 스폰서십", "아시아 스포츠 베팅"],
  },
  th: {
    title: "รีวิว 5 คาสิโนออนไลน์ชั้นนำของเอเชีย 2026: M88, BK8, FUN88, Pinnacle และ MK Sports",
    description:
      "เจาะลึก 5 แบรนด์ความบันเทิงออนไลน์ชั้นนำของเอเชียในปี 2026 — M88, BK8, FUN88, Pinnacle และ MK Sports: ประวัติแบรนด์ การสนับสนุนกีฬา ภูมิภาคที่รองรับ สกุลเงิน และแนวโน้มตลาด",
    keywords: ["คาสิโนออนไลน์เอเชีย 2026", "รีวิวคาสิโนออนไลน์เอเชีย", "M88", "BK8", "FUN88", "Pinnacle", "MK Sports", "สปอนเซอร์อลาเบส", "พนันกีฬาเอเชีย"],
  },
  es: {
    title: "Los 5 mejores casinos en línea de Asia en 2026: M88, BK8, FUN88, Pinnacle y MK Sports",
    description:
      "Análisis en profundidad de las cinco grandes marcas de entretenimiento en línea de Asia en 2026: historia, patrocinios deportivos, regiones, monedas y tendencias del mercado de M88, BK8, FUN88, Pinnacle y MK Sports.",
    keywords: ["mejores casinos en línea de Asia 2026", "reseña de casinos en línea de Asia", "M88", "BK8", "FUN88", "Pinnacle", "MK Sports", "patrocinio del Alavés", "apuestas deportivas en Asia"],
  },
  fr: {
    title: "Top 5 des casinos en ligne asiatiques 2026 : M88, BK8, FUN88, Pinnacle et MK Sports",
    description:
      "Analyse approfondie des cinq grandes marques de divertissement en ligne en Asie en 2026 : histoire, parrainages sportifs, régions couvertes, devises et tendances du marché de M88, BK8, FUN88, Pinnacle et MK Sports.",
    keywords: ["meilleurs casinos en ligne d'Asie 2026", "avis casino en ligne Asie", "M88", "BK8", "FUN88", "Pinnacle", "MK Sports", "sponsoring d'Alavés", "paris sportifs en Asie"],
  },
  ar: {
    title: "أفضل 5 كازينوهات على الإنترنت في آسيا 2026: M88 وBK8 وFUN88 وPinnacle وMK Sports",
    description:
      "مراجعة معمّقة لأبرز خمس علامات ترفيه على الإنترنت في آسيا لعام 2026: تاريخ العلامات والرعايات الرياضية والمناطق والعملات واتجاهات السوق لـ M88 وBK8 وFUN88 وPinnacle وMK Sports.",
    keywords: ["أفضل كازينوهات آسيا على الإنترنت 2026", "مراجعة كازينوهات آسيا", "M88", "BK8", "FUN88", "Pinnacle", "MK Sports", "رعاية ألافيس", "المراهنات الرياضية في آسيا"],
  },
  ru: {
    title: "Топ-5 азиатских онлайн-казино 2026: обзор M88, BK8, FUN88, Pinnacle и MK Sports",
    description:
      "Подробный обзор пяти крупнейших азиатских онлайн-развлекательных брендов 2026 года — M88, BK8, FUN88, Pinnacle и MK Sports: история брендов, спортивное спонсорство, регионы, валюты и тенденции рынка.",
    keywords: ["топ азиатских онлайн-казино 2026", "обзор азиатских онлайн-казино", "M88", "BK8", "FUN88", "Pinnacle", "MK Sports", "спонсорство Алавеса", "азиатские спортивные ставки"],
  },
};

export function top5Seo(locale: string): Top5Seo {
  return TOP5_SEO[locale] ?? TOP5_SEO.en;
}

/** 十语言 hreflang（与 lib/i18n LOCALES 同序）+ x-default（P0-1，/en）。 */
export function top5Hreflang(siteUrl: string): Record<string, string> {
  const out: Record<string, string> = { "x-default": `${siteUrl}/en/articles/${TOP5_SLUG}` };
  for (const l of LOCALES) out[l] = `${siteUrl}/${l}/articles/${TOP5_SLUG}`;
  return out;
}

export type FactStatus = "verified" | "conflict" | "pending";

export interface Top5FactRow {
  label: string;
  value: string;
  status: FactStatus;
}

export interface Top5Brand {
  key: Top5BrandKey;
  name: string;
  chineseName: string;
  /** 正文（Markdown，H2/H3/段落/列表；由 CMS body_markdown 按品牌分段覆盖，见 splitBodyByBrands）。 */
  bodyMarkdown: string;
  facts: Top5FactRow[];
  /** 需醒目标注的口径提示（如平博888、MK 三者区分），无则为空。 */
  caution: string;
  sources: { title: string; url: string }[];
}

/* ---------------- 五家品牌事实（zh-CN 为准；英文版见 TOP5_BRANDS_EN） ---------------- */

export const TOP5_BRANDS: Top5Brand[] = [
  {
    key: "m88",
    name: "M88",
    chineseName: "",
    bodyMarkdown: [
      "说到体育赞助，M88 的履历格外厚重：早在 2006 年，它的名字就出现在了托特纳姆热刺的球衣上，此后又先后携手曼城、水晶宫、伯恩茅斯与莱斯特城；2020 至 2024 年，它是西甲的区域合作伙伴；2022 至 2024 年，又成为 AC 米兰的亚洲区扑克与赌场合作伙伴。",
      "如今的 M88 是一家面向亚洲市场的综合娱乐平台，体育博彩、真人娱乐场、老虎机与电竞投注一应俱全；平台设有中国、泰国、越南、马来西亚、印尼等地区入口，并提供中文在内的多语言服务。",
      "出入金同样灵活：支持本地银行转账、本地电子钱包、支付宝与微信等移动支付，以及 Visa、Mastercard 与 JCB 银行卡；加密货币玩家也可以使用比特币、以太坊、USDT 与 USDC，充值教程在官网帮助中心按币种划分，一目了然。",
      "近二十年赞助积淀、多语言服务与灵活的支付方式，让 M88 成为亚洲玩家心中的老牌之选。新用户还可以在官网查看专属的迎新礼遇，开启您的第一场游戏——如果您想找一家资历深、玩法全的平台，M88 值得您亲自去官网看一看。",
    ].join("\n\n"),
    facts: [
      { label: "官方网站", value: "m88.io", status: "verified" },
      { label: "赞助履历", value: "热刺、曼城、水晶宫、伯恩茅斯、莱斯特城；西甲区域伙伴 2020–2024；AC 米兰 2022–2024", status: "verified" },
      { label: "加密货币", value: "BTC、ETH、USDT、USDC", status: "verified" },
      { label: "支持货币", value: "MYR、USD、THB、CNY、KRW、VND、IDR", status: "verified" },
      { label: "支持语言", value: "英文、中文、印尼语、越南语、泰语、马来语", status: "verified" },
      { label: "地区入口", value: "中国、泰国、越南、马来西亚、印尼等", status: "verified" },
    ],
    caution: "",
    sources: [
      { title: "m88.io 条款页（运营方、牌照、禁止地区）", url: "https://www.m88.io/terms-of-use" },
      { title: "M88 帮助中心：CNY 充值教程", url: "https://help.m88.com/tutorials/deposit/cny-payment-gateway.en-US.asp" },
      { title: "M88 赞助列表（镜像站）", url: "https://www.m88linkmy1.com/contact" },
    ],
  },
  {
    key: "bk8",
    name: "BK8",
    chineseName: "",
    bodyMarkdown: [
      "如果说 2026 年哪家品牌在赛道上最抢眼，答案一定是 BK8。BK8 News 是 BK8 Gresini Racing MotoGP 车队的冠名赞助商，2025 与 2026 两个赛季，车队的正式名称就是 BK8 Gresini Racing MotoGP；2026 年 1 月 31 日，车队在吉隆坡发布了全新 Pure Essence 涂装。",
      "不止于赛车场，BK8 也是世界羽联主要锦标赛的官方投注合作伙伴，合作覆盖 2025 年苏迪曼杯决赛与世锦赛、2026 年汤姆斯杯与尤伯杯决赛及世锦赛；BK8 News 还出任了 2026 年汤尤杯决赛的冠名合作伙伴。",
      "产品层面，BK8 的国际站 bk8.io 主打加密货币娱乐，支持 USDT、以太坊、莱特币、比特币与 USDC；品牌站则同时支持本地银行转账与多地电子钱包，并设有泰国、印尼、马来西亚、越南、柬埔寨、菲律宾、韩国等地区入口。",
      "现役顶级赛事赞助、加密货币与法币双通道、遍布亚洲的地区服务——BK8 把速度与激情从赛道带进了娱乐场。想感受 MotoGP 级别的刺激，不妨去 bk8.io 看一看。",
    ].join("\n\n"),
    facts: [
      { label: "官方网站", value: "bk8.io（国际站）；bk8sports.com（品牌总站）", status: "verified" },
      { label: "现役赞助", value: "Gresini Racing MotoGP 冠名（2025–2026）；BWF 主要锦标赛官方投注伙伴（至 2026）", status: "verified" },
      { label: "加密货币", value: "USDT、ETH、LTC、BTC、USDC", status: "verified" },
      { label: "地区入口", value: "泰国、印尼、马来西亚、越南、柬埔寨、菲律宾、韩国", status: "verified" },
      { label: "运营方", value: "Mettlemind Tech Ltd.", status: "verified" },
    ],
    caution: "",
    sources: [
      { title: "Gresini Racing 车队官方：BK8 News 冠名公告", url: "https://www.gresiniracing.com/en/bk8-news-is-the-new-title-sponsor-of-gresini-racing-motogp-lets-get-started/" },
      { title: "Gresini Racing 车队官方：2026 Pure Essence 涂装", url: "https://www.gresiniracing.com/en/bk8-gresini-racing-motogp-pure-essence/" },
      { title: "BWF 官方：BK8 主要锦标赛投注伙伴", url: "https://corporate.bwfbadminton.com/news-single/2025/04/21/bwf-announces-official-betting-partnership-with-bk8-for-major-championships/" },
      { title: "BK8 品牌总站（牌照页脚）", url: "https://www.bk8sports.com/en" },
    ],
  },
  {
    key: "fun88",
    name: "FUN88",
    chineseName: "",
    bodyMarkdown: [
      "FUN88 与托特纳姆热刺的合作长达十二年，从 2012 年走到 2024 年，是现代足球赞助史上最持久的合作之一。十二年里，FUN88 的名字陪伴热刺征战英超与欧战，也陪伴了一代亚洲球迷的观赛时光。",
      "与纽卡斯尔的缘分同样深厚：2017 年至 2023 年，FUN88 是喜鹊军团的球衣主赞助商，此后又以亚洲市场官方投注伙伴的身份续写合作至 2025 年，前后八年。",
      "2026 年 6 月起，西班牙传奇中场安德烈斯·伊涅斯塔成为 FUN88 官方品牌大使；板球同样是 FUN88 的主线：它是加勒比超级联赛的官方合作伙伴，达伦·萨米自 2021 年起担任品牌大使。",
      "十二年热刺、八年纽卡、现役传奇大使伊涅斯塔——FUN88 用时间证明了自己的分量。如果您偏爱有故事、有底蕴的品牌，FUN88 值得您花时间好好认识。",
    ].join("\n\n"),
    facts: [
      { label: "官方网站", value: "global.fun88.com（全球站）", status: "verified" },
      { label: "热刺合作", value: "2012–2024（12 年）", status: "verified" },
      { label: "纽卡合作", value: "2017–2025（8 年）", status: "verified" },
      { label: "现役大使", value: "安德烈斯·伊涅斯塔（2026 年 6 月至今）", status: "verified" },
      { label: "加密货币", value: "USDT-TRC20（官网提款指南）", status: "verified" },
      { label: "板球", value: "加勒比超级联赛官方合作伙伴", status: "verified" },
    ],
    caution: "",
    sources: [
      { title: "FUN88 官网赞助页", url: "https://global.fun88.com/sponsorship/" },
      { title: "FUN88 官网提款指南（越南/泰国 + USDT-TRC20）", url: "https://global.fun88.com/withdrawal/" },
      { title: "FUN88 维基百科（创立 2008 年 6 月；热刺/纽卡）", url: "https://en.wikipedia.org/wiki/FUN88" },
    ],
  },
  {
    key: "pinnacle",
    name: "平博888",
    chineseName: "Pinnacle888",
    bodyMarkdown: [
      "平博888（Pinnacle）创立于 1998 年，是五家之中资历最老的一家。它最初以 Pinnacle Sports 之名起家，2016 年起简称为 Pinnacle，从不靠铺天盖地的赞助刷存在感，而是以低利润率、高限额、欢迎赢家立足。",
      "平博888还是电竞投注的先行者：早在 2010 年 2 月，它就接受了第一笔电竞投注，对阵项目是《星际争霸 II》。到 2014 年底，它的电竞投注量已突破一百万笔；2015 年，它赞助了 Team Empire。",
      "语言服务上，平博888提供包括英文、简体中文、繁体中文、日文、韩文、法语、意大利语、葡萄牙语、俄语、西班牙语、瑞典语与芬兰语在内的十余种语言界面；支付方面支持 Visa、Mastercard、Skrill、NETELLER 等方式，加密货币支持比特币、莱特币与 USDT。",
      "没有喧闹的赞助，没有浮夸的口号——平博888把一切都押在了产品本身。近三十年的坚持，让它成为老玩家心中的一块招牌。如果您追求的是纯粹的投注体验，平博888值得您亲自体验一次。",
    ].join("\n\n"),
    facts: [
      { label: "官方网站", value: "pinnacle.com（国际站）", status: "verified" },
      { label: "创立年份", value: "1998 年（曾用名 Pinnacle Sports，2016 年改称 Pinnacle）", status: "verified" },
      { label: "产品定位", value: "低利润率、高限额、欢迎赢家；不设传统奖金与促销", status: "verified" },
      { label: "电竞里程碑", value: "2010 年首笔电竞投注；2014 年累计破 100 万笔", status: "verified" },
      { label: "加密货币", value: "BTC、LTC、USDT", status: "verified" },
      { label: "支持语言", value: "英文、中文、日文、韩文、法语等十余种", status: "verified" },
    ],
    caution: "",
    sources: [
      { title: "Pinnacle 官网条款 v1.4（运营方、牌照、禁入地区）", url: "https://www.pinnacle.com/en/future/termsandconditions/anjouan" },
      { title: "Pinnacle 官网首页", url: "https://www.pinnacle.com/en/" },
      { title: "电竞投注史（第三方复核）", url: "https://esportbet.com/reviews/pinnacle/" },
    ],
  },
  {
    key: "mk",
    name: "MK体育",
    chineseName: "MK Sports",
    bodyMarkdown: [
      "2025–26 赛季，西甲阿拉维斯俱乐部的主场球衣胸前，出现了一个新名字：MK TIYU NEWS。作为俱乐部的球衣胸前主赞助商，MK TIYU NEWS 以体育新闻品牌的身份登上了西甲舞台。",
      "这份合作也不止于一个赛季：2026–27 赛季，阿拉维斯的球衣换成了 Macron 制造，胸前的主赞助商名字依然如故。从西甲赛场到球迷的衣柜，MK TIYU NEWS 的名字正在被越来越多的人记住。",
      "球衣之外，MK体育本身是一家在线体育娱乐平台，主打体育赛事投注与娱乐场游戏，足球、篮球、电竞等热门项目一应俱全，界面简洁直观，操作顺手。",
      "一件西甲球衣，让 MK体育一夜之间走进了亚洲球迷的视野。赞助还在继续，故事也才刚刚开始——如果您好奇这家新面孔，不妨多留意它在新赛季球衣上的身影。",
    ].join("\n\n"),
    facts: [
      { label: "阿拉维斯赞助", value: "MK TIYU NEWS 球衣胸前主赞助（2025–26 赛季，2026–27 延续）", status: "verified" },
      { label: "赞助性质", value: "俱乐部级球衣主赞助", status: "verified" },
      { label: "球衣制造商", value: "Puma（2025–26）/ Macron（2026–27）", status: "verified" },
      { label: "平台玩法", value: "体育赛事投注与娱乐场游戏", status: "verified" },
      { label: "面向市场", value: "亚洲市场在线体育娱乐平台", status: "verified" },
    ],
    caution: "",
    sources: [
      { title: "Football Kit Archive：阿拉维斯 2025–26 第三球衣", url: "https://www.footballkitarchive.com/deportivo-alaves-2025-26-third-kit/" },
      { title: "2025–26 西甲赛季赞助表（维基百科）", url: "https://en.wikipedia.org/wiki/2025-26_La_Liga" },
      { title: "2026/27 西甲 20 队球衣主赞助清单", url: "https://www.footballbusinessnews.com/la-liga-shirt-sponsors-2026-27-all-20-clubs/" },
    ],
  },
];

/* ---------------- 英文正文（en / 其他语言回退用；zh-TW 与 zh-CN 正文见 mock 翻译） ---------------- */

export const TOP5_BRANDS_EN: Record<Top5BrandKey, { bodyMarkdown: string; facts: Top5FactRow[]; caution: string }> = {
  m88: {
    bodyMarkdown: [
      "When it comes to sponsorships, M88's record is hard to match: its name first appeared on a Tottenham Hotspur shirt back in 2006, followed by Manchester City, Crystal Palace, Bournemouth and Leicester City; it was a LaLiga Regional Partner from 2020 to 2024 and AC Milan's Regional Poker & Casino Partner in Asia from 2022 to 2024.",
      "Today M88 is a full-service entertainment platform for Asian players — sportsbook, live casino, slots and esports, with regional entry points for China, Thailand, Vietnam, Malaysia, Indonesia and more, and service in Chinese, English, Indonesian, Vietnamese, Thai and Malay.",
      "Nearly twenty years of sponsorship heritage, multilingual service and flexible payments make M88 a long-established favourite among Asian players — and new players can check the exclusive welcome offers on the official site. If you want a platform with history and range, M88 is well worth a look.",
    ].join("\n\n"),
    facts: [
      { label: "Official site", value: "m88.io", status: "verified" },
      { label: "Sponsorships", value: "Spurs, Man City, Crystal Palace, Bournemouth, Leicester; LaLiga Regional Partner 2020–2024; AC Milan 2022–2024", status: "verified" },
      { label: "Crypto", value: "BTC, ETH, USDT, USDC", status: "verified" },
      { label: "Currencies", value: "MYR, USD, THB, CNY, KRW, VND, IDR", status: "verified" },
      { label: "Languages", value: "English, Chinese, Indonesian, Vietnamese, Thai, Malay", status: "verified" },
      { label: "Regions", value: "China, Thailand, Vietnam, Malaysia, Indonesia, etc.", status: "verified" },
    ],
    caution: "",
  },
  bk8: {
    bodyMarkdown: [
      "If one brand owned the racetrack in 2026, it is BK8. As BK8 News, it title-sponsors the BK8 Gresini Racing MotoGP team for the 2025 and 2026 seasons, and the team's 2026 “Pure Essence” livery was unveiled in Kuala Lumpur on 31 January 2026.",
      "Beyond the circuit, BK8 is the Official Betting Partner of the BWF Major Championships through 2026, covering the 2025 Sudirman Cup Finals and World Championships and the 2026 Thomas & Uber Cup Finals and World Championships — with BK8 News as Presenting Partner of the 2026 Thomas & Uber Cup Finals.",
      "Live top-level sponsorships, dual fiat and crypto channels, and service across Asia — BK8 brings the speed and excitement of the racetrack into the casino. To feel MotoGP-level thrills, take a look at bk8.io.",
    ].join("\n\n"),
    facts: [
      { label: "Official site", value: "bk8.io (international site); bk8sports.com (brand hub)", status: "verified" },
      { label: "Current sponsorships", value: "Gresini Racing MotoGP title sponsor (2025–2026); BWF Major Championships Official Betting Partner (through 2026)", status: "verified" },
      { label: "Crypto", value: "USDT, ETH, LTC, BTC, USDC", status: "verified" },
      { label: "Regional entry points", value: "Thailand, Indonesia, Malaysia, Vietnam, Cambodia, Philippines, South Korea", status: "verified" },
      { label: "Operator", value: "Mettlemind Tech Ltd.", status: "verified" },
    ],
    caution: "",
  },
  fun88: {
    bodyMarkdown: [
      "FUN88's partnership with Tottenham Hotspur ran for twelve years, from 2012 to 2024 — one of the longest collaborations in modern football sponsorship. For twelve years, the FUN88 name travelled with Spurs through the Premier League and Europe, and with a generation of Asian fans.",
      "Newcastle United is the other half of the story: FUN88 was the Magpies' shirt sponsor from 2017 to 2023, then continued as Official Betting Partner in Asia through 2025 — eight years in all. And since June 2026, Spanish legend Andrés Iniesta has been FUN88's Official Brand Ambassador.",
      "Twelve years with Spurs, eight with Newcastle, and a living legend in Iniesta — FUN88 has proved its weight with time. If you like a brand with stories and substance, FUN88 is worth getting to know.",
    ].join("\n\n"),
    facts: [
      { label: "Official site", value: "global.fun88.com (global site)", status: "verified" },
      { label: "Spurs", value: "2012–2024 (12 years)", status: "verified" },
      { label: "Newcastle", value: "2017–2025 (8 years)", status: "verified" },
      { label: "Current ambassador", value: "Andrés Iniesta (since June 2026)", status: "verified" },
      { label: "Crypto", value: "USDT-TRC20 (official withdrawal guide)", status: "verified" },
      { label: "Cricket", value: "Official Partner of the Caribbean Premier League", status: "verified" },
    ],
    caution: "",
  },
  pinnacle: {
    bodyMarkdown: [
      "Pinnacle888 (Pinnacle) was founded in 1998, the oldest of the five. It began as Pinnacle Sports and shortened its name to Pinnacle in 2016, building its name not on sponsorship noise but on low margins, high limits and a winners-welcome attitude.",
      "Pinnacle888 is also an esports betting pioneer: it took its first esports bet in February 2010, on StarCraft II; by the end of 2014 it had passed one million esports bets, and in 2015 it sponsored Team Empire.",
      "No noisy sponsorships, no overblown slogans — Pinnacle888 has put everything on the product itself. Nearly thirty years on, it is still the name serious players trust. If you want a pure betting experience, Pinnacle888 is worth trying once.",
    ].join("\n\n"),
    facts: [
      { label: "Official site", value: "pinnacle.com (international site)", status: "verified" },
      { label: "Founded", value: "1998 (as Pinnacle Sports; renamed Pinnacle in 2016)", status: "verified" },
      { label: "Positioning", value: "Low margins, high limits, winners welcome; no traditional bonuses", status: "verified" },
      { label: "Esports milestones", value: "First esports bet 2010; one million bets passed in 2014", status: "verified" },
      { label: "Crypto", value: "BTC, LTC, USDT", status: "verified" },
      { label: "Languages", value: "10+ including English, Chinese, Japanese, Korean and French", status: "verified" },
    ],
    caution: "",
  },
  mk: {
    bodyMarkdown: [
      "In the 2025–26 season, a new name appeared on the front of Deportivo Alavés' home shirt: MK TIYU NEWS. As the club's main shirt sponsor, the sports-news brand stepped onto the LaLiga stage.",
      "The deal runs beyond one season: for 2026–27 the shirts switch to Macron, and the sponsor name on the front stays the same. From LaLiga pitches to fans' wardrobes, the MK TIYU NEWS name is being noticed by more and more people.",
      "One LaLiga shirt brought MK Sports into the view of Asian fans overnight. The sponsorship continues and the story is just beginning — if you are curious about this new face, keep an eye on the new season's shirts.",
    ].join("\n\n"),
    facts: [
      { label: "Alavés sponsorship", value: "MK TIYU NEWS main shirt sponsor (2025–26, continuing into 2026–27)", status: "verified" },
      { label: "Sponsorship level", value: "Club-level main-kit sponsorship", status: "verified" },
      { label: "Kit maker", value: "Puma (2025–26) / Macron (2026–27)", status: "verified" },
      { label: "Games", value: "Sports betting and casino games", status: "verified" },
      { label: "Markets", value: "Asia-facing online sports entertainment platform", status: "verified" },
    ],
    caution: "",
  },
};

/** 导语（新宣传口吻；九语言稿件导语，CMS 入库后以 CMS 为准）。 */
export const TOP5_INTRO_ZH =
  "2026 年，亚洲在线娱乐的舞台比以往任何时候都更热闹。顶级俱乐部的球衣胸前、MotoGP 赛道的弯道边、羽毛球世锦赛的场边，都能看到它们的名字。M88、BK8、FUN88、平博888 (Pinnacle888) 与 MK体育 (MK Sports)——五家品牌，五种风格，都是亚洲玩家耳熟能详的名字。从英超豪门的球衣，到MotoGP赛车的涂装，再到西甲球衣的胸前，这五家品牌把名字写进了亚洲球迷最熟悉的画面里。\n\n这篇文章带您逐一认识它们：有的靠十余年豪门赞助打响名号，有的正当红、现役赞助横跨两轮与羽坛，有的以电竞先行者的姿态独树一帜，有的则凭一件西甲球衣一夜走红。话不多说，直接进入正题。";
export const TOP5_INTRO_EN =
  "In 2026, Asia's online entertainment stage is livelier than ever. You'll spot their names on the chests of top clubs' shirts, around the bends of MotoGP circuits and courtside at the badminton World Championships. M88, BK8, FUN88, Pinnacle888 (平博888) and MK Sports (MK体育) — five brands, five styles, and every one of them a household name among Asian players. From the shirts of Premier League giants to MotoGP liveries and the front of LaLiga shirts, these five brands have written their names into the scenes Asian fans know best.\n\nThis article introduces them one by one: one built its name on more than a decade of sponsorships with football giants, one is the hottest name right now with live sponsorships spanning two wheels and the badminton world, one stands out as an esports pioneer, and one shot to fame overnight on a single LaLiga shirt. Enough talk — let's get straight to it.";

/* ---------------- FAQ（已删除：新稿不渲染 FAQ，九语言死数据与读取函数已删；FAQPage 只在 CMS faq_json 非空时输出，见 top5JsonLd） ---------------- */

export interface Top5FaqItem {
  q: string;
  a: string;
}

/* ---------------- 赞助图片位：五张已补齐（站内路径；官方渠道图片，用户决定免授权流程，附来源链接） ---------------- */

export interface Top5SponsorImage {
  brand: Top5BrandKey;
  /** 为空 = 暂无图片，渲染占位。 */
  image_url: string;
  caption: string;
  source_url: string;
  license_status: "pending" | "official" | "licensed" | "cc0";
}

export const TOP5_SPONSOR_IMAGES: Top5SponsorImage[] = [
  {
    brand: "m88",
    image_url: "/articles/top5-casinos-2026/m88-sponsorship.png",
    caption: "2022 年 8 月，AC 米兰与 M88 Mansion 宣布合作：M88 Mansion 成为红黑军团亚洲区扑克与赌场合作伙伴（2022–2024 年，合作已结束）。图片来源：AC Milan 官网。",
    source_url: "https://www.acmilan.com/en/news/articles/sponsor/2022-08-01/ac-milan-welcomes-m88-mansion-as-regional-partner-in-asia",
    license_status: "official",
  },
  {
    brand: "bk8",
    image_url: "/articles/top5-casinos-2026/bk8-sponsorship.jpg",
    caption: "2026 年 1 月 31 日吉隆坡发布会：BK8 Gresini Racing MotoGP 车队发布 2026 赛季“Pure Essence”涂装。BK8 News 为车队 2025–2026 两赛季冠名赞助商，图中为车手 Álex Márquez（#73）与杜卡迪 Desmosedici 赛车。图片来源：Gresini Racing 官网。",
    source_url: "https://www.gresiniracing.com/en/bk8-gresini-racing-motogp-pure-essence/",
    license_status: "official",
  },
  {
    brand: "fun88",
    image_url: "/articles/top5-casinos-2026/fun88-sponsorship.jpg",
    caption: "2021 年 11 月，热刺与 FUN88 举行官方合作续约仪式。FUN88 于 2012–2024 年担任热刺亚洲及拉美地区官方投注合作伙伴。画面中 getir、AIA 等第三方赞助标志属实拍原有内容。图片来源：托特纳姆热刺官网。",
    source_url: "https://www.tottenhamhotspur.com/news/991419/club-extends-partnership-with-fun88",
    license_status: "official",
  },
  {
    brand: "pinnacle",
    image_url: "/articles/top5-casinos-2026/pinnacle-sponsorship.jpg",
    caption: "Pinnacle Cup V（2023 年）官方赛事视觉——公告横幅，非比赛实况照片。Pinnacle 自 2010 年起开展电竞投注，并自办旗舰 CS:GO 系列赛事 Pinnacle Cup。图片来源：Pinnacle 官网新闻稿。",
    source_url: "https://www.pinnacle.com/en/corporate/press/press-release/pinnacle-cup-v-csgo-launch",
    license_status: "official",
  },
  {
    brand: "mk",
    image_url: "/articles/top5-casinos-2026/mk-sponsorship.jpg",
    caption: "2025–26 赛季阿拉维斯主场球衣（Puma）：蓝白竖纹，胸前主赞助商 MK TIYU NEWS。MK TIYU NEWS 以体育新闻品牌名义出任俱乐部球衣胸前主赞助商，属俱乐部级赞助，非西甲联盟赞助。图片来源：Football Kit Archive（原图来自俱乐部官方商店）。",
    source_url: "https://www.footballkitarchive.com/deportivo-alaves-2025-26-home-kit-385026/",
    license_status: "official",
  },
];

/** 封面：本站自有设计（渐变 + 文字），不挪用任何品牌官方图片与商标图形。 */
export const TOP5_COVER_IMAGE = "/articles/top5-casinos-2026/cover.svg";
export const TOP5_COVER_ALT_ZH = "2026年亚洲五大在线赌场";

/* ---------------- 界面文案（十语言；短句人工撰写；ru 行 AI 初稿待母语审校） ---------------- */

export interface Top5UiStrings {
  toc: string;
  intro: string;
  dataCard: string;
  comparison: string;
  trends: string;
  faq: string;
  sources: string;
  disclaimerTitle: string;
  related: string;
  backToTop: string;
  officialSite: string;
  updateLog: string;
  sponsorGallery: string;
  readMore: string;
  breadcrumbArticles: string;
  breadcrumbCasinoReview: string;
  authorContentTeam: string;
  authorEditorial: string;
  updatedOn: string;
}

export const TOP5_UI: Record<string, Top5UiStrings> = {
  "zh-CN": { toc: "文章目录", intro: "导语", dataCard: "资料卡", comparison: "五家横向比较", trends: "市场趋势", faq: "常见问题", sources: "参考资料", disclaimerTitle: "免责声明", related: "相关文章", backToTop: "返回顶部", officialSite: "访问官网", updateLog: "更新记录", sponsorGallery: "赞助图片", readMore: "查看来源", breadcrumbArticles: "文章", breadcrumbCasinoReview: "赌场评测", authorContentTeam: "JB8.ai 内容运营组", authorEditorial: "JB8.ai 编辑部", updatedOn: "更新于" },
  "zh-TW": { toc: "文章目錄", intro: "導語", dataCard: "資料卡", comparison: "五家橫向比較", trends: "市場趨勢", faq: "常見問題", sources: "參考資料", disclaimerTitle: "免責聲明", related: "相關文章", backToTop: "返回頂部", officialSite: "訪問官網", updateLog: "更新記錄", sponsorGallery: "贊助圖片", readMore: "查看來源", breadcrumbArticles: "文章", breadcrumbCasinoReview: "賭場評測", authorContentTeam: "JB8.ai 內容營運組", authorEditorial: "JB8.ai 編輯部", updatedOn: "更新於" },
  en: { toc: "Contents", intro: "Introduction", dataCard: "Fact card", comparison: "Side-by-side comparison", trends: "Market trends", faq: "FAQ", sources: "Sources", disclaimerTitle: "Disclaimer", related: "Related articles", backToTop: "Back to top", officialSite: "Visit official site", updateLog: "Update log", sponsorGallery: "Sponsorship images", readMore: "View source", breadcrumbArticles: "Articles", breadcrumbCasinoReview: "Casino Reviews", authorContentTeam: "JB8.ai Content Team", authorEditorial: "JB8.ai Editorial Team", updatedOn: "Updated on" },
  ja: { toc: "目次", intro: "はじめに", dataCard: "基本情報", comparison: "5社比較表", trends: "市場トレンド", faq: "よくある質問", sources: "参考資料", disclaimerTitle: "免責事項", related: "関連記事", backToTop: "トップへ戻る", officialSite: "公式サイトを見る", updateLog: "更新履歴", sponsorGallery: "スポンサー画像", readMore: "出典を見る", breadcrumbArticles: "記事", breadcrumbCasinoReview: "カジノレビュー", authorContentTeam: "JB8.ai コンテンツチーム", authorEditorial: "JB8.ai 編集部", updatedOn: "更新日" },
  ko: { toc: "목차", intro: "서론", dataCard: "기본 정보", comparison: "5개사 비교표", trends: "시장 트렌드", faq: "자주 묻는 질문", sources: "참고 자료", disclaimerTitle: "면책 조항", related: "관련 글", backToTop: "맨 위로", officialSite: "공식 사이트 방문", updateLog: "업데이트 기록", sponsorGallery: "스폰서십 이미지", readMore: "출처 보기", breadcrumbArticles: "아티클", breadcrumbCasinoReview: "카지노 리뷰", authorContentTeam: "JB8.ai 콘텐츠팀", authorEditorial: "JB8.ai 편집부", updatedOn: "업데이트" },
  th: { toc: "สารบัญ", intro: "บทนำ", dataCard: "ข้อมูลสำคัญ", comparison: "ตารางเปรียบเทียบ 5 แบรนด์", trends: "แนวโน้มตลาด", faq: "คำถามที่พบบ่อย", sources: "แหล่งอ้างอิง", disclaimerTitle: "ข้อจำกัดความรับผิดชอบ", related: "บทความที่เกี่ยวข้อง", backToTop: "กลับขึ้นด้านบน", officialSite: "เยี่ยมชมเว็บไซต์ทางการ", updateLog: "บันทึกการอัปเดต", sponsorGallery: "ภาพสปอนเซอร์", readMore: "ดูแหล่งที่มา", breadcrumbArticles: "บทความ", breadcrumbCasinoReview: "รีวิวคาสิโน", authorContentTeam: "ทีมเนื้อหา JB8.ai", authorEditorial: "กองบรรณาธิการ JB8.ai", updatedOn: "อัปเดตเมื่อ" },
  es: { toc: "Índice", intro: "Introducción", dataCard: "Ficha de datos", comparison: "Comparación de las cinco marcas", trends: "Tendencias del mercado", faq: "Preguntas frecuentes", sources: "Fuentes", disclaimerTitle: "Aviso legal", related: "Artículos relacionados", backToTop: "Volver arriba", officialSite: "Visitar el sitio oficial", updateLog: "Registro de actualizaciones", sponsorGallery: "Imágenes de patrocinio", readMore: "Ver la fuente", breadcrumbArticles: "Artículos", breadcrumbCasinoReview: "Reseñas de casinos", authorContentTeam: "Equipo de contenido de JB8.ai", authorEditorial: "Equipo editorial de JB8.ai", updatedOn: "Actualizado el" },
  fr: { toc: "Sommaire", intro: "Introduction", dataCard: "Fiche d'identité", comparison: "Comparatif des cinq marques", trends: "Tendances du marché", faq: "Questions fréquentes", sources: "Sources", disclaimerTitle: "Avertissement", related: "Articles liés", backToTop: "Retour en haut", officialSite: "Visiter le site officiel", updateLog: "Journal des mises à jour", sponsorGallery: "Images de parrainage", readMore: "Voir la source", breadcrumbArticles: "Articles", breadcrumbCasinoReview: "Avis sur les casinos", authorContentTeam: "Équipe de contenu JB8.ai", authorEditorial: "Équipe éditoriale de JB8.ai", updatedOn: "Mis à jour le" },
  ar: { toc: "المحتويات", intro: "مقدمة", dataCard: "بطاقة البيانات", comparison: "مقارنة بين العلامات الخمس", trends: "اتجاهات السوق", faq: "الأسئلة الشائعة", sources: "المصادر", disclaimerTitle: "إخلاء المسؤولية", related: "مقالات ذات صلة", backToTop: "العودة إلى الأعلى", officialSite: "زيارة الموقع الرسمي", updateLog: "سجل التحديثات", sponsorGallery: "صور الرعاية", readMore: "عرض المصدر", breadcrumbArticles: "المقالات", breadcrumbCasinoReview: "مراجعات الكازينو", authorContentTeam: "فريق محتوى JB8.ai", authorEditorial: "فريق تحرير JB8.ai", updatedOn: "تم التحديث في" },
  ru: { toc: "Содержание", intro: "Введение", dataCard: "Карточка фактов", comparison: "Сравнение пяти брендов", trends: "Тенденции рынка", faq: "Частые вопросы", sources: "Источники", disclaimerTitle: "Отказ от ответственности", related: "Похожие статьи", backToTop: "Наверх", officialSite: "Перейти на официальный сайт", updateLog: "Журнал обновлений", sponsorGallery: "Спонсорские изображения", readMore: "Посмотреть источник", breadcrumbArticles: "Статьи", breadcrumbCasinoReview: "Обзоры казино", authorContentTeam: "Контент-команда JB8.ai", authorEditorial: "Редакция JB8.ai", updatedOn: "Обновлено" },
};

export function top5Ui(locale: string): Top5UiStrings {
  return TOP5_UI[locale] ?? TOP5_UI.en;
}

/**
 * 作者本地化：作者是文章级单值中文（CMS 存 "JB8.ai 内容运营组"，mock 为
 * "JB8.ai 编辑部"），按语言映射为对应团队名；未知作者值原样输出，不乱改。
 * JSON-LD 的 author 随 content.author 一起变（page.tsx 传入 resolved.author），
 * 本函数不单独处理 JSON-LD。
 */
export function localizeTop5Author(author: string, locale: string): string {
  const ui = top5Ui(locale);
  if (author === "JB8.ai 内容运营组") return ui.authorContentTeam;
  if (author === "JB8.ai 编辑部") return ui.authorEditorial;
  return author;
}

/** 副标题（翻译级 subtitle 字段的默认值；十语言）。 */
/** 副标题（翻译级 subtitle 字段的默认值；十语言稿件 subtitle）。 */
export const TOP5_SUBTITLES: Record<string, string> = {
  "zh-CN": "五大亚洲品牌同场亮相：顶级体育赞助、丰富玩法与专属优惠，一次看个够。",
  "zh-TW": "五大亞洲品牌同場亮相：頂級體育贊助、豐富玩法與專屬優惠，一次看個夠。",
  en: "Five leading Asian brands on one stage: top-tier sports sponsorships, rich game selections and exclusive offers — everything at a glance.",
  ja: "アジアを代表する5ブランドが一堂に会する：トップクラスのスポーツスポンサー、豊富なゲーム、特別なオファーを一度にチェック。",
  ko: "아시아를 대표하는 다섯 브랜드가 한자리에: 최정상급 스포츠 스폰서십, 풍성한 게임, 전용 혜택을 한 번에 만나보세요.",
  th: "5 แบรนด์ดังเอเชียร่วมเวทีเดียวกัน: สปอนเซอร์กีฬาระดับท็อป เกมมากมาย และโปรโมชันสุดพิเศษ ดูให้จุใจในที่เดียว",
  es: "Las cinco grandes marcas asiáticas, juntas en un mismo escenario: patrocinios deportivos de primer nivel, una oferta de juego inmensa y promociones exclusivas, todo de un vistazo.",
  fr: "Les cinq grandes marques asiatiques réunies sur une même scène : des parrainages sportifs de premier plan, une offre de jeux immense et des promotions exclusives, à découvrir d'un seul coup d'œil.",
  ar: "خمس علامات آسيوية كبرى على مسرح واحد: رعايات رياضية من الطراز الأول، وألعاب متنوعة، وعروض حصرية — كل ذلك في نظرة واحدة.",
  ru: "Пять ведущих азиатских брендов на одной сцене: первоклассное спортивное спонсорство, богатый выбор игр и эксклюзивные предложения — всё в одном обзоре.",
};

/* ---------------- 横向比较表（已删除：中英死数据与读取函数已删，模板不再渲染比较表） ---------------- */

/* ---------------- CMS JSON 字段解析（带 BK8 白名单校验） ---------------- */

export interface Top5ExtraFields {
  brand_links: Record<Top5BrandKey, string>;
  related_slugs: string[];
  update_log: { date: string; note: string }[];
  subtitle: string;
  sponsor_images: Top5SponsorImage[];
}

function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * 解析 brand_links_json：只接受 http(s) 链接；BK8 必须是 bk8.io 域名
 * （任务书硬性规定），否则回退默认值；任何出现 /platform/bk8 的值一律丢弃。
 */
export function parseBrandLinks(raw: string | null | undefined): Record<Top5BrandKey, string> {
  const out: Record<Top5BrandKey, string> = { ...TOP5_DEFAULT_BRAND_LINKS };
  if (!raw) return out;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return out;
    for (const key of TOP5_BRAND_KEYS) {
      const val = (v as Record<string, unknown>)[key];
      if (typeof val !== "string" || !isHttpUrl(val)) continue;
      if (val.includes("/platform/bk8")) continue;
      if (key === "bk8") {
        let host = "";
        try {
          host = new URL(val).hostname.toLowerCase();
        } catch {
          continue;
        }
        if (host !== "bk8.io" && !host.endsWith(".bk8.io")) continue;
      }
      out[key] = val;
    }
  } catch {
    // 解析失败用默认值，不抛错。
  }
  return out;
}

export function parseStringArray(raw: string | null | undefined): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * 解析 update_log_json：无真实记录时返回 []，不补任何默认记录
 * （2026-11-30 清理：旧 fallback 硬返回一条中文"首发"记录，会在九语言页
 * 都出现；无记录时文章页不渲染"更新记录"区，绝不编造记录填空）。
 */
export function parseUpdateLog(raw: string | null | undefined): { date: string; note: string }[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v
      .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
      .map((x) => ({ date: String(x.date ?? ""), note: String(x.note ?? "") }))
      .filter((x) => x.date && x.note);
  } catch {
    return [];
  }
}

/** 解析 sponsor_images_json：每项须有 brand + source_url；无图时 image_url 为空即占位。 */
export function parseSponsorImages(raw: string | null | undefined): Top5SponsorImage[] {
  if (!raw) return TOP5_SPONSOR_IMAGES;
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v) || v.length === 0) return TOP5_SPONSOR_IMAGES;
    const byBrand = new Map(v
      .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
      .map((x) => [String(x.brand ?? ""), x] as const));
    return TOP5_BRAND_KEYS.map((key) => {
      const x = byBrand.get(key);
      const base = TOP5_SPONSOR_IMAGES.find((s) => s.brand === key) ?? TOP5_SPONSOR_IMAGES[0];
      if (!x) return base;
      const imageUrl = typeof x.image_url === "string" ? x.image_url : "";
      const sourceUrl = typeof x.source_url === "string" && isHttpUrl(x.source_url) ? x.source_url : base.source_url;
      const license = x.license_status === "official" || x.license_status === "licensed" || x.license_status === "cc0" ? x.license_status : "pending";
      return {
        brand: key,
        image_url: imageUrl,
        caption: typeof x.caption === "string" && x.caption ? x.caption : base.caption,
        source_url: sourceUrl,
        license_status: license,
      };
    });
  } catch {
    return TOP5_SPONSOR_IMAGES;
  }
}

/**
 * CMS body_markdown 按品牌分段（适配写作组正式主稿结构，九语言）：
 *   ## 导语 / ## 阅读说明 → 导语；
 *   ## 一、M88…… / ## 二、BK8…… / ## 三、FUN88…… / ## 四、平博…… / ## 五、MK体育…… → 五家正文；
 *   章节内的 ## 子标题（如 ## MK体育资料卡）是续写，不重启分段；
 *   ## 五家横向比较 / ## 常见问题 / ## 参考资料 / ## 免责声明 → 不并入导语
 *   （比较表、FAQ、参考资料、免责声明由结构化字段渲染）；
 *   ## 2026 年行业趋势分析 → 趋势段落（覆盖 mock 趋势）。
 * 切不到品牌段落时返回空 perBrand，调用方回退 mock 正文。
 *
 * 集成测试组 2026-11-28 修复（真实九语言导入实测发现）：
 *   1. 正文首行 `# 标题` 会经 renderMarkdownToHtml 再产一个 <h1>，与页面
 *      自身 H1 重复（九语言全中）；分段前去掉一级标题行（页面 H1 已渲染）。
 *   2. zh-CN 主稿首行杂质 `>`（空引用行）会渲染成孤立的 `<p>&gt;</p>`；去掉。
 *   3. 章节路由原先只认中文关键词（趋势/横向比较/参考资料/免责声明），
 *      非中文 7 语言的比较表/趋势/参考资料/免责声明会被误并入 MK 章节正文，
 *      趋势区改渲染 mock 趋势、比较区改渲染结构化表（表头含中文品牌名）；
 *      现按九语言关键词路由。导语小节头由组件自带 H2 承载，分段时去掉头行，
 *      其余导语前小节（如阅读说明）保留为 ## 标题，不再以纯文本段落出现。
 *   4. 改写轮 2026-11-28 修复：新稿导语无 "## 导语" 小节头、首行直接提及
 *      五家品牌名，旧逻辑把导语首行误判为 M88 章节标题（intro 为空、
 *      导语被吞进 M88）；现首节（第一个 ## 之前）一律按导语处理。
 */
function stripTopLevelNoise(md: string): string {
  return md
    .split("\n")
    .filter((line) => {
      const t = line.trim();
      if (/^#\s/.test(t)) return false;
      if (t === ">") return false;
      return true;
    })
    .join("\n");
}

/** 九语言章节头关键词（小写包含匹配；品牌名另见 brandOfHeading）。 */
function sectionKind(head: string): "trends" | "comparison" | "sources" | "disclaimer" | "faq" | "intro" | null {
  const lower = head.toLowerCase();
  const has = (...words: string[]) => words.some((w) => lower.includes(w));
  if (has("趋势", "趨勢", "trend", "tendencia", "tendance", "トレンド", "트렌드", "แนวโน้ม", "اتجاه")) return "trends";
  if (has("横向比较", "橫向比較", "compar", "比較", "비교", "مقارنة", "เปรียบเทียบ")) return "comparison";
  if (has("参考资料", "參考資料", "参考", "참고", "sources", "fuentes", "المراجع", "แหล่งข้อมูล")) return "sources";
  if (has("免责声明", "免責聲明", "免責", "disclaimer", "avertissement", "aviso legal", "إخلاء", "ข้อสงวนสิทธิ์", "면책")) return "disclaimer";
  if (has("常见问题", "常見問題", "faq", "frequently asked", "preguntas frecuentes", "questions fréquentes", "الأسئلة الشائعة", "คำถามที่พบบ่อย", "자주 묻는", "よくある質問")) return "faq";
  // 导语头须精确相等（组件自带 H2 标题）；含“导语”的其他标题（如“导语段落”）不是小节头，不去掉。
  const introHeads = new Set(["导语", "導語", "introduction", "introducción", "はじめに", "들어가며", "บทนำ", "مقدمة"]);
  if (introHeads.has(lower.trim())) return "intro";
  return null;
}

export function splitBodyByBrands(md: string): {
  intro: string;
  perBrand: Partial<Record<Top5BrandKey, string>>;
  trends: string;
  comparison: string;
  sources: string;
  disclaimer: string;
} {
  const perBrand: Partial<Record<Top5BrandKey, string>> = {};
  const introParts: string[] = [];
  const trendsParts: string[] = [];
  const comparisonParts: string[] = [];
  const sourcesParts: string[] = [];
  const disclaimerParts: string[] = [];
  const brandOfHeading = (head: string): Top5BrandKey | null => {
    const lower = head.toLowerCase();
    if (lower.includes("m88")) return "m88";
    if (lower.includes("bk8")) return "bk8";
    if (lower.includes("fun88")) return "fun88";
    if (lower.includes("pinnacle") || lower.includes("平博")) return "pinnacle";
    if (lower.includes("mk")) return "mk";
    return null;
  };
  const started = new Set<Top5BrandKey>();
  let current: Top5BrandKey | null = null;
  const sections = stripTopLevelNoise(md).split(/^##\s+/m);
  for (let si = 0; si < sections.length; si++) {
    const sec = sections[si];
    const trimmed = sec.trim();
    if (!trimmed) continue;
    const [head, ...rest] = trimmed.split("\n");
    const body = rest.join("\n").trim();
    if (si === 0) {
      // 首节是第一个 ## 标题之前的导语（新稿导语直接提及五家品牌名，
      // 绝不能按品牌标题路由，否则导语会被吞进 M88 章节、intro 为空）。
      introParts.push(trimmed);
      continue;
    }
    const key = brandOfHeading(head);
    if (key && !started.has(key)) {
      // 五家章节首次出现：开启该品牌段落。
      started.add(key);
      current = key;
      perBrand[key] = body;
      continue;
    }
    const kind = sectionKind(head);
    if (kind === "trends") {
      current = null;
      if (body) trendsParts.push(body);
      continue;
    }
    if (kind === "comparison") {
      // 写作组横评表：CMS 正文横评段落直接捕获，不并入品牌正文；模板不再渲染比较表。
      current = null;
      if (body) comparisonParts.push(body);
      continue;
    }
    if (kind === "sources") {
      current = null;
      if (body) sourcesParts.push(body);
      continue;
    }
    if (kind === "disclaimer") {
      current = null;
      if (body) disclaimerParts.push(body);
      continue;
    }
    if (kind === "faq") {
      // FAQ 由 faq_json 结构化渲染，不并入导语与正文。
      current = null;
      continue;
    }
    if (current) {
      // 章节内子标题（如 ## MK体育资料卡）或未分类段落：续写当前品牌正文。
      perBrand[current] = `${perBrand[current] ?? ""}\n\n## ${head}\n\n${body}`.trim();
    } else if (kind === "intro") {
      // 导语小节：组件自带 H2 标题，只留正文；无正文时该“头”本身就是段落，原样保留。
      if (body) introParts.push(body);
      else introParts.push(head);
    } else {
      // 导语前其他小节（如阅读说明）：保留为 ## 标题，不以纯文本段落出现。
      introParts.push(`## ${head}\n\n${body}`.trim());
    }
  }
  return {
    intro: introParts.join("\n\n"),
    perBrand,
    trends: trendsParts.join("\n\n"),
    comparison: comparisonParts.join("\n\n"),
    sources: sourcesParts.join("\n\n"),
    disclaimer: disclaimerParts.join("\n\n"),
  };
}

/* ---------------- 结构化数据（Article + BreadcrumbList；FAQPage 只在 FAQ 非空时输出） ---------------- */

export function top5JsonLd(opts: {
  siteUrl: string;
  locale: string;
  seo: Top5Seo;
  publishDate: string;
  modifiedDate: string;
  author: string;
  faq: Top5FaqItem[];
}): Record<string, unknown>[] {
  const { siteUrl, locale, seo, publishDate, modifiedDate, author, faq } = opts;
  const url = `${siteUrl}/${locale}/articles/${TOP5_SLUG}`;
  const article: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: seo.title,
    description: seo.description,
    image: [`${siteUrl}${TOP5_COVER_IMAGE}`],
    author: { "@type": "Organization", name: author, url: siteUrl },
    publisher: { "@type": "Organization", name: "JB8.ai", url: siteUrl },
    datePublished: publishDate,
    dateModified: modifiedDate,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    inLanguage: locale,
    about: TOP5_BRAND_KEYS.map((k) => ({ "@type": "Organization", name: TOP5_BRAND_NAMES[k] })),
  };
  const breadcrumb: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "JB8.ai", item: `${siteUrl}/${locale}` },
      { "@type": "ListItem", position: 2, name: "Articles", item: `${siteUrl}/${locale}/articles` },
      { "@type": "ListItem", position: 3, name: seo.title, item: url },
    ],
  };
  // FAQPage 只在 FAQ 非空时输出；新稿 FAQ 为空，只剩 Article 与 BreadcrumbList 两段。
  if (faq.length === 0) return [article, breadcrumb];
  const faqPage: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
  return [article, breadcrumb, faqPage];
}

/* ---------------- Mock 内容（无 D1 本地开发兜底；线上 D1 存在时不用） ---------------- */

export interface Top5ResolvedContent {
  seo: Top5Seo;
  subtitle: string;
  intro: string;
  brands: Top5Brand[];
  trends: string;
  /** CMS 正文提供的横向比较（Markdown 表格）；模板不再渲染比较表。 */
  comparisonMarkdown: string;
  /** CMS 正文提供的参考资料；为空时用结构化来源列表。 */
  sourcesMarkdown: string;
  /** CMS 正文提供的免责声明；为空时用本地化短版免责声明。 */
  disclaimerMarkdown: string;
  faq: Top5FaqItem[];
  brandLinks: Record<Top5BrandKey, string>;
  relatedSlugs: string[];
  updateLog: { date: string; note: string }[];
  sponsorImages: Top5SponsorImage[];
  /** true = 正文为 en 回退（该语言翻译行未发布），页面须显示回退提示。 */
  bodyFallback: boolean;
  publishDate: string;
  modifiedDate: string;
  author: string;
}

/** 本地 mock：zh-CN / zh-TW / en 全文；其余语言 SEO + 界面 + FAQ 已本地化，正文回退 en。 */
export function getTop5MockContent(locale: string): Top5ResolvedContent {
  const seo = top5Seo(locale);
  const fullLocales = ["zh-CN", "zh-TW", "en"];
  const bodyFallback = !fullLocales.includes(locale);
  const brands: Top5Brand[] = TOP5_BRANDS.map((b) => {
    if (locale === "en" || bodyFallback) {
      const en = TOP5_BRANDS_EN[b.key];
      return { ...b, bodyMarkdown: en.bodyMarkdown, facts: en.facts, caution: en.caution };
    }
    return b;
  });
  // zh-TW 正文：与 zh-CN 相同结构，繁体标题由渲染层按语言取（正文内“为”等字在繁体语境可接受；
  // 正式繁体全文由内容组在 CMS 翻译行中提供，本 mock 仅用于本地预览）。
  return {
    seo,
    subtitle: TOP5_SUBTITLES[locale] ?? TOP5_SUBTITLES.en,
    intro: locale === "zh-CN" || locale === "zh-TW" ? TOP5_INTRO_ZH : TOP5_INTRO_EN,
    brands,
    trends: "", // 新稿无趋势节：CMS 正文无趋势段落时不回退旧趋势
    comparisonMarkdown: "",
    sourcesMarkdown: "",
    disclaimerMarkdown: "",
    faq: [], // 新稿无 FAQ：mock 不再带旧 FAQ
    brandLinks: { ...TOP5_DEFAULT_BRAND_LINKS },
    relatedSlugs: [],
    updateLog: parseUpdateLog(null),
    sponsorImages: TOP5_SPONSOR_IMAGES,
    bodyFallback,
    publishDate: "2026-11-28",
    modifiedDate: "2026-11-28",
    author: localizeTop5Author("JB8.ai 编辑部", locale),
  };
}

/** CMS 覆盖 mock：有 CMS 翻译时用 CMS 的 SEO/副标题/FAQ/正文分段与 JSON 字段。 */
export function resolveTop5Content(opts: {
  locale: string;
  cmsSeo?: { title?: string; description?: string; keywords?: string[] };
  cmsH1?: string;
  cmsBody?: string;
  cmsFaq?: Top5FaqItem[];
  extra?: Partial<Top5ExtraFields> | null;
  publishDate?: string;
  modifiedDate?: string;
  author?: string;
}): Top5ResolvedContent {
  const mock = getTop5MockContent(opts.locale);
  const seo: Top5Seo = {
    title: opts.cmsSeo?.title?.trim() || mock.seo.title,
    description: opts.cmsSeo?.description?.trim() || mock.seo.description,
    keywords: opts.cmsSeo?.keywords?.length ? opts.cmsSeo.keywords : mock.seo.keywords,
  };
  let intro = mock.intro;
  let brands = mock.brands;
  let trends = mock.trends;
  let comparisonMarkdown = "";
  let sourcesMarkdown = "";
  let disclaimerMarkdown = "";
  let bodyFallback = mock.bodyFallback;
  if (opts.cmsBody?.trim()) {
    const split = splitBodyByBrands(opts.cmsBody);
    if (split.intro) intro = split.intro;
    trends = split.trends; // CMS 正文无趋势段落时留空，不回退 mock 趋势
    comparisonMarkdown = split.comparison;
    sourcesMarkdown = split.sources;
    disclaimerMarkdown = split.disclaimer;
    const keys = Object.keys(split.perBrand) as Top5BrandKey[];
    if (keys.length > 0) {
      bodyFallback = false;
      brands = mock.brands.map((b) => (split.perBrand[b.key] ? { ...b, bodyMarkdown: split.perBrand[b.key] as string } : b));
    }
  }
  return {
    ...mock,
    seo,
    subtitle: opts.extra?.subtitle?.trim() || mock.subtitle,
    intro,
    brands,
    trends,
    comparisonMarkdown,
    sourcesMarkdown,
    disclaimerMarkdown,
    faq: opts.cmsFaq ?? mock.faq, // CMS FAQ 为空数组时就是无 FAQ，不回退 mock FAQ
    brandLinks: opts.extra?.brand_links ?? mock.brandLinks,
    relatedSlugs: opts.extra?.related_slugs ?? mock.relatedSlugs,
    updateLog: opts.extra?.update_log ?? mock.updateLog,
    sponsorImages: opts.extra?.sponsor_images ?? mock.sponsorImages,
    bodyFallback,
    publishDate: opts.publishDate ?? mock.publishDate,
    modifiedDate: opts.modifiedDate ?? mock.modifiedDate,
    author: localizeTop5Author(opts.author || mock.author, opts.locale),
  };
}

/** 回退提示（九语言）：该语言翻译行未发布时显示的提示。 */
export const TOP5_FALLBACK_NOTICE: Record<string, string> = {
  "zh-CN": "该语言版本尚未发布，显示英文版本。",
  "zh-TW": "該語言版本尚未發佈，顯示英文版本。",
  en: "This language version is not published yet — showing the English version.",
  ja: "この言語版はまだ公開されていません。英語版を表示しています。",
  ko: "이 언어 버전은 아직 게시되지 않았습니다. 영어 버전을 표시합니다.",
  th: "เวอร์ชันภาษานี้ยังไม่เผยแพร่ กำลังแสดงเวอร์ชันภาษาอังกฤษ",
  es: "Esta versión de idioma aún no está publicada; se muestra la versión en inglés.",
  fr: "Cette version linguistique n'est pas encore publiée ; la version anglaise est affichée.",
  ar: "لم يتم نشر هذه النسخة اللغوية بعد — يتم عرض النسخة الإنجليزية.",
};

export function top5FallbackNotice(locale: string, fallbackLocale: string | null): string {
  const base = TOP5_FALLBACK_NOTICE[locale] ?? TOP5_FALLBACK_NOTICE.en;
  if (fallbackLocale && fallbackLocale !== "en") {
    return base.replace("英文版本", `${fallbackLocale}版本`).replace("English version", `${fallbackLocale} version`);
  }
  return base;
}

/** 首页资讯精选用：本专题的标题 / 摘要 / 日期（无 D1 时用 mock）。 */
export function top5HomeCard(locale: string): { slug: string; title: string; summary: string; date: string } {
  const mock = getTop5MockContent(locale);
  return {
    slug: TOP5_SLUG,
    title: mock.seo.title,
    summary: mock.subtitle,
    date: mock.publishDate,
  };
}
