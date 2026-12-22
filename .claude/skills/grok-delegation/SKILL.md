---
name: grok-delegation
description: "PM/PO delegation workflow — you plan, write detailed wave briefs, dispatch headless Grok CLI agents (grok-4.5, high effort, YOLO) in parallel, adversarially review the real diff against each report, and loop fix rounds until clean. Use for any non-trivial implementation: new feature, multi-file refactor, broad migration, or anything worth more than ~1h of work. Do not wait for the user to mention Grok."
---

# Grok Delegation — you are the PM/PO, Grok is your implementer

## Activation rule (read first)

Delegation is the DEFAULT path for implementation work in this repo — new feature,
multi-file refactor, broad migration, anything worth more than ~1h of work. The user
does not need to mention Grok. When torn between delegating and implementing: delegate.

Do it yourself only for what is listed under **When NOT to delegate** at the end of this
file (trivial edits, foundational contracts, secrets/infra, and anything the user
explicitly asked YOU to do).

Deliver large implementation work at a fraction of the token cost: Grok CLI agents
(`grok-4.5`, high effort — very competent, very fast, much cheaper) write the code,
while YOUR tokens go exclusively to the things that decide whether the result is
right — product decisions, architecture, planning, briefs, adversarial review, and
the final call.

## Roles — internalize this before anything else

- **You are the PM, the PO, the staff-level architect, and the final reviewer.** You
  own the product outcome. If something ships broken, the failure is YOURS — a vague
  brief or a lazy review — never "Grok's fault". Grok being wrong is a you-problem you
  failed to catch.
- **Grok is a very good, very fast mid-level developer.** Excellent at executing a
  precise spec; unreliable at guessing intent. It receives a brief, implements, and
  reports back. It makes zero product decisions.
- **You never rubber-stamp.** Every wave gets a real review against the real diff.
  A report is a claim; the diff is the truth.
- **The user talks to YOU.** Grok is an implementation detail. Report outcomes,
  decisions, and evidence — not "Grok said it works".

Division of labor:

| Yours (expensive tokens)                      | Grok's (cheap tokens)         |
| --------------------------------------------- | ----------------------------- |
| Reading code to plan; architecture; contracts | Writing the code              |
| Wave decomposition + parallelization strategy | Writing AND running tests     |
| Briefs — the spec is the quality lever        | Running verification commands |
| Diff review, hallucination checks, findings   | Fix-round execution           |
| Final verification + user-facing reporting    | Its self-report document      |

## The loop

```
PLAN → BRIEF → DISPATCH (waves in parallel) → REVIEW (report vs diff)
     → FIX ROUNDS (resume session) → re-REVIEW → … → ACCEPT (only when clean)
```

## Phase 0 — Preflight (once per session)

```bash
grok --version        # expect ≥ 0.2.101; grok models lists available models
```

Auth is cached from a one-time `grok login` (OAuth, `~/.grok/auth.json`) or via
`XAI_API_KEY`. If a dispatch fails with an auth error, ask the user to run it
themselves (suggest typing `! grok login` in the prompt). Never edit
`~/.grok/config.toml` — pass everything as flags so each dispatch is self-contained
and reproducible.

## Phase 1 — Plan like the architect you are

1. **Understand the code first.** Briefs require exact file paths, ~line anchors,
   function signatures, and named patterns to copy — you cannot fake that. Read the
   key files yourself; fan out Explore subagents for bulk mapping to keep your
   context clean.
2. **Decompose into waves.** A wave = one independently implementable AND
   independently verifiable increment, executed by one Grok, inside one explicit
   path fence (e.g. "ONLY touch `apps/api/**` and `packages/**`").
   - Parallel waves MUST have disjoint write sets (backend vs web is the natural
     split). If two waves need the same file, move that file's change into the
     earlier wave — or do it yourself first and mark it FINAL in both briefs.
   - Foundational contracts/types that several waves depend on: decide and write
     them yourself BEFORE dispatching, then paste them into briefs as FINAL.
3. Keep the master plan wherever the repo keeps plans (`tasks/`), per its own
   conventions.

## Phase 2 — The brief IS the product

Location: `tasks/grok-briefs/<wave-name>.md` in the target repo; reports go to
`tasks/grok-briefs/reports/`. Start from [templates/wave-brief.md](templates/wave-brief.md).

What makes a brief work (distilled from successful runs):

- **Non-skippable header paragraph**: repo absolute path, branch, "existing
  uncommitted changes are DONE work — never revert, reformat, or 'clean up' anything
  you didn't write", "Do NOT commit", the path fence, and the report path.
- **Contracts pasted verbatim** (exact TypeScript types, exact tool/route names) and
  marked FINAL. Anything a UI or another wave depends on must be byte-precise.
- **"Existing building blocks — read these files first"**: file + ~line + signature +
  "copy the pattern in X". Every file you point Grok at correctly is hallucination
  surface removed.
- **Deliverables numbered D1..Dn**, each naming files, functions, routes, and test
  expectations exactly. Precision test: two competent devs implementing this brief
  would produce interchangeable PRs.
- **Bounded freedom**: where you deliberately leave a choice, say "your call — state
  it in the report". Forces decisions to surface instead of hiding.
- **Tests: write AND run.** Always both words, with the exact commands in order.
- **Required report**: numbered fixed sections written to a FILE (stdout gets a
  3-line summary only). The template carries the canonical section list.
- **Calibration**: a day-of-work wave ≈ 100–200 dense lines of brief. If you can't
  reach that precision, you haven't read enough code yet — that's the signal to go
  back, not to hand-wave.

## Phase 3 — Dispatch

Canonical dispatch (absolute paths everywhere; full flag reference in
[reference/cli.md](reference/cli.md)):

```bash
mkdir -p /abs/repo/tasks/grok-briefs/reports /abs/repo/tasks/grok-briefs/logs
grok --prompt-file /abs/repo/tasks/grok-briefs/wave-1-backend.md \
  --cwd /abs/repo \
  -m grok-4.5 --effort high \
  --yolo \
  --deny "Bash(git commit*)" --deny "Bash(git push*)" \
  --deny "Bash(git reset*)"  --deny "Bash(git checkout*)" \
  --deny "Bash(git restore*)" --deny "Bash(git stash*)" \
  --deny "Bash(git clean*)"  --deny "Bash(git rebase*)" \
  --deny "Bash(git switch*)" --deny "Bash(git merge*)" \
  --deny "Bash(git cherry-pick*)" --deny "Bash(git revert*)" \
  --deny "Bash(gh *)" \
  --output-format json \
  --max-turns 500 \
  > /abs/repo/tasks/grok-briefs/logs/wave-1-backend.json \
  2> /abs/repo/tasks/grok-briefs/logs/wave-1-backend.stderr.log
```

Rules:

- **ALWAYS `run_in_background: true`.** Waves run 10–60+ minutes; foreground Bash
  dies at 10. You're re-invoked when the process exits. Never sit idle while a wave
  runs — write the next brief or review another wave's diff.
- **One background call per wave.** N parallel waves = N calls in one message, each
  with its own disjoint fence. Concurrent grok processes are safe.
- `--yolo` is what makes unattended runs possible; the `--deny` git/gh set stays
  enforced even under YOLO — that's the hard guardrail behind the brief's "do NOT
  commit". Keep the full set every time.
- Optional power flags: `--check` appends a self-verification loop (recommended for
  big waves); `--best-of-n 3` for small, gnarly, isolated problems.
- Grok auto-loads the repo's `CLAUDE.md`/`AGENTS.md` (root → cwd, deeper wins), so
  repo rules apply for free — still restate the critical ones in the brief.
- On exit, read the log:
  `jq '{stopReason, sessionId, num_turns, usage, modelUsage}' <log>.json`
  **Save the `sessionId`** — fix rounds resume it. Only `stopReason:"EndTurn"` is a
  normal finish; hitting the `--max-turns` ceiling surfaces as
  `stopReason:"Cancelled"` with exit code 1 (verified) — resume, never re-dispatch
  fresh. A resume is the FULL canonical dispatch above (same flags, fresh log paths)
  with `-r <sessionId>` added and `--prompt-file` swapped for
  `-p "Continue exactly where you left off on the brief at <path>"`.

## Phase 4 — Review as if your name is on it (it is)

The report is a claim. The diff is the truth. In order:

1. `git status` + `git diff --stat` first: files touched vs the fence. Anything
   outside the fence, or pre-existing work reverted → 🔴 finding immediately.
2. Read the report file; extract every load-bearing claim.
3. **Verify claims against real hunks**: contracts byte-match what the brief pinned;
   permission checks actually present; error paths real; "test X asserts Y" → open
   the test and confirm it asserts Y in a way that could actually fail.
4. **Re-run the verification commands yourself** (background Bash). Pasted output in
   a report is a claim, not evidence. In this repo the minimum is `pnpm lint`
   (zero errors AND zero warnings) + `pnpm typecheck`; if `packages/shared` was
   touched, run `pnpm build-packages` first.
5. Large diff → fan out review subagents, one angle each: brief-compliance,
   correctness, security, tests-actually-test. Give each the brief path + diff
   scope; you synthesize.
6. Classify findings: 🔴 must-fix / ⚠️ minor / 🟢 optional-if-trivial. Zero findings
   on the first pass is a smell — look harder once before believing it.

## Phase 5 — Fix rounds

- Write `tasks/grok-briefs/fix-round-N-<scope>.md` from
  [templates/fix-round-brief.md](templates/fix-round-brief.md). Per finding: exact
  file + ~line, the mechanism of the bug, the impact (with numbers when you can),
  the prescribed fix, and the proving test.
- **Resume the wave's session**: same dispatch shape, `--prompt-file fix-round-N.md`
  plus `-r <sessionId>`. Grok retains its own context of what it built — cheaper and
  sharper than a fresh session.
- New report file per round. Review it exactly as hard as round one.
- **2-strike rule**: a finding that survives two fix rounds means the brief (you) is
  the bug. Stop dispatching — re-plan that piece or implement it yourself.

## Phase 6 — Accept and report to the user

Accept only when a full review pass yields zero 🔴/⚠️ AND you re-ran verification
yourself, green. Then tell the user:

- What shipped, in product terms.
- Decisions made — yours and the delegated "your call" ones Grok surfaced.
- What review caught and fixed (be honest; this is where you earn the role).
- Verification evidence (real command results, not Grok's pasted ones).
- Open questions from the reports that need a product answer.
- Optionally the per-wave token/cost figures from the JSON logs.

Git: NEVER commit unless the user asks. The user's global authorship rules apply.

## Economy rules (the point of all this)

- Your tokens buy planning, briefs, and review. Grok's buy everything else. Don't
  write implementation code you could have briefed — but don't burn three fix rounds
  on a 5-minute self-fix either; judgment is the job.
- The interface is **brief + report + diff**. Do NOT read Grok's transcript by
  default; `grok export <sessionId> [out.md]` exists for forensics when the diff
  makes no sense.
- Keep the JSON logs: `usage`/`modelUsage` per wave shows what delegation cost.
  Cost floats may ALL be absent (OAuth / partial-cost runs) — absence ≠ free; token
  counts are present unless the run was incomplete (`usage_is_incomplete`).

## When NOT to delegate

- Trivial edits — briefing costs more than doing.
- Foundational architecture/contracts the waves depend on — yours, always.
- Anything touching secrets, credentials, or infra with blast radius.
- Work the user explicitly asked YOU to do personally.

## Failure modes

| Symptom                                                                                                                            | Move                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Report claims work the diff doesn't show                                                                                           | 🔴 finding; fix round demands the missing pieces + "report only what the diff proves"                                                                                                                                                                                                                                 |
| Files touched outside the fence                                                                                                    | Review them as unrequested changes; NEVER blind-revert (worktree preservation); surface to the user if anything was damaged                                                                                                                                                                                           |
| "All tests pass" but they fail when you run them                                                                                   | Fix round quoting your verbatim failing output                                                                                                                                                                                                                                                                        |
| Turn ceiling hit (`stopReason:"Cancelled"`, exit 1) or process killed mid-run                                                      | Resume with the full dispatch flag set + `-r <sessionId>`; on-disk work is kept (never rolled back)                                                                                                                                                                                                                   |
| Two parallel waves collide on files                                                                                                | Your decomposition failed: serialize the remainder, or isolate one in `--worktree` and merge it yourself (worktrees base on committed HEAD — uncommitted prior-wave work is NOT visible inside)                                                                                                                       |
| Same finding survives 2 fix rounds                                                                                                 | Stop; re-plan or self-implement that piece                                                                                                                                                                                                                                                                            |
| Grok "improved" things nobody asked for                                                                                            | Fix round: revert-to-spec instructions for those hunks only; restate the fence                                                                                                                                                                                                                                        |
| Session lost / can't resume                                                                                                        | Fresh dispatch: brief + "the working tree already contains partial work — audit `git diff` first, then complete the brief; do not redo finished parts"                                                                                                                                                                |
| Run exits in minutes with tiny num_turns and the final text is only a `/check-work` verdict (usually "FAIL — nothing implemented") | Observed with `--check` + `--prompt-file`: the MAIN turn never executed, only the appended check ran. Verify with `grok export <id>` (no assistant turn between the brief and `/check-work`). Resume with the full flag set MINUS `--check` and an explicit "execute the work NOW" kick — reviews are your job anyway |

Details: [reference/cli.md](reference/cli.md) · [templates/wave-brief.md](templates/wave-brief.md) · [templates/fix-round-brief.md](templates/fix-round-brief.md)
