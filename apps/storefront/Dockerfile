# syntax=docker/dockerfile:1
# Loja (React Router com SSR) — build multi-stage a partir da raiz do monorepo.
# Contexto de build: raiz do repositório.

# ---------- base ----------
FROM node:24-alpine AS base
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    HUSKY=0
RUN corepack enable
WORKDIR /app

# ---------- deps ----------
# Instalação filtrada: a loja, as dependências dela e o pacote raiz (turbo).
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc turbo.json ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/storefront/package.json apps/storefront/
COPY packages/shared/package.json packages/shared/
COPY packages/tsconfig/package.json packages/tsconfig/
RUN pnpm install --frozen-lockfile --filter=@open-commerce/storefront... --filter=.

# ---------- build ----------
FROM deps AS build
COPY packages/ packages/
COPY apps/storefront/ apps/storefront/
RUN pnpm turbo run build --filter=@open-commerce/storefront...
RUN pnpm deploy --legacy --prod --filter=@open-commerce/storefront /prod/storefront

# ---------- runtime ----------
FROM node:24-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /prod/storefront ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node_modules/.bin/react-router-serve", "build/server/index.js"]
