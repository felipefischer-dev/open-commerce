---
name: api-services
description: "Use when creating or changing API business logic — *.service.ts files under apps/api/src/services/, Mongo queries, response DTOs, actor-based authorization, HTTP errors, or when one service needs to call another."
---

# Services

Canonical reference (follow the first real service once it exists):
`apps/api/src/services/items/items.service.ts`.

The service is the **only place that talks to Models**. It holds all business logic and
returns DTOs ready for the HTTP response.

## File shape

```ts
import { ItemStatus } from "@open-commerce/shared"
import { ItemModel } from "../../models/item.model.js"
import { httpError } from "../../utils/errors.js"
import type { CreateItemInput } from "./items.schema.js"

export interface ItemDto {
  id: string
  name: string
  status: ItemStatus
  amountUnits: number
}

type ItemLean = {
  _id: unknown
  name: string
  status: ItemStatus
  amount: { amountUnits: number }
}

function toItem(row: ItemLean): ItemDto {
  return {
    id: String(row._id),
    name: row.name,
    status: row.status,
    amountUnits: row.amount.amountUnits,
  }
}

export async function create(userId: string, input: CreateItemInput): Promise<ItemDto> {
  const exists = await ItemModel.exists({ userId, name: input.name })
  if (exists) throw httpError(409, "Você já tem um registro com esse nome")
  const created = await ItemModel.create({
    userId,
    name: input.name,
    status: input.status,
    occurredAt: input.occurredAt ?? new Date(),
    amount: { amountUnits: input.amountUnits },
  })
  return toItem(created)
}

export async function remove(userId: string, id: string): Promise<void> {
  // O filtro por userId É a autorização: registro de outro usuário = "não encontrado".
  const deleted = await ItemModel.findOneAndDelete({ _id: id, userId }).lean()
  if (!deleted) throw httpError(404, "Registro não encontrado")
}

export * as ItemsService from "./items.service.js"
```

The `items` module is the **shape** to copy. Name it after the real domain of Open Commerce.

## Rules

- **Exported standalone functions**, not a class. One function per operation.
- **Last line, always**: `export * as <Domain>Service from "./<domain>.service.js"`.
  Consumers use a named import — `import { ItemsService } from "../items/items.service.js"`.
  **`import * as XService` is banned.**
- **Explicit DTOs.** Never return a raw Mongoose document. Export the DTO `interface`
  and convert with a local `toItem`/`toDetail`. `_id` becomes `id: string`.
- **`.lean()` for reads**; full documents only when you are going to `.save()`.
- **Errors are `httpError(status, "mensagem em pt-BR")`** from `utils/errors.js`. Status
  codes used in this repo: 400 (invalid given current state), 403 (not allowed),
  404 (not found), 409 (conflict/duplicate).
- **The caller is an explicit parameter.** A service never knows `FastifyRequest`; it
  takes `userId` (or `actor: { id, role }` when an admin path exists) as its first
  parameter, and does the authorization itself.
- **Each user only touches their own data.** Every read and write over per-user data
  puts `userId` **in the Mongo filter** — `findOne({ _id: id, userId })`, never
  `findById(id)` followed by a check that is easy to forget. Someone else's record
  answers 404, not 403, so its existence does not leak.
- **Jobs, webhooks and other non-HTTP callers** use these same functions and pass the
  `userId` from the trusted session. The caller never picks whose data it touches by
  reading an id from the payload.
- **Joins are manual.** No `populate`. Collect the ids, run one
  `find({ _id: { $in: ids } })`, and build a `Map` to match them. Never query inside a
  `.map()` — that is an N+1.
- **Enums from `@open-commerce/shared`** in every comparison and status filter
  (`{ status: ItemStatus.ACTIVE }`), never a string literal.
- **No `!` (non-null assertion).** `map.get(x)!` becomes a guard, or a `flatMap` that
  already carries the validated object.
- **Shared calculations** (anything the web must show with the same numbers) are pure
  functions in `packages/shared`. API-only pure helpers live in `apps/api/src/utils/`.
  Never inline that math in the service.
- **External payloads stay behind `internal/`.** A third-party client and its mapper
  live there; services only ever see our own shapes.

## One service calling another

Allowed via a named import of the namespace. Always call **inside a function**, never
at module scope: the self re-exports create module cycles that are only safe at runtime.

If two services need the same pure logic, extract it to `apps/api/src/utils/`.

## After touching a service

```bash
pnpm -F @open-commerce/api typecheck && pnpm lint
```
