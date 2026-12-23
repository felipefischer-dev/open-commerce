import type { Writable } from "node:stream";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import { IMAGE_MAX_BYTES } from "@open-commerce/shared";
import Fastify, { type FastifyRequest } from "fastify";
import mongoose from "mongoose";
import { registerRoutes } from "../router.js";
import { OrdersService } from "../services/orders/orders.service.js";
import { maskUrl } from "../utils/log-url.js";
import { connectDatabase } from "./database.js";
import { env } from "./env.js";
import { answerBadUrl, registerErrorHandler } from "./error-handler.js";
import { startRepeating } from "./repeat.js";

const SWEEP_INTERVAL_MS = 60_000;

/** O padrão do Fastify, com a URL sem dados de quem comprou. */
function serializeRequest(request: FastifyRequest) {
  return {
    method: request.method,
    url: maskUrl(request.url),
    host: request.host,
    remoteAddress: request.ip,
    remotePort: request.socket?.remotePort,
  };
}

export interface ServerOptions {
  /** Recebe o log, que nos testes fica desligado sem isso. */
  logStream?: Writable;
}

export async function buildServer({ logStream }: ServerOptions = {}) {
  const app = Fastify({
    logger:
      env.NODE_ENV !== "test" || logStream
        ? { serializers: { req: serializeRequest }, stream: logStream }
        : false,
    trustProxy: env.TRUST_PROXY ?? false,
    frameworkErrors: answerBadUrl,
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
