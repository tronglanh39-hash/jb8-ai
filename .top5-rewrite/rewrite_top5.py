#!/usr/bin/env python3
"""Rewrite lib/top5-casinos.ts to the 2026-11-28 promo rewrite spec.

Block splices (by section markers) + targeted string replacements.
Does NOT touch drafts, migrations, seeds, A/B-round files.
"""
import re
import sys

P = "/home/hatch/workspace/jb8-ai/lib/top5-casinos.ts"
src = open(P, encoding="utf-8").read()
orig = src

def splice(start_marker: str, end_marker: str, new_text: str, *, required=True):
    global src
    i = src.index(start_marker) if required else src.find(start_marker)
    if i < 0:
        raise SystemExit(f"START MARKER NOT FOUND: {start_marker[:60]}")
    j = src.index(end_marker, i)
    if j < i:
        raise SystemExit(f"END MARKER BEFORE START: {end_marker[:60]}")
    src = src[:i] + new_text + src[j:]

def rep(old: str, new: str, count=1):
    global src
    n = src.count(old)
    if n < count:
        raise SystemExit(f"REPLACE TARGET NOT FOUND ({n}<{count}): {old[:80]}")
    src = src.replace(old, new, count)

# ---- 1. Header comment ----
splice("/**\n * JB8.ai", "import { LOCALES }", """/**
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

""")

# ---- 2. Brand-name map: pinnacle bilingual display name ----
rep('  pinnacle: "平博",\n  mk: "MK体育",', '  pinnacle: "平博888",\n  mk: "MK体育",')

# ---- 3. mk link comment ----
rep("/** mk 官网链接待核实（自称官网 sportsmk.com 已失效，现为域名出售页；不链接）。 */",
    "/** MK 不链接任何官网：自称官网 sportsmk.com 已失效，现为域名出售页。 */")

# ---- 4. Big blocks ----
brands = open("/home/hatch/workspace/jb8-ai/.top5-rewrite/top5_brands.ts.txt", encoding="utf-8").read().rstrip() + "\n\n"
splice("export const TOP5_BRANDS: Top5Brand[] = [", "/* ---------------- 英文正文", brands)

brands_en = open("/home/hatch/workspace/jb8-ai/.top5-rewrite/top5_brands_en.ts.txt", encoding="utf-8").read().rstrip() + "\n\n"
splice("export const TOP5_BRANDS_EN", "/** 导语与趋势", brands_en)

intro = '''/** 导语（新宣传口吻；九语言稿件导语，CMS 入库后以 CMS 为准）。 */
export const TOP5_INTRO_ZH =
  "2026 年，亚洲在线娱乐的舞台比以往任何时候都更热闹。顶级俱乐部的球衣胸前、MotoGP 赛道的弯道边、羽毛球世锦赛的场边，都能看到它们的名字。M88、BK8、FUN88、平博888 (Pinnacle888) 与 MK体育 (MK Sports)——五家品牌，五种风格，都是亚洲玩家耳熟能详的名字。从英超豪门的球衣，到MotoGP赛车的涂装，再到西甲球衣的胸前，这五家品牌把名字写进了亚洲球迷最熟悉的画面里。\\n\\n这篇文章带您逐一认识它们：有的靠十余年豪门赞助打响名号，有的正当红、现役赞助横跨两轮与羽坛，有的以电竞先行者的姿态独树一帜，有的则凭一件西甲球衣一夜走红。话不多说，直接进入正题。";
export const TOP5_INTRO_EN =
  "In 2026, Asia's online entertainment stage is livelier than ever. You'll spot their names on the chests of top clubs' shirts, around the bends of MotoGP circuits and courtside at the badminton World Championships. M88, BK8, FUN88, Pinnacle888 (平博888) and MK Sports (MK体育) — five brands, five styles, and every one of them a household name among Asian players. From the shirts of Premier League giants to MotoGP liveries and the front of LaLiga shirts, these five brands have written their names into the scenes Asian fans know best.\\n\\nThis article introduces them one by one: one built its name on more than a decade of sponsorships with football giants, one is the hottest name right now with live sponsorships spanning two wheels and the badminton world, one stands out as an esports pioneer, and one shot to fame overnight on a single LaLiga shirt. Enough talk — let's get straight to it.";

'''
splice("/** 导语与趋势", "/* ---------------- FAQ", intro)

faq = open("/home/hatch/workspace/jb8-ai/.top5-rewrite/top5_faq.ts.txt", encoding="utf-8").read().rstrip() + "\n\n"
splice("/* ---------------- FAQ", "export function top5Faq", "/* ---------------- FAQ（九语言；宣传口吻，不排名不打分；新稿不渲染 FAQ，本数据仅作结构化备用） ---------------- */\n\n" + faq)

# ---- 5. Sponsor image: mk caption (drop the hedged clause; captions otherwise untouched) + comment ----
rep("  /** 为空 = 无可用授权图片，渲染“图片待补充”占位。 */",
    "  /** 为空 = 暂无图片，渲染占位。 */")
rep("caption: \"2025–26 赛季阿拉维斯主场球衣（Puma）：蓝白竖纹，胸前主赞助商 MK体育 NEWS。MK TIYU NEWS 以体育新闻品牌名义出任俱乐部球衣胸前主赞助商，属俱乐部级赞助，非西甲联盟赞助；其与 MK体育博彩平台的关联未获证实。图片来源：Football Kit Archive（原图来自俱乐部官方商店）。\",",
    "caption: \"2025–26 赛季阿拉维斯主场球衣（Puma）：蓝白竖纹，胸前主赞助商 MK TIYU NEWS。MK TIYU NEWS 以体育新闻品牌名义出任俱乐部球衣胸前主赞助商，属俱乐部级赞助，非西甲联盟赞助。图片来源：Football Kit Archive（原图来自俱乐部官方商店）。\",")

# ---- 6. Cover alt: new draft wording ----
rep('export const TOP5_COVER_ALT_ZH = "2026年亚洲五大在线赌场评测：M88、BK8、FUN88、平博与MK体育";',
    'export const TOP5_COVER_ALT_ZH = "2026年亚洲五大在线赌场";')

# ---- 7. UI strings: scrub banned wording in zh-CN / zh-TW ----
rep('statusVerified: "已核实", statusConflict: "来源冲突", statusPending: "待核实", imagePending: "图片待补充", imagePendingNote: "授权待确认，不得用错误图片顶替"',
    'statusVerified: "已核实", statusConflict: "说法不一", statusPending: "即将更新", imagePending: "图片即将上线", imagePendingNote: "请勿使用错误图片顶替"')
rep('statusVerified: "已核實", statusConflict: "來源衝突", statusPending: "待核實", imagePending: "圖片待補充", imagePendingNote: "授權待確認，不得用錯誤圖片頂替"',
    'statusVerified: "已核實", statusConflict: "說法不一", statusPending: "即將更新", imagePending: "圖片即將上線", imagePendingNote: "請勿使用錯誤圖片頂替"')

# ---- 8. Subtitles: nine draft subtitles ----
subtitles = '''/** 副标题（翻译级 subtitle 字段的默认值；九语言稿件 subtitle）。 */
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
};

'''
splice("export const TOP5_SUBTITLES", "/* ---------------- 横向比较表", subtitles)

# ---- 9. Compare table (kept as data only; template no longer renders it) ----
compare = open("/home/hatch/workspace/jb8-ai/.top5-rewrite/top5_compare.ts.txt", encoding="utf-8").read().rstrip() + "\n\n"
splice("/* ---------------- 横向比较表", "/* ---------------- CMS JSON 字段解析", "/* ---------------- 横向比较表（数据保留；模板不再渲染比较表） ---------------- */\n\n" + compare)

# ---- 10. Update-log fallback note ----
rep("首发：依据 2026-11-28 事实核实报告撰写；五家赞助图片已于 2026-11-28 补齐。",
    "首发：五家赞助图片已于 2026-11-28 补齐。")

# ---- 11. top5JsonLd: FAQPage only when faq non-empty ----
old_ld_tail = """  const faqPage: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
  return [article, breadcrumb, faqPage];
}"""
new_ld_tail = """  // FAQPage 只在 FAQ 非空时输出；新稿 FAQ 为空，只剩 Article 与 BreadcrumbList 两段。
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
}"""
rep(old_ld_tail, new_ld_tail)
rep("/* ---------------- 结构化数据（Article + BreadcrumbList + FAQPage） ---------------- */",
    "/* ---------------- 结构化数据（Article + BreadcrumbList；FAQPage 只在 FAQ 非空时输出） ---------------- */")

# ---- 12. Mock: no FAQ, no trends section in the new design ----
rep("    trends: locale === \"zh-CN\" || locale === \"zh-TW\" ? TOP5_TRENDS_ZH : TOP5_TRENDS_EN,",
    "    trends: \"\", // 新稿无趋势节：CMS 正文无趋势段落时不回退旧趋势")
rep("    faq: top5Faq(locale),", "    faq: [], // 新稿无 FAQ：mock 不再带旧 FAQ")

# ---- 13. resolveTop5Content: CMS wins outright for faq/trends/comparison/sources/disclaimer ----
rep("    if (split.trends) trends = split.trends;", "    trends = split.trends; // CMS 正文无趋势段落时留空，不回退 mock 趋势")
rep("    if (split.comparison) comparisonMarkdown = split.comparison;", "    comparisonMarkdown = split.comparison;")
rep("    if (split.sources) sourcesMarkdown = split.sources;", "    sourcesMarkdown = split.sources;")
rep("    if (split.disclaimer) disclaimerMarkdown = split.disclaimer;", "    disclaimerMarkdown = split.disclaimer;")
rep("    faq: opts.cmsFaq?.length ? opts.cmsFaq : mock.faq,", "    faq: opts.cmsFaq ?? mock.faq, // CMS FAQ 为空数组时就是无 FAQ，不回退 mock FAQ")

if src == orig:
    raise SystemExit("NO CHANGES MADE")
open(P, "w", encoding="utf-8").write(src)
print("OK, bytes:", len(src))
