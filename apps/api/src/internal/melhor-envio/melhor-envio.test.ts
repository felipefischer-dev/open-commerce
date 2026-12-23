import assert from "node:assert/strict";
import {
  createServer,
  type IncomingHttpHeaders,
  type ServerResponse,
} from "node:http";
import { after, before, beforeEach, describe, test } from "node:test";
import { HttpError } from "../../utils/errors.js";
import {
  type FreightItem,
  type MelhorEnvioConfig,
  quoteFreight,
} from "./melhor-envio.js";

const TOKEN = "chave-secreta-da-loja";
const UNAVAILABLE = "O Melhor Envio não respondeu. Tente de novo em instantes.";
const KEY_REFUSED =
  "O Melhor Envio recusou a chave da loja. Gere um token novo.";
const QUOTE_REFUSED = "O Melhor Envio recusou o cálculo do frete.";

/** Resposta real, tirada dos testes do SDK oficial. */
const SDK_RESPONSE =
  '[{"id":1,"name":"PAC","price":"27.48","custom_price":"27.48","discount":"0.00","currency":"R$","delivery_time":10,"delivery_range":{"min":9,"max":10},"custom_delivery_time":10,"custom_delivery_range":{"min":9,"max":10},"packages":[{"price":"27.48","discount":"0.00","format":"box","dimensions":{"height":6,"width":11,"length":18},"weight":"0.40","insurance_value":"0.00"}],"additional_services":{"receipt":false,"own_hand":true,"collect":false},"company":{"id":1,"name":"Correios","picture":"https:\\/\\/logistic.melhorenvio.work\\/images\\/shipping-companies\\/correios.png"}}]';

interface ReceivedRequest {
  method: string | undefined;
  url: string | undefined;
  headers: IncomingHttpHeaders;
  body: unknown;
}

const requests: ReceivedRequest[] = [];
let respond: (response: ServerResponse) => void = () => {};
let config: MelhorEnvioConfig;

const server = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString();
  requests.push({
    method: request.method,
    url: request.url,
    headers: request.headers,
    body: text === "" ? null : JSON.parse(text),
  });
  respond(response);
});

function answerText(status: number, text: string): void {
  respond = (response) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(text);
  };
}

function answer(body: unknown): void {
  answerText(200, JSON.stringify(body));
}

const item: FreightItem = {
  id: "camiseta-p",
  quantity: 2,
  unitPriceCents: 1990,
  weightGrams: 300,
  widthCm: 20,
  heightCm: 5,
  lengthCm: 30,
};

const input = {
  fromPostalCode: "01310100",
  toPostalCode: "20040002",
  items: [item],
};

function service(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    name: "PAC",
    price: "27.48",
    delivery_time: 10,
    company: { id: 1, name: "Correios" },
    ...overrides,
  };
}

async function expectFailure(
  run: Promise<unknown>,
  status: number,
  message: string,
): Promise<void> {
  await assert.rejects(run, (error) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.statusCode, status);
    assert.equal(error.message, message);
    assert.equal(error.cause, undefined);
    assert.ok(!String(error.stack).includes(TOKEN));
    return true;
  });
}

describe("cotação no Melhor Envio", { concurrency: false }, () => {
  before(async () => {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("O Melhor Envio de teste não abriu uma porta");
    }
    config = {
      token: TOKEN,
      sandbox: true,
      userAgent: "Open Commerce (testes)",
      baseUrl: `http://127.0.0.1:${address.port}`,
    };
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    requests.length = 0;
    answer([]);
  });

  test("envia caminho, cabeçalhos e corpo no formato do Melhor Envio", async () => {
    await quoteFreight(config, input);

    assert.equal(requests.length, 1);
    const [request] = requests;
    assert.equal(request?.method, "POST");
    assert.equal(request?.url, "/api/v2/me/shipment/calculate");
    assert.equal(request?.headers.authorization, `Bearer ${TOKEN}`);
    assert.equal(request?.headers.accept, "application/json");
    assert.equal(request?.headers["content-type"], "application/json");
    assert.equal(request?.headers["user-agent"], "Open Commerce (testes)");
    assert.deepEqual(request?.body, {
      from: { postal_code: "01310100" },
      to: { postal_code: "20040002" },
      products: [
        {
          id: "camiseta-p",
          width: 20,
          height: 5,
          length: 30,
          weight: 0.3,
          insurance_value: 19.9,
          quantity: 2,
        },
      ],
    });
  });

  test("lê a resposta real do SDK", async () => {
    answerText(200, SDK_RESPONSE);
    assert.deepEqual(await quoteFreight(config, input), [
      {
        serviceId: "1",
        name: "PAC",
        company: "Correios",
        priceCents: 2748,
        days: 10,
      },
    ]);
  });

  test("converte o preço para centavos sem perder um", async () => {
    for (const [price, cents] of [
      ["27.48", 2748],
      ["0.29", 29],
      ["30", 3000],
      [1005.1, 100510],
    ]) {
      answer([service({ price })]);
      const [quote] = await quoteFreight(config, input);
      assert.equal(quote?.priceCents, cents);
    }
  });

  test("preço e prazo personalizados valem mais que os de tabela", async () => {
    answer([
      service({ custom_price: "19.90", custom_delivery_time: 7 }),
      service({
        id: 2,
        price: null,
        custom_price: "21.00",
        delivery_time: null,
        custom_delivery_time: 3,
      }),
      service({ id: 3, custom_price: null, custom_delivery_time: null }),
    ]);
    const quotes = await quoteFreight(config, input);
    assert.deepEqual(
      quotes.map(({ serviceId, priceCents, days }) => [
        serviceId,
        priceCents,
        days,
      ]),
      [
        ["1", 1990, 7],
        ["2", 2100, 3],
        ["3", 2748, 10],
      ],
    );
  });

  test("aceita um serviço só, fora da lista", async () => {
    answer(service());
    const quotes = await quoteFreight(config, input);
    assert.deepEqual(
      quotes.map((quote) => quote.serviceId),
      ["1"],
    );
  });

  test("pula o serviço que não atende o trecho", async () => {
    const error = "Transportadora não atende este trecho.";
    answer([
      { id: 3, name: ".Package", company: { id: 2, name: "Jadlog" }, error },
      service({ id: 4, error }),
      service({ id: 5, error: null }),
      service({ id: 6, error: "" }),
    ]);
    const quotes = await quoteFreight(config, input);
    assert.deepEqual(
      quotes.map((quote) => quote.serviceId),
      ["5", "6"],
    );
  });

  test("pula o serviço malformado e mantém os outros", async () => {
    answer([
      service({ id: 1 }),
      null,
      "PAC",
      [],
      service({ id: null }),
      service({ name: 5 }),
      service({ company: null }),
      service({ id: 2, name: "SEDEX" }),
    ]);
    const quotes = await quoteFreight(config, input);
    assert.deepEqual(
      quotes.map((quote) => quote.serviceId),
      ["1", "2"],
    );
  });

  test("nunca mostra frete grátis nem prazo inventado", async () => {
    const prices = [undefined, null, "", " ", "0.00", 0, "0.001", -5, "-5"];
    const unusable = [
      ...prices.map((price) => service({ price })),
      ...["abc", "27,48", "1e3", true].map((price) => service({ price })),
      service({ custom_price: "0.00" }),
      ...[undefined, null, "", -1, 1.5].map((delivery_time) =>
        service({ delivery_time }),
      ),
    ];
    answer([...unusable, service({ id: 2 })]);
    const quotes = await quoteFreight(config, input);
    assert.deepEqual(
      quotes.map((quote) => quote.serviceId),
      ["2"],
    );

    for (const alone of unusable) {
      answer([alone]);
      await expectFailure(quoteFreight(config, input), 502, UNAVAILABLE);
    }
  });

  test("lista vazia quando todas as transportadoras recusam o trecho", async () => {
    const error = "Transportadora não atende este trecho.";
    answer([
      { id: 3, name: ".Package", company: { id: 2, name: "Jadlog" }, error },
      service({ id: 4, error }),
    ]);
    assert.deepEqual(await quoteFreight(config, input), []);

    answer({ id: 3, name: ".Package", error });
    assert.deepEqual(await quoteFreight(config, input), []);
  });

  test("nenhum serviço aproveitável e algum sem recusa é falha", async () => {
    const refused = service({ id: 3, error: "Não atende este trecho." });
    for (const unusable of [
      { codigo: 1, valor: "27.48" },
      null,
      "PAC",
      service({ price: "0.00", error: null }),
      service({ price: "0.00", error: "" }),
    ]) {
      answer([refused, unusable]);
      await expectFailure(quoteFreight(config, input), 502, UNAVAILABLE);
    }
  });

  test("lista vazia quando nenhuma transportadora atende", async () => {
    answer([]);
    assert.deepEqual(await quoteFreight(config, input), []);
  });

  test("ordena por preço e, no empate, por prazo", async () => {
    answer([
      service({ id: 1, price: "100.00", delivery_time: 1 }),
      service({ id: 2, price: "20.00", delivery_time: 9 }),
      service({ id: 3, price: "9.50", delivery_time: 12 }),
      service({ id: 4, price: "20.00", delivery_time: 2 }),
    ]);
    const quotes = await quoteFreight(config, input);
    assert.deepEqual(
      quotes.map((quote) => quote.serviceId),
      ["3", "4", "2", "1"],
    );
  });

  test("traduz a recusa do Melhor Envio sem repetir o pedido nem vazar a resposta", async () => {
    for (const [status, message] of [
      [401, KEY_REFUSED],
      [403, KEY_REFUSED],
      [400, QUOTE_REFUSED],
      [422, QUOTE_REFUSED],
      [429, QUOTE_REFUSED],
      [500, UNAVAILABLE],
      [503, UNAVAILABLE],
    ] as const) {
      requests.length = 0;
      answerText(status, JSON.stringify({ message: `detalhe ${TOKEN}` }));
      await expectFailure(quoteFreight(config, input), 502, message);
      assert.equal(requests.length, 1);
    }
  });

  test("corpo que não é lista nem objeto é falha", async () => {
    for (const text of ["", "<html></html>", "[{", "null", '"ok"', "42"]) {
      answerText(200, text);
      await expectFailure(quoteFreight(config, input), 502, UNAVAILABLE);
    }
  });

  test("objeto que não é um serviço é falha, e não lista vazia", async () => {
    answer({ message: "Manutenção" });
    await expectFailure(quoteFreight(config, input), 502, UNAVAILABLE);
  });

  test("não segue redirecionamento", async () => {
    respond = (response) => {
      response.writeHead(302, { location: "/login" }).end();
    };
    await expectFailure(quoteFreight(config, input), 502, UNAVAILABLE);
    assert.equal(requests.length, 1);
  });

  test("conexão derrubada é falha", async () => {
    respond = (response) => response.destroy();
    await expectFailure(quoteFreight(config, input), 502, UNAVAILABLE);
  });

  test("desiste depois de 8 segundos, mesmo com a resposta pela metade", async (t) => {
    // O prazo só vence depois que o pedido chega: por tempo, um pedido
    // atrasado apareceria no teste seguinte.
    let expire = () => {};
    const timeout = t.mock.method(AbortSignal, "timeout", () => {
      const controller = new AbortController();
      expire = () => controller.abort();
      return controller.signal;
    });

    respond = () => expire();
    await expectFailure(quoteFreight(config, input), 502, UNAVAILABLE);

    respond = (response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.write("[");
      setTimeout(expire, 50);
    };
    await expectFailure(quoteFreight(config, input), 502, UNAVAILABLE);

    assert.deepEqual(
      timeout.mock.calls.map((call) => call.arguments),
      [[8_000], [8_000]],
    );
  });

  test("chave que nem cabe no cabeçalho é recusada sem aparecer no erro", async () => {
    for (const token of [`${TOKEN}\nquebrada`, `${TOKEN}…`]) {
      await expectFailure(
        quoteFreight({ ...config, token }, input),
        502,
        KEY_REFUSED,
      );
    }
    assert.equal(requests.length, 0);
  });

  test("troca o que não cabe no user-agent em vez de falhar", async () => {
    await quoteFreight({ ...config, userAgent: "Pão\n& Cia 🛒 (v1)" }, input);
    assert.equal(requests[0]?.headers["user-agent"], "P?o?& Cia ? (v1)");
  });

  test("sem itens não há o que cotar, nem pedido", async () => {
    answer([service()]);
    assert.deepEqual(await quoteFreight(config, { ...input, items: [] }), []);
    assert.equal(requests.length, 0);
  });

  test("CEP inválido é recusado antes de qualquer pedido", async () => {
    const message = "Informe um CEP com 8 números";
    for (const cep of ["", "0131010", "013101000", "0131010a", "01310-100"]) {
      await expectFailure(
        quoteFreight(config, { ...input, fromPostalCode: cep }),
        400,
        message,
      );
      await expectFailure(
        quoteFreight(config, { ...input, toPostalCode: cep }),
        400,
        message,
      );
    }
    assert.equal(requests.length, 0);
  });

  test("a opção sandbox escolhe o endereço", async (t) => {
    const fetchMock = t.mock.method(globalThis, "fetch", async () =>
      Response.json([]),
    );
    const { baseUrl: _, ...realConfig } = config;

    await quoteFreight({ ...realConfig, sandbox: true }, input);
    await quoteFreight({ ...realConfig, sandbox: false }, input);

    assert.deepEqual(
      fetchMock.mock.calls.map((call) => String(call.arguments[0])),
      [
        "https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate",
        "https://melhorenvio.com.br/api/v2/me/shipment/calculate",
      ],
    );
  });
});
