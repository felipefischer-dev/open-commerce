# Grok CLI reference for the delegation workflow

Verified live on this machine: **grok 0.2.101**, 2026-07-14 (headless JSON run,
YOLO file-write with deny rules, session resume by ID — including across cwds,
`--max-turns` truncation behavior, `export`/`sessions` subcommands). The installed CLI's `--help` and `~/.grok/docs/user-guide/` (notably
`14-headless-mode.md`) are the authoritative source if flags ever drift.

## Dispatch anatomy

```bash
grok --prompt-file <abs path to brief>   # the brief IS the prompt (also: -p "...")
  --cwd <abs repo root>                  # grok's working dir + project-rules scope
  -m grok-4.5 --effort high              # the implementer config ("Grok 4.5 high")
  --yolo                                 # auto-approve all tools (unattended runs)
  --deny "Bash(git commit*)" ...         # hard guardrails, enforced even under YOLO
  --output-format json                   # machine-readable result on stdout
  --max-turns 500                        # runaway ceiling; resume if hit
  > <log>.json 2> <log>.stderr.log       # stdout = clean JSON; noise goes to stderr
```

## Flags that matter here

| Flag                                                                  | Notes                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-p, --single <PROMPT>`                                               | Headless single prompt. For resume nudges, keep the FULL dispatch flag set and only swap the prompt source.                                                                                                                                                                                                       |
| `--prompt-file <PATH>`                                                | Headless prompt from file — the canonical way to send a brief.                                                                                                                                                                                                                                                    |
| `--cwd <PATH>`                                                        | Working directory. Project root discovery walks up from here to the nearest `.git`; in a huge monorepo, pointing at a subproject shrinks startup scanning.                                                                                                                                                        |
| `-m grok-4.5`                                                         | 500k context window. Also available: `grok-composer-2.5-fast` (200k). `grok models` lists current ones.                                                                                                                                                                                                           |
| `--reasoning-effort high` (alias `--effort`)                          | grok-4.5 menu: `high` (default, "highest implementation quality") / `medium` / `low`. Use `high` for waves and fix rounds; `low` only for throwaway pings.                                                                                                                                                        |
| `--yolo` = `--always-approve` = `--permission-mode bypassPermissions` | Auto-approve tool executions. Required for unattended runs. Deny rules and hooks still apply.                                                                                                                                                                                                                     |
| `--allow` / `--deny "ToolPrefix(glob)"`                               | Repeatable; **deny beats allow**; enforced even under YOLO. `Bash(x*)`: `*` matches anything incl. spaces. Prefixes: `Bash`, `Edit`, `Write`, `Read`, `Grep`, `WebFetch`, `MCPTool`.                                                                                                                              |
| `--output-format json`                                                | One JSON object on stdout at the end (fields below). `streaming-json` = NDJSON events (`text`/`thought`/`end`/`error`, plus others such as `max_turns_reached`, `auto_compact_*` — non-exhaustive, switch on `type`) for live monitoring. `plain` = default human text.                                           |
| `--max-turns <N>`                                                     | Headless-only ceiling on main-agent model rounds. Hitting it stops with `stopReason:"Cancelled"` + exit code 1 (verified live) — resume, don't restart.                                                                                                                                                           |
| `--check`                                                             | Headless-only: appends a self-verification loop to the prompt. Recommended for big waves.                                                                                                                                                                                                                         |
| `--best-of-n <N>`                                                     | Headless-only: run the task N ways in parallel, keep the best. For small, hard, isolated problems.                                                                                                                                                                                                                |
| `-r, --resume <SESSION_ID>`                                           | Resume an existing session (fix rounds), keeping the FULL dispatch flag set. Cross-cwd resume worked in live testing, but always re-pass the original `--cwd` — the run must execute in the repo anyway. `-c/--continue` = most recent session for the cwd.                                                       |
| `-s, --session-id <UUID>`                                             | Pre-pick the UUID of a NEW session (must not exist). With `-r`/`-c` only valid alongside `--fork-session`.                                                                                                                                                                                                        |
| `--fork-session`                                                      | Resume into a fresh session ID, leaving the original intact (A/B a risky fix round).                                                                                                                                                                                                                              |
| `--rules <TEXT>`                                                      | Extra rules appended to the system prompt (`<human_rules>` block) — a belt-and-braces place for "never commit".                                                                                                                                                                                                   |
| `--worktree [NAME]`, `--worktree-ref <REF>`                           | Run the session in a fresh git worktree. Escape hatch when parallel waves cannot be given disjoint fences; you merge the result yourself. Bases on the current committed HEAD by default — uncommitted prior-wave work is NOT visible inside.                                                                     |
| `--no-subagents` / `--no-plan` / `--disable-web-search`               | Trim grok's own machinery when a run must be maximally focused/deterministic. Defaults are fine for normal waves.                                                                                                                                                                                                 |
| `--tools` / `--disallowed-tools`                                      | Headless-only allow/deny of built-in tools by internal ID (`run_terminal_cmd`, `read_file`, `grep`, `list_dir`, `search_replace`, `web_search`, `web_fetch`). `Agent` / `Agent(type)` entries (**`--disallowed-tools` only**) block subagent spawning. Read-only review run: `--tools "read_file,grep,list_dir"`. |

### Recommended deny set (dispatch default)

```
--deny "Bash(git commit*)" --deny "Bash(git push*)"  --deny "Bash(git reset*)"
--deny "Bash(git checkout*)" --deny "Bash(git restore*)" --deny "Bash(git stash*)"
--deny "Bash(git clean*)"  --deny "Bash(git rebase*)" --deny "Bash(git switch*)"
--deny "Bash(git merge*)" --deny "Bash(git cherry-pick*)" --deny "Bash(git revert*)"
--deny "Bash(gh *)"
```

Why: commits/authorship belong to the user (`commit`/`merge`/`cherry-pick`/`revert`
all create commits); the rest protect uncommitted DONE work from prior waves
(`checkout`/`switch`/`restore`/`stash`/`clean`/`reset` can all destroy it); `gh *`
blocks accidental PR/issue side effects. Prefix match only — residual holes like
`git -C <path> commit` and `git am` slip through, which is why the brief states the
rule too and the review checks `git log`/`git status` anyway.

## JSON result fields (`--output-format json`)

```json
{
  "text": "…final message (the brief demands a 3-line summary here)…",
  "stopReason": "EndTurn",            // watch for "max_turns_reached"
  "sessionId": "…",                   // SAVE — fix rounds resume this
  "num_turns": 42,
  "usage": { "input_tokens": 0, "cache_read_input_tokens": 0,
             "output_tokens": 0, "reasoning_tokens": 0, "total_tokens": 0 },
  "modelUsage": { "grok-4.5": { "modelCalls": 0, "costUSD": 0.0 } },
  "total_cost_usd": 0.0               // cost floats (this AND costUSD) may ALL be
}                                     // absent (OAuth / cost_is_partial) — absence ≠ free
```

Read it with: `jq '{stopReason, sessionId, num_turns, usage, modelUsage}' <log>.json`
Token counts are present unless `usage_is_incomplete` is set (or the prompt never
reached the model). Only `stopReason:"EndTurn"` is a normal finish — a `--max-turns`
truncation surfaces as `"Cancelled"` with exit code 1 (verified live). On failure
stdout carries `{"type":"error","message":…}` and the exit code is non-zero.

## Exit codes & interruption

| Code      | Meaning                                                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 0         | Completed normally                                                                                                                  |
| 1         | Auth/network/runtime error — also how a `--max-turns` truncation exits (`stopReason:"Cancelled"`)                                   |
| 130 / 143 | SIGINT / SIGTERM — session state saved to the last completed tool call; **file changes are NOT rolled back**; resume with `-r <id>` |

## Sessions, forensics, audit

- `grok sessions list` / `grok sessions search <kw>` — find past runs.
- `grok export <sessionId> [out.md]` — full transcript as Markdown. Forensics only
  (when the diff makes no sense); the normal interface stays brief + report + diff.
- Session transcripts live in `~/.grok/sessions/` (SQLite).

## Project rules Grok loads automatically

From repo root down to `--cwd` (deeper wins): `AGENTS.md`, `Agents.md`, `AGENT.md`,
`CLAUDE.md`, `Claude.md`, `CLAUDE.local.md`, plus `*.md` under `.grok/rules/`, `.claude/rules/`,
`.cursor/rules/`. Gitignored files are skipped. `grok inspect` (run in the repo)
shows exactly what it picked up, with token counts. Consequence: repo conventions in
CLAUDE.md bind Grok too — briefs restate only the critical ones.

## Auth & environment

- Interactive: `grok login` (OAuth; cached in `~/.grok/auth.json`, auto-refreshes).
  Headless boxes: `grok login --device-auth`. CI: `export XAI_API_KEY=…`.
- `GROK_HOME` relocates `~/.grok`; `RUST_LOG=debug` + `2> debug.log` for debugging.
- `~/.grok/config.toml` `[ui] permission_mode` affects the TUI only in practice —
  never rely on it for headless; pass `--yolo` explicitly per dispatch.

## Known gotchas (verified/observed)

- stderr is where update notices and logs go — always split it from the JSON stdout.
- Headless does NOT read piped stdin; use `--prompt-file` or `-p`.
- `-s` never resumes (errors if the UUID exists); resume is `-r`/`-c` only.
- Concurrent grok processes are safe (verified: two parallel headless runs).
- Update suppression for clean automation: `GROK_DISABLE_AUTOUPDATER=1` or
  `--no-auto-update`.
