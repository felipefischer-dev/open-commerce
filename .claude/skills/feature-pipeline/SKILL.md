---
name: feature-pipeline
description: "End-to-end delivery of a Open Commerce feature or fix: Claude plans, Grok writes the code, Claude reviews the real diff, opens the PRs, posts an approval verdict and — only when approved — merges the PRs into main in stack order. Use when the user asks to build/deliver a feature 'do começo ao fim', 'até o merge', 'planeja, manda pro Grok, revisa e mergeia', or invokes /feature-pipeline."
---

# Feature pipeline — plan → Grok → review → approve → merge

The user invoking this flow **is** the authorization to commit, push, open PRs and
merge them once the review approves. That overrides the "wait for the user" rules in
`pull-request` and `grok-delegation` **for this run only**. If the user says "não
mergeia" (or similar), stop after phase 5 and report.

```
1 PLAN → 2 GROK IMPLEMENTS → 3 REVIEW + FIX ROUNDS → 4 COMMIT + PR
       → 5 APPROVAL VERDICT → 6 MERGE IN STACK ORDER → 7 REPORT
```

Every phase has a stop condition. When one triggers, stop, tell the user what blocked
and what you need, and do not continue to the next phase.

## 1. Plan (Claude)

- Start from an up-to-date `main`: `git fetch && git switch main && git pull --ff-only`.
  If the worktree has uncommitted changes you did not make, stop and ask.
- Follow `grok-delegation` phases 0–2: read the code, decide the contracts yourself,
  split into waves, write the briefs in `tasks/grok-briefs/`.
- **Decide the PR shape now.** One PR per independently reviewable increment. If an
  increment depends on another, stack it: `feat/a` → `main`, `feat/b` → `feat/a`.
  Write the planned stack (branch, base, title) in the master plan.
- Capture the **before** screenshots now, on `main` (see `pull-request`).
- Product ambiguity that changes the work → `AskUserQuestion` before dispatching.

## 2. Grok implements

- Dispatch exactly as in `grok-delegation` phase 3: the CLI directly, in the
  background, with the full `--deny` git/gh set, so Grok never commits, pushes or merges.
  Each wave runs on its own branch, created by you first: `git switch -c <branch> <base>`.
- Do not use the `/grok:implement` plugin path for this flow: on this machine its Node
  check fails on the `C:\Program Files` path.

## 3. Review and fix rounds (Claude)

Follow `grok-delegation` phases 4–5 with no shortcuts: the report is a claim and the diff
is the truth. On top of that, check each wave against:

- the `api-*`, `web-data-layer` and `shared-enums` skills;
- authorization: who may call it, what the customer sees, and data from deleted accounts;
- error paths and atomicity (half-saved writes, duplicates);
- the changelog entry when the user can notice the change.

Re-run verification yourself, never trusting Grok's pasted output:

```bash
corepack pnpm lint        # 0 errors, 0 warnings
corepack pnpm typecheck   # all packages
```

Classify findings 🔴 must-fix / ⚠️ minor / 🟢 optional. Every 🔴 and ⚠️ goes back to
Grok through a fix round that resumes the same session.

**Stop condition:** a finding that survives 2 fix rounds → stop, then either re-plan
that piece or ask the user whether you should implement it yourself.

## 4. Commit and open the PRs

- Commit each wave on its branch: a conventional commit in pt-BR, following
  `pull-request`, with the attribution trailer. Never `--no-verify`. If the husky hook
  fails, fix it, or send it back to Grok, and commit again.
- Capture the **after** screenshots, publish them to the `screenshots` branch, and open
  each PR with the `pull-request` body: Contexto, Mudanças, Verificação (the real
  command output), Antes/Depois, Riscos.
- Stacked PRs: create them base-first, each with `--base <parent branch>`.

**Stop condition:** a behavior PR without before/after screenshots (desktop + mobile)
→ no approval. Capture them, or ask the user whether to merge without them.

## 5. Approval verdict

GitHub refuses an approval from the account that opened the PR (`Can not approve your
own pull request`), so do not run `gh pr review --approve`. The verdict is a review
comment:

```bash
gh pr review <n> --comment --body-file <verdict.md>
```

The verdict starts with exactly one of:

- `## ✅ Aprovado` — zero 🔴/⚠️ open, lint and typecheck green **re-run by you on the PR
  head**, screenshots and changelog present. List what you checked and any 🟢 left.
- `## ❌ Mudanças necessárias` — list each finding with file:line, the failure
  scenario and the fix. Go back to phase 3. Do not merge.

End every verdict with `_Revisão feita com Claude Code._`.

Verify the PR head in a clean worktree. On Windows, use LF and a short path so lint
does not flag CRLF and the cleanup does not fail on long paths:

```bash
git -c core.autocrlf=false worktree add --detach <short-path> origin/<branch>
# corepack pnpm install --frozen-lockfile --prefer-offline, then lint + typecheck there
# cleanup: cmd /c "rd /s /q \\?\<abs-path>"  then  git worktree prune
```

For a stack, also verify the **top** branch: it contains every PR below it.

## 6. Merge in stack order

Only when **every** PR in the stack has `✅ Aprovado` on its current head SHA. If
anything was pushed after the verdict, review again first.

1. `git fetch`. Confirm each PR is `MERGEABLE`:
   `gh pr list --json number,headRefName,baseRefName,mergeable,mergeStateStatus`.
2. Order: the PR whose base is `main` first, then each PR whose base is the branch just
   merged, until the top of the stack. Independent PRs targeting `main` (docs, chore)
   go last, unless the stack depends on them.
3. For each PR, in order:
   ```bash
   gh pr edit <n> --base main      # skip for the first one, already on main
   gh pr merge <n> --merge         # merge commit: keeps the stack history intact
   ```
   Never squash or rebase a stack: the child branches would conflict with the
   rewritten history. `mergeable: UNKNOWN` right after a merge is normal — retry after a
   few seconds.
4. Conflict or a failing merge: stop at that PR. The ones already merged stay merged.
   Report exactly where the stack stopped and why. Never force-push and never resolve
   a conflict outside the reviewed diff without the user.
5. Confirm at the end: `gh pr list --state open` contains none of the stack, and
   `git merge-base --is-ancestor origin/<top branch> origin/main` succeeds.
6. Do not delete the branches unless the user asks.

## 7. Report to the user (pt-BR)

- What shipped, in product terms, with the PR numbers and links.
- Decisions: yours, and the "your call" decisions Grok surfaced.
- What the review caught and how many fix rounds it took.
- Evidence: the real lint and typecheck results, and the merge order you executed.
- What is still open: 🟢 items not done, product questions.
