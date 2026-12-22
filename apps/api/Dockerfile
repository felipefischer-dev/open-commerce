# syntax=docker/dockerfile:1
# API (Fastify) — build multi-stage a partir da raiz do monorepo.
# Contexto de build: raiz do repositório.

# ---------- base ----------
FROM node:24-alpine AS base
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    HUSKY=0
RUN corepack enable
WORKDIR /app

# ---------- deps ----------
# Instala todas as dependências do workspace (inclui devDeps para compilar TS).
# python3/make/g++ são necessários para compilar o argon2 (dependência nativa).
FROM base AS deps
RUN apk add --no-cache python3 make g++
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc turbo.json ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/storefront/package.json apps/storefront/
COPY packages/shared/package.json packages/shared/
COPY packages/tsconfig/package.json packages/tsconfig/
RUN pnpm install --frozen-lockfile

# ---------- build ----------
FROM deps AS build
COPY packages/ packages/
COPY apps/api/ apps/api/
RUN pnpm turbo run build --filter=@open-commerce/api...
# Gera uma árvore autocontida só com dependências de produção.
# `files: ["dist"]` inclui o JS compilado (dist/main.js e dist/seed.js) e deixa o src de fora.
RUN pnpm deploy --legacy --prod --filter=@open-commerce/api /prod/api

# ---------- runtime ----------
FROM node:24-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3333
WORKDIR /app
COPY --from=build --chown=node:node /prod/api ./
USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3333/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
