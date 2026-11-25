#!/usr/bin/env python3
"""Run a wrangler D1 command with the registered custom.cloudflare token.

Usage: python3 scripts/d1-exec.py execute --file database/d1-schema.sql
       python3 scripts/d1-exec.py query "SELECT COUNT(*) AS n FROM platforms"
The surrogate is fetched from authd inside this process and passed only
through the child process environment. It is never printed or stored.
"""
import os
import subprocess
import sys

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import dynamic_credential_entry

entry = dynamic_credential_entry("custom.cloudflare", "access_token")
env = dict(os.environ)
env["CLOUDFLARE_API_TOKEN"] = entry["surrogate"]
env["CLOUDFLARE_ACCOUNT_ID"] = "48244dd664108089dcc7e64da54f7bb7"

args = sys.argv[1:]
if not args:
    print("usage: d1-exec.py <execute|query> ...", file=sys.stderr)
    sys.exit(2)
cmd = ["npx", "wrangler", "d1", "execute", "jb8-ai", "--remote"] + args
result = subprocess.run(cmd, cwd="/home/hatch/workspace/jb8-ai", env=env)
sys.exit(result.returncode)
