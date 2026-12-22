<!--
FIX-ROUND BRIEF TEMPLATE — copy to <repo>/tasks/grok-briefs/fix-round-N-<scope>.md.
Dispatch it by RESUMING the wave's session (`-r <sessionId>`), so Grok keeps its own
context of what it built. Delete comments, replace {{PLACEHOLDERS}}.
Rank findings honestly: 🔴 must-fix → ⚠️ minor → optional-only-if-trivial. Every
finding carries: exact location, mechanism, impact, prescribed fix, proving test.
-->

# Grok Fix Brief — Round {{N}} ({{scope}}): {{one-line summary}}

Review of your {{wave name}} work found {{X}} must-fix issue(s) plus {{Y}} minors.
Repo: `{{/abs/path/to/repo}}`, branch `{{branch}}`. Do NOT commit. ONLY touch
{{path fence}}. Report to
`tasks/grok-briefs/reports/fix-round-{{N}}-{{scope}}-report.md`.

## Conventions

{{one-line restatement of the enforceable rules: no `any`/`as any`; no lint
suppressions; lint zero errors; build order; tests must RUN}}. Every fix needs a
test that would have caught it.

## 🔴 MAJOR (must-fix) — {{finding title}}

`{{file}}` (~{{lines}}): {{mechanism — walk the exact code path that goes wrong}}.
{{Impact — why it matters, with numbers where possible (data loss odds, scale at
which it breaks, which flagship flow dies)}}.

**Fix:** {{prescriptive — name the field/function/approach; state what to keep
unchanged; state what to remove entirely}}.
**Tests:** (a) {{test that reproduces the bug and proves the fix}}; (b) {{regression
/ idempotency case}}; (c) {{prove the untouched path is unaffected}}.

## ⚠️ Minor (fix these too — all cheap)

1. **{{title}}** (`{{file}}` ~{{line}}): {{mechanism + fix + test}}.
2. **{{title}}** (`{{file}}` ~{{line}}): {{mechanism + fix + test}}.

## Optional (only if trivial)

- {{edge case}} (`{{file}}` ~{{line}}): {{one-line fix idea}}. If a clean one-liner
  - test, do it; otherwise skip and note it in the report.

## Verification (run ALL before the report)

```bash
{{same ordered command list as the wave brief, plus the specific test files for the
fixes}}
```

## Report: `tasks/grok-briefs/reports/fix-round-{{N}}-{{scope}}-report.md`

Sections: 1 Summary · 2 Per-finding resolution (each finding above → the change +
the proving test) · 3 Files changed · 4 Key design notes for non-trivial fixes ·
5 Verification output (verbatim + counts) · 6 Anything skipped/deferred, with reason.
