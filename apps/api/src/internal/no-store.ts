import type { FastifyReply, FastifyRequest } from "fastify";

/** Resposta com dados de quem comprou: nenhum cache no caminho a guarda. */
export async function noStore(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  reply.header("cache-control", "no-store");
}
