import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { OrderStatus } from "@open-commerce/shared";
import { sendWebhook } from "../../testing/mercado-pago-webhook.js";
import { type Shop, startShop } from "../../testing/shop.js";

const { AWAITING_PAYMENT, CANCELED, PAID } = OrderStatus;

describe("loja sem https e sem e-mails", { concurrency: false }, () => {
  let shop: Shop;

  before(async () => {
    shop = await startShop({ storeUrl: "http://localhost:5174" });
  });
  beforeEach(() => shop.reset());
  after(() => shop?.stop());

  async function row(id: string) {
    const { OrderModel } = await import("../../models/order.model.js");
    return OrderModel.findById(id).lean();
  }

  test("a página vai sem o aviso e sem a volta automática", async () => {
    const product = await shop.createProduct();
    const { paymentUrl } = await shop.placeOrder([product]);
    assert.ok(paymentUrl);
    const body = JSON.parse(shop.mercadoPago.requests[0]?.body ?? "");
    assert.ok(!("notification_url" in body));
    assert.ok(!("auto_return" in body));
    assert.match(
      body.back_urls.success,
      /^http:\/\/localhost:5174\/pedido\/[\w-]{43}$/,
    );
  });

  test("o https vale também em maiúsculas", async () => {
    const { toNotificationUrl } = await import("./payment-page.service.js");
    assert.equal(
      toNotificationUrl("HTTPS://loja.example.com"),
      "HTTPS://loja.example.com/webhooks/mercado-pago",
    );
    assert.equal(toNotificationUrl("http://https.example.com"), null);
  });

  test("sem SMTP, nenhum e-mail entra na fila em nenhum caminho", async () => {
    const product = await shop.createProduct();
    const paid = await shop.placeOrder([product]);
    await sendWebhook(shop.app, shop.mercadoPago.pay(paid.id, 5990).id);
    assert.equal((await row(paid.id))?.status, PAID);
    const late = await shop.placeOrder([product]);
    await shop.api.send("PUT", `/orders/${late.id}/status`, {
      from: AWAITING_PAYMENT,
      to: CANCELED,
    });
    await sendWebhook(shop.app, shop.mercadoPago.pay(late.id, 5990).id);
    assert.ok((await row(late.id))?.payment?.refundedAt);
    for (const { id } of [paid, late]) {
      assert.deepEqual((await row(id))?.emails, []);
    }
    const { flush } = await import("../orders/order-emails.service.js");
    await flush();
    assert.deepEqual(shop.smtp.commands, []);
    const integrations = await shop.api.send("GET", "/integrations");
    assert.equal(integrations.json().email, false);
  });
});
