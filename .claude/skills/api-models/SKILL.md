---
name: api-models
description: "Use when creating or changing any Typegoose model in apps/api/src/models/ — a new collection, a new field, an index, a field enum, timestamps, a relation between collections, or any change to the Mongo schema."
---

# Models (Typegoose)

Canonical references (follow them once they exist):
`apps/api/src/models/user.model.ts` (simple, enum with default) and the first
domain model that has a relation, a subdocument and a compound index.

## Skeleton

```ts
import { ItemStatus } from "@open-commerce/shared"
import { getModelForClass, index, modelOptions, prop, Severity } from "@typegoose/typegoose"
import { TimeStamps } from "./base.model.js"

/** Cópia do detalhe no momento do registro — editar a origem não altera o histórico. */
export class AmountSnapshot {
  @prop({ type: () => Number, required: true })
  public amountUnits!: number
}

@index({ userId: 1, occurredAt: -1 })
@modelOptions({
  schemaOptions: { timestamps: true, collection: "items" },
  options: { allowMixed: Severity.ALLOW },
})
export class Item extends TimeStamps {
  @prop({ type: () => String, required: true })
  public userId!: string

  @prop({ type: () => String, required: true })
  public name!: string

  @prop({ type: () => String, required: true, enum: ItemStatus, default: ItemStatus.ACTIVE })
  public status!: ItemStatus

  @prop({ type: () => Date, required: true })
  public occurredAt!: Date

  @prop({ type: () => AmountSnapshot, required: true, _id: false })
  public amount!: AmountSnapshot
}

export const ItemModel = getModelForClass(Item)
```

The `Item` class is the **shape** to copy. Name the class, the collection and the
fields after the real domain of Open Commerce.

## Rules

- **Always `extends TimeStamps`** (from `./base.model.js`), together with
  `schemaOptions.timestamps: true`. Never declare `createdAt`/`updatedAt` on the class —
  the base already types them as required. `base.model.ts` extends typegoose's
  `TimeStamps` purely to redeclare both as non-optional.
- **Explicit `type: () => X` on every `@prop`.** Required with decorators + ESM.
- **Enums always come from `@open-commerce/shared`**, passed as the object (`enum: MyEnum`),
  with `default: MyEnum.ACTIVE`. Never `enum: ["a", "b"]`. Never define the enum in the
  model — see the `shared-enums` skill.
- **Do not re-export enums** from a model (`export { ItemStatus }` is banned);
  consumers import from `@open-commerce/shared`.
- **`collection` in plural snake_case**, always explicit: `items`.
- **Per-user data carries `userId`** (string ObjectId, required) and an index that starts
  with it — every query over that collection filters by it.
- **Filename in kebab-case** ending in `.model.ts`; class in singular PascalCase; model
  export named `<Class>Model`.
- **Relations between collections are `string` ObjectIds**, not `ref`/`populate`. The
  service does the join manually (`find({ _id: { $in: ids } })` + `Map`) — that is the
  pattern across the whole repo.
- **`@index` above the class** for everything the service queries. Business uniqueness
  (user e-mail, a natural key the product owns) becomes a `unique` index.
- **Zero business logic in the model.** No static methods, no hooks carrying domain
  rules. That belongs in the service or `utils/`.
- **Subdocuments** are their own class with `@prop`, declared in the same file and used
  as `@prop({ type: () => AmountSnapshot, _id: false })` (see the skeleton above), or
  `[Class]` with `default: []` for lists.
- **Measured quantities carry their unit in the name** (`amountUnits`, `weightKg`,
  `durationMin`) — never a bare `amount` or `weight`.

## Optional vs required

`required: true` + `public x!: T` for required; no `required` + `public x?: T` for
optional. The `!`/`?` on the property must match the `@prop` `required` flag — a
mismatch here is the classic source of type bugs after `.lean()`.

## After touching a model

```bash
pnpm -F @open-commerce/api typecheck && pnpm lint
```

Changed an enum value or a field name on a model already in production? That is a
**data migration**, not just a refactor — tell the user before proceeding.
