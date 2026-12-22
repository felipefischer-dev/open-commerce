import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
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
    methods: ["GET", "HEAD", "POST", "PATCH", "DELETE"],
  });
  await app.register(jwt, { secret: env.JWT_SECRET });
  registerErrorHandler(app);
  await registerRoutes(app);

  app.addHook("onClose", async () => {
    await mongoose.disconnect();
  });

  return app;
}
