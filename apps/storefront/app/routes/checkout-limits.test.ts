import assert from "node:assert/strict";
import { type ChildProcess, fork } from "node:child_process";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { DeliveryMethod } from "@open-commerce/shared";
import { EMPTY_FORM, toOrderInput } from "@/lib/checkout-form";
import { newKey } from "@/lib/order-attempt";
import type { CheckoutQuote, OrderInput, PlacedOrder } from "@/lib/types";
import type { TestApi, TestProduct } from "@/testing/api-types";
import type { Route as QuoteRoute } from "./+types/cart-quote";
import type { Route as PaymentRoute } from "./+types/order-payment";
import type { Route as StatusRoute } from "./+types/order-status";
import type { Route as PlaceRoute } from "./+types/place-order";
import type { Route } from "./+types/postal-code";
import { action } from "./cart-quote";
import { action as openPayment } from "./order-payment";
import { loader as readStatus } from "./order-status";
import { action as placeOrder } from "./place-order";
import { loader } from "./postal-code";

/** O mesmo limite que a API usa nas buscas de CEP. */
const LIMIT = 60;
let api: ChildProcess;
let product: TestProduct;

before(async () => {
  api = fork(
    fileURLToPath(new URL("../testing/api-process.ts", import.meta.url)),
    {
      cwd: fileURLToPath(new URL("../../../api", import.meta.url)),
      execArgv: ["--import", "tsx"],
      // Na instalação, a loja chega por uma rede privada; aqui, pelo loopback.
      env: { ...process.env, TRUST_PROXY: "loopback,uniquelocal" },
    },
  );
  const [ready]: TestApi[] = await Promise.race([
    once(api, "message"),
    once(api, "exit").then(() => {
      throw new Error("A API de teste não subiu");
    }),
  ]);
  assert.ok(ready);
  product = ready.product;
  process.env.API_URL = ready.url;
});

after(async () => {
  if (!api?.connected) return;
  api.disconnect();
  await once(api, "exit");
});

/** A API de teste não alcança o ViaCEP: o 502 conta como uma busca feita. */
async function search(forwardedFor: string): Promise<number> {
  const request = new Request("http://loja.test/cep/80010000", {
    headers: { "x-forwarded-for": forwardedFor },
  });
  const args = { request, params: { postalCode: "80010000" } };
  return (await loader(args as Route.LoaderArgs)).status;
}

test("cada pessoa tem o seu limite, e um endereço forjado não escapa", async () => {
  for (let count = 0; count < LIMIT; count += 1) {
    // Quem forja troca o começo a cada busca; o nginx põe o verdadeiro no fim.
    assert.equal(await search(`198.51.100.${count}, 203.0.113.7`), 502);
  }
  assert.equal(await search("203.0.113.7"), 429);
  assert.equal(await search("198.51.100.200, 203.0.113.7"), 429);
  assert.equal(await search("203.0.113.8"), 502);
});

function post(body: unknown): Request {
  return new Request("http://loja.test/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function quote(items: unknown[]): Promise<CheckoutQuote> {
  const request = post({ items, destination: null });
  const args = { request, params: {} } as QuoteRoute.ActionArgs;
  const response = await action(args);
  assert.equal(response.status, 200);
  return response.json();
}

function place(input: OrderInput): Promise<Response> {
  const args = { request: post(input), params: {} } as PlaceRoute.ActionArgs;
  return placeOrder(args);
}

test("a API de verdade aceita o orçamento que a loja manda", async () => {
  assert.equal((await quote([])).enabled, true);
});

test("do orçamento ao pedido, na API de verdade: repetir não cria outro", async () => {
  const { slug, variants, priceCents } = product;
  const quoted = await quote([
    { slug, variantId: variants[0]?.id, quantity: 2 },
  ]);
  const pickup = quoted.deliveryOptions.find(
    ({ method }) => method === DeliveryMethod.PICKUP,
  );
  assert.ok(pickup);
  const form = {
    ...EMPTY_FORM,
    name: "Marina Duarte",
    email: "marina@example.com",
    phone: "(41) 98888-7777",
  };
  const input: OrderInput = {
    ...toOrderInput(form, pickup, quoted),
    idempotencyKey: newKey(),
  };
  const first = await place(input);
  assert.equal(first.status, 200, await first.clone().text());
  const placed: PlacedOrder = await first.json();
  assert.deepEqual(await (await place(input)).json(), placed);

  const other = await place({ ...input, idempotencyKey: newKey() });
  // Havia 3 no estoque, e o primeiro pedido segurou 2.
  assert.equal(other.status, 409);
  assert.match((await other.json()).message, /não está mais disponível/);

  const params = { token: placed.token };
  const request = new Request("http://loja.test/");
  const read = await readStatus({ request, params } as StatusRoute.LoaderArgs);
  const { order } = await read.json();
  assert.equal(order.number, placed.number);
  assert.equal(order.totalCents, priceCents * 2);

  const args = { request: post({}), params } as PaymentRoute.ActionArgs;
  const payment = await openPayment(args);
  assert.equal(payment.status, 200);
  assert.equal((await payment.json()).paymentUrl, placed.paymentUrl);
});
