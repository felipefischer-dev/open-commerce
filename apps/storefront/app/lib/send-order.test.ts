import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { isPaymentUrl } from "./payment-url";
import { isUncertain, sendUntilCreated } from "./send-order";
import { ShopperError, UNCERTAIN_ORDER } from "./shopper-error";
import type { OrderInput, PlacedOrder } from "./types";

const input = { idempotencyKey: "chave" } as OrderInput;
const placed: PlacedOrder = { token: "t", number: 1001, paymentUrl: null };
const creating = new ShopperError(
  409,
  "Seu pedido está sendo criado. Aguarde um instante.",
);

/** Falha com cada erro da lista e depois cria. */
function sender(...errors: Error[]) {
  const keys: string[] = [];
  const send = async (order: OrderInput) => {
    keys.push(order.idempotencyKey);
    const error = errors.shift();
    if (error) throw error;
    return placed;
  };
  return { keys, send };
}

const never = new AbortController().signal;

test("enquanto o pedido está sendo criado, pergunta de novo com a mesma chave", async () => {
  const { keys, send } = sender(creating, creating);
  assert.equal(await sendUntilCreated(send, input, never, [0, 0, 0]), placed);
  assert.deepEqual(keys, ["chave", "chave", "chave"]);
});

test("desiste depois de algumas vezes, e para se a pessoa sair", async () => {
  const { keys, send } = sender(creating, creating, creating, creating);
  await assert.rejects(sendUntilCreated(send, input, never, [0, 0]), creating);
  assert.equal(keys.length, 3);
  const other = sender(creating, creating);
  const signal = AbortSignal.abort();
  await assert.rejects(sendUntilCreated(other.send, input, signal), creating);
  assert.equal(other.keys.length, 1);
});

test("outro erro aparece na hora, sem repetir", async () => {
  for (const error of [
    new ShopperError(409, "O preço mudou."),
    new ShopperError(0, UNCERTAIN_ORDER),
  ]) {
    const { keys, send } = sender(error);
    await assert.rejects(sendUntilCreated(send, input, never, [0]), error);
    assert.equal(keys.length, 1);
  }
});

test("o texto que a espera reconhece é o da API", async () => {
  const path = new URL(
    "../../../api/src/services/checkout/place-order.service.ts",
    import.meta.url,
  );
  assert.ok((await readFile(path, "utf8")).includes(creating.message));
});

test("só a falta de resposta deixa dúvida se o pedido existe", () => {
  assert.ok(isUncertain(new ShopperError(502, UNCERTAIN_ORDER)));
  assert.ok(isUncertain(creating));
  assert.ok(!isUncertain(new ShopperError(409, "O preço mudou.")));
});

test("o navegador só segue para https, ou para a própria máquina", () => {
  for (const url of [
    "https://www.mercadopago.com.br/x",
    "http://127.0.0.1:9/",
  ]) {
    assert.ok(isPaymentUrl(url), url);
  }
  for (const url of [
    null,
    "",
    "/pagar",
    "http://example.com",
    "http://localhost.example.com",
    "javascript:alert(1)",
    "data:text/html,x",
  ]) {
    assert.ok(!isPaymentUrl(url), String(url));
  }
});
