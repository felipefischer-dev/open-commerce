# syntax=docker/dockerfile:1
# Painel (React + Vite) — build multi-stage a partir da raiz do monorepo.
# Contexto de build: raiz do repositório.

# ---------- base ----------
FROM node:24-alpine AS base
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    HUSKY=0
RUN corepack enable
WORKDIR /app

# ---------- deps ----------
# Instalação filtrada: o painel, as dependências dele e o pacote raiz (turbo).
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc turbo.json ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/storefront/package.json apps/storefront/
COPY packages/shared/package.json packages/shared/
COPY packages/tsconfig/package.json packages/tsconfig/
RUN pnpm install --frozen-lockfile --filter=@open-commerce/admin... --filter=.

# ---------- build ----------
FROM deps AS build
# VITE_API_URL é inlined pelo Vite. O default /api fala com a API na mesma
# origem (o nginx do container faz o proxy). O CI não passa build-arg.
# O compose também não passa: o .env de desenvolvimento define
# VITE_API_URL=http://localhost:3333 para o `pnpm dev`, e o Vite não pode
# ler esse valor aqui (os .env ficam de fora do contexto).
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
COPY packages/ packages/
COPY apps/admin/ apps/admin/
# Turbo 2.11 em strict mode: a inference de framework do Vite inclui VITE_*
# no allowlist de env, então VITE_API_URL chega no `vite build` e entra no hash.
RUN pnpm turbo run build --filter=@open-commerce/admin...

# ---------- runtime ----------
FROM nginx:alpine AS runtime
COPY apps/admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/admin/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
