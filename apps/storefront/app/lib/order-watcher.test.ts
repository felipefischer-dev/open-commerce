import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { type TestContext, test } from "node:test";
import { OrderStatus } from "@open-commerce/shared";
import { EXPIRES_AT, orderOf } from "@/testing/fixtures";
import { nextReadDelay } from "./order-polling";
import { createOrderWatcher, type KnownOrder } from "./order-watcher";
import type { OrderReading } from "./types";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const END = Date.parse(EXPIRES_AT);
const OPENED = END - 60 * MINUTE;

function delay(readAt: number, now = readAt, fields = {}): number | null {
  return nextReadDelay({
    order: orderOf(fields),
    openedAt: OPENED,
    readAt,
    now,
  });
}

test("a cada 10 segundos, e a cada 30 depois de 5 minutos", () => {
  assert.equal(delay(OPENED), 10 * SECOND);
  assert.equal(delay(OPENED + 5 * MINUTE - 1), 10 * SECOND);
  assert.equal(delay(OPENED + 5 * MINUTE), 30 * SECOND);
  // A aba ficou escondida: lê assim que aparece.
  assert.equal(delay(OPENED, OPENED + MINUTE), 0);
});

const OVER = END + 17 * MINUTE;

test("lê no fim do prazo e segue devagar enquanto a API aceita o atraso", () => {
  assert.equal(delay(END - 4 * SECOND), 4 * SECOND);
  assert.equal(delay(END - 4 * SECOND, END + MINUTE), 0);
  // Aberta há pouco, mas o prazo já acabou: sem pressa.
  assert.equal(delay(END), 30 * SECOND);
  assert.equal(delay(END + 15 * MINUTE), 30 * SECOND);
  assert.equal(delay(OVER - 4 * SECOND), 4 * SECOND);
  assert.equal(delay(OVER), null);
});

test("a tolerância é a da API", async () => {
  const path = new URL(
    "../../../api/src/services/payments/payments.service.ts",
    import.meta.url,
  );
  const source = await readFile(path, "utf8");
  assert.ok(source.includes("LATE_PAYMENT_MS = 15 * 60_000;"));
});

test("fora da espera do pagamento, não lê", () => {
  for (const status of Object.values(OrderStatus)) {
    const waits = status === OrderStatus.AWAITING_PAYMENT;
    assert.equal(delay(OPENED, OPENED, { status }) !== null, waits, status);
  }
  assert.equal(delay(OPENED, OPENED, { expiresAt: null }), null);
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Aparelho com o relógio 3 horas adiantado. */
function start(t: TestContext) {
  const ahead = 3 * 60 * MINUTE;
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: OPENED + ahead });
  const shown: KnownOrder[] = [];
  const page = { visible: true, reads: 0 };
  let respond: () => Promise<OrderReading> = async () => ({
    order: orderOf(),
    now: Date.now() - ahead,
  });
  const watcher = createOrderWatcher({
    initial: { order: orderOf(), now: OPENED },
    ask: () => {
      page.reads += 1;
      return respond();
    },
    show: (known) => shown.push(known),
    isVisible: () => page.visible,
  });
  const pass = async (ms: number) => {
    t.mock.timers.tick(ms);
    await settle();
  };
  const answer = (next: typeof respond) => {
    respond = next;
  };
  return { watcher, page, shown, pass, answer };
}

test("para de ler quando o pagamento é confirmado", async (t) => {
  const { watcher, page, shown, pass, answer } = start(t);
  watcher.wake();
  await pass(10 * SECOND);
  await pass(10 * SECOND);
  assert.equal(page.reads, 2);
  answer(async () => ({
    order: orderOf({ status: OrderStatus.PAID }),
    now: OPENED + 30 * SECOND,
  }));
  await pass(10 * SECOND);
  assert.equal(shown.at(-1)?.order.status, OrderStatus.PAID);
  await pass(10 * MINUTE);
  assert.equal(page.reads, 3);
});

test("aba escondida não lê; ao voltar, lê uma vez na hora", async (t) => {
  const { watcher, page, pass } = start(t);
  watcher.wake();
  page.visible = false;
  watcher.comeBack();
  await pass(5 * MINUTE);
  assert.equal(page.reads, 0);
  page.visible = true;
  watcher.comeBack();
  watcher.comeBack();
  await pass(0);
  assert.equal(page.reads, 1);
});

test("leitura que falha mantém o pedido e tenta na próxima vez", async (t) => {
  const { watcher, page, shown, pass, answer } = start(t);
  answer(() => Promise.reject(new Error("rede")));
  watcher.wake();
  await pass(10 * SECOND);
  assert.equal(shown.at(-1)?.order.number, 1001);
  await pass(9 * SECOND);
  assert.equal(page.reads, 1);
  await pass(SECOND);
  assert.equal(page.reads, 2);
});

test("o relógio errado do aparelho não vence o pedido antes da hora", async (t) => {
  const { watcher, shown, pass } = start(t);
  watcher.wake();
  await pass(10 * SECOND);
  assert.equal(shown.at(-1)?.now, OPENED + 10 * SECOND);
});

test("fechada a página, a resposta que chega não aparece", async (t) => {
  const { watcher, page, shown, pass } = start(t);
  watcher.refresh();
  watcher.stop();
  await pass(10 * MINUTE);
  assert.equal(page.reads, 1);
  assert.deepEqual(shown, []);
});

test("passada a tolerância, só lê quando a pessoa volta à aba", async (t) => {
  const { watcher, page, shown, pass } = start(t);
  watcher.wake();
  // Uma espera de cada vez: cada leitura marca a seguinte.
  while ((shown.at(-1)?.now ?? 0) < OVER) await pass(10 * SECOND);
  const { reads } = page;
  await pass(60 * MINUTE);
  assert.equal(page.reads, reads);
  watcher.comeBack();
  await pass(0);
  assert.equal(page.reads, reads + 1);
});
