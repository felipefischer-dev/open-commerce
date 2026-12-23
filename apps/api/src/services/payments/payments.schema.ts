import { z } from "zod";

/** Fora do formato conta como ausente: a assinatura não vai bater. */
const optionalText = z.string().optional().catch(undefined);

/**
 * O Mercado Pago acrescenta campos sem avisar, e o Fastify entrega a chave
 * "data.id" da consulta com o ponto. Do corpo, só o tipo é aproveitado.
 */
export const notificationSchema = z
  .object({
    query: z.object({ "data.id": optionalText, type: optionalText }),
    body: z.object({ type: optionalText }).catch({ type: undefined }),
  })
  .transform(({ query, body }) => ({
    dataId: query["data.id"],
    type: query.type ?? body.type,
  }));

export type NotificationInput = z.infer<typeof notificationSchema>;

export const notificationHeadersSchema = z
  .object({ "x-signature": optionalText, "x-request-id": optionalText })
  .transform((headers) => ({
    signature: headers["x-signature"],
    requestId: headers["x-request-id"],
  }));
