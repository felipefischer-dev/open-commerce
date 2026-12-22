import type { FastifyInstance } from "fastify";
import { bootstrap } from "fastify-decorators";
import AuthController from "./services/auth/auth.controller.js";
import HealthController from "./services/health/health.controller.js";

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await app.register(bootstrap, {
    controllers: [HealthController, AuthController],
  });
}
