import { UserRole } from "@open-commerce/shared";
import type { FastifyRequest } from "fastify";
import { Controller, GET, PUT } from "fastify-decorators";
import { authenticate } from "../../internal/authenticate.js";
import { requireRole } from "../../internal/require-role.js";
import {
  advanceOrderSchema,
  listOrdersSchema,
  orderParamsSchema,
} from "./orders.schema.js";
import { OrdersService } from "./orders.service.js";

const adminOnly = { onRequest: [authenticate, requireRole(UserRole.ADMIN)] };

@Controller({ route: "/orders" })
export default class OrdersController {
  /** A busca pode ter nome ou e-mail, e o log de acesso guarda a URL. */
  @GET({ url: "/", options: { ...adminOnly, logLevel: "error" } })
  async list(request: FastifyRequest) {
    const input = listOrdersSchema.parse(request.query);
    return OrdersService.list(input);
  }

  @GET({ url: "/:id", options: adminOnly })
  async read(request: FastifyRequest) {
    const { id } = orderParamsSchema.parse(request.params);
    return OrdersService.read(id);
  }

  @PUT({ url: "/:id/status", options: adminOnly })
  async advance(request: FastifyRequest) {
    const { id } = orderParamsSchema.parse(request.params);
    const input = advanceOrderSchema.parse(request.body);
    return OrdersService.advance(id, input);
  }
}
