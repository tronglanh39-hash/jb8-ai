#!/usr/bin/env bash
# JB8.ai real-time GitHub sync.
# Mirrors local development to GitHub: stage, commit, push.
# Safe to run repeatedly: no-op when the tree is clean and nothing is unpushed.
# Never rewrites history, never force-pushes, never runs builds/tests.
set -u

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_FILE="$HOME/workspace/data-files/github-upload-20261205/sync.log"
NOW="$(date -u '+%Y-%m-%d %H:%M:%S UTC')"

log() {
  mkdir -p "$(dirname "$LOG_FILE")"
  printf '%s %s\n' "$NOW" "$1" >> "$LOG_FILE"
}

cd "$REPO_DIR" || { log "ERROR could not cd to $REPO_DIR"; exit 1; }

git add -A

# Skip if the staged content contains merge-conflict markers.
# -I ignores binary files (PNG data can contain the byte sequence by chance).
# The marker is built from two parts so this script does not match itself.
MARKER='<<<<''<<<'
if git grep --cached -I -l -F "$MARKER" >/dev/null 2>&1; then
  log "SKIP merge-conflict markers found in staged content, push skipped"
  exit 0
fi

CHANGED=0
if ! git diff --cached --quiet; then
  CHANGED="$(git diff --cached --name-only | wc -l | tr -d ' ')"
  git commit -q -m "Sync: ${NOW} — ${CHANGED} file(s) changed" || { log "ERROR commit failed"; exit 1; }
fi

# Push if there are unpushed commits (a new commit, or previously unpushed ones).
AHEAD="$(git rev-list --count origin/main..HEAD 2>/dev/null || echo 0)"
if [ "$AHEAD" -gt 0 ]; then
  if git push origin main; then
    if [ "$CHANGED" -gt 0 ]; then
      log "OK pushed ${CHANGED} file(s) in ${AHEAD} commit(s)"
    else
      log "OK pushed ${AHEAD} pending commit(s)"
    fi
  else
    log "ERROR push failed"
    exit 1
  fi
else
  log "OK clean, nothing to commit or push"
fi
