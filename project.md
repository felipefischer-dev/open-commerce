# Requisitos do Projeto

Base técnica do **Open Commerce**. O domínio de produto entra em documentos próprios. Este arquivo cobre stack, estrutura e regras de arquitetura.

Pacotes: `@open-commerce/api`, `@open-commerce/admin`, `@open-commerce/storefront`, `@open-commerce/shared`, `@open-commerce/tsconfig`.

As skills em `.claude/skills/` descrevem como aplicar estas regras no código.

## Objetivo

Criar a base inicial de um novo projeto seguindo boas práticas modernas de desenvolvimento, utilizando TypeScript, arquitetura modular e garantindo segurança de tipos através de validações com schemas.

O projeto deve ser preparado pensando em escalabilidade e manutenção futura.

---

# Stack obrigatória

## Monorepo

O projeto deve utilizar:

- **TurboRepo** para gerenciamento do monorepo
- **PNPM (última versão)** como gerenciador de pacotes
- **Node.js 24**

Estrutura esperada:

```
apps/
  api/
  admin/
  storefront/

packages/
  shared/
  tsconfig/
```

---

# Aplicações

O projeto tem três aplicações:

```
apps/
 ├── api
 ├── admin        painel, SPA
 └── storefront   loja, React Router com SSR
```

---

# Frontend (Web)

## Tecnologias obrigatórias

O painel e a loja devem utilizar:

- React
- TypeScript
- shadcn/ui
- Última versão das dependências

Objetivos:

- Interface moderna
- Componentização
- Tipagem forte
- Reutilização de componentes

---

# Backend (API)

## Tecnologias obrigatórias

A API deve utilizar:

- Fastify
- Fastify Decorator
- TypeScript
- JWT para autenticação
- Argon2 para hash de senha
- Zod para validação de dados
- MongoDB
- Typegoose para models

---

# Banco de Dados

O banco utilizado será:

## MongoDB

O projeto usa MongoDB, no Atlas ou no container do `docker-compose.yml`. Para o Atlas:

1. Criar uma conta no Mongo Atlas:

https://www.mongodb.com/atlas

2. Criar um cluster gratuito (Free Tier)

3. Selecionar região no Brasil quando disponível

4. Configurar usuário e senha do banco

5. Criar a variável de ambiente:

```
MONGODB_URI=
```

---

# Qualidade de código

## Biome

O projeto deve utilizar:

- Biome
- Última versão disponível

Responsabilidades:

- Formatter
- Linter
- Organização de imports
- Padronização do código

Não utilizar ESLint ou Prettier.

---

# Arquitetura da API

A API deve seguir uma arquitetura modular.

Estrutura base:

```
apps/api

src/
 ├── infra/
 │    └── server.ts
 │
 ├── services/
 │    └── [module_name]/
 │          ├── [module].controller.ts
 │          ├── [module].schema.ts
 │          ├── [module].service.ts
 │
 ├── internal/
 │
 ├── models/
 │
 ├── utils/
 │
 ├── main.ts
 │
 └── router.ts
```

Contratos compartilhados entre API e web ficam em `packages/shared` (`@open-commerce/shared`).

---

# Regras de arquitetura

## Controllers

Controllers serão os únicos arquivos utilizando classes.

Exemplo:

```ts
// module.controller.ts

export default class ModuleController {
  @GET()
  async getFn() {
    const {} = z.validate()

    return ModuleService.serviceFn()
  }
}
```

Responsabilidades do controller:

- Receber request
- Validar entrada com Zod
- Chamar service
- Retornar resposta

O controller não deve conter regra de negócio.

---

# Services

Toda regra de negócio deve ser funcional.

Não criar classes para services.

Exemplo:

```ts
// module.service.ts

export async function serviceFn() {
  return "ok"
}

export * as ModuleService from "./module.service"
```

Uso:

```ts
ModuleService.serviceFn()
```

---

# Regra importante

Fora os Controllers:

- Não criar classes
- Não usar orientação a objetos desnecessariamente
- Utilizar funções puras e módulos

A aplicação deve seguir um estilo funcional.

---

# Validação de dados

Toda entrada da aplicação deve ser validada usando Zod.

Isso inclui:

- body
- params
- query
- headers

Exemplo:

```ts
const schema = z.object({
  email: z.email(),
  password: z.string(),
})

const data = schema.parse(request.body)
```

Objetivo:

- 100% type-safe
- Evitar dados inválidos chegando nos services
- Gerar contratos claros

---

# Autenticação

Sistema de autenticação:

## JWT

Responsável por:

- Sessão do usuário
- Tokens
- Autorização

## Argon2

Responsável por:

- Hash de senha
- Segurança de credenciais

Nunca salvar senha em texto puro.

---

# Models

Models do MongoDB devem utilizar:

- Typegoose

Exemplo:

```ts
import { prop, getModelForClass } from "@typegoose/typegoose"

class User {
  @prop()
  name!: string
}

export const UserModel = getModelForClass(User)
```

---

# Variáveis de ambiente

Exemplo:

```
MONGODB_URI=
JWT_SECRET=
PORT=
NODE_ENV=
```

Nunca commitar arquivos `.env`.

Criar:

```
.env.example
```

---

# Documentações úteis

Turbo:

https://turbo.build/repo/docs

PNPM:

https://pnpm.io/

Node.js:

https://nodejs.org/

React:

https://react.dev/

shadcn/ui:

https://ui.shadcn.com/

Fastify:

https://fastify.dev/

Fastify Decorator:

https://github.com/fastify/fastify-decorators

Zod:

https://zod.dev/

Typegoose:

https://typegoose.github.io/typegoose/

MongoDB Atlas:

https://www.mongodb.com/atlas

Biome:

https://biomejs.dev/

---

# Checklist inicial

Antes de começar o desenvolvimento:

- [x] Monorepo criado com Turbo
- [x] PNPM atualizado
- [x] Node.js 24 configurado
- [x] Painel e loja criados
- [x] API criada
- [x] Biome configurado
- [x] Mongo Atlas configurado
- [x] Typegoose conectado
- [x] JWT configurado
- [x] Argon2 instalado
- [x] Zod configurado
- [x] Estrutura modular criada
- [x] `@open-commerce/shared` criado para enums e contratos
