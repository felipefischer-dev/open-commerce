import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { inspect } from "node:util";
import { HttpError } from "../../utils/errors.js";
import {
  type FakeMercadoPago,
  type FakeReply,
  type FakeRequest,
  startFakeMercadoPago,
} from "./fake-mercado-pago.js";
import {
  type CheckoutPageInput,
  createCheckoutPage,
  findPayments,
  GatewayPaymentStatus,
  isWebhookSignatureValid,
  type MercadoPagoConfig,
  readPayment,
  refundPayment,
} from "./mercado-pago.js";

const TOKEN = "APP_USR-token-secreto-123";
const BODY_SECRET = "corpo-que-nao-pode-vazar";
/** Curto, porque o erro do JSON.parse cita só os primeiros caracteres. */
const BODY_PREFIX = BODY_SECRET.slice(0, 6);
const UNAVAILABLE = "O Mercado Pago não respondeu. Tente de novo em instantes.";
const KEYS_REFUSED =
  "O Mercado Pago recusou as chaves da loja. Confira o Access Token.";
const REQUEST_REFUSED = "O Mercado Pago recusou o pedido de pagamento.";

const input: CheckoutPageInput = {
  reference: "pedido_1-abc",
  items: [
    { id: "v1", title: "Camiseta P", quantity: 2, unitPriceCents: 1990 },
    { id: "frete", title: "Frete", quantity: 1, unitPriceCents: 1005 },
  ],
  payer: { name: "Ana Souza", email: "ana@exemplo.com.br" },
  returnUrl: "https://loja.exemplo.com.br/pedido/abc",
  notificationUrl: "https://api.exemplo.com.br/webhooks/mercado-pago",
  expiresAt: new Date("2030-01-02T03:04:05.678Z"),
};

const page = {
  id: "123-preferencia",
  init_point: "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123",
  sandbox_init_point: "https://sandbox.mercadopago.com.br/nao-usar",
};

function payment(overrides: Record<string, unknown> = {}) {
  return {
    id: 987654321,
    external_reference: input.reference,
    status: "approved",
    status_detail: "accredited",
    transaction_amount: 19.9,
    transaction_amount_refunded: 0,
    payment_type_id: "credit_card",
    payment_method_id: "visa",
    currency_id: "BRL",
    live_mode: true,
    ...overrides,
  };
}

describe("cliente do Mercado Pago", { concurrency: false }, () => {
  let fake: FakeMercadoPago;
  let config: MercadoPagoConfig;

  before(async () => {
    fake = await startFakeMercadoPago();
    config = { accessToken: TOKEN, baseUrl: fake.url };
  });
  after(() => fake.stop());
  beforeEach(() => {
    fake.requests.length = 0;
  });

  function onlyRequest(): FakeRequest {
    assert.equal(fake.requests.length, 1);
    const [request] = fake.requests;
    assert.ok(request);
    return request;
  }

  /** Confere a recusa e que nem o erro nem a causa contam segredos. */
  async function expect502(
    run: () => Promise<unknown>,
    message: string,
  ): Promise<HttpError> {
    try {
      await run();
    } catch (error) {
      assert.ok(error instanceof HttpError);
      assert.equal(error.statusCode, 502);
      assert.equal(error.message, message);
      const everything = inspect(error, { depth: null, showHidden: true });
      for (const secret of [
        TOKEN,
        BODY_PREFIX,
        input.payer.name,
        input.payer.email,
      ]) {
        assert.ok(!everything.includes(secret), `vazou: ${secret}`);
      }
      return error;
    }
    assert.fail("a chamada não lançou");
  }

  const operations: { name: string; run: () => Promise<unknown> }[] = [
    { name: "criar a página", run: () => createCheckoutPage(config, input) },
    { name: "ler o pagamento", run: () => readPayment(config, "1") },
    {
      name: "buscar os pagamentos",
      run: () => findPayments(config, input.reference),
    },
    { name: "devolver", run: () => refundPayment(config, "1", "chave") },
  ];

  describe("página de pagamento", () => {
    test("manda o corpo e os cabeçalhos exatos e devolve o init_point", async () => {
      fake.reply({ status: 201, body: page });
      const startedAt = Date.now();
      const created = await createCheckoutPage(config, input);
      const finishedAt = Date.now();

      assert.deepEqual(created, { id: page.id, url: page.init_point });
      const request = onlyRequest();
      assert.equal(request.method, "POST");
      assert.equal(request.url, "/checkout/preferences");
      assert.equal(request.headers.authorization, `Bearer ${TOKEN}`);
      assert.equal(request.headers["content-type"], "application/json");

      const { expiration_date_from: from, ...body } = JSON.parse(request.body);
      assert.deepEqual(body, {
        items: [
          {
            id: "v1",
            title: "Camiseta P",
            quantity: 2,
            unit_price: 19.9,
            currency_id: "BRL",
          },
          {
            id: "frete",
            title: "Frete",
            quantity: 1,
            unit_price: 10.05,
            currency_id: "BRL",
          },
        ],
        payer: { name: "Ana Souza", email: "ana@exemplo.com.br" },
        external_reference: "pedido_1-abc",
        back_urls: {
          success: input.returnUrl,
          pending: input.returnUrl,
          failure: input.returnUrl,
        },
        auto_return: "approved",
        notification_url: input.notificationUrl,
        payment_methods: {
          excluded_payment_types: [{ id: "ticket" }, { id: "atm" }],
        },
        expires: true,
        expiration_date_to: "2030-01-02T03:04:05.678+00:00",
      });
      assert.match(from, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}\+00:00$/);
      const fromMs = Date.parse(from);
      assert.ok(fromMs >= startedAt && fromMs <= finishedAt);
    });

    test("sem endereço de aviso, omite o aviso e a volta automática", async () => {
      fake.reply({ status: 201, body: page });
      await createCheckoutPage(config, { ...input, notificationUrl: null });
      const body = JSON.parse(onlyRequest().body);
      assert.ok(!("notification_url" in body));
      assert.ok(!("auto_return" in body));
      assert.equal(body.back_urls.success, input.returnUrl);
    });

    for (const [cents, reais] of [
      [1990, "19.9"],
      [1005, "10.05"],
      [29, "0.29"],
      [10_000_000, "100000"],
    ] as const) {
      test(`${cents} centavos viram ${reais} no texto do JSON`, async () => {
        fake.reply({ body: page });
        await createCheckoutPage(config, {
          ...input,
          items: [
            { id: "v1", title: "Item", quantity: 1, unitPriceCents: cents },
          ],
        });
        assert.ok(onlyRequest().body.includes(`"unit_price":${reais},`));
      });
    }

    test("recusa referência fora do formato sem chamar o servidor", async () => {
      for (const reference of ["", "a b", "ação", "a".repeat(65)]) {
        await expect502(
          () => createCheckoutPage(config, { ...input, reference }),
          REQUEST_REFUSED,
        );
      }
      assert.equal(fake.requests.length, 0);
    });

    test("recusa resposta sem init_point ou com endereço que não é https", async () => {
      for (const init_point of [
        undefined,
        "",
        "javascript:alert(1)",
        "http://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123",
      ]) {
        fake.reply({ body: { ...page, init_point } });
        await expect502(() => createCheckoutPage(config, input), UNAVAILABLE);
      }
    });
  });

  describe("leitura do pagamento", () => {
    test("manda o pedido certo e converte a resposta", async () => {
      fake.reply({ body: payment() });
      assert.deepEqual(await readPayment(config, "987654321"), {
        id: "987654321",
        reference: input.reference,
        status: GatewayPaymentStatus.APPROVED,
        amountCents: 1990,
        refundedCents: 0,
        method: "credit_card",
      });
      const request = onlyRequest();
      assert.equal(request.method, "GET");
      assert.equal(request.url, "/v1/payments/987654321");
      assert.equal(request.headers.authorization, `Bearer ${TOKEN}`);
      assert.equal(request.body, "");
    });

    for (const [reais, cents] of [
      [19.9, 1990],
      [10.05, 1005],
      [0.29, 29],
      [100_000, 10_000_000],
    ] as const) {
      test(`${reais} reais viram ${cents} centavos`, async () => {
        fake.reply({ body: payment({ transaction_amount: reais }) });
        const read = await readPayment(config, "1");
        assert.equal(read?.amountCents, cents);
      });
    }

    for (const [status, expected] of [
      ["pending", GatewayPaymentStatus.PENDING],
      ["approved", GatewayPaymentStatus.APPROVED],
      ["authorized", GatewayPaymentStatus.PENDING],
      ["in_process", GatewayPaymentStatus.PENDING],
      ["in_mediation", GatewayPaymentStatus.PENDING],
      ["rejected", GatewayPaymentStatus.REJECTED],
      ["cancelled", GatewayPaymentStatus.REJECTED],
      ["refunded", GatewayPaymentStatus.REFUNDED],
      ["charged_back", GatewayPaymentStatus.CHARGED_BACK],
      ["situacao_nova", GatewayPaymentStatus.PENDING],
      ["APPROVED", GatewayPaymentStatus.PENDING],
    ] as const) {
      test(`situação ${status} vira ${expected}`, async () => {
        fake.reply({ body: payment({ status }) });
        assert.equal((await readPayment(config, "1"))?.status, expected);
      });
    }

    test("devolução parcial continua aprovada, com o valor devolvido", async () => {
      fake.reply({ body: payment({ transaction_amount_refunded: 10.05 }) });
      const read = await readPayment(config, "1");
      assert.equal(read?.status, GatewayPaymentStatus.APPROVED);
      assert.equal(read?.amountCents, 1990);
      assert.equal(read?.refundedCents, 1005);
    });

    test("Pix aparece como pix, e não como transferência", async () => {
      fake.reply({
        body: payment({
          payment_type_id: "bank_transfer",
          payment_method_id: "pix",
        }),
      });
      assert.equal((await readPayment(config, "1"))?.method, "pix");
    });

    test("aceita id em texto e campos vazios de um pagamento de fora da loja", async () => {
      fake.reply({
        body: payment({
          id: "55",
          external_reference: null,
          transaction_amount_refunded: null,
          payment_type_id: null,
          payment_method_id: null,
        }),
      });
      assert.deepEqual(await readPayment(config, "55"), {
        id: "55",
        reference: "",
        status: GatewayPaymentStatus.APPROVED,
        amountCents: 1990,
        refundedCents: 0,
        method: "",
      });
    });

    test("moeda estrangeira ou ausente é erro", async () => {
      for (const currency_id of ["ARS", "USD", undefined]) {
        fake.reply({ body: payment({ currency_id }) });
        await expect502(() => readPayment(config, "1"), UNAVAILABLE);
      }
    });

    test("404 devolve null", async () => {
      fake.reply({ status: 404, body: { message: "Payment not found" } });
      assert.equal(await readPayment(config, "1"), null);
    });

    test("id que não é número nunca chega ao servidor", async () => {
      for (const id of ["1/../../x", "..", "", "1?a=b", "1#x", "%2e%2e", "1\n"])
        assert.equal(await readPayment(config, id), null);
      assert.equal(fake.requests.length, 0);
    });
  });

  describe("busca por pedido", () => {
    test("manda a referência e converte cada resultado", async () => {
      fake.reply({
        body: {
          paging: { total: 2, limit: 30, offset: 0 },
          results: [
            payment({ id: 1, status: "rejected" }),
            payment({ id: "2" }),
          ],
        },
      });
      const found = await findPayments(config, input.reference);
      assert.deepEqual(
        found.map(({ id, status }) => [id, status]),
        [
          ["1", GatewayPaymentStatus.REJECTED],
          ["2", GatewayPaymentStatus.APPROVED],
        ],
      );
      const request = onlyRequest();
      assert.equal(request.method, "GET");
      assert.equal(
        request.url,
        "/v1/payments/search?external_reference=pedido_1-abc&limit=100",
      );
      assert.equal(request.headers.authorization, `Bearer ${TOKEN}`);
    });

    test("resultado além da página é erro, e não pedido sem pagamento", async () => {
      fake.reply({
        body: {
          paging: { total: 2, limit: 1, offset: 0 },
          results: [payment({ status: "rejected" })],
        },
      });
      await expect502(() => findPayments(config, input.reference), UNAVAILABLE);
    });

    test("sem pagamento devolve lista vazia", async () => {
      fake.reply({ body: { results: [] } });
      assert.deepEqual(await findPayments(config, input.reference), []);
    });

    test("descarta pagamento de outro pedido", async () => {
      fake.reply({
        body: {
          results: [
            payment({ external_reference: "outro" }),
            payment({ external_reference: null }),
          ],
        },
      });
      assert.deepEqual(await findPayments(config, input.reference), []);
    });

    test("referência fora do formato não busca nada", async () => {
      assert.deepEqual(await findPayments(config, ""), []);
      assert.deepEqual(await findPayments(config, "a&limit=1"), []);
      assert.equal(fake.requests.length, 0);
    });

    test("moeda estrangeira em um resultado é erro", async () => {
      fake.reply({
        body: { results: [payment(), payment({ currency_id: "ARS" })] },
      });
      await expect502(() => findPayments(config, input.reference), UNAVAILABLE);
    });
  });

  describe("devolução", () => {
    test("manda corpo vazio e a chave de idempotência", async () => {
      fake.reply({ status: 201, body: { id: 7, status: "approved" } });
      assert.equal(
        await refundPayment(config, "987654321", "devolucao-1"),
        undefined,
      );
      const request = onlyRequest();
      assert.equal(request.method, "POST");
      assert.equal(request.url, "/v1/payments/987654321/refunds");
      assert.equal(request.body, "{}");
      assert.equal(request.headers["x-idempotency-key"], "devolucao-1");
      assert.equal(request.headers["content-type"], "application/json");
      assert.equal(request.headers.authorization, `Bearer ${TOKEN}`);
    });

    test("devolução em andamento é aceita", async () => {
      fake.reply({ status: 201, body: { id: 7, status: "in_process" } });
      await refundPayment(config, "1", "chave");
    });

    test("devolução criada já recusada é erro", async () => {
      for (const status of ["rejected", "cancelled"]) {
        fake.reply({ status: 201, body: { id: 7, status } });
        await expect502(
          () => refundPayment(config, "1", "chave"),
          REQUEST_REFUSED,
        );
      }
    });

    test("404 é erro, e não silêncio", async () => {
      fake.reply({ status: 404, body: {} });
      await expect502(
        () => refundPayment(config, "1", "chave"),
        REQUEST_REFUSED,
      );
    });

    test("id que não é número nunca chega ao servidor", async () => {
      await expect502(
        () => refundPayment(config, "1/../../x", "chave"),
        REQUEST_REFUSED,
      );
      assert.equal(fake.requests.length, 0);
    });
  });

  describe("falhas", () => {
    const failures: { name: string; reply: FakeReply; message: string }[] = [
      { name: "401", reply: { status: 401, body: {} }, message: KEYS_REFUSED },
      { name: "403", reply: { status: 403, body: {} }, message: KEYS_REFUSED },
      {
        name: "400",
        reply: { status: 400, body: { message: BODY_SECRET } },
        message: REQUEST_REFUSED,
      },
      {
        name: "500",
        reply: { status: 500, body: BODY_SECRET },
        message: UNAVAILABLE,
      },
      {
        name: "JSON quebrado",
        reply: { body: BODY_SECRET },
        message: UNAVAILABLE,
      },
      {
        name: "formato inesperado",
        reply: { body: { id: { valor: BODY_SECRET }, results: BODY_SECRET } },
        message: UNAVAILABLE,
      },
      {
        name: "redirecionamento",
        reply: { status: 307, headers: { location: "/outro" }, body: {} },
        message: UNAVAILABLE,
      },
    ];

    for (const operation of operations) {
      for (const failure of failures) {
        test(`${operation.name}: ${failure.name}, sem tentar de novo`, async () => {
          fake.reply(failure.reply);
          await expect502(operation.run, failure.message);
          assert.equal(fake.requests.length, 1);
        });
      }

      for (const hang of ["headers", "body"] as const) {
        test(`${operation.name}: tempo esgotado (${hang}), sem tentar de novo`, async (t) => {
          // O tempo só acaba depois que o pedido chegou: um limite curto de
          // verdade venceria antes disso em uma máquina ocupada.
          const clock = new AbortController();
          const timeout = t.mock.method(
            AbortSignal,
            "timeout",
            () => clock.signal,
          );
          const expire = () =>
            clock.abort(new DOMException("tempo esgotado", "TimeoutError"));
          fake.reply({
            body: {},
            hang,
            onHang: () => setTimeout(expire, 20),
          });
          const error = await expect502(operation.run, UNAVAILABLE);
          assert.ok(error.cause instanceof Error);
          assert.equal(error.cause.name, "TimeoutError");
          assert.deepEqual(
            timeout.mock.calls.map((call) => call.arguments),
            [[10_000]],
          );
          assert.equal(fake.requests.length, 1);
        });
      }
    }

    for (const operation of operations) {
      test(`${operation.name}: HTTP malformado não leva a resposta na causa`, async () => {
        fake.reply({ body: null, raw: `${BODY_SECRET} ${TOKEN}\r\n\r\n` });
        const error = await expect502(operation.run, UNAVAILABLE);
        const text = inspect(error, { depth: 10 });
        assert.ok(!text.includes(BODY_PREFIX));
        assert.ok(!text.includes(TOKEN));
        assert.ok(error.cause instanceof Error);
        assert.equal(error.cause.name, "TypeError");
        const parserError = error.cause.cause;
        assert.ok(parserError instanceof Error);
        assert.equal(parserError.name, "HTTPParserError");
      });
    }

    test("formato inesperado deixa só o nome do erro na causa", async () => {
      fake.reply({ body: { id: 1 } });
      const { cause } = await expect502(
        () => readPayment(config, "1"),
        UNAVAILABLE,
      );
      assert.ok(cause instanceof Error);
      assert.equal(cause.name, "ZodError");
      assert.equal(cause.message, "");
      assert.ok(!("issues" in cause));
    });

    test("servidor fora do ar", async () => {
      const stopped = await startFakeMercadoPago();
      await stopped.stop();
      const error = await expect502(
        () =>
          createCheckoutPage(
            { accessToken: TOKEN, baseUrl: stopped.url },
            input,
          ),
        UNAVAILABLE,
      );
      assert.ok(error.cause instanceof Error);
      const networkError = error.cause.cause;
      assert.ok(networkError instanceof Error && "code" in networkError);
      assert.equal(networkError.code, "ECONNREFUSED");
    });

    test("token com quebra de linha não aparece no erro", async () => {
      await expect502(
        () => readPayment({ ...config, accessToken: `${TOKEN}\nx` }, "1"),
        KEYS_REFUSED,
      );
      assert.equal(fake.requests.length, 0);
    });
  });
});

/**
 * Hashes calculados fora do código:
 * printf '%s' '<texto>' | openssl dgst -sha256 -hmac 'segredo-de-teste'
 */
describe("assinatura do webhook", () => {
  const TS = "1742505638683";
  // id:123456789;request-id:req-abc-123;ts:1742505638683;
  const HASH =
    "c80d3f2cdf27ef42bac942bc94da09549d865f816367e0079dd3d268b74f60c8";
  // id:123456789;ts:1742505638683;
  const HASH_WITHOUT_REQUEST_ID =
    "9ca6014805006c1bb1965883d153b33bd1e234cb4bd5f33b790773d76b6997a2";
  // id:01jqabc9xyz;request-id:req-abc-123;ts:1742505638683;
  const HASH_ALPHANUMERIC =
    "81ed5c047ac20e47b34ddb42d6953420eb310a6ec9c0cf008cac07deb40295ee";
  // request-id:req-abc-123;ts:1742505638683;
  const HASH_WITHOUT_ID =
    "b753c971c54a24ca84e660d1aab21517c1acebba253b1a9429f4a8f97121d5c0";

  const valid = {
    signature: `ts=${TS},v1=${HASH}`,
    requestId: "req-abc-123",
    dataId: "123456789",
    secret: "segredo-de-teste",
  };

  test("aceita a assinatura certa, com ou sem espaços e em outra ordem", () => {
    assert.equal(isWebhookSignatureValid(valid), true);
    for (const signature of [
      ` ts = ${TS} , v1 = ${HASH} `,
      `v1=${HASH},ts=${TS}`,
      `ts=${TS},v2=outra,v1=${HASH}`,
    ]) {
      assert.equal(isWebhookSignatureValid({ ...valid, signature }), true);
    }
  });

  test("deixa de fora do texto o que não veio", () => {
    assert.equal(
      isWebhookSignatureValid({
        ...valid,
        requestId: undefined,
        signature: `ts=${TS},v1=${HASH_WITHOUT_REQUEST_ID}`,
      }),
      true,
    );
    assert.equal(
      isWebhookSignatureValid({
        ...valid,
        dataId: undefined,
        signature: `ts=${TS},v1=${HASH_WITHOUT_ID}`,
      }),
      true,
    );
  });

  test("id com letras entra em minúsculas", () => {
    assert.equal(
      isWebhookSignatureValid({
        ...valid,
        dataId: "01JQABC9XYZ",
        signature: `ts=${TS},v1=${HASH_ALPHANUMERIC}`,
      }),
      true,
    );
  });

  test("recusa qualquer parte trocada", () => {
    for (const change of [
      { dataId: "123456780" },
      { dataId: undefined },
      { requestId: "req-abc-124" },
      { requestId: undefined },
      { signature: `ts=1742505638684,v1=${HASH}` },
      { signature: `ts=${TS},v1=${HASH_WITHOUT_ID}` },
      { secret: "outro-segredo" },
    ]) {
      assert.equal(
        isWebhookSignatureValid({ ...valid, ...change }),
        false,
        JSON.stringify(change),
      );
    }
  });

  test("recusa segredo vazio mesmo com a assinatura feita com ele", () => {
    // printf '%s' '<texto de HASH>' | openssl dgst -sha256 -hmac ''
    const hash =
      "52e2b2cafb06e9c545b85a17c9bc7803cdb48c8fb8102529b75364e352b9a5d0";
    assert.equal(
      isWebhookSignatureValid({
        ...valid,
        secret: "",
        signature: `ts=${TS},v1=${hash}`,
      }),
      false,
    );
  });

  test("recusa ponto e vírgula no id", () => {
    // Monta o mesmo texto de HASH com os dois campos dentro de um só.
    assert.equal(
      isWebhookSignatureValid({
        ...valid,
        dataId: "123456789;request-id:req-abc-123",
        requestId: undefined,
      }),
      false,
    );
  });

  test("recusa ponto e vírgula no request-id", () => {
    // id:123456789;request-id:a;b;ts:1742505638683;
    const hash =
      "784b307083a5103a40c7a66b08f41dfcc22623eafbdd3e3308a670aa81a3d7bf";
    assert.equal(
      isWebhookSignatureValid({
        ...valid,
        requestId: "a;b",
        signature: `ts=${TS},v1=${hash}`,
      }),
      false,
    );
  });

  test("recusa cabeçalho ausente ou malformado sem lançar", () => {
    for (const signature of [
      undefined,
      "",
      " ",
      "lixo",
      ",,,",
      "=",
      `ts=${TS}`,
      `v1=${HASH}`,
      `ts=,v1=${HASH}`,
      `ts=abc,v1=${HASH}`,
      `ts=${TS},v1=`,
      `ts=${TS},v2=${HASH}`,
      `ts=${TS},v1=${HASH.slice(0, -2)}`,
      `ts=${TS},v1=${HASH}00`,
      `ts=${TS},v1=${"z".repeat(64)}`,
      `ts=${TS},v1=${"é".repeat(64)}`,
    ]) {
      assert.equal(
        isWebhookSignatureValid({ ...valid, signature }),
        false,
        String(signature),
      );
    }
  });
});
