<!--
WAVE BRIEF TEMPLATE — copy to <repo>/tasks/grok-briefs/<wave-name>.md and fill in.
Delete every comment like this one before dispatching. Replace {{PLACEHOLDERS}}.
Calibration: a day-of-work wave ≈ 100–200 dense lines. Every section below earned
its place in real runs — do not drop sections, mark them "None" when empty.
-->

# Grok Brief — {{Wave N: short name}}

You are implementing one wave of a larger feature in {{repo description}}
(`{{/abs/path/to/repo}}`, branch `{{branch}}`). The working tree may contain
uncommitted files from prior waves — they are DONE work; never revert, reformat, or
"clean up" anything you didn't write. Do NOT commit, push, or run any git command
that rewrites state. ONLY touch {{path fence, e.g. `apps/api/**` and `packages/**`}}.
When done, produce the report described at the bottom.

## Goal

<!-- 3–6 lines. What works end-to-end when this wave is done, in product terms. -->
{{goal}}

## Non-negotiable repo conventions

<!-- Pull the enforceable ones from the repo's CLAUDE.md/AGENTS.md. Grok auto-loads
those files, but restating the critical rules here makes them non-skippable.
Examples that proved necessary: type-safety bans (`any`/`as any`), lint must be
zero-error/zero-new-warning, no lint-suppression comments, test file suffix rules,
build order (e.g. build packages before type-checking apps), layering rules, and a
dependency policy (e.g. "do NOT add any new dependency without PM approval"). -->
- {{convention 1}}
- {{convention 2}}

## Existing building blocks (read these files BEFORE writing code)

<!-- The highest-leverage section. One numbered entry per building block:
exact path — exact function/symbol (~line) — its signature/behavior — and, where
possible, "copy the pattern in <file>". Include known landmines ("X is broken in
this environment — do Y instead"). -->
1. `{{path}}` — `{{symbol}}` (~line {{n}}): {{what it does / what to reuse}}.
2. `{{path}}` — {{pattern to copy}}.

## Contracts (FINAL — must match exactly)

<!-- Paste exact types/schemas/shapes other code depends on. Mark FINAL. If a UI or
another wave consumes the output, byte-precision here is what prevents integration
bugs. Name the exact identifiers (tool names, routes, event names) consumers use. -->
```ts
{{exact contract}}
```

## Deliverables

<!-- D1..Dn. Each: exact files, exact names, exact behavior, edge cases, and what
NOT to do. Where you deliberately leave a choice: "your call — state it in the
report." -->
### D1 — {{name}}

- {{spec}}

### D2 — {{name}}

- {{spec}}

### D{{n}} — Tests (write AND run)

- Unit: {{list per-module expectations}}
- Integration: {{list end-to-end expectations; state whether Docker/services are
  available and that suites must actually RUN}}
- Re-run the existing {{related suites}} to prove no regression.

## Verification (run ALL, in this order, before writing your report)

```bash
{{exact commands, in order, e.g.:
pnpm build-packages
pnpm type-check:api
cd apps/api && npx vitest run --project unit
pnpm lint}}
```

## Required report — WRITE IT TO A FILE

Write your report to `{{/abs/path/to/repo}}/tasks/grok-briefs/reports/{{wave-name}}-report.md`
(create directories if needed). Also print a 3-line summary to stdout. The report
file must contain exactly these sections:

1. **Summary** — what now works end-to-end, 5 lines max.
2. **Audit notes** — anything you found mid-implementation that contradicted this
   brief, and what you did about it.
3. **Files changed** — full list, one line each: path — what changed and why.
4. **Design decisions** — every place the brief left you a choice, with your choice
   and rationale.
5. **Contract confirmations** — paste the exact final type/shape of each contract
   above and confirm the match.
6. **Verification output** — verbatim pass/fail lines for every command above,
   including test counts.
7. **Deviations & gaps** — anything not done, partially done, or done differently.
   Empty section = explicit "None".
8. **Open questions** — decisions you want the PM to confirm.
