# -*- coding: utf-8 -*-
"""Self-check for top5-adult-video-sites-2026 translations."""
import json, os, re, sys
sys.path.insert(0, os.path.expanduser("~/workspace/jb8-ai/docs/drafts"))
from build_adult import MISSAV_FIXED, L

D = os.path.expanduser("~/workspace/jb8-ai/docs/drafts")
LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"]
KEYS = ["slug","category","locale","seo_title","meta_description","keywords","longtail",
        "search_intent","h1","subtitle","author","publish_at","image","risk_disclosure",
        "affiliate_disclosure","platform_card_slug","body_markdown","faq","internal_links",
        "external_sources","sponsor_images"]
problems, notes = [], []

def para_count(body):
    blocks = [b for b in body.split("\n\n") if b.strip()]
    return sum(1 for b in blocks if not b.startswith("## ")), len(blocks)

# 1. files
files = ["top5-adult-video-sites-2026.json"]
for loc in LOCALES[1:]:
    files += [f"top5-adult-video-sites-2026.{loc}.md", f"top5-adult-video-sites-2026.{loc}.json"]
missing = [f for f in files if not os.path.exists(os.path.join(D, f))]
print(f"files: {len(files)-len(missing)}/{len(files)} present; missing={missing}")
if missing: problems.append(f"missing files: {missing}")

CJK = re.compile(r"[\u2e80-\u9fff\u3400-\u4dbf\uf900-\ufaff]")
EAST_DIG = re.compile(r"[\u0660-\u0669\u06f0-\u06f9]")
SIMPLIFIED_ONLY = set("让说读发为从这们时实视观认还过达运营与专头兴开关长里国会东乐广对应产无万亿仅录证护报务义习学后复杂肃艺节让话个发为众网为发")
# tighter: chars that are simplified-only and should never appear in zh-TW
SIMPLIFIED_ONLY = set(list("让说读发为从这个们时实视观认还过达运营与专业头兴开关长里国会东乐广对应产无万亿仅录证护报务义习学后复杂肃艺节话众网发"))

for loc in LOCALES:
    jfn = os.path.join(D, f"top5-adult-video-sites-2026{'' if loc=='zh-CN' else '.'+loc}.json")
    try:
        obj = json.load(open(jfn, encoding="utf-8"))
    except Exception as e:
        problems.append(f"{loc} json parse FAIL: {e}"); continue
    keys = list(obj.keys())
    if keys != KEYS:
        problems.append(f"{loc} key order mismatch: {keys}")
    # SEO lengths
    seo, meta, sub = obj["seo_title"], obj["meta_description"], obj["subtitle"]
    print(f"{loc}: seo={len(seo)} meta={len(meta)} sub={len(sub)} kw={len(obj['keywords'])} lt={len(obj['longtail'])}")
    if len(seo) > 70: problems.append(f"{loc} seo_title {len(seo)}>70: {seo}")
    if len(meta) > 160: problems.append(f"{loc} meta {len(meta)}>160")
    if len(sub) > 200: problems.append(f"{loc} subtitle {len(sub)}>200")
    if len(obj["keywords"]) != 10: problems.append(f"{loc} keywords {len(obj['keywords'])}!=10")
    if len(obj["longtail"]) != 7: problems.append(f"{loc} longtail {len(obj['longtail'])}!=7")
    if obj["slug"] != "top-5-adult-video-sites-2026": problems.append(f"{loc} slug translated!")
    if obj["category"] != "fun-web-review": problems.append(f"{loc} category wrong")
    if obj["publish_at"] != "2026-11-30T13:00:00+08:00": problems.append(f"{loc} publish_at wrong")
    if obj["platform_card_slug"] != "": problems.append(f"{loc} platform_card_slug not empty")
    for k in ("faq","internal_links","external_sources","sponsor_images"):
        if obj[k] != []: problems.append(f"{loc} {k} not empty: {obj[k]}")
    if obj["image"] != {"src": "", "alt": obj["image"]["alt"]}: problems.append(f"{loc} image src not empty")
    # paragraph count
    pc, blocks = para_count(obj["body_markdown"])
    if pc != 26: problems.append(f"{loc} body paragraphs {pc}!=26 (blocks {blocks})")
    # MissAV fixed sentence exactly once, and single sentence
    fixed = MISSAV_FIXED[loc]
    n = obj["body_markdown"].count(fixed)
    if n != 1: problems.append(f"{loc} MissAV fixed sentence count={n}")
    # sentence terminators inside fixed sentence (excluding final one)
    terms = re.findall(r"[。．.!?！？]", fixed)
    if loc == "th":
        if terms: problems.append(f"{loc} fixed sentence has terminators: {terms}")
    elif len(terms) > 1:
        problems.append(f"{loc} fixed sentence not single: terminators={terms}")
    # CJK residual
    body = obj["body_markdown"]
    if loc in ("en","ko","es","fr","th","ru"):
        hits = CJK.findall(body)
        if hits: problems.append(f"{loc} CJK residual: {sorted(set(hits))}")
        hits2 = CJK.findall(seo + meta + sub + "".join(obj["keywords"]))
        if hits2: problems.append(f"{loc} CJK in SEO fields: {sorted(set(hits2))}")
    if loc == "ar":
        if CJK.search(body): problems.append("ar CJK present")
        if EAST_DIG.search(body): problems.append("ar Eastern Arabic digits present")
        if "\u206618+\u2069" not in body: problems.append("ar 18+ not bidi-isolated in body")
        if "\u206618+\u2069" not in obj["risk_disclosure"]: problems.append("ar 18+ not isolated in risk")
        if "18+" in body.replace("\u206618+\u2069", ""): problems.append("ar bare 18+ present")
    if loc == "zh-TW":
        # 里 is standard traditional usage inside the transliterated name 德米特里;
        # flag it only outside that name
        bad = sorted(set(c for c in body.replace("德米特里", "") if c in SIMPLIFIED_ONLY))
        if bad: problems.append(f"zh-TW simplified chars: {bad}")
        if "视频" in body: problems.append("zh-TW contains 视频")
    if loc == "zh-CN":
        if BODY_ZH_MISMATCH := False: pass
    # md/json body consistency
    if loc != "zh-CN":
        mfn = os.path.join(D, f"top5-adult-video-sites-2026.{loc}.md")
        md = open(mfn, encoding="utf-8").read()
        md_lines = md.split("\n")
        if len(md_lines) < 14: problems.append(f"{loc} md too short")
        fm = md_lines[:11]
        if not md_lines[11] == "" or not md_lines[12].startswith("# "): problems.append(f"{loc} md H1 layout wrong: {md_lines[11:13]}")
        md_body = "\n".join(md_lines[14:]).rstrip("\n")
        if md_body != body: problems.append(f"{loc} md body != json body_markdown")
        pc2, _ = para_count(md_body)
        if pc2 != 26: problems.append(f"{loc} md paragraphs {pc2}!=26")
        # front-matter values match json
        if obj["h1"] not in md_lines[12]: problems.append(f"{loc} md H1 != json h1")

print("\n--- PROBLEMS ---" if problems else "\n--- ALL CHECKS PASSED ---")
for p in problems: print(" *", p)
print(f"total problems: {len(problems)}")
