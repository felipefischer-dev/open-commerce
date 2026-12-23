import "reflect-metadata";
import assert from "node:assert/strict";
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
import { interleaveBefore } from "../../testing/interleave.js";
import { sendWebhook } from "../../testing/mercado-pago-webhook.js";
import { ADDRESS, type Shop, startShop, stockOf } from "../../testing/shop.js";
import type { ProductDto } from "../products/products.service.js";

const { AWAITING_PAYMENT, PAID, PREPARING, READY, SHIPPED, CANCELED } =
  OrderStatus;
const MINUTE = 60_000;
const SHOP_EMAIL = "loja@example.com";

describe("e-mails do pedido", { concurrency: false }, () => {
  let shop: Shop;
  let product: ProductDto;
  let tierId: string;
  let flush: (now?: Date, signal?: AbortSignal) => Promise<void>;
  let logged: string[] = [];
  let consoleError: ReturnType<typeof silenceConsole>;

  function silenceConsole() {
    return mock.method(console, "error", (line: unknown) => {
      logged.push(String(line));
    });
  }

  before(async () => {
    shop = await startShop({ mail: true });
    ({ flush } = await import("./order-emails.service.js"));
  });

  beforeEach(async () => {
    const settings = await shop.reset();
    tierId = settings.courier.tiers[0]?.id ?? "";
    product = await shop.createProduct(stockOf(20));
    await saveStore({ email: SHOP_EMAIL });
    logged = [];
    consoleError = silenceConsole();
  });

  afterEach(() => consoleError.mock.restore());
  after(() => shop?.stop());

  async function saveStore(changes: object): Promise<void> {
    const { StoreModel } = await import("../../models/store.model.js");
    await StoreModel.updateOne({}, { $set: changes });
  }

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

  async function advance(
    id: string,
    from: OrderStatus,
    to: OrderStatus,
    extra: object = {},
  ): Promise<void> {
    const response = await shop.api.send("PUT", `/orders/${id}/status`, {
      from,
      to,
      ...extra,
    });
    assert.equal(response.statusCode, 200, response.body);
  }

  async function pay(id: string): Promise<void> {
    const { totalCents } = await row(id);
    const payment = shop.mercadoPago.pay(id, totalCents);
    await sendWebhook(shop.app, payment.id);
    assert.equal((await row(id)).status, PAID);
  }

  /** Envia a fila e devolve só o que saiu agora. */
  async function deliver() {
    shop.smtp.emails.length = 0;
    await flush();
    return shop.smtp.emails;
  }

  const customer = {
    name: "Ana Souza",
    email: "ana@example.com",
    phone: "41987654321",
    document: "52998224725",
  };

  test("retirada: recebido, pago, novo pedido e pronto", async () => {
    const { id, token } = await shop.placeOrder([product], { customer });
    const [received, ...others] = await deliver();
    assert.ok(received);
    assert.equal(others.length, 0);
    assert.equal(received.to, customer.email);
    assert.equal(received.subject, "Pedido nº 1001 recebido");
    assert.equal(received.from, "Oficina <pedidos@example.com>");
    const link = `https://loja.example.com/pedido/${token}`;
    for (const body of [received.text, received.html]) {
      assert.ok(body.includes(link), body);
      assert.match(body, /1 × Camiseta: R\$\s59,90/);
      assert.match(body, /Total: R\$\s59,90/);
      assert.match(body, /Retirada na loja/);
      assert.match(body, /Pagar e acompanhar/);
      assert.match(body, /horário de Brasília/);
    }

    await pay(id);
    const [paid, created] = await deliver();
    assert.equal(paid?.to, customer.email);
    assert.equal(paid?.subject, "Pedido nº 1001: pagamento confirmado");
    assert.equal(created?.to, SHOP_EMAIL);
    assert.match(created?.subject ?? "", /^Pedido nº 1001 pago: R\$\s59,90$/);
    assert.match(created?.text ?? "", /Cliente: Ana Souza/);
    assert.ok(!created?.text.includes(customer.document));
    const { env } = await import("../../infra/env.js");
    const adminLink = `${env.ADMIN_ORIGIN}/pedidos/${id}`;
    assert.ok(created?.text.includes(`Abrir o pedido: ${adminLink}`));
    assert.ok(created?.html.includes(`href="${adminLink}">Abrir o pedido<`));
    // E o endereço do painel é só da loja.
    assert.ok(!paid?.raw.includes(env.ADMIN_ORIGIN));
    // O endereço secreto é de quem comprou.
    assert.ok(!created?.raw.includes(token));

    await advance(id, PAID, PREPARING);
    assert.deepEqual(await deliver(), []);
    await advance(id, PREPARING, READY);
    const [ready] = await deliver();
    assert.equal(ready?.subject, "Pedido nº 1001 pronto para retirada");
    assert.match(ready?.text ?? "", /Rua da Loja, 1/);
    assert.deepEqual((await row(id)).emails, []);
  });

  test("envio: o rastreio vai uma vez, e a correção não manda outro", async () => {
    const { id } = await shop.placeOrder([product], {
      deliveryOptionId: `courier:${tierId}`,
      deliveryPriceCents: 1200,
      address: ADDRESS,
    });
    await pay(id);
    await advance(id, PAID, PREPARING);
    await flush();
    await advance(id, PREPARING, SHIPPED, { trackingCode: "BR123" });
    const [shipped] = await deliver();
    assert.equal(shipped?.subject, "Pedido nº 1001 enviado");
    assert.match(shipped?.text ?? "", /Código de rastreio: BR123/);
    assert.match(shipped?.text ?? "", /Entrega: R\$\s12,00/);
    await advance(id, SHIPPED, SHIPPED, { trackingCode: "BR124" });
    assert.deepEqual(await deliver(), []);
  });

  test("cancelado explica o motivo e diz quando o dinheiro voltou", async () => {
    const cases: [OrderCancelReason, boolean, RegExp][] = [
      [OrderCancelReason.PAYMENT_EXPIRED, false, /O prazo para pagar acabou/],
      [OrderCancelReason.STORE, false, /A loja cancelou/],
      [OrderCancelReason.STORE, true, /A loja cancelou/],
      [OrderCancelReason.REFUNDED, true, /O pagamento foi devolvido/],
    ];
    for (const [cancelReason, refunded, reason] of cases) {
      const { id } = await shop.placeOrder([product]);
      await flush();
      const at = new Date();
      await write(id, {
        status: CANCELED,
        cancelReason,
        payment: refunded
          ? { id: "1", amountCents: 5990, paidAt: at, refundedAt: at }
          : null,
        emails: [{ kind: OrderEmailKind.CANCELED, attempts: 0, nextAt: at }],
      });
      const [canceled] = await deliver();
      assert.match(canceled?.subject ?? "", /cancelado$/);
      assert.match(canceled?.text ?? "", reason);
      assert.equal(
        /devolução de R\$\s59,90/.test(canceled?.text ?? ""),
        refunded,
      );
    }
  });

  test("cancelar pelo painel e vencer põem o aviso na fila", async () => {
    const { id } = await shop.placeOrder([product]);
    await flush();
    await advance(id, AWAITING_PAYMENT, CANCELED);
    const [canceled] = await deliver();
    assert.match(canceled?.text ?? "", /A loja cancelou/);
  });

  test("loja sem e-mail não recebe, e o aviso sai da fila", async () => {
    await saveStore({ email: "" });
    const { id } = await shop.placeOrder([product]);
    await pay(id);
    const sent = await deliver();
    assert.equal(sent.length, 1);
    assert.ok(sent.every(({ to }) => to !== SHOP_EMAIL && to !== ""));
    assert.deepEqual((await row(id)).emails, []);
  });

  test("nada do que a pessoa ou a loja escreve vira HTML ou cabeçalho", async () => {
    const attack = `<img src=x onerror="alert(1)">&'`;
    await saveStore({ name: `Loja\r\nBcc: outro@example.com ${attack}` });
    const strange = await shop.createProduct({ name: `Bolo ${attack}` });
    const { id } = await shop.placeOrder([strange], {
      customer: { ...customer, name: `Ana\r\nBcc: x@example.com ${attack}` },
      note: `Linha 1\n${attack}`,
    });
    const sent = [...(await deliver())];
    await pay(id);
    sent.push(...(await deliver()));
    assert.equal(sent.length, 3);
    for (const { html, raw } of sent) {
      assert.ok(!html.includes("<img"), html);
      assert.ok(
        html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"),
      );
      const [head = ""] = raw.split("\r\n\r\n");
      assert.doesNotMatch(head, /^Bcc:/im);
    }
    assert.equal(
      shop.smtp.commands.filter((command) => /^RCPT/i.test(command)).length,
      3,
    );
    // O texto livre de quem comprou só vai para a loja.
    const toBuyer = sent.filter(({ to }) => to === customer.email);
    assert.equal(toBuyer.length, 2);
    for (const { text } of toBuyer) assert.doesNotMatch(text, /Ana|Linha 1/);
    const toShop = sent.find(({ to }) => to === SHOP_EMAIL);
    assert.match(toShop?.text ?? "", /Observação: Linha 1/);
  });

  test("a falha espera cinco minutos e desiste na quinta", async () => {
    const { id } = await shop.placeOrder([product], { customer });
    shop.smtp.refuse = true;
    const start = Date.now();
    const at = (minutes: number) => new Date(start + minutes * MINUTE);
    await flush(at(0));
    const [waiting] = (await row(id)).emails;
    assert.equal(waiting?.attempts, 1);
    assert.deepEqual(waiting?.nextAt, at(5));
    await flush(at(4.9));
    assert.equal((await row(id)).emails[0]?.attempts, 1);
    for (const minutes of [5, 10, 15]) await flush(at(minutes));
    assert.equal((await row(id)).emails[0]?.attempts, 4);
    await flush(at(20));
    assert.deepEqual((await row(id)).emails, []);
    assert.equal(
      logged.at(-1),
      `Desistência do e-mail received do pedido ${id}`,
    );
    assert.equal(logged.length, 6);
    assert.doesNotMatch(logged.join("\n"), /example\.com|Ana/);
  });

  test("depois da falha, a nova tentativa entrega", async () => {
    const { id } = await shop.placeOrder([product]);
    shop.smtp.refuse = true;
    await flush();
    shop.smtp.refuse = false;
    await flush(new Date(Date.now() + 6 * MINUTE));
    assert.equal(shop.smtp.emails.length, 1);
    assert.deepEqual((await row(id)).emails, []);
  });

  test("queda na última tentativa: sai da fila sem mandar de novo", async () => {
    const { id } = await shop.placeOrder([product]);
    await write(id, { "emails.0.attempts": 5 });
    assert.deepEqual(await deliver(), []);
    assert.deepEqual((await row(id)).emails, []);
  });

  test("não manda o que o pedido já desmentiu", async () => {
    const queue = (...kinds: OrderEmailKind[]) => {
      const at = new Date();
      return kinds.map((kind) => ({
        kind,
        queuedAt: at,
        attempts: 1,
        nextAt: at,
      }));
    };
    const { id } = await shop.placeOrder([product]);
    const { RECEIVED, PAID, NEW_ORDER, READY, SHIPPED } = OrderEmailKind;
    await write(id, {
      status: CANCELED,
      cancelReason: OrderCancelReason.STORE,
      emails: queue(
        RECEIVED,
        PAID,
        NEW_ORDER,
        READY,
        SHIPPED,
        OrderEmailKind.CANCELED,
      ),
    });
    const sent = await deliver();
    assert.deepEqual(
      sent.map(({ subject }) => subject),
      ["Pedido nº 1001 cancelado"],
    );
    assert.deepEqual((await row(id)).emails, []);

    // "Pague até lá" não faz sentido depois de pago.
    await write(id, { status: OrderStatus.PAID, emails: queue(RECEIVED) });
    assert.deepEqual(await deliver(), []);
    assert.deepEqual((await row(id)).emails, []);
  });

  test("o que passou de um dia na fila sai sem ser enviado", async () => {
    const { id } = await shop.placeOrder([product]);
    const [email] = (await row(id)).emails;
    assert.ok(email);
    const day = 24 * 60 * MINUTE;
    // Mesmo com uma tentativa recente.
    await write(id, {
      "emails.0.queuedAt": new Date(Date.now() - day - MINUTE),
    });
    assert.deepEqual(await deliver(), []);
    assert.deepEqual((await row(id)).emails, []);
    assert.ok(logged.at(-1)?.includes(id));
    assert.doesNotMatch(logged.join("\n"), /example\.com/);

    await write(id, {
      emails: [{ ...email, queuedAt: new Date(Date.now() - day + MINUTE) }],
    });
    assert.equal((await deliver()).length, 1);
  });

  test("ao desligar, termina o e-mail atual e não pega outro", async () => {
    for (let i = 0; i < 3; i += 1) await shop.placeOrder([product]);
    const stopping = new AbortController();
    shop.smtp.onEmail = () => stopping.abort();
    await flush(new Date(), stopping.signal);
    assert.equal(shop.smtp.emails.length, 1);
    const { OrderModel } = await import("../../models/order.model.js");
    const left = await OrderModel.find({ "emails.attempts": 0 }).lean();
    assert.equal(left.length, 2);
  });

  test("envios ao mesmo tempo não repetem nenhum", async () => {
    for (let i = 0; i < 6; i += 1) await shop.placeOrder([product]);
    const total = 6;
    await Promise.all([flush(), flush(), flush(), flush()]);
    assert.equal(shop.smtp.emails.length, total);
    assert.equal(new Set(shop.smtp.emails.map(({ to }) => to)).size, total);
  });

  test("outro envio entre a leitura e a vez leva o e-mail", async () => {
    await shop.placeOrder([product]);
    const interleaved = interleaveBefore("findOneAndUpdate", () => flush());
    try {
      await flush();
      assert.ok(interleaved.ran());
    } finally {
      interleaved.restore();
    }
    assert.equal(shop.smtp.emails.length, 1);
  });
});
