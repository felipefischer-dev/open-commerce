import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { stubApi } from "@/testing/api-stub";
import { quoted, quoteOf, variantId } from "@/testing/fixtures";
import type { Route as QuoteRoute } from "./+types/cart-quote";
import type { Route as PostalCodeRoute } from "./+types/postal-code";
import { action } from "./cart-quote";
import { loader } from "./postal-code";

afterEach(() => mock.restoreAll());

const ITEM = { slug: "caneca", variantId: variantId("1"), quantity: 2 };
const CURITIBA = { postalCode: "80010000", city: "Curitiba", state: "PR" };
const INPUT = { items: [ITEM], destination: CURITIBA };
const GENERIC = "Não deu certo agora. Tente de novo em instantes.";

function quote(
  body: unknown,
  { headers, method = "POST" }: { headers?: HeadersInit; method?: string } = {},
): Promise<Response> {
  const request = new Request("http://loja.test/carrinho/cotacao", {
    method,
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return action({ request, params: {} } as QuoteRoute.ActionArgs);
}

function address(postalCode: string, headers?: HeadersInit) {
  const request = new Request(`http://loja.test/cep/${postalCode}`, {
    headers,
  });
  return loader({
    request,
    params: { postalCode },
  } as PostalCodeRoute.LoaderArgs);
}

async function check(response: Response, status: number, body: unknown) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), body);
}

test("o orçamento vai e volta, sem o que não foi pedido", async () => {
  const answer = quoteOf([quoted("1")]);
  let sent: RequestInit | undefined;
  const urls = stubApi((_url, _signal, init) => {
    sent = init;
    return Response.json(answer);
  });
  const extra = { ...INPUT, items: [{ ...ITEM, priceCents: 1 }], coupon: "x" };
  await check(await quote(extra), 200, answer);
  assert.match(urls[0] ?? "", /\/checkout\/quote$/);
  assert.equal(sent?.method, "POST");
  assert.deepEqual(JSON.parse(String(sent?.body)), INPUT);
});

const FORWARDED = "9.9.9.9, 203.0.113.7";

test("o endereço de quem compra segue como chegou", async () => {
  const seen: (string | null)[] = [];
  stubApi((_url, _signal, init) => {
    seen.push(new Headers(init?.headers).get("x-forwarded-for"));
    return Response.json({});
  });
  await quote(INPUT, { headers: { "x-forwarded-for": FORWARDED } });
  await address("80010000", { "x-forwarded-for": FORWARDED });
  // Sem o cabeçalho, nenhum é inventado a partir de outro.
  await quote(INPUT, { headers: { "x-real-ip": "203.0.113.7" } });
  await address("80010000", { "x-real-ip": "203.0.113.7" });
  assert.deepEqual(seen, [FORWARDED, FORWARDED, null, null]);
});

const INVALID: Record<string, unknown> = {
  "texto quebrado": "{",
  vazio: "",
  "sem itens": { destination: null },
  "sem destino": { items: [ITEM] },
  "item repetido": { items: [ITEM, ITEM], destination: null },
  "31 itens": {
    items: Array.from({ length: 31 }, (_, index) => ({
      ...ITEM,
      variantId: variantId(String(index)),
    })),
    destination: null,
  },
  "quantidade 100": {
    items: [{ ...ITEM, quantity: 100 }],
    destination: null,
  },
  "CEP curto": { ...INPUT, destination: { ...CURITIBA, postalCode: "8001" } },
  "estado que não existe": {
    ...INPUT,
    destination: { ...CURITIBA, state: "XX" },
  },
  "cidade em branco": { ...INPUT, destination: { ...CURITIBA, city: " " } },
};

for (const [reason, body] of Object.entries(INVALID)) {
  test(`orçamento inválido (${reason}) não chega à API`, async () => {
    const urls = stubApi(() => Response.json({}));
    await check(await quote(body), 400, {
      message: "Não deu para ler os itens do carrinho.",
    });
    assert.deepEqual(urls, []);
  });
}

test("corpo grande demais é recusado sem ler até o fim", async () => {
  const urls = stubApi(() => Response.json({}));
  let read = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      read += 1;
      controller.enqueue(new Uint8Array(8_192).fill(32));
    },
  });
  const request = new Request("http://loja.test/carrinho/cotacao", {
    method: "POST",
    body,
    duplex: "half",
  } as RequestInit);
  const response = await action({
    request,
    params: {},
  } as QuoteRoute.ActionArgs);
  await check(response, 413, { message: "O carrinho é grande demais." });
  assert.ok(read < 10);
  assert.deepEqual(urls, []);
});

test("orçamento só por POST", async () => {
  stubApi(() => Response.json({}));
  assert.equal((await quote(INPUT, { method: "PUT" })).status, 405);
});

const ERRORS: [string, () => Response | Promise<Response>, number, string][] = [
  [
    "recado de 4xx",
    () => Response.json({ message: "Muitas buscas." }, { status: 429 }),
    429,
    "Muitas buscas.",
  ],
  [
    "recado de 502",
    () => Response.json({ message: "Preencha à mão." }, { status: 502 }),
    502,
    "Preencha à mão.",
  ],
  [
    "defeito da API",
    () => Response.json({ message: "Erro interno" }, { status: 500 }),
    500,
    GENERIC,
  ],
  [
    "página de erro do proxy",
    () => new Response("<h1>502 nginx</h1>", { status: 502 }),
    502,
    GENERIC,
  ],
  [
    "sem recado",
    () => Response.json({ message: { a: 1 } }, { status: 400 }),
    400,
    GENERIC,
  ],
  [
    "demora",
    () => Promise.reject(new DOMException("timeout", "TimeoutError")),
    502,
    GENERIC,
  ],
];

for (const [reason, respond, status, message] of ERRORS) {
  test(`falha da API (${reason}) vira um texto para quem compra`, async () => {
    stubApi(respond);
    await check(await quote(INPUT), status, { message });
    await check(await address("80010000"), status, { message });
  });
}

test("o CEP devolve o endereço", async () => {
  const found = { street: "", district: "", city: "Curitiba", state: "PR" };
  const urls = stubApi(() => Response.json(found));
  await check(await address("80010000"), 200, found);
  assert.match(urls[0] ?? "", /\/checkout\/address\/80010000$/);
});

test("só oito dígitos chegam à API", async () => {
  const urls = stubApi(() => Response.json({}));
  for (const code of ["8001000", "80010-000", "800100000", "..", "8001000a"]) {
    await check(await address(code), 400, {
      message: "Informe o CEP com 8 números.",
    });
  }
  assert.deepEqual(urls, []);
});
