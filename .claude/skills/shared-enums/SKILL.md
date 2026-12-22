---
name: shared-enums
description: "Use when creating, moving, or consuming any enum, status, string union, or fixed value list of the Open Commerce domain. Also fires on seeing `type X = \"a\" | \"b\"`, an `as const` list of domain values, or a string literal compared against a status."
---

# Shared enums (`@open-commerce/shared`)

`packages/shared/src/` is the **single source of truth** for every contract crossing
API ↔ web. A domain enum is born here — never in a model, never in `lib/types.ts`.

## Hard rules

1. **No string unions** for domain values. `type Status = "a" | "b"` is wrong; use an `enum`.
2. **No re-exports.** A model, a `constants/*.ts`, or `lib/types.ts` must not re-export
   a shared enum. Whoever needs it imports directly from `@open-commerce/shared`.
3. **Do not duplicate.** Before creating one, search:
   `grep -rn "YOUR_VALUE" packages/shared/src`. If the concept already exists on both
   sides under different names, unify them into one.
4. **Member in SCREAMING_SNAKE_CASE, value identical to what Mongo stores.** The value
   is the persisted contract — changing it requires a data migration; renaming the
   member requires nothing.

## Where things live

Create the file when the first enum of that domain appears. One file per domain.
`user.ts` holds the role (`ADMIN` / `USER`). Every other domain gets its own file
named after that domain.

Every new enum must be re-exported from `packages/shared/src/index.ts`.

## Pattern

```ts
/** Situação de um registro do usuário. */
export enum ItemStatus {
  ACTIVE = "active",
  ARCHIVED = "archived",
}
```

`ItemStatus` is the **shape** to copy. Name the enum after the real domain of Open Commerce.

Need UI labels? A `Record` with computed keys, in the same file:

```ts
export const ITEM_STATUS_LABELS: Record<ItemStatus, string> = {
  [ItemStatus.ACTIVE]: "Ativo",
  [ItemStatus.ARCHIVED]: "Arquivado",
}
```

Need to iterate (seed, select)? Derive the list, don't retype it:

```ts
export const ITEM_STATUSES: readonly ItemStatus[] = Object.values(ItemStatus)
```

## Consumption

```ts
// model
import { ItemStatus } from "@open-commerce/shared"
@prop({ enum: ItemStatus, default: ItemStatus.ACTIVE })

// zod (v4 accepts a native enum directly)
status: z.enum(ItemStatus).default(ItemStatus.ACTIVE)

// service / web
if (item.status === ItemStatus.ARCHIVED) { … }
```

TS string enums are **nominal**: `status === "archived"` will not compile. That is
intentional — it is the compiler finding the spots you would have missed.

## Import as a value, not as a type

An enum is a runtime value. `import type { ItemStatus }` breaks with
`TS1361: cannot be used as a value`. Use `import { ItemStatus } from "@open-commerce/shared"`.

## After touching shared

```bash
pnpm build-packages && pnpm typecheck
```

Apps import the compiled `dist` — without the build, typecheck runs against the stale
version.
