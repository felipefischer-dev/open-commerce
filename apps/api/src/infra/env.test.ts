import assert from "node:assert/strict";
import { test } from "node:test";
import type { FreightConfig, MailConfig, PaymentConfig } from "./env.js";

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

const FREIGHT_OFF = {
  MELHOR_ENVIO_TOKEN: "",
  MELHOR_ENVIO_EMAIL: "",
  MELHOR_ENVIO_SANDBOX: "",
};
const MAIL_OFF = {
  SMTP_HOST: "",
  SMTP_FROM: "",
  SMTP_PORT: "",
  SMTP_USER: "",
  SMTP_PASSWORD: "",
};

async function loadWith(
  variables: Record<string, string>,
  storeUrl = "https://loja.com",
): Promise<{
  freightConfig: FreightConfig | null;
  mailConfig: MailConfig | null;
}> {
  Object.assign(process.env, FREIGHT_OFF, MAIL_OFF, variables);
  await load("", "", storeUrl);
  return import(`./env.js?leitura=${imports}`);
}

test("Melhor Envio: a chave e o e-mail juntos, com ou sem o sandbox", async () => {
  assert.equal((await loadWith({})).freightConfig, null);
  assert.equal(
    (await loadWith({ MELHOR_ENVIO_SANDBOX: "true" })).freightConfig,
    null,
  );
  const keys = {
    MELHOR_ENVIO_TOKEN: "chave",
    MELHOR_ENVIO_EMAIL: "contato@loja.com",
  };
  assert.deepEqual((await loadWith(keys)).freightConfig, {
    token: "chave",
    sandbox: false,
    userAgent: "Open Commerce (contato@loja.com)",
  });
  const sandbox = await loadWith({ ...keys, MELHOR_ENVIO_SANDBOX: "true" });
  assert.equal(sandbox.freightConfig?.sandbox, true);

  await assert.rejects(
    loadWith({ ...keys, MELHOR_ENVIO_TOKEN: "" }),
    /Falta: MELHOR_ENVIO_TOKEN\./,
  );
  await assert.rejects(
    loadWith({ ...keys, MELHOR_ENVIO_EMAIL: "" }),
    /Falta: MELHOR_ENVIO_EMAIL\./,
  );
  await assert.rejects(
    loadWith({ ...keys, MELHOR_ENVIO_SANDBOX: "sim" }),
    /MELHOR_ENVIO_SANDBOX aceita true ou false/,
  );
  await assert.rejects(
    loadWith({ ...keys, MELHOR_ENVIO_EMAIL: "contato" }),
    /MELHOR_ENVIO_EMAIL inválido/,
  );
});

test("SMTP: TLS conforme a porta e o servidor", async () => {
  assert.equal((await loadWith({ SMTP_PORT: "587" })).mailConfig, null);
  const keys = { SMTP_HOST: "smtp.loja.com", SMTP_FROM: "pedidos@loja.com" };
  assert.deepEqual((await loadWith(keys)).mailConfig, {
    host: "smtp.loja.com",
    port: 587,
    implicitTls: false,
    requireStartTls: true,
    auth: null,
    from: "pedidos@loja.com",
    storeUrl: "https://loja.com",
  });
  const cases: [Record<string, string>, boolean, boolean][] = [
    [{ SMTP_PORT: "465" }, true, false],
    [{ SMTP_PORT: "2525" }, false, true],
    [{ SMTP_HOST: "localhost", SMTP_PORT: "25" }, false, false],
    [{ SMTP_HOST: "127.0.0.1" }, false, false],
    [{ SMTP_HOST: "127.0.0.1.loja.com" }, false, true],
    [{ SMTP_HOST: "localhost.loja.com" }, false, true],
  ];
  for (const [changes, implicitTls, requireStartTls] of cases) {
    const { mailConfig } = await loadWith({ ...keys, ...changes });
    assert.equal(mailConfig?.implicitTls, implicitTls, changes.SMTP_HOST);
    assert.equal(
      mailConfig?.requireStartTls,
      requireStartTls,
      changes.SMTP_HOST,
    );
  }
  const login = { SMTP_USER: "usuario", SMTP_PASSWORD: "senha" };
  assert.deepEqual((await loadWith({ ...keys, ...login })).mailConfig?.auth, {
    user: "usuario",
    password: "senha",
  });
});

test("SMTP pela metade diz o que falta, sem mostrar a senha", async () => {
  const keys = { SMTP_HOST: "smtp.loja.com", SMTP_FROM: "pedidos@loja.com" };
  const cases: [Record<string, string>, string, RegExp][] = [
    [{ SMTP_HOST: keys.SMTP_HOST }, "https://loja.com", /Falta: SMTP_FROM\./],
    [{ SMTP_FROM: keys.SMTP_FROM }, "https://loja.com", /Falta: SMTP_HOST\./],
    [keys, "", /Falta: STORE_URL\./],
    [
      { ...keys, SMTP_USER: "usuario" },
      "https://loja.com",
      /Falta: SMTP_PASSWORD\./,
    ],
    [
      { ...keys, SMTP_PASSWORD: "SENHA" },
      "https://loja.com",
      /Falta: SMTP_USER\./,
    ],
    [{ ...keys, SMTP_PORT: "abc" }, "https://loja.com", /SMTP_PORT inválida/],
    [
      { ...keys, SMTP_FROM: "Loja <pedidos@loja.com>" },
      "https://loja.com",
      /SMTP_FROM inválido/,
    ],
  ];
  for (const [variables, storeUrl, message] of cases) {
    await assert.rejects(loadWith(variables, storeUrl), (error) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, message);
      assert.doesNotMatch(error.message, /SENHA/);
      return true;
    });
  }
});
