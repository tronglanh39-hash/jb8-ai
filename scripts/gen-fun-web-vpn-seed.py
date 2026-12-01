#!/usr/bin/env python3
"""Generate database/migration-018-funweb-vpn.sql from database/fun-web-vpn-content.json.

G group, 2026-11-27 — Fun Web adds two VPNs with verified public Affiliate
programs (NordVPN, Surfshark). 2 platforms x 9 locales: platform rows +
translations + 3 FAQs per locale + 1 reward row per locale.
Prerequisites in the target D1: base d1-schema.sql + migration-006
(platform_rewards, platform_faqs) + migration-008 (platforms.default_rating)
+ migration-011 (platform_rewards source/verified fields + 5-state status).
Idempotent: INSERT OR REPLACE / INSERT OR IGNORE only; re-running yields
the same rows. Does NOT touch B group's files or migration-015, and does
NOT create any tag tables (tag system is C group's migration-016).

Sort orders 110/120 sit after the 8 adult sites (10-80) and leave room for
B group's ESLive row; they are unique inside the fun-web category.

affiliate_url stays EMPTY: we have no JB8.ai affiliate links yet — the
official Affiliate application entries and commission terms verified here
are recorded in docs/FUN_WEB_VPN_RESEARCH_20261127.md, never as links.

Usage: python3 scripts/gen-fun-web-vpn-seed.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "database" / "fun-web-vpn-content.json"
OUT = ROOT / "database" / "migration-018-funweb-vpn.sql"

LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"]
NO_CJK = ["en", "ko", "th", "es", "fr", "ar"]
CJK = re.compile(r"[\u4e00-\u9fff]")


def sql_str(v: str) -> str:
    assert ";" not in v, f"semicolon in SQL string would break apply-d1.py splitting: {v[:60]}"
    return "'" + v.replace("'", "''") + "'"


def main() -> int:
    data = json.loads(CONTENT.read_text(encoding="utf-8"))
    platforms = data["platforms"]
    assert len(platforms) == 2, f"expected 2 platforms, got {len(platforms)}"
    seen_sort, seen_slug = set(), set()
    for p in platforms:
        assert p["slug"] not in seen_slug, p["slug"]
        seen_slug.add(p["slug"])
        assert p["sort_order"] not in seen_sort, p["sort_order"]
        seen_sort.add(p["sort_order"])
        assert p["logo_kind"] in ("jb8", "official"), p["slug"]
        assert p["official_url"].startswith("https://"), p["slug"]
        assert p["logo_path"].startswith("/platforms/"), p["slug"]
        assert p["reward_source_url"].startswith("https://"), p["slug"]
        for loc in LOCALES:
            tag = p["tagline"].get(loc)
            desc = p["description"].get(loc)
            rw = p["reward"].get(loc)
            assert tag and desc, f"{p['slug']} missing {loc} tagline/description"
            assert rw and rw["title"] and rw["body"] and rw["terms"] and rw["cta_label"] and rw["badge"], f"{p['slug']} missing {loc} reward field"
            assert data["disclaimer"][loc], f"missing disclaimer {loc}"
            if loc in NO_CJK:
                for field, val in (("tagline", tag), ("description", desc), ("reward_body", rw["body"])):
                    assert not CJK.search(val), f"{p['slug']} {loc} {field} has CJK: {val}"

    lines = [
        "-- JB8.ai — D1 migration 018（G 组，2026-11-27，用户 2026-11-27 23:30 追加决定）",
        "-- Fun Web 新增两个 VPN：NordVPN、Surfshark——均已核实到官方公开推广计划",
        "-- （NordVPN：nordvpn.com/affiliate-guide/；Surfshark：surfshark.com/affiliate/；",
        "-- 佣金口径与核实依据见 docs/FUN_WEB_VPN_RESEARCH_20261127.md）。",
        "-- 内容：2 平台行 + 18 翻译行（9 语言）+ 54 FAQ 行（每语言 3 条）+ 18 奖励行。",
        "-- 评分默认 5.0（与站内其他平台同一口径，后台可调；default_review_count 由",
        "-- migration-017 的列默认值 10 承担，本迁移不重复写该列）。affiliate_url 留空",
        "-- （尚无 JB8.ai 自己的推广链接，绝不编造占位佣金链接）。logo_kind 按实际",
        "-- 来源记录（official，深色适配仅改深色字标填色，图形不动）。",
        "-- 前置：d1-schema.sql + migration-006 + migration-008 + migration-011 已应用。",
        "-- 来源：database/fun-web-vpn-content.json（scripts/gen-fun-web-vpn-seed.py 生成）。",
        "-- 幂等：INSERT OR REPLACE / INSERT OR IGNORE，重复执行结果不变。",
        "-- 不碰 B 组文件与 migration-015，不建标签表（标签系统是 C 组 migration-016）。",
        "-- 应用（本地）：python3 scripts/apply-d1.py database/migration-018-funweb-vpn.sql",
        "-- 线上由总协调人随部署一起应用；应用前请备份 D1。",
        "",
        "-- 分类行（seed-fun-web.sql 已补种；此处防御性补种，不改已有行）。",
        "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active)",
        "VALUES ('fun-web', 'Fun Web', '', 4, 1);",
        "",
    ]
    for p in platforms:
        slug = p["slug"]
        pid = f"seed_{slug}"
        lines.append(f"-- {p['name']} ({slug}) — {p['logo_kind']}, {p['official_url']}")
        lines.append(
            "INSERT OR REPLACE INTO platforms (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active, default_rating, created_by) VALUES ("
            + ", ".join([
                sql_str(pid), sql_str(slug), sql_str(p["name"]), sql_str(p["name"]),
                sql_str("fun-web"),
                sql_str(p["tagline"]["en"]), sql_str(p["description"]["en"]),
                sql_str(p["official_url"]), sql_str(""), sql_str(""),
                sql_str(p["brand_color"]), sql_str(p["logo_path"]),
                sql_str(p["logo_kind"]), sql_str(p["logo_source"]),
                "0", str(p["sort_order"]), "1", "5.0", sql_str("seed-g-group"),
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
            q1 = data["faq_q1_question"][loc].replace("{name}", p["name"])
            q2 = data["faq_q2_question"][loc]
            faqs = [
                (1, q1, p["description"][loc]),
                (2, q2, data["faq_q2_answer"][loc]),
                (3, data["faq_q3"][loc]["q"], data["faq_q3"][loc]["a"]),
            ]
            for n, q, a in faqs:
                lines.append(
                    "INSERT OR REPLACE INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by) VALUES ("
                    + ", ".join([
                        sql_str(f"faq-{slug}-{loc}-{n}"),
                        f"(SELECT id FROM platforms WHERE slug = {sql_str(slug)})",
                        sql_str(loc), sql_str(q), sql_str(a),
                        str(n), sql_str("published"), sql_str("seed-g-group"),
                    ])
                    + ");"
                )
        for loc in LOCALES:
            rw = p["reward"][loc]
            lines.append(
                "INSERT OR REPLACE INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, created_by, source_url, verified_at, verified_by) VALUES ("
                + ", ".join([
                    sql_str(f"rw-{slug}-{loc}"),
                    f"(SELECT id FROM platforms WHERE slug = {sql_str(slug)})",
                    sql_str(loc), sql_str(rw["title"]), sql_str(rw["body"]),
                    sql_str(rw["terms"]), sql_str(rw["cta_label"]), sql_str(rw["badge"]),
                    sql_str(data["disclaimer"][loc]), sql_str("published"),
                    sql_str("seed-g-group"), sql_str(p["reward_source_url"]),
                    sql_str("2026-11-27"), sql_str("funweb-vpn-research-20261127"),
                ])
                + ");"
            )
        lines.append("")
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {OUT} — {len(platforms)} platforms, {len(platforms) * len(LOCALES)} translations, "
          f"{len(platforms) * len(LOCALES) * 3} FAQs, {len(platforms) * len(LOCALES)} rewards")
    return 0


if __name__ == "__main__":
    sys.exit(main())
