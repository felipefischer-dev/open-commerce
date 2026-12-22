---
name: web-data-layer
description: "Use when consuming the API from the frontend — files in apps/admin/src/requests/ and apps/admin/src/queries/, data hooks (useX / useCreateX), cache invalidation, response types in lib/types.ts, or when a screen needs a new endpoint."
---

# Web data layer

Applies to `apps/admin` (SPA). `apps/storefront` renders on the server: its catalogue reads
happen in React Router `loader`s, but the typed `requests/` layer and the rules on types and
enums below are the same.

Two layers, always in this order: `requests/` (typed fetch) → `queries/` (react-query-kit
hooks) → component. A component **never** calls `apiFetch` directly.

Canonical references (follow them once they exist):
`apps/admin/src/requests/items.requests.ts` + `apps/admin/src/queries/items.queries.ts`.

## 1. Request

`apps/admin/src/requests/<domain>.requests.ts`:

```ts
import { apiFetch } from "@/lib/api"
import type { Item } from "@/lib/types"

export interface CreateItemPayload {
  name: string
  amountUnits: number
}

export async function listItems(): Promise<Item[]> {
  return apiFetch<Item[]>("/items")
}

export async function createItem(payload: CreateItemPayload): Promise<Item> {
  return apiFetch<Item>("/items", { method: "POST", body: payload })
}

export * as ItemsRequests from "./items.requests"
```

- One function per endpoint, with a typed return — no `any`.
- Input payloads are exported `interface`s in the same file.
- Last line: `export * as <Domain>Requests`. Consumed via named import.
- `apiFetch` already injects the base URL and the JWT, and turns failures into `ApiError`.

The `items` module is the **shape** to copy. Name it after the real domain of Open Commerce.

## 2. Query

`apps/admin/src/queries/<domain>.queries.ts`:

```ts
import { createMutation, createQuery } from "react-query-kit"
import { queryClient } from "@/lib/query-client"
import type { Item } from "@/lib/types"
import { ItemsRequests, type CreateItemPayload } from "@/requests/items.requests"

function invalidateItems(): void {
  queryClient.invalidateQueries({ queryKey: ["items"] })
}

export const useItems = createQuery<Item[]>({
  queryKey: ["items", "active"],
  fetcher: () => ItemsRequests.listItems(),
})

export const useCreateItem = createMutation({
  mutationFn: (payload: CreateItemPayload) => ItemsRequests.createItem(payload),
  onSuccess: invalidateItems,
})
```

- Hierarchical `queryKey`: `["domain", "slice", ...ids]`. Invalidation targets the prefix.
- One `invalidate<Domain>()` helper at the top, reused by every mutation.
- A mutation that affects another domain invalidates both.
- Parameterized query: `useX({ variables: { id } })` — do not create one hook per id.

## 3. Types

Response DTOs live in `apps/admin/src/lib/types.ts`, **mirroring the API service DTO**.

Domain enums are **not** declared here: import them from `@open-commerce/shared` (see the
`shared-enums` skill). If you are about to write `type Status = "a" | "b"` in
`lib/types.ts`, stop — the enum already exists in shared.

`lib/types.ts` does not re-export anything from `@open-commerce/shared`; each file imports directly.

## Component

Consumes the hook only:

```tsx
const { data: items = [], isLoading } = useItems()
const create = useCreateItem()
```

Error state comes from `ApiError` (`e instanceof ApiError ? e.message : "fallback"`).

## After touching the data layer

```bash
pnpm -F @open-commerce/admin typecheck && pnpm lint
```
