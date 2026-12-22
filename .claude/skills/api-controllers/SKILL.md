---
name: api-controllers
description: "Use when creating or changing API HTTP routes — *.controller.ts files under apps/api/src/services/, REST endpoints, route authentication/authorization, router registration, file upload, or public routes without login."
---

# Controllers (fastify-decorators)

Canonical reference (follow the first real controller once it exists):
`apps/api/src/services/items/items.controller.ts`.

A controller is a **thin shell**: validate with the schema, call the service, return.
No business logic, no Model access.

## Pattern

```ts
import type { FastifyRequest } from "fastify"
import { Controller, DELETE, GET, POST } from "fastify-decorators"
import { authenticate } from "../../internal/authenticate.js"
import { createItemSchema, idParamSchema, searchItemsSchema } from "./items.schema.js"
import { ItemsService } from "./items.service.js"

const authOnly = { onRequest: authenticate }

@Controller({ route: "/items" })
export default class ItemsController {
  /** Lista os registros do usuário autenticado. */
  @GET({ url: "/", options: authOnly })
  async search(request: FastifyRequest) {
    const { q } = searchItemsSchema.parse(request.query)
    return ItemsService.search(request.user.sub, q)
  }

  @POST({ url: "/", options: authOnly })
  async create(request: FastifyRequest) {
    const input = createItemSchema.parse(request.body)
    return ItemsService.create(request.user.sub, input)
  }

  @DELETE({ url: "/:id", options: authOnly })
  async remove(request: FastifyRequest) {
    const { id } = idParamSchema.parse(request.params)
    await ItemsService.remove(request.user.sub, id)
    return { ok: true }
  }
}
```

The `items` module above is the **shape** to copy. Name the class, the route and the
service after the real domain of Open Commerce.

## Rules

- **`export default class <Domain>Controller`** with `@Controller({ route: "/resource" })`.
  Extra controllers for the same domain are named exports in the same file.
- **Register it in `apps/api/src/router.ts`.** A route that is not there does not exist.
- **Guard constants at the top of the file**: `authOnly`, `adminOnly`. Roles always via
  enum: `requireRole(UserRole.ADMIN)`. Almost every route is `authOnly` — the app has one
  kind of end user, and "can this user touch this record?" is an ownership check in the
  service, not a role check here.
- **`authenticate` always precedes `requireRole`** in the `onRequest` array — the second
  reads the `request.user` the first populates.
- **Every input goes through the domain schema's `.parse()`**: `body`, `params`, and
  `query`. Never `as { id: string }`.
- **No try/catch.** `httpError` from the service and `ZodError` from the parse are
  handled by the global error handler.
- **Return the service DTO directly.** Do not reassemble objects in the controller. An
  operation with no return value responds `{ ok: true }`.
- **Who the user is** comes from `request.user` (typed in `types/fastify-jwt.d.ts`) and
  is passed to the service as an explicit parameter — the service never receives the
  request.
- **The user id never comes from the client.** Routes over the user's own data take the
  id from `request.user.sub` — never from the body, params, or query.
- **Unauthenticated routes** (health check, an inbound webhook) carry no `onRequest`;
  a webhook is validated by its secret token in the service.

## After touching a controller

```bash
pnpm -F @open-commerce/api typecheck && pnpm lint
```
