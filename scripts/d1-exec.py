#!/usr/bin/env python3
"""Run a wrangler D1 command with the registered custom.cloudflare token.

The database is NEVER hardcoded: --database is required on every call,
so a command cannot silently hit the production database when staging
was intended (or vice versa).

Usage:
  python3 scripts/d1-exec.py --database jb8-ai --file database/d1-schema.sql
  python3 scripts/d1-exec.py --database jb8-ai-staging --command "SELECT COUNT(*) AS n FROM platforms"
  python3 scripts/d1-exec.py --database jb8-ai --dry-run --file x.sql   # print only, do not run

Arguments after --database are passed straight through to
`wrangler d1 execute <database> --remote` (e.g. --file, --command, --json).
There is no `execute`/`query` subcommand — do not pass one.

Known databases: jb8-ai (production), jb8-ai-staging (staging).
Any other name is rejected. --dry-run prints the wrangler command
that would run and exits 0 without fetching credentials or touching D1.

The surrogate is fetched from authd inside this process and passed only
through the child process environment. It is never printed or stored.
"""
import argparse
import os
import subprocess
import sys

KNOWN_DATABASES = ("jb8-ai", "jb8-ai-staging")


def build_command(database, args):
    """Build the wrangler command for a database + passthrough args."""
    return ["npx", "wrangler", "d1", "execute", database, "--remote"] + args


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Run a wrangler D1 command (database must be named explicitly)."
    )
    parser.add_argument(
        "--database",
        required=True,
        choices=KNOWN_DATABASES,
        help="D1 database name: jb8-ai (production) or jb8-ai-staging (staging).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print the wrangler command that would run and exit without executing it.",
    )
    args, rest = parser.parse_known_args(argv)
    if not rest:
        parser.error("missing wrangler arguments (e.g. execute --file x.sql or query \"SELECT ...\")")
    cmd = build_command(args.database, rest)
    if args.dry_run:
        print(" ".join(cmd))
        return 0

    sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
    from dynamic_credentials import dynamic_credential_entry

    entry = dynamic_credential_entry("custom.cloudflare", "access_token")
    env = dict(os.environ)
    env["CLOUDFLARE_API_TOKEN"] = entry["surrogate"]
    env["CLOUDFLARE_ACCOUNT_ID"] = "48244dd664108089dcc7e64da54f7bb7"
    result = subprocess.run(cmd, cwd="/home/hatch/workspace/jb8-ai", env=env)
    return result.returncode


if __name__ == "__main__":
    sys.exit(main())
