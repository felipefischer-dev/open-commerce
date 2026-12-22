import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import { IMAGE_MAX_BYTES } from "@open-commerce/shared";
import Fastify from "fastify";
import mongoose from "mongoose";
import { registerRoutes } from "../router.js";
import { connectDatabase } from "./database.js";
import { env } from "./env.js";
import { registerErrorHandler } from "./error-handler.js";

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

  app.addHook("onClose", async () => {
    await mongoose.disconnect();
  });

  return app;
}
