#!/usr/bin/env python3
"""Generate database/seed-fun-web.sql from database/fun-web-content.json.

B group, 2026-11-27 — Fun Web content seed (round-2: 5 adult video sites
+ ESLive sports live streaming x 9 locales).
Prerequisites in the target D1: base d1-schema.sql + migration-006
(platform_faqs, platform_translations URL columns) + migration-008
(platforms.default_rating) + migration-015 (platforms.is_adult,
logo_kind 'user'). Idempotent: INSERT OR REPLACE / INSERT OR
IGNORE only; re-running yields the same rows.

Round-2 (2026-11-27 23:28): Brazzers / JavDB / OnlyFans removed from
the content file — the seed no longer contains them, so re-running the
seed cannot resurrect them; their live rows are soft-deleted by
database/migration-015-funweb-adjust.sql. ESLive is not adult
(is_adult=0, no 18+ badge, sports compliance FAQ Q2 override);
its official_url is blank (unverified — never fabricated) and its
logo_kind is 'user' (user-provided file, neither official nor jb8).

Usage: python3 scripts/gen-fun-web-seed.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "database" / "fun-web-content.json"
OUT = ROOT / "database" / "seed-fun-web.sql"

LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"]
NO_CJK = ["en", "ko", "th", "es", "fr", "ar"]
CJK = re.compile(r"[\u4e00-\u9fff]")


def sql_str(v: str) -> str:
    return "'" + v.replace("'", "''") + "'"


def main() -> int:
    data = json.loads(CONTENT.read_text(encoding="utf-8"))
    platforms = data["platforms"]
    assert len(platforms) == 6, f"expected 6 platforms, got {len(platforms)}"
    seen_sort, seen_slug = set(), set()
    for p in platforms:
        assert p["slug"] not in seen_slug, p["slug"]
        seen_slug.add(p["slug"])
        assert p["sort_order"] not in seen_sort, p["sort_order"]
        seen_sort.add(p["sort_order"])
        assert p["logo_kind"] in ("jb8", "official", "user"), p["slug"]
        assert p["is_adult"] in (0, 1), p["slug"]
        # ESLive 官网未核实，official_url 刻意留空；其余站须为 https。
        assert p["official_url"] == "" or p["official_url"].startswith("https://"), p["slug"]
        assert p["logo_path"].startswith("/platforms/"), p["slug"]
        for loc in LOCALES:
            tag = p["tagline"].get(loc)
            desc = p["description"].get(loc)
            assert tag and desc, f"{p['slug']} missing {loc} tagline/description"
            if loc in NO_CJK:
                for field, val in (("tagline", tag), ("description", desc)):
                    assert not CJK.search(val), f"{p['slug']} {loc} {field} has CJK: {val}"
        for loc in LOCALES:
            q2 = data["faq_q2_answer"][loc]
            assert "18+" in q2, f"faq Q2 {loc} must contain 18+"
            if loc in NO_CJK:
                assert not CJK.search(q2), f"faq Q2 {loc} has CJK"
                assert not CJK.search(data["faq_q3"][loc]["q"])
                assert not CJK.search(data["faq_q3"][loc]["a"])
        # 非成人站须自带合规 Q2 覆盖（不用共享 18+ 问答）；成人站不得覆盖。
        if p["is_adult"] == 0:
            assert "faq_q2" in p, f"{p['slug']} non-adult needs faq_q2 override"
            for loc in LOCALES:
                o = p["faq_q2"][loc]
                assert o["q"] and o["a"], f"{p['slug']} faq_q2 {loc} empty"
                assert "18+" not in o["a"], f"{p['slug']} faq_q2 {loc} must not claim 18+"
                if loc in NO_CJK:
                    assert not CJK.search(o["q"]), f"{p['slug']} faq_q2 q {loc} has CJK"
                    assert not CJK.search(o["a"]), f"{p['slug']} faq_q2 a {loc} has CJK"
        else:
            assert "faq_q2" not in p, f"{p['slug']} adult must use shared 18+ Q2"

    lines = [
        "-- JB8.ai — Fun Web 种子数据（B 组，2026-11-27；round-2 2026-11-27 23:28）",
        "-- 6 家站点 x 9 语言：5 家成人视频 + ESLive 体育直播；platforms 行",
        "-- + platform_translations 行 + 每家每语言 3 条 FAQ（共 162 条）。",
        "-- 幂等：重复执行结果不变。",
        "-- 前置：d1-schema.sql + migration-006 + migration-008 + migration-015",
        "-- （migration-015：platforms.is_adult 列 + logo_kind 'user' 取值）。",
        "-- 来源：database/fun-web-content.json（scripts/gen-fun-web-seed.py 生成）。",
        "-- 评分默认 5.0（与站内其他平台同一口径，后台可调）；affiliate_url 为空",
        "-- （此类站点无公开通用 Affiliate 入口，不编造推广链接）；logo_kind 按实",
        "-- 际来源记录（official / jb8 / user 用户提供），二次设计绝不标成官方，",
        "-- 用户提供的图标也不标成官方或二次设计。",
        "-- Brazzers / JavDB / OnlyFans 已从内容文件移除（用户 2026-11-27 23:28",
        "-- 决定软删除）；种子不再含三家，重跑不会复活；线上行由 migration-015",
        "-- 软删除。ESLive 非成人（is_adult=0），官网未核实留空，奖励见 migration-015。",
        "",
        "-- 分类行（seedIfEmpty 只种 cex/dex/casino 三类，fun-web 在此补种）。",
        "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active)",
        "VALUES ('fun-web', 'Fun Web', '', 4, 1);",
        "",
    ]
    for p in platforms:
        slug = p["slug"]
        pid = f"seed_{slug}"
        lines.append(f"-- {p['name']} ({slug}) — {p['logo_kind']}, {p['official_url']}")
        lines.append(
            "INSERT OR REPLACE INTO platforms (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active, default_rating, is_adult, created_by) VALUES ("
            + ", ".join([
                sql_str(pid), sql_str(slug), sql_str(p["name"]), sql_str(p["name"]),
                sql_str("fun-web"),
                sql_str(p["tagline"]["en"]), sql_str(p["description"]["en"]),
                sql_str(p["official_url"]), sql_str(""), sql_str(""),
                sql_str(p["brand_color"]), sql_str(p["logo_path"]),
                sql_str(p["logo_kind"]), sql_str(p["logo_source"]),
                "0", str(p["sort_order"]), "1", "5.0", str(p["is_adult"]), sql_str("seed-b-group"),
            ])
            + ");"
        )
        for loc in LOCALES:
            lines.append(
                "INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed) VALUES ("
                + f"(SELECT id FROM platforms WHERE slug = {sql_str(slug)}), "
                + ", ".join([sql_str(loc), sql_str(p["name"]), sql_str(p["tagline"][loc]), sql_str(p["description"][loc]), sql_str("published"), "1"])
                + ");"
            )
        for loc in LOCALES:
            q1 = data["faq_q1_question"][loc].replace("{name}", p["name"]).replace("{ko_particle}", p["ko_q1_particle"])
            # 非成人站用本站合规 Q2 覆盖；成人站用共享 18+ Q2。
            if "faq_q2" in p:
                q2 = p["faq_q2"][loc]["q"]
                a2 = p["faq_q2"][loc]["a"]
            else:
                q2 = data["faq_q2_question"][loc].replace("{name}", p["name"])
                a2 = data["faq_q2_answer"][loc]
            faqs = [
                (1, q1, p["description"][loc]),
                (2, q2, a2),
                (3, data["faq_q3"][loc]["q"], data["faq_q3"][loc]["a"]),
            ]
            for n, q, a in faqs:
                lines.append(
                    "INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ("
                    + ", ".join([
                        sql_str(f"faq-{slug}-{loc}-{n}"),
                        f"(SELECT id FROM platforms WHERE slug = {sql_str(slug)})",
                        sql_str(loc), sql_str(q), sql_str(a),
                        str(n), sql_str("published"), sql_str("seed-b-group"),
                    ])
                    + ");"
                )
        lines.append("")
    OUT.write_text("\n".join(lines), encoding="utf-8")
    n_tr = len(platforms) * len(LOCALES)
    n_faq = n_tr * 3
    print(f"wrote {OUT} — {len(platforms)} platforms, {n_tr} translations, {n_faq} FAQs")
    return 0


if __name__ == "__main__":
    sys.exit(main())
