import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, mock, test } from "node:test";
import {
  OrderCancelReason,
  OrderStatus,
  ProductStatus,
} from "@open-commerce/shared";
import { createSigner } from "fast-jwt";
import { Types } from "mongoose";
import { apiClient, productInput } from "../../testing/api-client.js";
import { interleaveBefore } from "../../testing/interleave.js";
import {
  ADDRESS,
  JWT_SECRET,
  type Shop,
  startShop,
  stockOf,
} from "../../testing/shop.js";
import type { ProductDto } from "../products/products.service.js";
import type { OrderDto, OrderPageDto } from "./orders.service.js";

const UNKNOWN_ID = "0".repeat(24);
const PIX = { id: "123", method: "pix", amountCents: 5990 };
const {
  AWAITING_PAYMENT,
  PAID,
  PREPARING,
  READY,
  SHIPPED,
  DELIVERED,
  CANCELED,
} = OrderStatus;

const ADMIN_ROUTES = [
  ["GET", "/delivery-settings"],
  ["PUT", "/delivery-settings"],
  ["GET", "/orders"],
  ["GET", `/orders/${UNKNOWN_ID}`],
  ["PUT", `/orders/${UNKNOWN_ID}/status`],
  ["GET", "/integrations"],
] as const;

describe("pedidos no painel", { concurrency: false }, () => {
  let shop: Shop;
  let tierId: string;
  let sweep: (now?: Date) => Promise<void>;
  let markPaid: (id: string) => Promise<boolean>;

  before(async () => {
    shop = await startShop();
    const { OrdersService } = await import("./orders.service.js");
    sweep = OrdersService.sweep;
    markPaid = (id) => OrdersService.markPaid(id, PIX);
  });

  beforeEach(async () => {
    const settings = await shop.reset();
    tierId = settings.courier.tiers[0]?.id ?? "";
  });

  after(() => shop?.stop());

  function advance(id: string, from: string, to: string, extra: object = {}) {
    return shop.api.send("PUT", `/orders/${id}/status`, { from, to, ...extra });
  }

  async function move(
    id: string,
    from: OrderStatus,
    to: OrderStatus,
    extra: object = {},
  ): Promise<OrderDto> {
    const response = await advance(id, from, to, extra);
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  async function readOrder(id: string): Promise<OrderDto> {
    const response = await shop.api.send("GET", `/orders/${id}`);
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  async function row(id: string) {
    const { OrderModel } = await import("../../models/order.model.js");
    const found = await OrderModel.findById(id).lean();
    assert.ok(found);
    return found;
  }

  /** Altera o banco por fora da API, como uma queda deixaria. */
  async function write(id: string, changes: object): Promise<void> {
    const { OrderModel } = await import("../../models/order.model.js");
    await OrderModel.updateOne({ _id: id }, { $set: changes });
  }

  async function expectStock(
    product: ProductDto,
    stock: number,
    reservations: number,
  ): Promise<void> {
    const { variants } = await shop.readProduct(product.id);
    assert.equal(variants[0]?.stock, stock);
    assert.equal(await shop.countReservations(product.id), reservations);
  }

  /** Passa até do prazo de quem tem página e não pôde ser consultado. */
  const inEightHours = () => new Date(Date.now() + 8 * 60 * 60_000);

  const byCourier = () => ({
    deliveryOptionId: `courier:${tierId}`,
    deliveryPriceCents: 1200,
    address: ADDRESS,
  });

  test("as rotas do painel pedem login de administrador", async () => {
    const token = createSigner({ key: JWT_SECRET })({
      sub: shop.userId,
      role: "customer",
    });
    const customer = apiClient(shop.app, token);
    for (const [method, url] of ADMIN_ROUTES) {
      const visitor = await shop.app.inject({ method, url });
      assert.equal(visitor.statusCode, 401, `${method} ${url}`);
      const other = await customer.send(method, url);
      assert.equal(other.statusCode, 403, `${method} ${url}`);
    }
  });

  test("retirada: do pagamento à entrega, e a reserva sai de vez", async () => {
    const product = await shop.createProduct();
    const { id, token } = await shop.placeOrder([product]);
    assert.equal(await markPaid(id), true);
    assert.equal(await markPaid(id), false);
    assert.ok((await row(id)).paidAt);
    assert.equal((await advance(id, PAID, READY)).statusCode, 409);
    await move(id, PAID, PREPARING);
    assert.equal((await advance(id, PREPARING, SHIPPED)).statusCode, 409);
    await move(id, PREPARING, READY);
    await expectStock(product, 2, 1);
    const delivered = await move(id, READY, DELIVERED);
    assert.deepEqual(
      delivered.history.map(({ status }) => status),
      [AWAITING_PAYMENT, PAID, PREPARING, READY, DELIVERED],
    );
    assert.equal(delivered.expiresAt, null);
    assert.equal(delivered.token, token);
    await expectStock(product, 2, 0);
    assert.equal((await row(id)).stockSettled, true);
    assert.equal((await advance(id, DELIVERED, CANCELED)).statusCode, 409);
  });

  test("envio: o rastreio entra no envio e pode ser corrigido", async () => {
    const product = await shop.createProduct();
    const { id } = await shop.placeOrder([product], byCourier());
    await markPaid(id);
    const early = await advance(id, PAID, PREPARING, { trackingCode: "BR1" });
    assert.equal(early.statusCode, 400);
    await move(id, PAID, PREPARING);
    const long = await advance(id, PREPARING, SHIPPED, {
      trackingCode: "a".repeat(61),
    });
    assert.equal(long.statusCode, 400);
    const sent = await move(id, PREPARING, SHIPPED, { trackingCode: "BR1" });
    assert.equal(sent.trackingCode, "BR1");
    const fixed = await move(id, SHIPPED, SHIPPED, { trackingCode: " BR2 " });
    assert.equal(fixed.trackingCode, "BR2");
    assert.deepEqual(fixed.history, sent.history);
    assert.equal((await advance(id, SHIPPED, SHIPPED)).statusCode, 400);
    const delivered = await move(id, SHIPPED, DELIVERED);
    assert.equal(delivered.trackingCode, "BR2");
  });

  test("cancelar devolve o estoque; pago só com o dinheiro de volta", async () => {
    const product = await shop.createProduct();
    const first = await shop.placeOrder([product]);
    const canceled = await move(first.id, AWAITING_PAYMENT, CANCELED);
    assert.equal(canceled.cancelReason, OrderCancelReason.STORE);
    await expectStock(product, 3, 0);
    assert.equal((await row(first.id)).stockSettled, true);
    assert.equal(await markPaid(first.id), false);

    const second = await shop.placeOrder([product]);
    const skip = await advance(second.id, AWAITING_PAYMENT, PAID);
    assert.equal(skip.statusCode, 409);
    await markPaid(second.id);
    const paid = await advance(second.id, PAID, CANCELED);
    // Esse pagamento não existe no Mercado Pago, que recusa a devolução.
    assert.equal(paid.statusCode, 502);
    assert.equal((await readOrder(second.id)).status, PAID);
    const stale = await advance(second.id, AWAITING_PAYMENT, CANCELED);
    assert.equal(stale.statusCode, 409);
    assert.match(stale.json().message, /^Este pedido mudou\. Recarregue/);
    await expectStock(product, 2, 1);
  });

  test("pedido desconhecido é 404 e situação inválida é 400", async () => {
    const url = `/orders/${UNKNOWN_ID}`;
    assert.equal((await shop.api.send("GET", url)).statusCode, 404);
    assert.equal((await advance(UNKNOWN_ID, PAID, PREPARING)).statusCode, 404);
    assert.equal((await advance(UNKNOWN_ID, PAID, "outra")).statusCode, 400);
  });

  test("a varredura expira só o que venceu", async () => {
    const product = await shop.createProduct();
    const { id, token } = await shop.placeOrder([product]);
    await write(id, { paymentUrl: null });
    const paid = await shop.placeOrder([product]);
    await markPaid(paid.id);
    await sweep();
    assert.equal((await readOrder(id)).status, AWAITING_PAYMENT);
    // O pedido vence exatamente em `expiresAt`.
    await sweep((await row(id)).expiresAt ?? undefined);
    const shown = (await shop.visit(`/checkout/orders/${token}`)).json();
    assert.equal(shown.status, CANCELED);
    assert.equal(shown.cancelReason, OrderCancelReason.PAYMENT_EXPIRED);
    assert.equal(shown.expiresAt, null);
    assert.equal((await readOrder(paid.id)).status, PAID);
    await expectStock(product, 2, 1);
  });

  test("devolver duas vezes e varrer em paralelo devolve uma vez", async () => {
    const product = await shop.createProduct();
    const { id } = await shop.placeOrder([product]);
    await Promise.all([sweep(inEightHours()), sweep(inEightHours())]);
    await expectStock(product, 3, 0);
    const { OrderStockService } = await import("./order-stock.service.js");
    const order = await row(id);
    await Promise.all([
      OrderStockService.release(order),
      OrderStockService.release(order),
    ]);
    await expectStock(product, 3, 0);
    assert.equal((await readOrder(id)).history.length, 2);
  });

  test("cancelar e pagar ao mesmo tempo: só um vence", async () => {
    const product = await shop.createProduct(stockOf(20));
    let stock = 20;
    for (let round = 0; round < 8; round += 1) {
      const { id } = await shop.placeOrder([product]);
      const [canceled, paid] = await Promise.all([
        advance(id, AWAITING_PAYMENT, CANCELED),
        markPaid(id),
      ]);
      assert.notEqual(canceled.statusCode === 200, paid);
      if (paid) stock -= 1;
      assert.equal((await readOrder(id)).status, paid ? PAID : CANCELED);
      await expectStock(product, stock, 20 - stock);
    }
  });

  test("o pagamento que chega entre a leitura e o cancelamento vence", async () => {
    const product = await shop.createProduct();
    const { id } = await shop.placeOrder([product]);
    const interleaved = interleaveBefore("findOneAndUpdate", async () => {
      assert.equal(await markPaid(id), true);
    });
    try {
      const response = await advance(id, AWAITING_PAYMENT, CANCELED);
      assert.ok(interleaved.ran());
      assert.equal(response.statusCode, 409);
    } finally {
      interleaved.restore();
    }
    await expectStock(product, 2, 1);
  });

  test("o pagamento que chega durante a varredura vence", async () => {
    const product = await shop.createProduct();
    const { id } = await shop.placeOrder([product]);
    const interleaved = interleaveBefore("findOneAndUpdate", async () => {
      assert.equal(await markPaid(id), true);
    });
    try {
      await sweep(inEightHours());
      assert.ok(interleaved.ran());
    } finally {
      interleaved.restore();
    }
    const order = await readOrder(id);
    assert.equal(order.status, PAID);
    assert.equal(order.cancelReason, null);
    await expectStock(product, 2, 1);
  });

  test("o formulário aberto antes do cancelamento recebe 409", async () => {
    const product = await shop.createProduct();
    const { id } = await shop.placeOrder([product]);
    const opened = await shop.readProduct(product.id);
    await move(id, AWAITING_PAYMENT, CANCELED);
    const saved = await shop.api.send("PUT", `/products/${product.id}`, {
      ...productInput({ status: ProductStatus.PUBLISHED }),
      ...stockOf(2),
      revision: opened.revision,
    });
    assert.equal(saved.statusCode, 409, saved.body);
    await expectStock(product, 3, 0);
  });

  test("cancelar não reordena a lista de produtos", async () => {
    const product = await shop.createProduct();
    const { id } = await shop.placeOrder([product]);
    await move(id, AWAITING_PAYMENT, CANCELED);
    const { updatedAt } = await shop.readProduct(product.id);
    assert.equal(updatedAt, product.updatedAt);
  });

  test("o painel mostra o contato e a observação", async () => {
    const product = await shop.createProduct();
    const customer = {
      name: "Ana Souza",
      email: "ana@example.com",
      phone: "41987654321",
      document: "52998224725",
    };
    const { id } = await shop.placeOrder([product], {
      customer,
      note: "Portão azul",
    });
    const order = await readOrder(id);
    assert.deepEqual(order.customer, customer);
    assert.equal(order.note, "Portão azul");
  });

  test("devolve a reserva antiga de um pedido que não existe", async () => {
    const product = await shop.createProduct(stockOf(10));
    const { OrderStockService } = await import("./order-stock.service.js");
    const minutesAgo = (minutes: number) =>
      Types.ObjectId.createFromTime(
        Math.floor(Date.now() / 1000) - minutes * 60,
      );
    const reserve = async (orderId: Types.ObjectId, quantity: number) => {
      const variantId = product.variants[0]?.id ?? "";
      const item = { productId: product.id, variantId, quantity };
      assert.ok(
        await OrderStockService.reserve(orderId, { ...item, reserved: true }),
      );
    };
    const placed = await shop.placeOrder([product]);
    // Um pedido antigo que ainda existe fica com a reserva dele.
    const { OrderModel } = await import("../../models/order.model.js");
    const old = minutesAgo(30);
    const { _id, number, ...copy } = await row(placed.id);
    await OrderModel.collection.insertOne({
      ...copy,
      _id: old,
      number: 5000,
      openSlot: 2,
      token: "outro",
      idempotencyKey: "outra",
    });
    await reserve(old, 1);
    await reserve(minutesAgo(11), 3);
    await reserve(minutesAgo(9), 2);
    await expectStock(product, 3, 4);

    await Promise.all([sweep(), sweep()]);
    await expectStock(product, 6, 3);
    // Passado o prazo, a outra também volta; as dos pedidos ficam.
    await sweep(new Date(Date.now() + 2 * 60_000));
    await expectStock(product, 8, 2);
  });

  test("os pedidos do painel não ficam em cache", async () => {
    const { id } = await shop.placeOrder([await shop.createProduct()]);
    for (const response of [
      await shop.api.send("GET", "/orders"),
      await shop.api.send("GET", `/orders/${id}`),
      await advance(id, AWAITING_PAYMENT, CANCELED),
      await shop.visit("/orders"),
    ]) {
      assert.equal(response.headers["cache-control"], "no-store");
    }
  });

  test("queda entre a situação e o estoque: a varredura termina", async () => {
    const product = await shop.createProduct();
    const canceled = await shop.placeOrder([product]);
    const delivered = await shop.placeOrder([product]);
    await write(canceled.id, { status: CANCELED });
    await write(delivered.id, { status: DELIVERED });
    await expectStock(product, 1, 2);
    await Promise.all([sweep(), sweep()]);
    await expectStock(product, 2, 0);
    assert.equal((await row(canceled.id)).stockSettled, true);
    assert.equal((await row(delivered.id)).stockSettled, true);
  });

  test("queda na criação: a varredura devolve depois de dez minutos", async () => {
    const product = await shop.createProduct();
    const { id, token } = await shop.placeOrder([product]);
    await write(id, { placedAt: null, number: null, expiresAt: null });
    assert.equal(
      (await shop.visit(`/checkout/orders/${token}`)).statusCode,
      404,
    );
    assert.equal((await shop.api.send("GET", `/orders/${id}`)).statusCode, 404);
    const page: OrderPageDto = (await shop.api.send("GET", "/orders")).json();
    assert.equal(page.total, 0);

    await sweep();
    await expectStock(product, 2, 1);
    await sweep(new Date(Date.now() + 11 * 60_000));
    await expectStock(product, 3, 0);
    const { OrderModel } = await import("../../models/order.model.js");
    assert.equal(await OrderModel.countDocuments(), 0);
  });

  test("um pedido com problema não segura os outros", async () => {
    const product = await shop.createProduct();
    const broken = await shop.placeOrder([product]);
    const good = await shop.placeOrder([product]);
    const { OrderModel } = await import("../../models/order.model.js");
    // O _id do produto deixa de ser válido e a devolução falha.
    await OrderModel.updateOne(
      { _id: broken.id },
      { $set: { "items.0.productId": "quebrado" } },
    );
    const log = mock.method(console, "error", () => {});
    try {
      await sweep(inEightHours());
      assert.ok(log.mock.callCount() > 0);
    } finally {
      log.mock.restore();
    }
    assert.equal((await readOrder(good.id)).status, CANCELED);
    assert.equal((await row(good.id)).stockSettled, true);
    assert.equal((await row(broken.id)).stockSettled, false);
    await expectStock(product, 2, 1);
  });

  test("produto apagado ou variação removida não travam o pedido", async () => {
    const deleted = await shop.createProduct({ name: "Apagado" });
    const changed = await shop.createProduct({ name: "Mudou" });
    const { id } = await shop.placeOrder([deleted, changed]);
    const removed = await shop.api.send("DELETE", `/products/${deleted.id}`);
    assert.equal(removed.statusCode, 200);
    const { revision } = await shop.readProduct(changed.id);
    const edited = await shop.api.send("PUT", `/products/${changed.id}`, {
      ...productInput({ status: ProductStatus.PUBLISHED }),
      options: [{ name: "Tamanho", values: ["P"] }],
      variants: [
        { optionValues: ["P"], priceCents: null, stock: 9, active: true },
      ],
      revision,
    });
    assert.equal(edited.statusCode, 200, edited.body);

    assert.equal((await readOrder(id)).items.length, 2);
    const canceled = await move(id, AWAITING_PAYMENT, CANCELED);
    assert.deepEqual(
      canceled.items.map(({ name }) => name),
      ["Apagado", "Mudou"],
    );
    await expectStock(changed, 9, 0);
    assert.equal((await row(id)).stockSettled, true);
  });

  test("lista, busca e conta por situação", async () => {
    const product = await shop.createProduct(stockOf(50));
    const customer = (name: string, email: string) => ({
      customer: { name, email, phone: "41987654321", document: "" },
    });
    const ana = await shop.placeOrder([product], {
      ...customer("Ana (Loja)", "ana@example.com"),
    });
    const bia = await shop.placeOrder([product], {
      ...customer("Bia", "bia@example.com"),
      ...byCourier(),
    });
    await markPaid(ana.id);

    const list = async (query = ""): Promise<OrderPageDto> => {
      const response = await shop.api.send("GET", `/orders${query}`);
      assert.equal(response.statusCode, 200, response.body);
      return response.json();
    };
    const ids = (page: OrderPageDto) => page.items.map(({ id }) => id);

    const all = await list("?status=&q=&page=");
    assert.deepEqual(ids(all), [bia.id, ana.id]);
    const { createdAt, ...summary } = all.items[0] ?? {};
    assert.ok(createdAt);
    assert.deepEqual(summary, {
      id: bia.id,
      number: 1002,
      status: AWAITING_PAYMENT,
      customerName: "Bia",
      deliveryMethod: "courier",
      totalCents: 7190,
      itemCount: 1,
    });

    const paid = await list("?status=paid");
    assert.deepEqual(ids(paid), [ana.id]);
    assert.equal(paid.total, 1);
    assert.equal(paid.counts[AWAITING_PAYMENT], 1);
    assert.equal(paid.counts[PAID], 1);
    assert.equal(paid.counts[SHIPPED], 0);

    assert.deepEqual(ids(await list("?q=1001")), [ana.id]);
    assert.deepEqual(ids(await list("?q=BIA%40example")), [bia.id]);
    assert.deepEqual(ids(await list("?q=ana%20(")), [ana.id]);
    assert.deepEqual(ids(await list("?q=.*")), []);
    const searched = await list("?q=bia&status=paid");
    assert.equal(searched.total, 0);
    assert.equal(searched.counts[AWAITING_PAYMENT], 1);
    assert.equal(searched.counts[PAID], 0);
    for (const query of ["?status=outra", "?page=0", "?q=a%00b", "?q=a%0Ab"]) {
      const response = await shop.api.send("GET", `/orders${query}`);
      assert.equal(response.statusCode, 400, query);
    }

    for (let i = 0; i < 19; i += 1) await shop.placeOrder([product]);
    const second = await list("?page=2");
    assert.equal(second.total, 21);
    assert.equal(second.pageCount, 2);
    assert.deepEqual(ids(second), [ana.id]);
  });
});
