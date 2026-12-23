import { createHmac } from "node:crypto";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { WEBHOOK_SECRET } from "./shop.js";

const REQUEST_ID = "req-de-teste";

/** Aviso no formato do Mercado Pago, assinado como ele assina. */
export async function sendWebhook(
  app: FastifyInstance,
  id: string | number,
  {
    type = "payment",
    secret = WEBHOOK_SECRET,
    signature,
    body = {},
  }: {
    type?: string;
    secret?: string;
    /** null manda sem a assinatura. */
    signature?: string | null;
    body?: object;
  } = {},
): Promise<LightMyRequestResponse> {
  const ts = "1742505638683";
  const hash = createHmac("sha256", secret)
    .update(`id:${id};request-id:${REQUEST_ID};ts:${ts};`)
    .digest("hex");
  const value = signature === undefined ? `ts=${ts},v1=${hash}` : signature;
  return app.inject({
    method: "POST",
    url: `/webhooks/mercado-pago?data.id=${id}&type=${type}`,
    headers: {
      "x-request-id": REQUEST_ID,
      ...(value === null ? {} : { "x-signature": value }),
    },
    payload: { action: "payment.updated", novo: { campo: 1 }, ...body },
  });
}
