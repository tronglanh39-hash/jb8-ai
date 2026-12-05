#!/usr/bin/env python3
"""JB8.ai — 迁移完整性自检（F3 G1，2026-11-28）。

部署前核对：仓库 database/d1-schema.sql + database/migration-*.sql 中声明的
表（CREATE TABLE）与列（ALTER TABLE … ADD COLUMN）是否都已存在于目标库；
缺失即退出码 1 并列出缺失项，中断部署。

原理：本项目没有 migrations 已应用记录表（D1 不维护迁移历史），所以以
“文件声明的对象集合 vs 目标库 schema 实际对象集合”作对照——这正是 G1 要
查的两种缺失（migration-005 display_overrides 表、migration-024
communities.note 列）的通用化检查。只读查询，不写库。

用法（在仓库根目录）：
  python3 scripts/check-migrations.py                      # 对线上 D1（只读）
  python3 scripts/check-migrations.py --local FILE.db      # 对本地 sqlite 文件
  python3 scripts/check-migrations.py --list-expectations  # 只打印期望对象 JSON
  python3 scripts/check-migrations.py --remote --verbose   # 逐项打印对照结果

部署接线：package.json "db:check-migrations" + docs/DEPLOY_CLOUDFLARE.md
预部署步骤。注意：文件名曾重复（四个 migration-028，集成组 2026-11-28 已重编号
为 029/031/032/033）不影响本检查——本脚本按文件内容而非编号对照。
"""
import argparse
import json
import re
import sqlite3
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_DIR = ROOT / "database"

CREATE_TABLE_RE = re.compile(
    r"CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[\"`\[]?([A-Za-z_][A-Za-z0-9_]*)[\"`\]]?",
    re.IGNORECASE,
)
ADD_COLUMN_RE = re.compile(
    r"ALTER\s+TABLE\s+[\"`\[]?([A-Za-z_][A-Za-z0-9_]*)[\"`\]]?\s+ADD\s+COLUMN\s+"
    r"(?:IF\s+NOT\s+EXISTS\s+)?[\"`\[]?([A-Za-z_][A-Za-z0-9_]*)[\"`\]]?",
    re.IGNORECASE,
)
# 重建换表（migration-007/011/015）：先建 *_new 再 RENAME TO 原名，
# *_new 表最终不存在，不能当作期望对象；DROP TABLE 的是被换掉的旧表。
RENAME_RE = re.compile(
    r"ALTER\s+TABLE\s+[\"`\[]?([A-Za-z_][A-Za-z0-9_]*)[\"`\]]?\s+RENAME\s+TO\s+[\"`\[]?([A-Za-z_][A-Za-z0-9_]*)[\"`\]]?",
    re.IGNORECASE,
)
# 删表（migration-059 删 popup_ad、migration-088 删 9 张社区表；其余文件的
# DROP TABLE 都是换表重建的一步，随后必有 RENAME TO 把原名带回来）。
DROP_TABLE_RE = re.compile(
    r"DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?[\"`\[]?([A-Za-z_][A-Za-z0-9_]*)[\"`\]]?",
    re.IGNORECASE,
)
# 含分号的字符串字面量（如法语正文）不影响本脚本：只匹配 DDL 关键字。
SCHEMA_QUERY = (
    "SELECT m.name AS t, p.name AS c FROM sqlite_master m "
    "JOIN pragma_table_info(m.name) p WHERE m.type = 'table' "
    "AND m.name NOT LIKE 'sqlite_%'"
)


def strip_sql_comments(text: str) -> str:
    """去掉 -- 行注释与 /* */ 块注释；字符串字面量内的 -- 不动（'' 转义）。

    迁移文件注释里常写 DDL 关键字（如“全部 CREATE TABLE IF NOT EXISTS”），
    不剥离会在期望集里混入 IF 之类的假表名。
    """
    out: list[str] = []
    i = 0
    n = len(text)
    while i < n:
        c = text[i]
        if c == "'":
            j = i + 1
            while j < n:
                if text[j] == "'":
                    if j + 1 < n and text[j + 1] == "'":
                        j += 2
                        continue
                    break
                j += 1
            out.append(text[i:j + 1])
            i = j + 1
        elif c == "-" and i + 1 < n and text[i + 1] == "-":
            while i < n and text[i] != "\n":
                i += 1
        elif c == "/" and i + 1 < n and text[i + 1] == "*":
            end = text.find("*/", i + 2)
            i = n if end < 0 else end + 2
        else:
            out.append(c)
            i += 1
    return "".join(out)


def migration_files() -> list[Path]:
    files = [DB_DIR / "d1-schema.sql"]
    files += sorted(DB_DIR.glob("migration-*.sql"))
    # database/cms/migration-001-articles.sql 也建表（cms_articles 等 6 张，
    # 030 的前置）；不扫它会导致 cms_article_translations 等表永不在期望
    # 里（2026-12-05 补扫，生产库 6 张表均已核实存在）。
    files += sorted((DB_DIR / "cms").glob("migration-*.sql"))
    # *-ROLLBACK.sql 不参与：回滚脚本不在部署时应用，其 CREATE TABLE
    # （如 088-ROLLBACK 重建 9 张社区表）不得计入部署后期望，否则会抵消
    # 正向迁移的 DROP TABLE（2026-12-05，迁移 088 部署前修）。
    return [f for f in files if f.is_file() and "ROLLBACK" not in f.name.upper()]


# 故意不存在的表：文件声明了、但生产库已按决策改名/下线，不算缺失。
# articles / article_translations：2026-12-05 文章决策包 §5（删表 B），
# 生产旧表已改名 articles_legacy_20261128 / article_translations_legacy_20261128
# （各 0 行，观察期至 2026-12-12，DROP 须用户二次书面确认）。d1-schema.sql
# 仍声明旧名，故在此豁免；若将来恢复原名或改 schema，须同步删此例外。
INTENTIONALLY_ABSENT: dict[str, str] = {
    "articles": "已改名 articles_legacy_20261128（决策包 2026-12-05）",
    "article_translations": "已改名 article_translations_legacy_20261128（决策包 2026-12-05）",
}


def collect_expectations() -> dict:
    """返回 {"tables": {表: [来源文件...]}, "columns": {(表, 列): [来源文件...]}}。

    按文件顺序 + 文件内语句顺序处理四类事件：CREATE TABLE（新增期望）、
    ADD COLUMN（新增列期望）、DROP TABLE（删表期望及其列期望——如 059 删
    popup_ad、088 删 9 张社区表）、RENAME TO（换表重建：*_new 移出期望，
    目标表重新进入期望）。换表重建的 DROP 与 RENAME 在同一文件内按顺序
    出现，先 DROP 后 RENAME，故最终期望仍含该表，不会误报。
    """
    tables: dict[str, list[str]] = {}
    columns: dict[tuple[str, str], list[str]] = {}
    for f in migration_files():
        text = strip_sql_comments(f.read_text(encoding="utf-8", errors="replace"))
        events: list[tuple[int, str, str, str | None]] = []
        for m in CREATE_TABLE_RE.finditer(text):
            events.append((m.start(), "create", m.group(1), None))
        for m in ADD_COLUMN_RE.finditer(text):
            events.append((m.start(), "addcol", m.group(1), m.group(2)))
        for m in DROP_TABLE_RE.finditer(text):
            events.append((m.start(), "drop", m.group(1), None))
        for m in RENAME_RE.finditer(text):
            events.append((m.start(), "rename", m.group(1), m.group(2)))
        for _, kind, a, b in sorted(events, key=lambda e: e[0]):
            if kind == "create":
                tables.setdefault(a, []).append(f.name)
            elif kind == "addcol":
                columns.setdefault((a, b), []).append(f.name)  # type: ignore[arg-type]
            elif kind == "drop":
                # 只删表期望；列期望先保留——换表重建（DROP 后同文件内 RENAME
                # TO 原名）的新表 CREATE 里含原有列，列真实存在；若 DROP 后
                # 表未再出现，列期望在循环结束后按“表不存在”统一清理。
                tables.pop(a, None)
            elif kind == "rename":
                tables.pop(a, None)
                for key in [k for k in columns if k[0] == a]:
                    columns[(b, key[1])] = columns.pop(key)  # type: ignore[index]
                tables.setdefault(b, []).append(f.name)
    # 故意不存在的表（见 INTENTIONALLY_ABSENT）：从期望中去掉。
    for t in INTENTIONALLY_ABSENT:
        tables.pop(t, None)
    # DROP 后未重建的表（如 088 的 9 张社区表、059 前的旧 popup_ad 已由
    # 059 重建故不在此列）：其 ADD COLUMN 期望随表一起去掉，否则 check()
    # 会报“列缺失（表本身不存在）”误报。
    for key in [k for k in columns if k[0] not in tables]:
        columns.pop(key)
    return {"tables": tables, "columns": columns}


def schema_from_rows(rows) -> tuple[set[str], dict[str, set[str]]]:
    tables: set[str] = set()
    cols: dict[str, set[str]] = {}
    for t, c in rows:
        tables.add(t)
        cols.setdefault(t, set()).add(c)
    return tables, cols


def schema_local(path: str) -> tuple[set[str], dict[str, set[str]]]:
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        rows = con.execute(SCHEMA_QUERY).fetchall()
    finally:
        con.close()
    return schema_from_rows(rows)


def _run_d1_json(sql: str) -> list[dict]:
    """经 scripts/d1-exec.py 调 wrangler（只读），返回 results 行列表。

    wrangler --json 成功时输出 JSON 数组 [{results, success, meta}]，
    失败时输出单个 JSON 对象 {error:{...}}；两者都要能解析。
    """
    cmd = [
        sys.executable,
        str(ROOT / "scripts" / "d1-exec.py"),
        "--database",
        "jb8-ai",
        "--json",
        "--command",
        sql,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    out = proc.stdout.strip()
    start = min(
        (i for i in (out.find("["), out.find("{")) if i >= 0),
        default=-1,
    )
    if start < 0:
        raise RuntimeError(f"d1-exec 无 JSON 输出（exit={proc.returncode}）：{out[-500:]} {proc.stderr[-500:]}")
    decoder = json.JSONDecoder()
    data, _ = decoder.raw_decode(out[start:])
    if isinstance(data, dict):
        err = data.get("error") or {}
        notes = "; ".join(
            str(n.get("text", "")) for n in err.get("notes", []) if isinstance(n, dict)
        )
        detail = err.get("text", str(data))
        raise RuntimeError(f"D1 查询失败：{detail}" + (f"（{notes}）" if notes else ""))
    if not data or not isinstance(data[0], dict):
        raise RuntimeError(f"D1 查询返回异常结构：{str(data)[:300]}")
    if not data[0].get("success", True):
        raise RuntimeError(f"D1 查询未成功：{str(data[0])[:300]}")
    return data[0].get("results") or []


def schema_remote() -> tuple[set[str], dict[str, set[str]]]:
    """线上 D1（只读，两次查询以内）。

    注意：D1 远端禁止 pragma_table_info 等 PRAGMA 用法（SQLITE_AUTH 7500），
    所以不用 PRAGMA 取列：表名来自 sqlite_master；列用“标量子查询探针”
    一次性验证——`(SELECT "表"."列" FROM "表" LIMIT 1)` 在 prepare 时即
    校验列是否存在，缺失时报错点名，逐个剔除重试；全齐时只需 2 次调用。
    """
    table_rows = _run_d1_json(
        "SELECT name AS t FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    )
    tables = {r["t"] for r in table_rows}
    expect = collect_expectations()
    pending: list[tuple[str, str]] = [
        (t, c) for (t, c) in sorted(expect["columns"]) if t in tables
    ]
    missing_cols: list[tuple[str, str]] = []
    cols: dict[str, set[str]] = {}
    for _ in range(len(pending) + 2):
        if not pending:
            break
        probe = "SELECT " + ", ".join(
            f'(SELECT "{t}"."{c}" FROM "{t}" LIMIT 1)' for (t, c) in pending
        )
        try:
            _run_d1_json(probe)
            for (t, c) in pending:
                cols.setdefault(t, set()).add(c)
            pending = []
            break
        except RuntimeError as e:
            m = re.search(r"no such column: (?:\"?([\w]+)\"?\.)?\"?([\w]+)\"?", str(e))
            if not m:
                raise
            # 报错会点名表与列（如 notifications.locale）；同名列跨多表时
            # 必须按表+列精确剔除，否则会误删其它表的同名列（曾误报 community_posts.locale）。
            table, col = m.group(1), m.group(2)
            hit = [p for p in pending if p[1] == col and (table is None or p[0] == table)]
            if not hit:
                hit = [p for p in pending if p[1] == col]
            if not hit:
                raise
            missing_cols.append(hit[0])
            pending.remove(hit[0])
    for (t, c) in missing_cols:
        cols.setdefault(t, set()).discard(c)
    # 探针未覆盖的列（表本身不存在）由 check() 按“表缺失”上报。
    return tables, cols


def check(expect, tables: set[str], cols: dict[str, set[str]], verbose: bool = False) -> list[str]:
    missing: list[str] = []
    for t, srcs in sorted(expect["tables"].items()):
        if t not in tables:
            missing.append(f"表缺失：{t}（声明于 {', '.join(srcs)}）")
        elif verbose:
            print(f"OK 表 {t}")
    for (t, c), srcs in sorted(expect["columns"].items()):
        if t not in tables:
            missing.append(f"列缺失：{t}.{c}（表本身不存在；声明于 {', '.join(srcs)}）")
        elif c not in cols.get(t, set()):
            missing.append(f"列缺失：{t}.{c}（声明于 {', '.join(srcs)}）")
        elif verbose:
            print(f"OK 列 {t}.{c}")
    return missing


def main() -> int:
    ap = argparse.ArgumentParser(description="JB8.ai 迁移完整性自检（文件声明 vs 目标库 schema）")
    ap.add_argument("--local", metavar="FILE", help="对本地 sqlite 文件检查（默认对线上 D1）")
    ap.add_argument("--remote", action="store_true", help="对线上 D1 检查（默认）")
    ap.add_argument("--list-expectations", action="store_true", help="只打印期望对象 JSON，不连库")
    ap.add_argument("--verbose", action="store_true", help="逐项打印对照结果")
    args = ap.parse_args()

    expect = collect_expectations()
    if args.list_expectations:
        print(json.dumps({
            "tables": sorted(expect["tables"]),
            "columns": [f"{t}.{c}" for (t, c) in sorted(expect["columns"])],
            "sources": {
                **{t: expect["tables"][t] for t in expect["tables"]},
                **{f"{t}.{c}": v for (t, c), v in expect["columns"].items()},
            },
        }, ensure_ascii=False, indent=2))
        return 0

    if args.local:
        tables, cols = schema_local(args.local)
        target = f"本地库 {args.local}"
    else:
        tables, cols = schema_remote()
        target = "线上 D1 jb8-ai"
    missing = check(expect, tables, cols, verbose=args.verbose)
    if missing:
        print(f"迁移完整性检查失败：{target} 缺失 {len(missing)} 项，部署中断：")
        for m in missing:
            print(f"  - {m}")
        print("处理：确认对应迁移文件是否已应用（wrangler d1 execute --file），勿直接改线上库。")
        return 1
    print(f"迁移完整性检查通过：{target} 含全部 {len(expect['tables'])} 张表、{len(expect['columns'])} 个新增列。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
