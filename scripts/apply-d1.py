#!/usr/bin/env python3
"""Apply a D1 SQL file statement-by-statement via the Cloudflare D1 API.

Usage: python3 scripts/apply-d1.py database/d1-schema.sql
The surrogate is fetched from authd inside this process and never printed.
"""
import json
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request

ACCOUNT = "48244dd664108089dcc7e64da54f7bb7"
DB = "31ac45d1-16c7-4019-9e15-c8cfbe007b0f"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")


def call(sql):
    body = json.dumps({"sql": sql}).encode()
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DB}/query",
        data=body, method="POST", headers={"Content-Type": "application/json"},
    )
    add_surrogate_to_request(req, "custom.cloudflare", allowed_hosts=["api.cloudflare.com"])
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=30) as r:
        return json.loads(r.read().decode())


def split_sql(text: str):
    """Split SQL text into statements on ';' outside string literals.

    The old naive ``text.split(';')`` broke on semicolons inside string
    literals (e.g. French copy uses " ; " as punctuation, and reward /
    guide bodies contain ';'). This splitter tracks single-quoted (and
    double-quoted) literals, where '' is an escaped quote, and only
    splits on ';' outside them.
    """
    stmts = []
    buf = []
    quote = None  # "'" or '"' while inside a literal, else None
    i = 0
    while i < len(text):
        ch = text[i]
        if quote is not None:
            buf.append(ch)
            if ch == quote:
                if i + 1 < len(text) and text[i + 1] == quote:
                    buf.append(text[i + 1])
                    i += 2
                    continue
                quote = None
            i += 1
            continue
        if ch in ("'", '"'):
            quote = ch
            buf.append(ch)
        elif ch == ";":
            stmt = "".join(buf).strip()
            if stmt:
                stmts.append(stmt)
            buf = []
        else:
            buf.append(ch)
        i += 1
    tail = "".join(buf).strip()
    if tail:
        stmts.append(tail)
    return stmts


def main():
    path = sys.argv[1]
    text = open(path, encoding="utf-8").read()
    # Strip -- comments and split on semicolons (outside string literals).
    lines = []
    for line in text.splitlines():
        if line.strip().startswith("--"):
            continue
        lines.append(line)
    stmts = split_sql("\n".join(lines))
    print(f"{len(stmts)} statements")
    for i, stmt in enumerate(stmts, 1):
        for attempt in range(4):
            try:
                res = call(stmt)
                if not res.get("success"):
                    print(f"[{i}] FAILED: {stmt[:80]} -> {json.dumps(res)[:300]}")
                    sys.exit(1)
                break
            except Exception as e:
                print(f"[{i}] attempt {attempt+1} error: {e}")
                if attempt == 3:
                    sys.exit(1)
                time.sleep(2 * (attempt + 1))
        if i % 10 == 0:
            print(f"  {i}/{len(stmts)} ok")
    print("ALL OK")


if __name__ == "__main__":
    main()
