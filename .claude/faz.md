---
# Perfil do projeto para a skill global /faz (~/.claude/skills/faz).
base: main
language: pt-BR
reviewer: none
verify:
  - pnpm lint                 # 0 erro e 0 warning
  - pnpm typecheck
  - pnpm --filter @open-commerce/api test
  - pnpm build
install: pnpm install --frozen-lockfile --prefer-offline
merge_method: merge
merge_deploys: true           # push na main roda o deploy de produção
screenshots: required         # antes e depois, desktop e celular (skill pull-request)
changelog: apps/admin/src/lib/changelog.ts
plan_file: none
skills: [api-controllers, api-models, api-schemas, api-services, web-data-layer, shared-enums, pull-request, frontend-design, design-confianca, design-cores, design-ux-loja]
grok:
  model: grok-4.7
  effort: high
---

Regras de revisão:

- Autorização: quem pode chamar cada rota; cada cliente só vê o próprio pedido.
- Rotas abertas (login, recuperação, código) não revelam se a conta existe nem o e-mail inteiro.
