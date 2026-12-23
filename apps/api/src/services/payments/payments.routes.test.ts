import "reflect-metadata";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import {
  after,
  afterEach,
  before,
  beforeEach,
  describe,
  mock,
  test,
} from "node:test";
import {
  OrderCancelReason,
  OrderEmailKind,
  OrderStatus,
} from "@open-commerce/shared";
import type { FakePayment } from "../../internal/mercado-pago/fake-mercado-pago.js";
import { interleaveBefore } from "../../testing/interleave.js";
import { sendWebhook } from "../../testing/mercado-pago-webhook.js";
import {
  ADDRESS,
  MERCADO_PAGO_TOKEN,
  type Shop,
  startShop,
  stockOf,
  WEBHOOK_SECRET,
} from "../../testing/shop.js";
import type { OrderDto, PublicOrderDto } from "../orders/orders.service.js";
import type { ProductDto } from "../products/products.service.js";

const {
  AWAITING_PAYMENT,
  PAID,
  PREPARING,
  READY,
  SHIPPED,
  DELIVERED,
  CANCELED,
} = OrderStatus;
const PRICE = 5990;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe("pagamento pelo Mercado Pago", { concurrency: false }, () => {
  let shop: Shop;
  let product: ProductDto;
  let tierId: string;
  let sweepAll: (now?: Date) => Promise<void>;
  let accessLog = "";
  /** O que o código escreveu no console no teste atual. */
  let logged: string[] = [];
  let consoleError: ReturnType<typeof silenceConsole>;

  function silenceConsole() {
    return mock.method(console, "error", (line: unknown) => {
      logged.push(String(line));
    });
  }

  before(async () => {
    const logStream = new Writable({
      write(chunk, _encoding, done) {
        accessLog += String(chunk);
        done();
      },
    });
    shop = await startShop({ mail: true, logStream });
    ({ sweepAll } = await import("../../infra/sweep.js"));
  });

  beforeEach(async () => {
    const settings = await shop.reset();
    tierId = settings.courier.tiers[0]?.id ?? "";
    product = await shop.createProduct();
    accessLog = "";
    logged = [];
    consoleError = silenceConsole();
  });

  afterEach(() => consoleError.mock.restore());
  after(() => shop?.stop());

  async function row(id: string) {
    const { OrderModel } = await import("../../models/order.model.js");
    const found = await OrderModel.findById(id).lean();
    assert.ok(found);
    return found;
  }

  async function write(id: string, changes: object): Promise<void> {
    const { OrderModel } = await import("../../models/order.model.js");
    await OrderModel.updateOne({ _id: id }, { $set: changes });
  }

  async function readOrder(id: string): Promise<OrderDto> {
    return (await shop.api.send("GET", `/orders/${id}`)).json();
  }

  async function visitOrder(token: string): Promise<PublicOrderDto> {
    return (await shop.visit(`/checkout/orders/${token}`)).json();
  }

  function advance(id: string, from: OrderStatus, to: OrderStatus) {
    return shop.api.send("PUT", `/orders/${id}/status`, { from, to });
  }

  async function notify(payment: FakePayment): Promise<void> {
    const response = await sendWebhook(shop.app, payment.id);
    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(response.json(), { ok: true });
  }

  /** Pedido pago pelo caminho normal, já com o aviso tratado. */
  async function paidOrder(changes: object = {}) {
    const order = await shop.placeOrder([product], changes);
    const payment = shop.mercadoPago.pay(
      order.id,
      (await row(order.id)).totalCents,
    );
    await notify(payment);
    assert.equal((await row(order.id)).status, PAID);
    return { ...order, payment };
  }

  async function expectStock(
    stock: number,
    reservations: number,
  ): Promise<void> {
    const { variants } = await shop.readProduct(product.id);
    assert.equal(variants[0]?.stock, stock);
    assert.equal(await shop.countReservations(product.id), reservations);
  }

  async function emailKinds(id: string): Promise<OrderEmailKind[]> {
    return (await row(id)).emails.map(({ kind }) => kind);
  }

  function countRequests(match: RegExp): number {
    return shop.mercadoPago.requests.filter(({ method, url }) =>
      match.test(`${method} ${url}`),
    ).length;
  }

  const PAGES = /^POST \/checkout\/preferences/;
  const REFUNDS = /^POST .*\/refunds$/;

  /** Depois de `minutes` do prazo do pedido. */
  async function afterExpiry(id: string, minutes: number): Promise<Date> {
    const { expiresAt } = await row(id);
    assert.ok(expiresAt);
    return new Date(expiresAt.getTime() + minutes * MINUTE);
  }

  describe("página", () => {
    test("leva os itens, a entrega e o prazo, sem o token na referência", async () => {
      const name = `${"x".repeat(119)}😀`;
      const shirt = await shop.createProduct({
        name,
        options: [{ name: "Cor", values: ["Azul"] }],
        variants: [
          { optionValues: ["Azul"], priceCents: 1005, stock: 3, active: true },
        ],
      });
      const order = await shop.placeOrder([shirt, product], {
        deliveryOptionId: `courier:${tierId}`,
        deliveryPriceCents: 1200,
        address: ADDRESS,
      });
      const saved = await row(order.id);
      assert.ok(order.paymentUrl);
      assert.equal(saved.paymentUrl, order.paymentUrl);
      assert.ok(saved.nextPaymentCheckAt);
      const wait = saved.nextPaymentCheckAt.getTime() - Date.now();
      assert.ok(wait > 4 * MINUTE && wait <= 5 * MINUTE, `${wait}`);

      const [request] = shop.mercadoPago.requests;
      assert.ok(request);
      const body = JSON.parse(request.body);
      assert.equal(body.external_reference, order.id);
      assert.deepEqual(
        body.items.map((item: { title: string; unit_price: number }) => [
          item.title,
          item.unit_price,
        ]),
        [
          [`${name} (Cor: Azul)`, 10.05],
          ["Camiseta", 59.9],
          ["Entrega", 12],
        ],
      );
      assert.equal(
        body.back_urls.success,
        `https://loja.example.com/pedido/${order.token}`,
      );
      assert.equal(
        body.notification_url,
        "https://loja.example.com/webhooks/mercado-pago",
      );
      assert.equal(body.auto_return, "approved");
      assert.equal(
        Date.parse(body.expiration_date_to),
        saved.expiresAt?.getTime(),
      );
    });

    test("corta o título em 250 caracteres", async () => {
      const { id, token } = await shop.placeOrder([product]);
      await write(id, {
        paymentUrl: null,
        "items.0.name": "😀".repeat(300),
      });
      await shop.post(`/checkout/orders/${token}/payment`, {});
      const [, second] = shop.mercadoPago.requests;
      assert.equal(
        JSON.parse(second?.body ?? "").items[0].title,
        "😀".repeat(250),
      );
    });

    test("se falhar, o pedido vale e a repetição tenta de novo", async () => {
      shop.mercadoPago.intercept(() => ({ status: 500, body: "fora" }));
      const body = shop.orderBody([product]);
      const first = await shop.post("/checkout/orders", body);
      assert.equal(first.statusCode, 200, first.body);
      assert.equal(first.json().paymentUrl, null);
      await expectStock(2, 1);
      const { token } = first.json();
      const failed = await shop.post(`/checkout/orders/${token}/payment`, {});
      assert.equal(failed.statusCode, 502);
      // O motivo é para a loja: quem compra não resolve.
      assert.equal(
        failed.json().message,
        "Não deu para abrir o pagamento agora. Tente de novo em instantes.",
      );
      const { OrderModel } = await import("../../models/order.model.js");
      const { _id } = (await OrderModel.findOne({ token }).lean()) ?? {};
      assert.match(
        logged.at(-1) ?? "",
        new RegExp(`pedido ${_id}: O Mercado Pago não respondeu`),
      );
      shop.mercadoPago.intercept(() => ({ status: 401, body: {} }));
      const refused = await shop.post(`/checkout/orders/${token}/payment`, {});
      assert.equal(refused.json().message, failed.json().message);
      assert.match(logged.at(-1) ?? "", /Access Token/);

      shop.mercadoPago.intercept(null);
      const again = await shop.post("/checkout/orders", body);
      assert.equal(again.json().token, token);
      assert.ok(again.json().paymentUrl);
      const opened = await shop.post(`/checkout/orders/${token}/payment`, {});
      assert.deepEqual(opened.json(), { paymentUrl: again.json().paymentUrl });
      assert.equal(opened.headers["cache-control"], "no-store");
      assert.equal(countRequests(PAGES), 4);
    });

    test("duas criações juntas devolvem o mesmo endereço", async () => {
      const { id, token } = await shop.placeOrder([product]);
      await write(id, { paymentUrl: null });
      const both = Promise.withResolvers<void>();
      let waiting = 0;
      shop.mercadoPago.intercept(async (_request, answer) => {
        waiting += 1;
        if (waiting === 2) both.resolve();
        await both.promise;
        return answer();
      });
      const [one, two] = await Promise.all([
        shop.post(`/checkout/orders/${token}/payment`, {}),
        shop.post(`/checkout/orders/${token}/payment`, {}),
      ]);
      assert.equal(one.statusCode, 200, one.body);
      assert.deepEqual(one.json(), two.json());
      assert.equal((await row(id)).paymentUrl, one.json().paymentUrl);
    });

    test("recusa pedido desconhecido, vencido, pago ou cancelado", async () => {
      const open = (token: string) =>
        shop.post(`/checkout/orders/${token}/payment`, {});
      assert.equal((await open("nada")).statusCode, 404);

      const paid = await paidOrder();
      const late = await open(paid.token);
      assert.equal(late.statusCode, 409);
      assert.equal(
        late.json().message,
        "Este pedido não está esperando pagamento.",
      );

      const { id, token } = await shop.placeOrder([product]);
      const over = "O prazo para pagar este pedido acabou.";
      // Mesmo com a página já criada.
      await write(id, { expiresAt: new Date(Date.now() - 1) });
      assert.equal((await open(token)).json().message, over);
      await write(id, {
        status: CANCELED,
        cancelReason: OrderCancelReason.PAYMENT_EXPIRED,
      });
      assert.equal((await open(token)).json().message, over);
      assert.equal(countRequests(PAGES), 2);
    });

    test("cancelado durante a criação não ganha página", async () => {
      const { id, token } = await shop.placeOrder([product]);
      await write(id, { paymentUrl: null });
      shop.mercadoPago.intercept(async (_request, answer) => {
        await advance(id, AWAITING_PAYMENT, CANCELED);
        return answer();
      });
      const response = await shop.post(`/checkout/orders/${token}/payment`, {});
      assert.equal(response.statusCode, 409);
      assert.equal((await row(id)).paymentUrl, null);
    });

    test("só a criação conta no limite por endereço", async () => {
      const { id, token } = await shop.placeOrder([product]);
      const open = () =>
        shop.app.inject({
          method: "POST",
          url: `/checkout/orders/${token}/payment`,
          remoteAddress: "203.0.113.40",
        });
      for (let i = 0; i < 25; i += 1) {
        assert.equal((await open()).statusCode, 200);
      }
      await write(id, { paymentUrl: null });
      shop.mercadoPago.intercept(() => ({ status: 500, body: "" }));
      for (let i = 0; i < 20; i += 1) {
        assert.equal((await open()).statusCode, 502);
      }
      assert.equal((await open()).statusCode, 429);
    });
  });

  describe("aviso", () => {
    test("pagamento aprovado paga o pedido e não vaza na página pública", async () => {
      const { id, token, payment } = await paidOrder();
      const order = await readOrder(id);
      assert.equal(order.status, PAID);
      assert.ok(order.payment);
      const { paidAt, ...recorded } = order.payment;
      assert.ok(Date.parse(paidAt));
      assert.deepEqual(recorded, {
        id: String(payment.id),
        method: "pix",
        amountCents: PRICE,
        refundedAt: null,
        chargedBack: false,
      });
      assert.equal(order.refunded, false);
      assert.deepEqual(await emailKinds(id), [
        OrderEmailKind.RECEIVED,
        OrderEmailKind.PAID,
        OrderEmailKind.NEW_ORDER,
      ]);
      const shown = await shop.visit(`/checkout/orders/${token}`);
      assert.ok(!("payment" in shown.json()));
      assert.doesNotMatch(shown.body, new RegExp(String(payment.id)));
    });

    test("sem assinatura, ou com a errada, não toca em nada", async () => {
      const { id } = await shop.placeOrder([product]);
      const payment = shop.mercadoPago.pay(id, PRICE);
      const requests = shop.mercadoPago.requests.length;
      const { OrderModel } = await import("../../models/order.model.js");
      const reads = mock.method(OrderModel, "findOne");
      try {
        for (const options of [
          { signature: null },
          { signature: "" },
          { signature: "ts=1,v1=abc" },
          { secret: "outro" },
          { type: "merchant_order", signature: null },
        ]) {
          const response = await sendWebhook(shop.app, payment.id, options);
          assert.equal(response.statusCode, 401, response.body);
        }
        const legacy = await shop.post(
          `/webhooks/mercado-pago?topic=payment&id=${payment.id}`,
          {},
        );
        assert.equal(legacy.statusCode, 401);
        const twice = await shop.post(
          `/webhooks/mercado-pago?data.id=1&data.id=${payment.id}`,
          {},
        );
        assert.equal(twice.statusCode, 401);
        assert.equal(reads.mock.callCount(), 0);
      } finally {
        reads.mock.restore();
      }
      assert.equal(shop.mercadoPago.requests.length, requests);
      assert.equal((await row(id)).status, AWAITING_PAYMENT);
    });

    test("ignora outros tipos e pagamento que não existe", async () => {
      const requests = () => countRequests(/^GET/);
      const other = await sendWebhook(shop.app, 1, { type: "plan" });
      assert.equal(other.statusCode, 200);
      assert.equal(requests(), 0);
      assert.equal((await sendWebhook(shop.app, 999)).statusCode, 200);
      assert.equal(requests(), 1);
    });

    test("não acredita no corpo do aviso", async () => {
      const { id } = await shop.placeOrder([product]);
      const payment = shop.mercadoPago.pay(id, PRICE, { status: "pending" });
      const response = await sendWebhook(shop.app, payment.id, {
        body: { status: "approved", external_reference: id, data: { id: "7" } },
      });
      assert.equal(response.statusCode, 200);
      assert.equal((await row(id)).status, AWAITING_PAYMENT);
    });

    test("Mercado Pago fora do ar responde 502, para ele repetir", async () => {
      const { id } = await shop.placeOrder([product]);
      const payment = shop.mercadoPago.pay(id, PRICE);
      shop.mercadoPago.intercept(() => ({ status: 500, body: "" }));
      const response = await sendWebhook(shop.app, payment.id);
      assert.equal(response.statusCode, 502);
      shop.mercadoPago.intercept(null);
      await notify(payment);
      assert.equal((await row(id)).status, PAID);
    });

    test("dez avisos iguais em paralelo pagam uma vez", async () => {
      const { id } = await shop.placeOrder([product]);
      const payment = shop.mercadoPago.pay(id, PRICE);
      await Promise.all(Array.from({ length: 10 }, () => notify(payment)));
      const order = await row(id);
      assert.equal(order.history.length, 2);
      assert.equal(order.emails.length, 3);
      assert.equal(countRequests(REFUNDS), 0);
      await expectStock(2, 1);
    });

    test("pendente, recusado ou de outra referência não muda nada", async () => {
      const { id } = await paidOrder();
      const before = await row(id);
      for (const status of ["pending", "in_process", "rejected", "cancelled"]) {
        await notify(shop.mercadoPago.pay(id, PRICE, { status }));
      }
      for (const reference of [null, "", "doze_letras_", "0".repeat(24), "x"]) {
        await notify(
          shop.mercadoPago.pay("", PRICE, { external_reference: reference }),
        );
      }
      assert.deepEqual(await row(id), before);
      assert.equal(countRequests(REFUNDS), 0);
    });

    test("valor menor é devolvido e o pedido segue esperando", async () => {
      const { id } = await shop.placeOrder([product]);
      const payment = shop.mercadoPago.pay(id, PRICE - 1);
      await notify(payment);
      const order = await row(id);
      assert.equal(order.status, AWAITING_PAYMENT);
      assert.equal(order.payment, null);
      assert.equal(payment.status, "refunded");
      assert.equal(
        shop.mercadoPago.refunds.get(`refund-${payment.id}`),
        String(payment.id),
      );
      assert.ok(
        logged.some(
          (line) =>
            line.includes(id) && line.includes("5989") && line.includes("5990"),
        ),
      );
      // Depois disso, o valor certo ainda paga; e o maior também pagaria.
      await notify(shop.mercadoPago.pay(id, PRICE + 100));
      assert.equal((await row(id)).status, PAID);
    });

    test("segundo pagamento é devolvido e o primeiro fica", async () => {
      const { id, payment } = await paidOrder();
      const second = shop.mercadoPago.pay(id, PRICE);
      await Promise.all([notify(second), notify(second)]);
      assert.equal(second.status, "refunded");
      assert.equal(payment.status, "approved");
      assert.deepEqual(
        [...shop.mercadoPago.refunds.values()],
        [String(second.id)],
      );
      const order = await row(id);
      assert.equal(order.status, PAID);
      assert.equal(order.payment?.id, String(payment.id));
      assert.equal(order.payment?.refundedAt, null);
      // O aviso da devolução do segundo não mexe no pedido.
      await notify(second);
      assert.equal((await row(id)).status, PAID);
    });

    test("dois pagamentos juntos: um vale e o outro volta", async () => {
      const { id } = await shop.placeOrder([product]);
      const payments = [
        shop.mercadoPago.pay(id, PRICE),
        shop.mercadoPago.pay(id, PRICE),
      ];
      await Promise.all(payments.map(notify));
      const order = await row(id);
      assert.equal(order.status, PAID);
      const kept = payments.filter(({ status }) => status === "approved");
      assert.deepEqual(
        kept.map((payment) => String(payment.id)),
        [order.payment?.id],
      );
    });

    test("pagamento de pedido cancelado volta, com um e-mail só", async () => {
      const { id, token } = await shop.placeOrder([product]);
      assert.equal(
        (await advance(id, AWAITING_PAYMENT, CANCELED)).statusCode,
        200,
      );
      assert.equal((await visitOrder(token)).refunded, false);
      await write(id, { emails: [] });
      const payment = shop.mercadoPago.pay(id, PRICE);
      await Promise.all([notify(payment), notify(payment), notify(payment)]);
      const order = await row(id);
      assert.equal(order.status, CANCELED);
      assert.equal(order.cancelReason, OrderCancelReason.STORE);
      assert.equal(order.payment?.id, String(payment.id));
      assert.ok(order.payment?.refundedAt);
      assert.deepEqual(await emailKinds(id), [OrderEmailKind.CANCELED]);
      assert.equal(shop.mercadoPago.refunds.size, 1);
      assert.equal((await visitOrder(token)).refunded, true);
      await expectStock(3, 0);
    });

    test("devolvido no Mercado Pago cancela e devolve o estoque", async () => {
      for (const status of [PAID, PREPARING, READY]) {
        const { id, payment } = await paidOrder();
        await write(id, { status, emails: [] });
        payment.status = "refunded";
        await Promise.all([notify(payment), notify(payment)]);
        const order = await row(id);
        assert.equal(order.status, CANCELED);
        assert.equal(order.cancelReason, OrderCancelReason.REFUNDED);
        assert.ok(order.payment?.refundedAt);
        assert.equal(order.history.length, 3);
        assert.equal(order.stockSettled, true);
        assert.deepEqual(await emailKinds(id), [OrderEmailKind.CANCELED]);
        await expectStock(3, 0);
      }
    });

    test("devolvido depois de enviado só anota", async () => {
      for (const status of [SHIPPED, DELIVERED]) {
        const { id, payment } = await paidOrder();
        await write(id, { status });
        payment.status = "refunded";
        await notify(payment);
        const first = await row(id);
        assert.equal(first.status, status);
        assert.equal(first.cancelReason, null);
        assert.ok(first.payment?.refundedAt);
        await notify(payment);
        assert.deepEqual(await row(id), first);
      }
    });

    test("contestação só marca o pedido, em qualquer situação", async () => {
      const { id, payment } = await paidOrder();
      const other = shop.mercadoPago.pay(id, PRICE, { status: "charged_back" });
      await notify(other);
      assert.equal((await row(id)).payment?.chargedBack, false);
      payment.status = "charged_back";
      await notify(payment);
      const order = await readOrder(id);
      assert.equal(order.status, PAID);
      assert.equal(order.payment?.chargedBack, true);
      await expectStock(2, 1);
    });

    test("devolução recusada: responde erro e a varredura repete", async () => {
      const { id } = await shop.placeOrder([product]);
      await advance(id, AWAITING_PAYMENT, CANCELED);
      await write(id, { nextPaymentCheckAt: null });
      const payment = shop.mercadoPago.pay(id, PRICE);
      shop.mercadoPago.intercept(({ url }, answer) =>
        url.endsWith("/refunds") ? { status: 500, body: "" } : answer(),
      );
      const response = await sendWebhook(shop.app, payment.id);
      assert.equal(response.statusCode, 502);
      const pending = await row(id);
      assert.equal(pending.payment, null);
      assert.ok(pending.nextPaymentCheckAt);
      assert.ok(pending.nextPaymentCheckAt <= new Date());

      shop.mercadoPago.intercept(null);
      await sweepAll();
      assert.equal(payment.status, "refunded");
      assert.ok((await row(id)).payment?.refundedAt);
    });

    test("devolução feita com a resposta perdida conta como feita", async () => {
      const { id } = await shop.placeOrder([product]);
      await advance(id, AWAITING_PAYMENT, CANCELED);
      const payment = shop.mercadoPago.pay(id, PRICE);
      shop.mercadoPago.intercept(({ url }, answer) => {
        const reply = answer();
        return url.endsWith("/refunds") ? { status: 500, body: "" } : reply;
      });
      await notify(payment);
      assert.ok((await row(id)).payment?.refundedAt);
    });

    test("devolveu e caiu antes de anotar: a consulta seguinte anota", async () => {
      const { id } = await shop.placeOrder([product]);
      await advance(id, AWAITING_PAYMENT, CANCELED);
      const payment = shop.mercadoPago.pay(id, PRICE, { status: "refunded" });
      await sweepAll(new Date(Date.now() + 6 * MINUTE));
      assert.equal((await row(id)).payment?.id, String(payment.id));
    });

    test("o cancelamento que chega entre a leitura e a escrita vence", async () => {
      const { id } = await shop.placeOrder([product]);
      const payment = shop.mercadoPago.pay(id, PRICE);
      const interleaved = interleaveBefore("updateOne", async () => {
        const response = await advance(id, AWAITING_PAYMENT, CANCELED);
        assert.equal(response.statusCode, 200, response.body);
      });
      try {
        await notify(payment);
        assert.ok(interleaved.ran());
      } finally {
        interleaved.restore();
      }
      const order = await row(id);
      assert.equal(order.status, CANCELED);
      assert.equal(payment.status, "refunded");
      assert.ok(order.payment?.refundedAt);
      await expectStock(3, 0);
    });

    test("cancelar e pagar juntos: ou vale o pedido ou volta o dinheiro", async () => {
      product = await shop.createProduct(stockOf(20));
      let stock = 20;
      for (let round = 0; round < 8; round += 1) {
        const { id } = await shop.placeOrder([product]);
        const payment = shop.mercadoPago.pay(id, PRICE);
        await Promise.all([
          advance(id, AWAITING_PAYMENT, CANCELED),
          notify(payment),
        ]);
        const { status } = await row(id);
        assert.equal(
          payment.status,
          status === CANCELED ? "refunded" : "approved",
        );
        if (status === PAID) stock -= 1;
        await expectStock(stock, 20 - stock);
      }
    });
  });

  describe("varredura", () => {
    test("acha o pagamento cujo aviso se perdeu", async () => {
      const { id } = await shop.placeOrder([product]);
      const payment = shop.mercadoPago.pay(id, PRICE);
      await sweepAll();
      assert.equal((await row(id)).status, AWAITING_PAYMENT);
      await sweepAll(new Date(Date.now() + 5 * MINUTE));
      const order = await row(id);
      assert.equal(order.status, PAID);
      assert.equal(order.payment?.id, String(payment.id));
    });

    test("pago duas vezes, com o segundo aviso perdido: o segundo volta", async () => {
      const { id, payment } = await paidOrder();
      const second = shop.mercadoPago.pay(id, PRICE);
      await sweepAll(new Date(Date.now() + 6 * MINUTE));
      assert.equal(second.status, "refunded");
      assert.equal(payment.status, "approved");
      const order = await row(id);
      assert.equal(order.status, PAID);
      assert.equal(order.payment?.id, String(payment.id));
    });

    test("depois de pago, consulta de hora em hora até um dia do prazo", async () => {
      const { id } = await paidOrder();
      let at = new Date(Date.now() + 6 * MINUTE);
      for (const status of [PAID, PREPARING, READY, SHIPPED, DELIVERED]) {
        await write(id, { status });
        await sweepAll(at);
        const next = new Date(at.getTime() + HOUR);
        assert.deepEqual((await row(id)).nextPaymentCheckAt, next, status);
        at = next;
      }
      const end = await afterExpiry(id, 24 * 60);
      await sweepAll(await afterExpiry(id, 24 * 60 - 10));
      assert.deepEqual((await row(id)).nextPaymentCheckAt, end);
      await sweepAll(end);
      assert.equal((await row(id)).nextPaymentCheckAt, null);
    });

    test("o pagamento bom não apaga a devolução que falta repetir", async () => {
      const { id } = await shop.placeOrder([product]);
      const short = shop.mercadoPago.pay(id, 1);
      shop.mercadoPago.intercept(({ url }, answer) =>
        url.endsWith("/refunds") ? { status: 500, body: "" } : answer(),
      );
      const response = await sendWebhook(shop.app, short.id);
      assert.equal(response.statusCode, 502);
      const good = shop.mercadoPago.pay(id, PRICE);
      await notify(good);
      assert.equal((await row(id)).status, PAID);
      shop.mercadoPago.intercept(null);
      await sweepAll();
      assert.equal(short.status, "refunded");
      assert.equal(good.status, "approved");
    });

    test("aprovado velho tratado depois da devolução: a consulta corrige", async () => {
      const { id } = await shop.placeOrder([product]);
      const payment = shop.mercadoPago.pay(id, PRICE);
      const { PaymentsService } = await import("./payments.service.js");
      const { GatewayPaymentStatus } = await import(
        "../../internal/mercado-pago/mercado-pago.js"
      );
      payment.status = "refunded";
      await notify(payment);
      await PaymentsService.applyPayment({
        id: String(payment.id),
        status: GatewayPaymentStatus.APPROVED,
        amountCents: PRICE,
        refundedCents: 0,
        method: "pix",
        reference: id,
      });
      assert.equal((await row(id)).status, PAID);
      await sweepAll(new Date(Date.now() + 6 * MINUTE));
      const order = await row(id);
      assert.equal(order.status, CANCELED);
      assert.ok(order.payment?.refundedAt);
      await expectStock(3, 0);
    });

    test("consulta de novo em cinco minutos, e certo no fim da folga", async () => {
      const { id } = await shop.placeOrder([product]);
      const check = async (at: Date) => {
        await sweepAll(at);
        const { nextPaymentCheckAt, paymentCheckedAt } = await row(id);
        assert.deepEqual(paymentCheckedAt, at);
        return nextPaymentCheckAt;
      };
      const first = new Date(Date.now() + 6 * MINUTE);
      assert.deepEqual(
        await check(first),
        new Date(first.getTime() + 5 * MINUTE),
      );
      const grace = await afterExpiry(id, 15);
      assert.deepEqual(await check(await afterExpiry(id, 12)), grace);
      // A consulta antes da folga não libera o vencimento.
      assert.equal((await row(id)).status, AWAITING_PAYMENT);
      await sweepAll(new Date(grace.getTime() - 1));
      assert.equal((await row(id)).status, AWAITING_PAYMENT);
      await sweepAll(grace);
      const expired = await row(id);
      assert.equal(expired.status, CANCELED);
      assert.equal(expired.cancelReason, OrderCancelReason.PAYMENT_EXPIRED);
      assert.deepEqual(await emailKinds(id), [
        OrderEmailKind.RECEIVED,
        OrderEmailKind.CANCELED,
      ]);
      await expectStock(3, 0);
    });

    test("pagamento do último minuto, sem aviso, ainda vale", async () => {
      const { id } = await shop.placeOrder([product]);
      await sweepAll(await afterExpiry(id, 1));
      const payment = shop.mercadoPago.pay(id, PRICE);
      await sweepAll(await afterExpiry(id, 15));
      const order = await row(id);
      assert.equal(order.status, PAID);
      assert.equal(order.payment?.id, String(payment.id));
      await expectStock(2, 1);
    });

    test("o pagamento que chega entre a consulta e o vencimento vence", async () => {
      const { id } = await shop.placeOrder([product]);
      const { OrdersService } = await import("../orders/orders.service.js");
      const { PaymentsService } = await import("./payments.service.js");
      const grace = await afterExpiry(id, 15);
      await PaymentsService.sweep(grace);
      const payment = shop.mercadoPago.pay(id, PRICE);
      const interleaved = interleaveBefore("findOneAndUpdate", () =>
        notify(payment),
      );
      try {
        await OrdersService.sweep(grace);
        assert.ok(interleaved.ran());
      } finally {
        interleaved.restore();
      }
      assert.equal((await row(id)).status, PAID);
      assert.equal(payment.status, "approved");
      await expectStock(2, 1);
    });

    test("Mercado Pago fora do ar segura o pedido por seis horas", async () => {
      const { id } = await shop.placeOrder([product]);
      shop.mercadoPago.intercept(() => ({ status: 503, body: "" }));
      for (const minutes of [0, 15, 120, 6 * 60 - 1]) {
        const at = await afterExpiry(id, minutes);
        await sweepAll(at);
        const order = await row(id);
        assert.equal(order.status, AWAITING_PAYMENT, `${minutes}`);
        assert.deepEqual(
          order.nextPaymentCheckAt,
          new Date(at.getTime() + 5 * MINUTE),
        );
        assert.equal(order.paymentCheckedAt, null);
      }
      await sweepAll(await afterExpiry(id, 6 * 60));
      assert.equal((await row(id)).status, CANCELED);
      await expectStock(3, 0);

      // Quem pagou e só apareceu depois recebe o dinheiro de volta.
      shop.mercadoPago.intercept(null);
      const payment = shop.mercadoPago.pay(id, PRICE);
      await sweepAll(await afterExpiry(id, 7 * 60));
      assert.equal(payment.status, "refunded");
    });

    test("cancelado é consultado de hora em hora, por um dia", async () => {
      const { id } = await shop.placeOrder([product]);
      await advance(id, AWAITING_PAYMENT, CANCELED);
      const at = new Date(Date.now() + 10 * MINUTE);
      await sweepAll(at);
      assert.deepEqual(
        (await row(id)).nextPaymentCheckAt,
        new Date(at.getTime() + HOUR),
      );
      await sweepAll(await afterExpiry(id, 24 * 60 - 10));
      assert.deepEqual(
        (await row(id)).nextPaymentCheckAt,
        await afterExpiry(id, 24 * 60),
      );
      await sweepAll(await afterExpiry(id, 24 * 60));
      assert.equal((await row(id)).nextPaymentCheckAt, null);
    });

    test("sem página, vence no prazo", async () => {
      const { id } = await shop.placeOrder([product]);
      const { OrderModel } = await import("../../models/order.model.js");
      // Como um pedido gravado antes destes campos existirem.
      await OrderModel.collection.updateOne(
        { _id: (await row(id))._id },
        {
          $set: { paymentUrl: null },
          $unset: {
            payment: "",
            paymentCheckedAt: "",
            nextPaymentCheckAt: "",
            emails: "",
          },
        },
      );
      assert.equal((await readOrder(id)).payment, null);
      await sweepAll(await afterExpiry(id, 0));
      assert.equal((await row(id)).status, CANCELED);
      assert.deepEqual(await emailKinds(id), [OrderEmailKind.CANCELED]);
    });

    test("um pedido com erro não segura os outros nem o vencimento", async () => {
      const broken = await shop.placeOrder([product]);
      const good = await shop.placeOrder([product]);
      const old = await shop.placeOrder([product]);
      await write(old.id, { paymentUrl: null });
      shop.mercadoPago.pay(good.id, PRICE);
      shop.mercadoPago.intercept(({ url }, answer) =>
        url.includes(broken.id) ? { status: 500, body: "" } : answer(),
      );
      await sweepAll(await afterExpiry(broken.id, 15));
      assert.equal((await row(broken.id)).status, AWAITING_PAYMENT);
      assert.equal((await row(good.id)).status, PAID);
      assert.equal((await row(old.id)).status, CANCELED);
    });

    test("erro geral nos pagamentos não impede os pedidos", async () => {
      const { id } = await shop.placeOrder([product]);
      await write(id, { paymentUrl: null });
      const interleaved = interleaveBefore("find", () =>
        Promise.reject(new Error("banco fora")),
      );
      try {
        await sweepAll(await afterExpiry(id, 1));
      } finally {
        interleaved.restore();
      }
      assert.equal((await row(id)).status, CANCELED);
      assert.deepEqual(logged, ["Falha na varredura de pagamentos: Error"]);
    });

    test("não apaga a consulta que alguém marcou durante a rodada", async () => {
      const { id } = await paidOrder();
      const marked = new Date(Date.now() + MINUTE);
      await write(id, { nextPaymentCheckAt: new Date() });
      const interleaved = interleaveBefore("updateOne", () =>
        write(id, { nextPaymentCheckAt: marked }),
      );
      try {
        await sweepAll();
        assert.ok(interleaved.ran());
      } finally {
        interleaved.restore();
      }
      assert.deepEqual((await row(id)).nextPaymentCheckAt, marked);
    });

    test("devolução que falha não esconde o pagamento bom", async () => {
      const { id } = await shop.placeOrder([product]);
      shop.mercadoPago.pay(id, 1);
      const payment = shop.mercadoPago.pay(id, PRICE);
      shop.mercadoPago.intercept(({ url }, answer) =>
        url.endsWith("/refunds") ? { status: 500, body: "" } : answer(),
      );
      await sweepAll(new Date(Date.now() + 6 * MINUTE));
      const order = await row(id);
      assert.equal(order.payment?.id, String(payment.id));
      assert.ok(order.nextPaymentCheckAt);
    });

    test("pega cinquenta por vez, os mais antigos antes", async () => {
      const { id } = await shop.placeOrder([product]);
      const { OrderModel } = await import("../../models/order.model.js");
      const { _id, ...copy } = await row(id);
      await OrderModel.collection.deleteOne({ _id });
      const base = Date.now();
      await OrderModel.collection.insertMany(
        Array.from({ length: 51 }, (_, index) => ({
          ...copy,
          number: 5000 + index,
          openSlot: null,
          token: `t${index}`,
          idempotencyKey: `k${index}`,
          nextPaymentCheckAt: new Date(base - index),
        })),
      );
      await sweepAll();
      const left = await OrderModel.find({ paymentCheckedAt: null }).lean();
      assert.deepEqual(
        left.map(({ token }) => token),
        ["t0"],
      );
    });
  });

  describe("cancelar pedido pago", () => {
    test("devolve o dinheiro, o estoque e avisa quem comprou", async () => {
      for (const from of [PAID, PREPARING, READY]) {
        const { id, payment } = await paidOrder();
        await write(id, { status: from, emails: [] });
        const response = await advance(id, from, CANCELED);
        assert.equal(response.statusCode, 200, response.body);
        const order: OrderDto = response.json();
        assert.equal(order.status, CANCELED);
        assert.equal(order.cancelReason, OrderCancelReason.STORE);
        assert.equal(order.refunded, true);
        assert.ok(order.payment?.refundedAt);
        assert.equal(payment.status, "refunded");
        assert.deepEqual(await emailKinds(id), [OrderEmailKind.CANCELED]);
        await expectStock(3, 0);
        // A consulta marcada antes da devolução não muda mais nada.
        const settled = await row(id);
        await sweepAll(new Date(Date.now() + 2 * MINUTE));
        const { nextPaymentCheckAt, paymentCheckedAt, updatedAt, ...rest } =
          await row(id);
        assert.deepEqual(rest, {
          ...rest,
          status: settled.status,
          cancelReason: settled.cancelReason,
          payment: settled.payment,
          history: settled.history,
          emails: settled.emails,
        });
        await expectStock(3, 0);
      }
    });

    test("devolução recusada deixa o pedido como está", async () => {
      const { id } = await paidOrder();
      shop.mercadoPago.intercept(({ url }, answer) =>
        url.endsWith("/refunds") ? { status: 400, body: {} } : answer(),
      );
      const response = await advance(id, PAID, CANCELED);
      assert.equal(response.statusCode, 502);
      assert.equal(
        response.json().message,
        "O Mercado Pago recusou o pedido de pagamento.",
      );
      const order = await row(id);
      assert.equal(order.status, PAID);
      assert.equal(order.payment?.refundedAt, null);
      await expectStock(2, 1);
      await sweepAll();
      assert.equal((await row(id)).status, PAID);
    });

    test("devolução sem resposta que termina bem depois do prazo", async () => {
      const { id, payment } = await paidOrder();
      const now = Date.now();
      // Pago há dez dias: as consultas do prazo já acabaram.
      await write(id, {
        expiresAt: new Date(now - 240 * HOUR),
        nextPaymentCheckAt: null,
      });
      shop.mercadoPago.intercept(({ url }, answer) =>
        url.endsWith("/refunds") ? { status: 500, body: "" } : answer(),
      );
      assert.equal((await advance(id, PAID, CANCELED)).statusCode, 502);
      const requested = (await row(id)).payment?.refundRequestedAt;
      assert.ok(requested);
      const asked = countRequests(REFUNDS);

      const at = new Date(now + MINUTE);
      await sweepAll(at);
      const waiting = await row(id);
      assert.equal(waiting.status, PAID);
      assert.deepEqual(
        waiting.nextPaymentCheckAt,
        new Date(at.getTime() + HOUR),
      );
      payment.status = "refunded";
      await sweepAll(new Date(at.getTime() + HOUR));
      const order = await row(id);
      assert.equal(order.status, CANCELED);
      assert.ok(order.payment?.refundedAt);
      await expectStock(3, 0);
      // Só quem cancela pede a devolução.
      assert.equal(countRequests(REFUNDS), asked);
      await sweepAll(new Date(requested.getTime() + 24 * HOUR));
      assert.equal((await row(id)).nextPaymentCheckAt, null);
    });

    test("com a cobrança contestada, cancela sem dizer que devolveu", async () => {
      const { id, payment } = await paidOrder();
      await write(id, { emails: [] });
      payment.status = "charged_back";
      shop.mercadoPago.intercept(({ url }, answer) =>
        url.endsWith("/refunds") ? { status: 400, body: {} } : answer(),
      );
      const response = await advance(id, PAID, CANCELED);
      assert.equal(response.statusCode, 200, response.body);
      assert.equal(response.json().refunded, false);
      const order = await row(id);
      assert.equal(order.status, CANCELED);
      assert.equal(order.cancelReason, OrderCancelReason.STORE);
      assert.equal(order.payment?.chargedBack, true);
      assert.equal(order.payment?.refundedAt, null);
      await expectStock(3, 0);
      const { flush } = await import("../orders/order-emails.service.js");
      await flush();
      const [email, ...others] = shop.smtp.emails;
      assert.equal(others.length, 0);
      assert.match(email?.text ?? "", /A loja cancelou o seu pedido/);
      assert.doesNotMatch(email?.text ?? "", /devolv/i);
    });

    test("contestado e enviado no meio: marca e responde 409", async () => {
      const { id, payment } = await paidOrder();
      payment.status = "charged_back";
      shop.mercadoPago.intercept(async ({ url }, answer) => {
        if (!url.endsWith("/refunds")) return answer();
        await write(id, { status: SHIPPED });
        return { status: 400, body: {} };
      });
      const response = await advance(id, PAID, CANCELED);
      assert.equal(response.statusCode, 409);
      assert.match(response.json().message, /contestou a cobrança/);
      const order = await row(id);
      assert.equal(order.status, SHIPPED);
      assert.equal(order.payment?.chargedBack, true);
      assert.equal(order.payment?.refundedAt, null);
    });

    test("devolução aceita e não concluída vira log com o pedido", async () => {
      const { id, payment } = await paidOrder();
      shop.mercadoPago.refundsInProcess = true;
      assert.equal((await advance(id, PAID, CANCELED)).statusCode, 200);
      assert.equal(payment.status, "approved");
      const unfinished = () =>
        logged.filter((line) =>
          line.includes("a devolução ainda não foi concluída"),
        );
      assert.deepEqual(unfinished(), []);
      await sweepAll(new Date(Date.now() + 2 * MINUTE));
      assert.equal(unfinished().length, 1);
      assert.ok(unfinished()[0]?.includes(id));
      payment.status = "refunded";
      await sweepAll(new Date(Date.now() + 2 * HOUR));
      assert.equal(unfinished().length, 1);
    });

    test("queda depois da devolução: a varredura termina sozinha", async () => {
      const { id } = await paidOrder();
      const interleaved = interleaveBefore("findOneAndUpdate", () =>
        Promise.reject(new Error("caiu")),
      );
      try {
        const response = await advance(id, PAID, CANCELED);
        assert.equal(response.statusCode, 500);
      } finally {
        interleaved.restore();
      }
      assert.equal((await row(id)).status, PAID);
      await sweepAll(new Date(Date.now() + 2 * MINUTE));
      const order = await row(id);
      assert.equal(order.status, CANCELED);
      assert.ok(order.payment?.refundedAt);
      await expectStock(3, 0);
      await sweepAll(new Date(Date.now() + 3 * MINUTE));
      await expectStock(3, 0);
    });

    test("a consulta é marcada antes de pedir a devolução", async () => {
      const { id } = await paidOrder();
      let marked: Date | null = null;
      shop.mercadoPago.intercept(async (_request, answer) => {
        marked = (await row(id)).nextPaymentCheckAt;
        return answer();
      });
      await advance(id, PAID, CANCELED);
      assert.ok(marked);
    });

    test("clique repetido devolve e cancela uma vez", async () => {
      const { id } = await paidOrder();
      const both = Promise.withResolvers<void>();
      let waiting = 0;
      shop.mercadoPago.intercept(async (_request, answer) => {
        waiting += 1;
        if (waiting === 2) both.resolve();
        await both.promise;
        return answer();
      });
      const responses = await Promise.all([
        advance(id, PAID, CANCELED),
        advance(id, PAID, CANCELED),
      ]);
      for (const response of responses) {
        assert.equal(response.statusCode, 200, response.body);
        assert.equal(response.json().status, CANCELED);
      }
      assert.equal(shop.mercadoPago.refunds.size, 1);
      assert.equal((await row(id)).history.length, 3);
      await expectStock(3, 0);
    });

    test("enviado no meio: anota a devolução e responde 409", async () => {
      const { id } = await paidOrder();
      shop.mercadoPago.intercept(async (_request, answer) => {
        await write(id, { status: SHIPPED });
        return answer();
      });
      const response = await advance(id, PAID, CANCELED);
      assert.equal(response.statusCode, 409);
      assert.match(response.json().message, /^O dinheiro foi devolvido, mas/);
      const order = await row(id);
      assert.equal(order.status, SHIPPED);
      assert.ok(order.payment?.refundedAt);
      await expectStock(2, 1);
    });

    test("sem pagamento gravado, ou já enviado, explica e não devolve", async () => {
      const { id } = await paidOrder();
      await write(id, { payment: null });
      const response = await advance(id, PAID, CANCELED);
      assert.equal(response.statusCode, 409);
      assert.match(response.json().message, /não tem um pagamento/);
      await write(id, { status: SHIPPED });
      const shipped = await advance(id, SHIPPED, CANCELED);
      assert.equal(shipped.statusCode, 409);
      assert.equal(countRequests(REFUNDS), 0);
    });
  });

  test("as integrações dizem só o que está ligado", async () => {
    const response = await shop.api.send("GET", "/integrations");
    assert.deepEqual(response.json(), {
      payments: true,
      freight: false,
      freightSandbox: false,
      email: true,
    });
  });

  test("nem o log nem as respostas mostram chaves ou dados de quem comprou", async () => {
    const order = await shop.placeOrder([product]);
    const payment = shop.mercadoPago.pay(order.id, PRICE);
    const signed = await sendWebhook(shop.app, payment.id, {
      signature: "ts=1,v1=ASSINATURA",
    });
    shop.mercadoPago.intercept(() => ({ status: 500, body: "CORPO" }));
    const responses = [
      signed,
      await sendWebhook(shop.app, payment.id),
      await shop.post("/checkout/orders", shop.orderBody([product])),
      await shop.post(`/checkout/orders/${order.token}/payment`, {}),
    ];
    await sweepAll(new Date(Date.now() + 6 * MINUTE));
    const { flush } = await import("../orders/order-emails.service.js");
    shop.smtp.refuse = true;
    await flush();
    assert.ok(accessLog.includes("/webhooks/mercado-pago"));
    assert.ok(logged.length > 3, logged.join("\n"));
    const output = accessLog + logged.join("\n");
    const errors = responses
      .filter(({ statusCode }) => statusCode >= 400)
      .map(({ body }) => body)
      .join("\n");
    for (const secret of [
      MERCADO_PAGO_TOKEN,
      WEBHOOK_SECRET,
      "ASSINATURA",
      "CORPO",
      order.token,
      "Ana Souza",
      "example.com>",
      "@example.com",
    ]) {
      assert.ok(!output.includes(secret), `log com ${secret}`);
      assert.ok(!errors.includes(secret), `resposta com ${secret}`);
    }
  });
});
