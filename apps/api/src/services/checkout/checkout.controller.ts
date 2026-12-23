import type { FastifyRequest } from "fastify";
import { Controller, GET, POST } from "fastify-decorators";
import { noStore } from "../../internal/no-store.js";
import { OrdersService } from "../orders/orders.service.js";
import { PaymentPageService } from "../payments/payment-page.service.js";
import {
  orderTokenParamsSchema,
  placeOrderSchema,
  postalCodeParamsSchema,
  quoteSchema,
} from "./checkout.schema.js";
import { CheckoutService } from "./checkout.service.js";
import { PlaceOrderService } from "./place-order.service.js";

/** Público: quem compra não tem conta. */
@Controller({ route: "/checkout" })
export default class CheckoutController {
  @POST({ url: "/quote" })
  async quote(request: FastifyRequest) {
    const input = quoteSchema.parse(request.body);
    return CheckoutService.quote(input, request.ip);
  }

  @POST({ url: "/orders" })
  async place(request: FastifyRequest) {
    const input = placeOrderSchema.parse(request.body);
    return PlaceOrderService.place(input, request.ip);
  }

  @GET({ url: "/orders/:token", options: { onRequest: noStore } })
  async read(request: FastifyRequest) {
    const { token } = orderTokenParamsSchema.parse(request.params);
    return OrdersService.readByToken(token);
  }

  @POST({ url: "/orders/:token/payment", options: { onRequest: noStore } })
  async pay(request: FastifyRequest) {
    const { token } = orderTokenParamsSchema.parse(request.params);
    return PaymentPageService.open(token, request.ip);
  }

  @GET({ url: "/address/:postalCode" })
  async address(request: FastifyRequest) {
    const { postalCode } = postalCodeParamsSchema.parse(request.params);
    return CheckoutService.findAddress(postalCode, request.ip);
  }
}
