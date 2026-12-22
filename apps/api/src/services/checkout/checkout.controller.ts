import type { FastifyRequest } from "fastify";
import { Controller, GET, POST } from "fastify-decorators";
import { createPostalCodeLookup } from "../../internal/postal-code.js";
import { OrdersService } from "../orders/orders.service.js";
import {
  orderTokenParamsSchema,
  placeOrderSchema,
  postalCodeParamsSchema,
  quoteSchema,
} from "./checkout.schema.js";
import { CheckoutService } from "./checkout.service.js";
import { PlaceOrderService } from "./place-order.service.js";

const findAddress = createPostalCodeLookup();

/** O log de acesso guarda a URL, e aqui ela tem o CEP ou o token do pedido. */
const privateUrl = { logLevel: "error" } as const;

/** Público: quem compra não tem conta. */
@Controller({ route: "/checkout" })
export default class CheckoutController {
  @POST({ url: "/quote" })
  async quote(request: FastifyRequest) {
    const input = quoteSchema.parse(request.body);
    return CheckoutService.quote(input);
  }

  @POST({ url: "/orders" })
  async place(request: FastifyRequest) {
    const input = placeOrderSchema.parse(request.body);
    return PlaceOrderService.place(input);
  }

  @GET({ url: "/orders/:token", options: privateUrl })
  async read(request: FastifyRequest) {
    const { token } = orderTokenParamsSchema.parse(request.params);
    return OrdersService.readByToken(token);
  }

  @GET({ url: "/address/:postalCode", options: privateUrl })
  async address(request: FastifyRequest) {
    const { postalCode } = postalCodeParamsSchema.parse(request.params);
    return findAddress(postalCode);
  }
}
