import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import {
  CartItemStatus,
  DeliveryMethod,
  OrderStatus,
} from "@open-commerce/shared";
import { sendWebhook } from "../../testing/mercado-pago-webhook.js";
import { type Shop, startShop } from "../../testing/shop.js";
import type { CheckoutQuoteDto } from "./checkout.service.js";

describe("venda sem o Mercado Pago", { concurrency: false }, () => {
  let shop: Shop;

  before(async () => {
    shop = await startShop({ payments: false });
    await shop.reset();
  });

  after(() => shop?.stop());

  test("o orçamento responde desligado e o pedido é recusado", async () => {
    const product = await shop.createProduct();
    const variantId = product.variants[0]?.id;
    const response = await shop.post("/checkout/quote", {
      items: [{ slug: product.slug, variantId, quantity: 1 }],
      destination: null,
    });
    const quote: CheckoutQuoteDto = response.json();
    assert.equal(quote.enabled, false);
    assert.equal(quote.items[0]?.status, CartItemStatus.OK);
    assert.equal(quote.deliveryOptions.length, 1);

    const order = await shop.post(
      "/checkout/orders",
      shop.orderBody([product]),
    );
    assert.equal(order.statusCode, 409);
    assert.equal(
      order.json().message,
      "A loja ainda não fecha pedidos pelo site.",
    );
    assert.equal(await shop.countReservations(product.id), 0);
    assert.deepEqual(await shop.readProduct(product.id), product);
    const { OrderModel } = await import("../../models/order.model.js");
    assert.equal(await OrderModel.countDocuments(), 0);
  });

  test("o aviso do Mercado Pago responde 404", async () => {
    const response = await sendWebhook(shop.app, 1);
    assert.equal(response.statusCode, 404);
  });

  test("pedido com página, de antes das chaves saírem, vence em seis horas", async () => {
    const { OrderModel } = await import("../../models/order.model.js");
    const { sweepAll } = await import("../../infra/sweep.js");
    const expiresAt = new Date();
    const { _id } = await OrderModel.create({
      token: "antigo",
      idempotencyKey: "antigo",
      number: 1,
      placedAt: expiresAt,
      expiresAt,
      paymentUrl: "https://www.mercadopago.com.br/antigo",
      nextPaymentCheckAt: expiresAt,
      items: [],
      subtotalCents: 1,
      totalCents: 1,
      productionDays: 0,
      customer: { name: "Ana", email: "ana@example.com", phone: "1" },
      delivery: {
        optionId: "pickup",
        method: DeliveryMethod.PICKUP,
        name: "Retirada",
      },
    });
    const statusAfter = async (hours: number) => {
      await sweepAll(new Date(expiresAt.getTime() + hours * 60 * 60_000));
      return (await OrderModel.findById(_id).lean())?.status;
    };
    assert.equal(await statusAfter(5.9), OrderStatus.AWAITING_PAYMENT);
    assert.equal(await statusAfter(6), OrderStatus.CANCELED);

    await OrderModel.updateOne(
      { _id },
      { $set: { status: OrderStatus.PAID, stockSettled: false } },
    );
    const canceled = await shop.api.send("PUT", `/orders/${_id}/status`, {
      from: OrderStatus.PAID,
      to: OrderStatus.CANCELED,
    });
    assert.equal(canceled.statusCode, 409);
    assert.match(canceled.json().message, /configure o Mercado Pago/);
    assert.equal(shop.mercadoPago.requests.length, 0);
  });
});
