import assert from "node:assert/strict";
import { beforeEach, type TestContext, test } from "node:test";
import { quoted, quoteOf } from "@/testing/fixtures";
import { createQuoter, type QuoteState } from "./quoter";
import { ShopperError } from "./shopper-error";
import type { CheckoutQuote, QuoteInput } from "./types";

interface Call {
  quantity: number | undefined;
  signal: AbortSignal;
  resolve: (quote: CheckoutQuote) => void;
  reject: (error: unknown) => void;
}

let calls: Call[];
let shown: QuoteState[];

function ask(input: QuoteInput, signal: AbortSignal): Promise<CheckoutQuote> {
  const { promise, resolve, reject } = Promise.withResolvers<CheckoutQuote>();
  calls.push({ quantity: input.items[0]?.quantity, signal, resolve, reject });
  return promise;
}

function input(quantity: number): QuoteInput {
  return { items: [quoted("1", { quantity })], destination: null };
}

function answer(subtotalCents: number): CheckoutQuote {
  return quoteOf([], { subtotalCents });
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  calls = [];
  shown = [];
});

/** Já com um orçamento de 100 na tela. */
async function started(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const quoter = createQuoter(ask, (state) => shown.push(state));
  quoter.request(input(1));
  t.mock.timers.tick(0);
  calls[0]?.resolve(answer(100));
  await settle();
  assert.equal(shown.at(-1)?.quote?.subtotalCents, 100);
  return quoter;
}

test("a resposta antiga que demorou não troca a mais nova", async (t) => {
  const quoter = await started(t);
  quoter.request(input(2));
  t.mock.timers.tick(350);
  quoter.request(input(3));
  t.mock.timers.tick(350);
  assert.equal(calls.length, 3);
  calls[2]?.resolve(answer(300));
  await settle();
  calls[1]?.resolve(answer(200));
  await settle();
  assert.equal(shown.at(-1)?.quote?.subtotalCents, 300);
  assert.equal(shown.at(-1)?.loading, false);
  assert.equal(calls[1]?.signal.aborted, true);
});

test("o erro de um pedido antigo também não aparece", async (t) => {
  const quoter = await started(t);
  quoter.request(input(2));
  t.mock.timers.tick(350);
  quoter.request(input(3));
  calls[1]?.reject(new ShopperError(502, "Caiu."));
  await settle();
  assert.equal(shown.at(-1)?.error, null);
  assert.equal(shown.at(-1)?.loading, true);
});

test("cliques seguidos viram um pedido só, com o último valor", async (t) => {
  const quoter = await started(t);
  for (const quantity of [2, 3, 4, 5]) {
    quoter.request(input(quantity));
    t.mock.timers.tick(100);
  }
  assert.equal(calls.length, 1);
  t.mock.timers.tick(250);
  assert.deepEqual(
    calls.map(({ quantity }) => quantity),
    [1, 5],
  );
});

test("enquanto atualiza ou se der erro, o anterior continua", async (t) => {
  const quoter = await started(t);
  quoter.request(input(2));
  assert.equal(shown.at(-1)?.loading, true);
  assert.equal(shown.at(-1)?.quote?.subtotalCents, 100);
  t.mock.timers.tick(350);
  calls[1]?.reject(new ShopperError(502, "Caiu."));
  await settle();
  const { quote, loading, error } = shown.at(-1) ?? {};
  assert.deepEqual(
    [quote?.subtotalCents, loading, error],
    [100, false, "Caiu."],
  );

  quoter.retry();
  assert.equal(shown.at(-1)?.error, null);
  t.mock.timers.tick(0);
  assert.equal(calls[2]?.quantity, 2);
  calls[2]?.resolve(answer(200));
  await settle();
  assert.equal(shown.at(-1)?.quote?.subtotalCents, 200);
});

test("um defeito nosso não mostra o texto dele", async (t) => {
  const quoter = await started(t);
  quoter.request(input(2));
  t.mock.timers.tick(350);
  calls[1]?.reject(new TypeError("x is not a function"));
  await settle();
  assert.match(shown.at(-1)?.error ?? "", /Tente de novo/);
});
