#!/usr/bin/env bash
# Urban Assist: restore the Windows export onto the Mac mini.
#
#   bash restore-on-mac.sh [archive] [repo]
#   defaults: ~/Downloads/urban-assist-migration.tar.gz   ~/workspace/urban-assist
#
# Prerequisite: the repo is already cloned at [repo] (see MAC_SETUP.md step 3).
# Scope: web dev only. No local Supabase/Docker, no Android builds (APKs + the release keystore stay on the laptop).
# Safe to re-run: never overwrites a file that already exists in the repo or ~/.claude
# (except the gitignored env files + .mcp.json, which it always refreshes from the archive).
set -euo pipefail

ARCHIVE="${1:-$HOME/Downloads/urban-assist-migration.tar.gz}"
REPO="${2:-$HOME/workspace/urban-assist}"
WORK="$HOME/urban-assist-migration"

say()  { printf '\n\033[1;36m%s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m  ! %s\033[0m\n' "$*"; }
ok()   { printf '  \033[32m+\033[0m %s\n' "$*"; }

[ -f "$ARCHIVE" ] || { echo "Archive not found: $ARCHIVE"; exit 1; }
[ -d "$REPO/.git" ] || { echo "Repo not cloned at $REPO — run: git clone https://github.com/Itinerant18/Urban-assist.git \"$REPO\""; exit 1; }
REPO="$(cd "$REPO" && pwd -P)"

say "[1/5] Extracting to $WORK"
rm -rf "$WORK"; mkdir -p "$WORK"
tar -xzf "$ARCHIVE" -C "$WORK"
cat "$WORK/MANIFEST.txt"

say "[2/5] Restoring env files + untracked files into the repo"
# Secrets are always refreshed; other untracked files are only added if absent.
( cd "$WORK/files" && find . -type f ) | while read -r rel; do
  rel="${rel#./}"
  dst="$REPO/$rel"
  mkdir -p "$(dirname "$dst")"
  if [[ "$rel" =~ (^|/)(\.env(\.[^/]+)?|\.mcp\.json)$ ]] || [ ! -e "$dst" ]; then
    cp -p "$WORK/files/$rel" "$dst"
  fi
done
ok "$(cd "$WORK/files" && find . -type f | wc -l | tr -d ' ') files restored"
chmod 600 "$REPO"/.env* "$REPO"/apps/*/.env* "$REPO"/supabase/.env "$REPO"/.mcp.json 2>/dev/null || true

say "[3/5] Git: laptop branches + saved patches"
cd "$REPO"
git fetch -q "$WORK/git/branches.bundle" 'refs/heads/*:refs/remotes/laptop/*' && ok "laptop branches available as laptop/<name> (git branch -r | grep laptop/)"
ok "uncommitted laptop changes: $WORK/git/uncommitted.patch (base $(cat "$WORK/git/uncommitted.base")) — NOT auto-applied"
ok "stashes: $(ls "$WORK"/git/stash-*.patch 2>/dev/null | wc -l | tr -d ' ') patch(es) in $WORK/git — NOT auto-applied"
git config core.autocrlf input

say "[4/5] Claude Code: project memory + global config"
# Claude Code keys project dirs by the absolute path with every non-alphanumeric char → '-'
# (C:\workspace\urban-assist → C--workspace-urban-assist).
KEY="$(printf '%s' "$REPO" | sed 's/[^A-Za-z0-9]/-/g')"
MEM="$HOME/.claude/projects/$KEY/memory"
mkdir -p "$MEM"
cp -n "$WORK/claude-home/project-memory/"* "$MEM/" 2>/dev/null || true
ok "memory → $MEM ($(ls "$MEM" | wc -l | tr -d ' ') files)"
for item in CLAUDE.md skills agents commands hooks; do
  src="$WORK/claude-home/$item"
  [ -e "$src" ] || continue
  if [ -e "$HOME/.claude/$item" ] && [ -d "$src" ]; then
    cp -Rn "$src/." "$HOME/.claude/$item/" 2>/dev/null || true
  elif [ ! -e "$HOME/.claude/$item" ]; then
    cp -R "$src" "$HOME/.claude/$item"
  fi
  ok "~/.claude/$item"
done
for f in settings.json settings.local.json; do
  [ -f "$WORK/claude-home/$f" ] && cp "$WORK/claude-home/$f" "$HOME/.claude/${f%.json}.windows.json" \
    && warn "~/.claude/${f%.json}.windows.json saved for REVIEW (Windows paths/hooks; may hold API keys) — merge by hand, do not copy blindly"
done

say "[5/5] Toolchain check"
check() { if command -v "$1" >/dev/null 2>&1; then ok "$1: $($1 $2 2>&1 | head -1)"; else warn "$1 MISSING"; fi; }
check node -v; check pnpm -v; check git --version; check gh --version; check graphify --version
node -v 2>/dev/null | grep -q '^v22\.' || warn "use Node 22 (CI + Vercel run 22; supabase-js needs >= 22)"

printf '\n\033[1;32mRestore done.\033[0m Continue with MAC_SETUP.md step 6 (pnpm install + verify).\n'
