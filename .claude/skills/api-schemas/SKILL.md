---
name: api-schemas
description: "Use when creating or changing API input validation — *.schema.ts files under apps/api/src/services/, Zod schemas for body/params/query, Input types, validation messages, or when adding a new field to an existing endpoint."
---

# Schemas (Zod)

Canonical reference (follow the first real schema once it exists):
`apps/api/src/services/items/items.schema.ts`.

One `<domain>.schema.ts` per domain. It is the **only** validation boundary: past it,
the service and the model trust the data.

## Pattern

```ts
import { ItemStatus } from "@open-commerce/shared"
import { z } from "zod"

/** Aceita um ObjectId do Mongo (24 caracteres hexadecimais). */
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "ID inválido")

/** Cria um registro do usuário. O userId vem do token, não daqui. */
export const createItemSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome").max(120),
  status: z.enum(ItemStatus).default(ItemStatus.ACTIVE),
  occurredAt: z.coerce.date().optional(),
  amountUnits: z.number().positive("Informe a quantidade").max(1_000_000),
})

export type CreateItemInput = z.infer<typeof createItemSchema>

export const idParamSchema = z.object({ id: objectId })

export const searchItemsSchema = z.object({
  q: z.string().trim().max(120).optional(),
})

export const updateItemSchema = createItemSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "Nada para atualizar" })

export type UpdateItemInput = z.infer<typeof updateItemSchema>
```

The `items` schema is the **shape** to copy. Name it after the real domain of Open Commerce.

## Rules

- **Export the type alongside**: `export type XInput = z.infer<typeof xSchema>`. That
  type is what the service receives — a service never redeclares the input shape.
- **Enums are always native**: `z.enum(MyEnum)` (zod v4 takes a TS enum directly), with
  defaults as members: `.default(ItemStatus.ACTIVE)`. Never `z.enum(["a","b"])`.
- **Never accept `userId` in a body/query schema.** Whose data it is comes from the token
  (`request.user.sub`); a schema field for it would let a client write as someone else.
- **`.trim()` on every string** that becomes persisted data.
- **Messages in pt-BR** only where they help the user ("Informe o nome").
  A generic rule can stay message-less.
- **Params get their own schema** (`idParamSchema`), reused by the controller — never
  `request.params as { id: string }`.
- **Partial updates** use `.partial()` (or `.optional()` on each field) plus a `.refine()`
  demanding at least one field, with `{ message: "Nada para atualizar" }`.
- **Coerce only where the source is a string**: `z.coerce.date()` for dates coming from
  JSON, `z.coerce.number()` for query strings.
- **Numbers have sane bounds**: quantities are `.positive()` with a realistic `.max()`,
  so a typo does not become an absurd stored value.
- **No business logic in the schema.** "Does another record already use this name?" is a
  database lookup — that belongs to the service. Schemas validate shape, not state.

## Who calls it

The controller: `const input = createItemSchema.parse(request.body)`. Zod errors
are handled by the global error handler — do not wrap the parse in a try/catch.
