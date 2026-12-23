import { UserRole } from "@open-commerce/shared";
import { Controller, GET } from "fastify-decorators";
import { authenticate } from "../../internal/authenticate.js";
import { requireRole } from "../../internal/require-role.js";
import { IntegrationsService } from "./integrations.service.js";

const adminOnly = { onRequest: [authenticate, requireRole(UserRole.ADMIN)] };

@Controller({ route: "/integrations" })
export default class IntegrationsController {
  @GET({ url: "/", options: adminOnly })
  async read() {
    return IntegrationsService.read();
  }
}
