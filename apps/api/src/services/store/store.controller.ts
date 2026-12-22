import { UserRole } from "@open-commerce/shared";
import type { FastifyRequest } from "fastify";
import { Controller, GET, PUT } from "fastify-decorators";
import { authenticate } from "../../internal/authenticate.js";
import { requireRole } from "../../internal/require-role.js";
import { saveStoreSchema } from "./store.schema.js";
import { StoreService } from "./store.service.js";

const adminOnly = { onRequest: [authenticate, requireRole(UserRole.ADMIN)] };

@Controller({ route: "/store" })
export default class StoreController {
  /** Público: nome, aparência e contato aparecem em todas as páginas da loja. */
  @GET({ url: "/" })
  async read() {
    return StoreService.read();
  }

  @PUT({ url: "/", options: adminOnly })
  async save(request: FastifyRequest) {
    const input = saveStoreSchema.parse(request.body);
    return StoreService.save(input);
  }
}
