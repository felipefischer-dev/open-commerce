---
name: api-schemas
description: "Use when creating or changing API input validation — *.schema.ts files under apps/api/src/services/, Zod schemas for body/params/query, create and update (partial edit) schemas, Input types, validation messages, or when adding a new field to an existing endpoint."
---

# Schemas (Zod)

Canonical references, both under `apps/api/src/services/`:
`testimonials/testimonials.schema.ts` (simple) and `products/products.schema.ts` (create and
full update from the same `productFieldsSchema`, with a `revision`).

Reuse the helpers of `apps/api/src/utils/schema.ts` before writing a string by hand:
`objectId`, `text("o nome", 1, 120)` (trim, limits and messages) and `lineOfText` (same, on a
single line).

One `<domain>.schema.ts` per domain. It is the **only** validation boundary: past it,
the service and the model trust the data.

## Pattern

```ts
import { ItemStatus } from "@open-commerce/shared";
import { z } from "zod";
import { objectId, text } from "../../utils/schema.js";

/** Campos do registro, sem valor padrão: a criação e a edição partem daqui. */
const itemFields = z.object({
  name: text("o nome", 1, 120),
  status: z.enum(ItemStatus, "Situação inválida"),
  occurredOn: z.iso.date("Data inválida").optional(),
  amountUnits: z
    .number("Informe a quantidade")
    .int("Use um número inteiro")
    .positive("Informe a quantidade")
    .max(1_000_000, "Quantidade acima do limite"),
});

/** Cria um registro do usuário. O userId vem do token, não daqui. */
export const createItemSchema = itemFields.extend({
  status: itemFields.shape.status.default(ItemStatus.ACTIVE),
});

export type CreateItemInput = z.infer<typeof createItemSchema>;

/** Edita só os campos enviados; os ausentes ficam como estão no banco. */
export const updateItemSchema = itemFields
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Nada para atualizar",
  });

export type UpdateItemInput = z.infer<typeof updateItemSchema>;

export const idParamSchema = z.object({ id: objectId });

export const searchItemsSchema = z.object({
  q: z.string("Busca inválida").trim().max(120, "Busca inválida").optional(),
});
```

`items` is a made-up domain that shows the **shape** to copy. Name yours after the real
domain of Open Commerce.

## Create and update

**Never put a `.default()` in an update schema, and never derive one from a create schema
that has defaults.** `.partial()` and `.optional()` do not remove a default: Zod still
fills the missing field.

```ts
// WRONG: createItemSchema carries status.default(ACTIVE)
const updateItemSchema = createItemSchema.partial();

updateItemSchema.parse({ name: "Cadeira azul" });
// => { name: "Cadeira azul", status: "active" }   an archived item comes back to life
updateItemSchema.parse({});
// => { status: "active" }   so the "Nada para atualizar" check never fires
```

- Fields without defaults go in a base object; the create schema adds the defaults with
  `.extend()`, the update schema applies `.partial()` to the base.
- `.partial()` is shallow. A default **inside a nested object** still leaks into the
  update, so the base has none at any depth.
- Fields that cannot change after creation leave the update: `.omit({ field: true })`
  before `.partial()`.
- Call `.partial()` before `.refine()`: Zod throws if the object is already refined.
- In a partial update, **absent means "keep"**. To let the user erase a value, accept
  `null` explicitly with `.nullable()` and have the service clear the field.
- When the screen always sends the whole form, prefer a full update: every field required,
  no `.partial()`, still no defaults. That is how products work here.

## Rules

- **Export the type alongside**: `export type XInput = z.infer<typeof xSchema>`. That
  type is what the service receives — a service never redeclares the input shape.
- **Enums are always native**: `z.enum(MyEnum)` (zod v4 takes a TS enum directly), with
  defaults as members, in create schemas only: `.default(ItemStatus.ACTIVE)`. Never
  `z.enum(["a","b"])`.
- **Never accept `userId` in a body/query schema.** Whose data it is comes from the token
  (`request.user.sub`); a schema field for it would let a client write as someone else.
  The same goes for anything the server decides, such as a role or a computed total.
- **Pass on only the parsed value.** `z.object` drops unknown keys, so `parse()` protects
  the database only if nobody reads `request.body` again. No `z.looseObject`.
- **`.trim()` on every string** that becomes persisted data, before `.min()`. Never on
  passwords.
- **Messages in pt-BR on everything the user fills in**, in both places:
  `z.string("Informe o nome").min(1, "Informe o nome")`. The first covers a missing field,
  the second an empty one. The error handler shows the first issue's message to the user,
  so without it they read "Invalid input: expected string, received undefined".
- **Params get their own schema** (`idParamSchema`), reused by the controller — never
  `request.params as { id: string }`.
- **Everything has a limit**: strings and arrays take `.max()`, quantities are
  `.positive()` with a realistic `.max()`, money is an integer in cents. A limit the web
  also needs lives in `@open-commerce/shared`.
- **No business logic in the schema.** "Does another record already use this name?" is a
  database lookup — that belongs to the service. Schemas validate shape, not state.
  Comparing two fields of the same input is shape, and fits in a `.refine()` with `path`.

## Dates, numbers and booleans

Coercion hides bad input, so use it only where the source is always text (query strings).

| Input | Use | Avoid |
| --- | --- | --- |
| Calendar day (due date, birthday) | `z.iso.date()`, kept as a string | `z.coerce.date()`: `null` becomes 1970 |
| Exact moment | `z.iso.datetime({ offset: true })`, then `.transform((v) => new Date(v))` | a time without offset: the server reads it in its own time zone |
| Number in a JSON body | `z.number()` | `z.coerce.number()`: `""` becomes 0 |
| Number in a query string | `z.coerce.number().int().min(1).max(…)` | no `.min()`: `?page=` becomes 0 |
| Boolean in a query string | `z.stringbool()` | `z.coerce.boolean()`: `"false"` becomes `true` |

## Who calls it

The controller: `const input = createItemSchema.parse(request.body)`. Zod errors
are handled by the global error handler — do not wrap the parse in a try/catch.

## Before finishing

A new field also has to reach the model, the service and the screen that sends it. For an
update schema, run these two and check the result (or write them as a test):

- one field sent → the result has **only** that field;
- `{}` sent → refused with "Nada para atualizar" (partial updates).
