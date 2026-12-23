import type { FastifyRequest } from "fastify";
import { Controller, POST } from "fastify-decorators";
import {
  notificationHeadersSchema,
  notificationSchema,
} from "./payments.schema.js";
import { PaymentsService } from "./payments.service.js";

/** Público: quem prova a origem é a assinatura, conferida no service. */
@Controller({ route: "/webhooks" })
export default class WebhooksController {
  @POST({ url: "/mercado-pago" })
  async mercadoPago(request: FastifyRequest) {
    const headers = notificationHeadersSchema.parse(request.headers);
    const { query, body } = request;
    const input = notificationSchema.parse({ query, body });
    await PaymentsService.handleNotification(headers, input);
    return { ok: true };
  }
}
