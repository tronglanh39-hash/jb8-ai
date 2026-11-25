#!/usr/bin/env python3
"""Run any wrangler command with the registered custom.cloudflare token.
Usage: python3 scripts/cf-run.py tail --format pretty
The surrogate is fetched from authd inside this process and never printed.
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
result = subprocess.run(["npx", "wrangler"] + sys.argv[1:], cwd="/home/hatch/workspace/jb8-ai", env=env)
sys.exit(result.returncode)
