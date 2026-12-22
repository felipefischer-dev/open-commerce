import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { CartItemStatus } from "@open-commerce/shared";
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
});
