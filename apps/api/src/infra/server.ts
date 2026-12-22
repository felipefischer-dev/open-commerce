import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import { IMAGE_MAX_BYTES } from "@open-commerce/shared";
import Fastify from "fastify";
import mongoose from "mongoose";
import { registerRoutes } from "../router.js";
import { OrdersService } from "../services/orders/orders.service.js";
import { connectDatabase } from "./database.js";
import { env } from "./env.js";
import { registerErrorHandler } from "./error-handler.js";
import { startRepeating } from "./repeat.js";

const SWEEP_INTERVAL_MS = 60_000;

export async function buildServer() {
  const app = Fastify({
    logger: env.NODE_ENV !== "test",
    trustProxy: env.TRUST_PROXY ?? false,
  });

  await connectDatabase(env.MONGODB_URI);
  await app.register(cors, {
    origin: env.ADMIN_ORIGIN,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
  });
  await app.register(jwt, { secret: env.JWT_SECRET });
  await app.register(multipart, {
    limits: { files: 1, fields: 0, fileSize: IMAGE_MAX_BYTES },
  });
  registerErrorHandler(app);
  await registerRoutes(app);

  const stopSweep =
    env.NODE_ENV === "test"
      ? null
      : startRepeating(
          () => OrdersService.sweep(),
          SWEEP_INTERVAL_MS,
          (error) => app.log.error(error, "Falha na varredura de pedidos"),
        );

  app.addHook("onClose", async () => {
    // A varredura em andamento ainda precisa do banco.
    await stopSweep?.();
    await mongoose.disconnect();
  });

  return app;
}
