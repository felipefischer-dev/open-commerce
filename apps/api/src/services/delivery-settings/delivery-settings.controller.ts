import { UserRole } from "@open-commerce/shared";
import type { FastifyRequest } from "fastify";
import { Controller, GET, PUT } from "fastify-decorators";
import { authenticate } from "../../internal/authenticate.js";
import { requireRole } from "../../internal/require-role.js";
import { saveDeliverySettingsSchema } from "./delivery-settings.schema.js";
import { DeliverySettingsService } from "./delivery-settings.service.js";

const adminOnly = { onRequest: [authenticate, requireRole(UserRole.ADMIN)] };

@Controller({ route: "/delivery-settings" })
export default class DeliverySettingsController {
  @GET({ url: "/", options: adminOnly })
  async read() {
    return DeliverySettingsService.read();
  }

  @PUT({ url: "/", options: adminOnly })
  async save(request: FastifyRequest) {
    const input = saveDeliverySettingsSchema.parse(request.body);
    return DeliverySettingsService.save(input);
  }
}
