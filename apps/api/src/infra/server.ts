import type { Writable } from "node:stream";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import { IMAGE_MAX_BYTES } from "@open-commerce/shared";
import Fastify, { type FastifyRequest } from "fastify";
import mongoose from "mongoose";
import { registerRoutes } from "../router.js";
import { OrderEmailsService } from "../services/orders/order-emails.service.js";
import { maskUrl } from "../utils/log-url.js";
import { connectDatabase } from "./database.js";
import { env } from "./env.js";
import { answerBadUrl, registerErrorHandler } from "./error-handler.js";
import { startRepeating } from "./repeat.js";
import { sweepAll } from "./sweep.js";

const SWEEP_INTERVAL_MS = 60_000;
const EMAIL_INTERVAL_MS = 15_000;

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

  const stopJobs =
    env.NODE_ENV === "test"
      ? []
      : [
          startRepeating(
            () => sweepAll(),
            SWEEP_INTERVAL_MS,
            (error) => app.log.error(error, "Falha na varredura de pedidos"),
          ),
          startRepeating(
            (signal) => OrderEmailsService.flush(new Date(), signal),
            EMAIL_INTERVAL_MS,
            (error) => app.log.error(error, "Falha no envio de e-mails"),
          ),
        ];

  app.addHook("onClose", async () => {
    // O que está em andamento ainda precisa do banco.
    await Promise.all(stopJobs.map((stop) => stop()));
    await mongoose.disconnect();
  });

  return app;
}
