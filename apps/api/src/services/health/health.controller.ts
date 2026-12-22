import { Controller, GET } from "fastify-decorators";
import { HealthService } from "./health.service.js";

@Controller({ route: "/health" })
export default class HealthController {
  @GET({ url: "/" })
  async check() {
    return HealthService.check();
  }
}
