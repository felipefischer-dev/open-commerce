import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { HttpError } from "../utils/errors.js";

/** Erros 4xx do próprio Fastify, como JSON malformado ou corpo grande demais. */
function clientErrorStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  if (!("statusCode" in error)) return null;
  const { statusCode } = error;
  if (typeof statusCode !== "number") return null;
  return statusCode >= 400 && statusCode < 500 ? statusCode : null;
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      const message = error.issues[0]?.message ?? "Dados inválidos";
      return reply.status(400).send({
        message,
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    if (error instanceof HttpError) {
      return reply.status(error.statusCode).send({ message: error.message });
    }

    const status = clientErrorStatus(error);
    if (status !== null) {
      return reply.status(status).send({ message: "Requisição inválida" });
    }

    request.log.error(error);
    return reply.status(500).send({ message: "Erro interno" });
  });
}
