# Urban Assist: Mac mini setup runbook (for Claude Code)

**Claude: follow these steps in order on this Mac.** Check before installing anything. Stop and ask the user whenever a step says **ASK** or needs a GUI or browser login. Never print secret values from the restored `.env` files or `.mcp.json`. At the end, report what passed and what still needs a human.

Background: the project was developed on a Windows laptop at `C:\workspace\urban-assist`. GitHub has the code. Everything else this Mac needs is in `urban-assist-migration.tar.gz`, produced by `export-from-windows.ps1`: env files, `.mcp.json`, untracked docs, git stashes, local-only branches, and Claude memory. The user copies that archive to `~/Downloads/` by USB stick or local share.

**Scope of this Mac: web development only.**
- **No local Supabase and no Docker.** The apps run against the hosted Supabase project in the `.env` files. The `*.db.test.ts` suites and the local-stack e2e recipes in memory are for CI or the laptop, not here.
- **No Android or APK builds.** Those stay on the Windows laptop, which keeps the only Play release keystore and the Android `google-services.json`. Neither was exported, on purpose. Don't install Android Studio or a JDK, and don't try to build or sync the Capacitor apps here.

---

## 1. Toolchain (Homebrew)

Check each tool with `command -v` first, and install only what's missing.

```bash
# Homebrew (ASK: interactive, needs the user's password)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

brew install git gh node@22 pipx
brew link --overwrite --force node@22          # CI + Vercel run Node 22; supabase-js needs >= 22
corepack enable && corepack prepare pnpm@9.0.0 --activate   # package.json pins pnpm@9.0.0
pipx install graphifyy && pipx ensurepath       # provides the `graphify` CLI used by CLAUDE.md
```

Expected versions: Node 22.x, pnpm 9.0.0.

## 2. Git + GitHub identity

```bash
git config --global core.autocrlf input   # the Windows history mixes CRLF/LF; keep the Mac LF-only
git config --global user.name  "Itinerant18"
git config --global user.email "<ASK the user — use their GitHub email>"
```

Then **ASK** the user to run `! gh auth login` (browser flow) so `gh` and `git push` work.

## 3. Clone

```bash
mkdir -p ~/workspace
git clone https://github.com/Itinerant18/Urban-assist.git ~/workspace/urban-assist
```

## 4. Restore the laptop export

```bash
bash ~/urban-assist-migration/restore-on-mac.sh \
  ~/Downloads/urban-assist-migration.tar.gz ~/workspace/urban-assist
```

If the archive isn't extracted yet, run `mkdir -p ~/urban-assist-migration && tar -xzf ~/Downloads/urban-assist-migration.tar.gz -C ~/urban-assist-migration` first. The script then re-extracts cleanly.

The script:
- puts every env file and `.mcp.json` back at their repo paths, plus untracked docs such as `docs/reverse-engineering/`, which `CLAUDE.md` references;
- fetches the laptop's local branches as `laptop/<name>` remote refs;
- leaves `uncommitted.patch` and `stash-*.patch` in `~/urban-assist-migration/git/` **without applying them**;
- copies the Claude project memory into `~/.claude/projects/<this-path-key>/memory/`, and adds skills, agents, commands, hooks and the global `CLAUDE.md` where missing;
- saves the Windows `settings.json` as `~/.claude/settings.windows.json` **for review only**.

## 5. Claude Code config review

- Open `~/.claude/settings.windows.json`. It has Windows paths (`C:\...`, `.exe`, PowerShell hooks) and may hold API keys.
  - Merge into `~/.claude/settings.json` only what makes sense on macOS: permissions, env vars and plugin list. Rewrite paths as needed.
  - Don't carry over Windows-only hooks.
  - Show the user a summary of what you merged.
- Plugins and MCP servers must be reinstalled or reauthenticated on this machine. List the `enabledPlugins` from the Windows settings and **ASK** which ones the user wants back.
- Check that the restored memory loads: run `ls ~/.claude/projects/*/memory | head`. The key for `~/workspace/urban-assist` should be `-Users-<user>-workspace-urban-assist`.
- **Paths inside memory files are Windows paths** (`C:\workspace\urban-assist\...`). Read them as `~/workspace/urban-assist/...`. Don't mass-rewrite the memory files.
- Memory mentions `supabase start`, Docker CI recipes, APK and keystore work. Those belong to CI or the laptop, so don't attempt them on this Mac.

## 6. Install + verify the project

```bash
cd ~/workspace/urban-assist
pnpm install --frozen-lockfile
pnpm -r typecheck
pnpm test                      # vitest; *.db.test.ts suites need a local Supabase and are CI's job — report them separately, don't try to fix them here
pnpm security:lint
graphify update .              # rebuilds graphify-out/ (not transferred; ~950 MB)
```

Smoke test: `pnpm dev`, then open http://localhost:3000. The customer app uses the hosted Supabase project from `apps/customer/.env`. Log in with test number `7700900003` and OTP `123456`. If it starts, stop the dev server.

**Gotchas recorded in memory:**
- Never run `pnpm dev | grep -m1`; it wedges the stdout pipe. Redirect to a file and poll it instead.
- A cold `next build` needs `NODE_OPTIONS=--max-old-space-size=6144`.
- The hosted Supabase project is shared with production, so migrations applied from here hit prod immediately.

## 7. Vercel links (optional)

The `.vercel/` folders were not transferred. If the user deploys from this Mac:

```bash
npm i -g vercel && vercel login    # ASK: browser login
cd apps/customer && vercel link    # project: urban-assist
cd ../provider  && vercel link     # project: urban-assist-pro
cd ../admin     && vercel link     # project: urban-assist-admin
```

## 8. Laptop leftovers: decide with the user (ASK)

- **Local-only branches** are now `laptop/<name>`; see `~/urban-assist-migration/git/branches.txt`. For each one the user wants to keep: `git switch -c <name> laptop/<name> && git push -u origin <name>`.
- **`uncommitted.patch`** holds the laptop's uncommitted edits (`.gitignore`, `AGENTS.md`, `CLAUDE.md`, a plan doc and tool-generated files). To apply it: `git switch -c laptop-wip $(cat ~/urban-assist-migration/git/uncommitted.base) && git apply --3way ~/urban-assist-migration/git/uncommitted.patch`.
- **`stash-N.patch`**: list them with `cat ~/urban-assist-migration/git/stash-list.txt`. Each patch applies to the commit in `stash-N.base`, so apply it on a branch from that base: `git switch -c stash-N $(cat ~/urban-assist-migration/git/stash-N.base) && git apply --3way ~/urban-assist-migration/git/stash-N.patch`. If `git apply --stat` on a patch prints a single line or errors, it came from an export made before #233 (a bug wrote the patch with no newlines), so re-export the stashes from the laptop.
- **Large dirs** (scratch/, APK dump, my-project/) were included only if the export ran with `-IncludeLarge`.

## 9. Finish

Give the user one table: each step, pass or fail, and what still needs them. Then remind them:
1. Delete `~/Downloads/urban-assist-migration.tar.gz` and `~/urban-assist-migration/` after verifying, because they contain secrets. Delete the laptop copy too.
2. Keep the Windows laptop. It is the APK build machine and holds the only Play release keystore, which should also be backed up somewhere outside the laptop.
3. Push branches from whichever machine did the work, and pull before switching machines, so the Mac and the laptop stay in sync through GitHub.
4. Repo rules carry over from `CLAUDE.md` and memory. In particular: `git commit --only <paths>`, and no session links in commits or PRs.
