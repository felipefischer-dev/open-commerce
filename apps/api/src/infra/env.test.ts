import assert from "node:assert/strict";
import { test } from "node:test";
import type { PaymentConfig } from "./env.js";

let imports = 0;

/** O env é lido na importação; a consulta na URL força uma leitura nova. */
async function load(token: string, secret: string, storeUrl: string) {
  process.env.MONGODB_URI = "mongodb://localhost/sem-uso";
  process.env.JWT_SECRET = "segredo-so-para-os-testes-da-api-1234";
  process.env.MERCADO_PAGO_ACCESS_TOKEN = token;
  process.env.MERCADO_PAGO_WEBHOOK_SECRET = secret;
  process.env.STORE_URL = storeUrl;
  imports += 1;
  const module: {
    env: { STORE_URL?: string };
    paymentConfig: PaymentConfig | null;
  } = await import(`./env.js?leitura=${imports}`);
  return module;
}

test("pagamento desligado sem as chaves, com ou sem o endereço", async () => {
  assert.equal((await load("", "", "")).paymentConfig, null);
  const { env, paymentConfig } = await load("", "", "https://loja.com/");
  assert.equal(paymentConfig, null);
  assert.equal(env.STORE_URL, "https://loja.com");
});

test("as duas chaves e o endereço ligam o pagamento", async () => {
  const { paymentConfig } = await load("chave", "segredo", "https://loja.com/");
  assert.deepEqual(paymentConfig, {
    accessToken: "chave",
    webhookSecret: "segredo",
    storeUrl: "https://loja.com",
  });
});

test("configuração pela metade diz o que falta", async () => {
  await assert.rejects(
    load("chave", "", "https://loja.com"),
    /Falta: MERCADO_PAGO_WEBHOOK_SECRET\./,
  );
  await assert.rejects(
    load("", "segredo", "https://loja.com"),
    /Falta: MERCADO_PAGO_ACCESS_TOKEN\./,
  );
  await assert.rejects(load("chave", "segredo", ""), /Falta: STORE_URL\./);
  await assert.rejects(load("", "", "loja"), /STORE_URL inválida/);
});
