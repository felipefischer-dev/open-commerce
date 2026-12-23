import type {
  FastifyError,
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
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

/** URL malformada ou longa demais: o padrão do Fastify a repete na resposta. */
export function answerBadUrl(
  error: FastifyError,
  _request: FastifyRequest,
  reply: FastifyReply,
): void {
  reply
    .status(error.statusCode ?? 400)
    .send({ message: "Requisição inválida" });
}

export function registerErrorHandler(app: FastifyInstance): void {
  // O padrão do Fastify repete a URL na resposta e no log.
  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send({
      message: "Rota não encontrada",
      error: "Not Found",
      statusCode: 404,
    }),
  );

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
