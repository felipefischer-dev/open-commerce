---
name: pull-request
description: "Use when opening, updating, or describing a Open Commerce pull request — commit messages, PR title/body, before/after screenshots, or whenever the user asks to 'push', 'open a PR', or 'merge'. Also use at the START of any feat/fix/improvement task, to capture the 'before' screenshots before touching code. The GitHub review is a later step the user asks for, posted as a comment. Merge stays the user's decision."
---

# Pull request

## Mandatory gate

1. **Read the diff yourself** before opening or updating the PR. Do not request
   an external reviewer and do not pass `--reviewer`. Read the full diff against the
   repo conventions (`api-*`, `web-data-layer`, `shared-enums`), authorization, and
   the before/after evidence. Fix what you find before the PR goes up, and tell the
   user what you checked. This check stays local. It is not the review on GitHub.
2. **Open the PR and stop.** Do not run `gh pr review` and do not post an approval
   comment. Tell the user the PR URL. The account that opens the PR cannot approve
   it: GitHub answers `Can not approve your own pull request`.
3. **The review is a separate step, asked by the user** — for example `/code-review`
   on that PR in a new session. Post the result as a comment. A comment is not a
   GitHub approval, and it does not merge the PR.
4. **Do not `gh pr merge` unless the user asks.** Merging still waits for the user.
   Exception: a run of the `feature-pipeline` skill, where the user's request is the
   authorization — that skill owns the approval verdict (steps 2–3 above become its
   phase 5) and the merge order.
5. **Every PR that adds or changes behavior (feat, fix, improvement, refactor with a
   visible effect) carries before/after screenshots.** No screenshots, no PR — see
   the next section. Only `chore`/`docs`/`ci` with zero effect on any screen or
   response are exempt; say so explicitly in the body.

## Before/after screenshots

**"Before" is captured at the start of the task, before touching any code.** Once the
code has changed, the "before" is gone — do not try to reconstruct it afterwards.

1. **Before** — with the app running on the current `main` (`pnpm dev`), open every
   screen the change will affect and screenshot it, in each relevant state (empty,
   filled, error) and at **desktop and mobile width**.
2. **After** — at the end, on the feature branch, repeat **the same screens, same
   data, same viewport, same order**, so each pair is directly comparable.
3. Name them `NN-<tela>-before.png` / `NN-<tela>-after.png`
   (e.g. `01-lista-mobile-before.png`).
4. **Backend-only change?** Still show before/after: the screen that consumes the
   endpoint, or — if no screen does yet — the request and response (`curl` output)
   before and after, as a code block in the body.

Capture with the browser tooling available in the session or Playwright
(`page.screenshot({ path, fullPage: true })`). Never fake an image or reuse an old one.

### Publishing the images

`gh` cannot upload images to a PR body, and screenshots must not pollute `main`. They
go to the orphan **`screenshots`** branch, one folder per PR branch:

```bash
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
BRANCH=$(git branch --show-current)
DIR=$(mktemp -d)
git worktree add "$DIR" screenshots 2>/dev/null \
  || git worktree add --orphan -b screenshots "$DIR"   # first time only
mkdir -p "$DIR/$BRANCH" && cp tmp/screenshots/*.png "$DIR/$BRANCH/"
git -C "$DIR" add . && git -C "$DIR" commit -m "chore(screenshots): $BRANCH"
git -C "$DIR" push -u origin screenshots
git worktree remove "$DIR"
```

Reference them in the body as
`https://github.com/$REPO/blob/screenshots/$BRANCH/<file>.png?raw=true` (works for
private repos for anyone with access). Keep the local capture folder (`tmp/`)
gitignored.

## Before opening

- `pnpm lint` (zero errors, zero warnings) and `pnpm typecheck` green. Paste the result
  in your report to the user. The `.husky/pre-commit` hook enforces both anyway
  (lint-staged with `--error-on-warnings`, then the full type-check) — never bypass it
  with `--no-verify`.
- Never commit straight to `main`: create a branch (`feat/…`, `fix/…`, `chore/…`).
- Do not include unrelated changes that were already sitting in the worktree.

## Commits

Conventional commits, scope named after the affected domain, message in pt-BR:

```
feat(itens): lista os registros do usuário
fix(auth): rejeita token expirado com 401
refactor(api): centraliza enums no @open-commerce/shared
```

## PR title

Same convention as the commit: `<tipo>(<escopo>): <resumo em pt-BR>`. The scope is the
affected domain.

## PR body

```markdown
## Contexto

Por que essa mudança existe (o problema, não a solução).

## Mudanças

- Item objetivo por alteração relevante.

## Verificação

- `pnpm lint` — 0 erro / 0 warning
- `pnpm typecheck` — todos os pacotes
- Testado manualmente: <o que foi clicado, em qual tela, desktop/celular>

## Antes / Depois

| Tela             | Antes                                                                                                  | Depois                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Lista (celular)  | ![antes](https://github.com/<repo>/blob/screenshots/<branch>/01-lista-mobile-before.png?raw=true)    | ![depois](https://github.com/<repo>/blob/screenshots/<branch>/01-lista-mobile-after.png?raw=true)    |

## Riscos

O que pode quebrar, ou "nenhum identificado".
```

Write the PR body in **pt-BR**.

## Versioning

While Open Commerce has no user-visible version, do not invent one.

When the product starts showing a version to the user, that version is the newest
entry of `apps/admin/src/lib/changelog.ts`, not `version` in any `package.json`.

- **Every PR the user can notice** (feat, fix or improvement with a visible effect) adds a
  bullet to the changelog, written for the person using the app, in pt-BR, not for developers.
- **Same version or a new one?** While the top version is not yet in front of users, add to it.
  Once it is released, open a new version at the top: `MINOR` for new features, `PATCH` for
  fixes only.
- `chore`/`docs`/`ci`/refactors with no visible effect do not touch the changelog.
