import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { UNCERTAIN_ORDER } from "@/lib/shopper-error";
import { stubApi } from "@/testing/api-stub";
import { orderOf, TOKEN, variantId } from "@/testing/fixtures";
import type { Route as PaymentRoute } from "./+types/order-payment";
import type { Route as StatusRoute } from "./+types/order-status";
import type { Route as PlaceRoute } from "./+types/place-order";
import { action as openPayment } from "./order-payment";
import { loader as readStatus } from "./order-status";
import { action as placeOrder } from "./place-order";

afterEach(() => mock.restoreAll());

const JSON_TYPE = "application/json";
const GENERIC = "Não deu certo agora. Tente de novo em instantes.";
const FORWARDED = "9.9.9.9, 203.0.113.7";

const INPUT = {
  idempotencyKey: "3f2b8c1e-5a4d-4e6f-8a9b-0c1d2e3f4a5b",
  items: [
    {
      slug: "caneca",
      variantId: variantId("1"),
      quantity: 2,
      unitPriceCents: 5990,
    },
  ],
  customer: {
    name: "Marina Duarte",
    email: "marina@example.com",
    phone: "41988887777",
    document: "52998224725",
  },
  deliveryOptionId: "carrier:1",
  deliveryPriceCents: 2748,
  address: {
    postalCode: "80010000",
    city: "Curitiba",
    state: "PR",
    street: "Rua XV de Novembro",
    number: "1505",
    complement: "",
    district: "Centro",
  },
  note: "",
};
const PLACED = { token: TOKEN, number: 1001, paymentUrl: null };

interface Sent {
  body?: BodyInit;
  type?: string;
  method?: string;
  headers?: Record<string, string>;
}

function request(
  path: string,
  { body, type = JSON_TYPE, method = "POST", headers }: Sent,
): Request {
  return new Request(`http://loja.test${path}`, {
    method,
    headers: { ...headers, ...(type ? { "content-type": type } : {}) },
    body,
    duplex: "half",
  } as RequestInit);
}

function place(body: unknown, sent: Sent = {}): Promise<Response> {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return placeOrder({
    request: request("/finalizar/pedido", { body: text, ...sent }),
    params: {},
  } as PlaceRoute.ActionArgs);
}

function pay(token = TOKEN, sent: Sent = {}): Promise<Response> {
  return openPayment({
    request: request(`/pedido/${token}/pagamento`, { body: "{}", ...sent }),
    params: { token },
  } as PaymentRoute.ActionArgs);
}

function status(token = TOKEN, headers = {}): Promise<Response> {
  const path = `/pedido/${token}/situacao`;
  return readStatus({
    request: request(path, { method: "GET", type: "", headers }),
    params: { token },
  } as StatusRoute.LoaderArgs);
}

async function check(response: Response, code: number, body: unknown) {
  assert.equal(response.status, code);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), body);
}

test("o pedido vai para a API sem o que ela não pediu", async () => {
  let sent: RequestInit | undefined;
  const urls = stubApi((_url, _signal, init) => {
    sent = init;
    return Response.json(PLACED);
  });
  const extra = {
    ...INPUT,
    totalCents: 1,
    customer: { ...INPUT.customer, admin: true },
    items: INPUT.items.map((item) => ({ ...item, name: "x" })),
  };
  await check(await place(extra), 200, PLACED);
  assert.match(urls[0] ?? "", /\/checkout\/orders$/);
  assert.equal(sent?.method, "POST");
  assert.deepEqual(JSON.parse(String(sent?.body)), INPUT);
});

test("retirada não tem endereço, e a combinada não tem preço", async () => {
  const bodies: unknown[] = [];
  stubApi((_url, _signal, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    return Response.json(PLACED);
  });
  const pickup = { ...INPUT, address: null, deliveryPriceCents: 0 };
  const arranged = { ...INPUT, deliveryPriceCents: null };
  await check(await place(pickup), 200, PLACED);
  await check(await place(arranged), 200, PLACED);
  assert.deepEqual(bodies, [pickup, arranged]);
});

const [ITEM] = INPUT.items;
const INVALID: Record<string, unknown> = {
  "texto quebrado": "{",
  vazio: "",
  lista: [],
  "sem chave": { ...INPUT, idempotencyKey: undefined },
  "chave que não é UUID": { ...INPUT, idempotencyKey: "x".repeat(36) },
  "sem itens": { ...INPUT, items: [] },
  "preço quebrado": { ...INPUT, items: [{ ...ITEM, unitPriceCents: 1.5 }] },
  "preço em texto": { ...INPUT, items: [{ ...ITEM, unitPriceCents: "5990" }] },
  "quantidade zero": { ...INPUT, items: [{ ...ITEM, quantity: 0 }] },
  "sem comprador": { ...INPUT, customer: null },
  "nome longo demais": {
    ...INPUT,
    customer: { ...INPUT.customer, name: "a".repeat(121) },
  },
  "sem entrega": { ...INPUT, deliveryOptionId: "" },
  "entrega longa demais": { ...INPUT, deliveryOptionId: "a".repeat(201) },
  "frete negativo": { ...INPUT, deliveryPriceCents: -1 },
  "endereço que não é objeto": { ...INPUT, address: "Rua" },
  "endereço sem rua": {
    ...INPUT,
    address: { ...INPUT.address, street: undefined },
  },
  "estado que não existe": {
    ...INPUT,
    address: { ...INPUT.address, state: "XX" },
  },
  "observação longa demais": { ...INPUT, note: "a".repeat(501) },
};

for (const [reason, body] of Object.entries(INVALID)) {
  test(`pedido inválido (${reason}) não chega à API`, async () => {
    const urls = stubApi(() => Response.json(PLACED));
    await check(await place(body), 400, {
      message: "Não deu para ler os dados do pedido.",
    });
    assert.deepEqual(urls, []);
  });
}

test("pedido grande demais é recusado sem ler até o fim", async () => {
  const urls = stubApi(() => Response.json(PLACED));
  let read = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      read += 1;
      controller.enqueue(new Uint8Array(8_192).fill(32));
    },
  });
  await check(await place("", { body }), 413, {
    message: "O pedido é grande demais.",
  });
  assert.ok(read < 10);
  assert.deepEqual(urls, []);
});

test("só o POST em JSON muda algo: outro site não consegue mandar", async () => {
  const urls = stubApi(() => Response.json(PLACED));
  const refused = { message: "Este endereço só recebe envios da loja." };
  for (const type of [
    "",
    "text/plain",
    "application/x-www-form-urlencoded",
    "multipart/form-data; boundary=x",
    "text/plain; application/json",
  ]) {
    await check(await place(INPUT, { type }), 415, refused);
    await check(await pay(TOKEN, { type }), 415, refused);
  }
  await check(await place(INPUT, { method: "PUT" }), 405, refused);
  await check(await pay(TOKEN, { method: "DELETE" }), 405, refused);
  assert.deepEqual(urls, []);
  const type = "application/json; charset=utf-8";
  assert.equal((await place(INPUT, { type })).status, 200);
});

test("o endereço de quem compra segue como chegou, nas três rotas", async () => {
  const seen: (string | null)[] = [];
  stubApi((_url, _signal, init) => {
    seen.push(new Headers(init?.headers).get("x-forwarded-for"));
    return Response.json({});
  });
  const both: Record<string, string>[] = [
    { "x-forwarded-for": FORWARDED },
    { "x-real-ip": "203.0.113.7" },
  ];
  for (const headers of both) {
    await place(INPUT, { headers });
    await pay(TOKEN, { headers });
    await status(TOKEN, headers);
  }
  const none = [null, null, null];
  assert.deepEqual(seen, [FORWARDED, FORWARDED, FORWARDED, ...none]);
});

test("a loja espera mais que a API, e o pagamento não espera tanto", async () => {
  const waits: number[] = [];
  const { timeout } = AbortSignal;
  mock.method(AbortSignal, "timeout", (ms: number) => {
    waits.push(ms);
    return timeout.call(AbortSignal, ms);
  });
  stubApi(() => Response.json({}));
  await place(INPUT);
  await pay();
  const [placing = 0, paying = 0] = waits;
  // Frete (8 s) e página do Mercado Pago (10 s), um depois do outro.
  assert.ok(placing > 18_000 && placing < 60_000);
  assert.ok(paying > 10_000 && paying < placing);
});

/** O que a API responde, o status e o texto; null: a API não explicou. */
const ERRORS: [string, () => Response | Promise<Response>, number, string?][] =
  [
    ...[400, 404, 409, 429, 502, 503].map(
      (code): [string, () => Response, number, string] => [
        `recado de ${code}`,
        () => Response.json({ message: `Recado ${code}.` }, { status: code }),
        code,
        `Recado ${code}.`,
      ],
    ),
    [
      "defeito da API",
      () => Response.json({ message: "Erro interno" }, { status: 500 }),
      500,
    ],
    ["proxy", () => new Response("<h1>nginx</h1>", { status: 502 }), 502],
    ["resposta cortada", () => new Response('{"token":'), 502],
    [
      "demora",
      () => Promise.reject(new DOMException("timeout", "TimeoutError")),
      502,
    ],
    ["rede", () => Promise.reject(new TypeError("fetch failed")), 502],
  ];

for (const [reason, respond, code, message] of ERRORS) {
  test(`falha da API (${reason}) vira um texto para quem compra`, async () => {
    stubApi(respond);
    // Sem explicação, o pedido pode existir: dizer que falhou seria mentira.
    await check(await place(INPUT), code, {
      message: message ?? UNCERTAIN_ORDER,
    });
    await check(await pay(), code, { message: message ?? GENERIC });
    await check(await status(), code, { message: message ?? GENERIC });
  });
}

test("a página de pagamento e a situação saem da API", async () => {
  const page = { paymentUrl: "https://www.mercadopago.com.br/pagar" };
  const order = orderOf();
  const urls = stubApi((url) =>
    Response.json(url.endsWith("/payment") ? page : order),
  );
  await check(await pay(), 200, page);
  const reading = await (await status()).json();
  assert.deepEqual(reading.order, order);
  assert.ok(Math.abs(reading.now - Date.now()) < 5_000);
  assert.match(urls[0] ?? "", new RegExp(`/checkout/orders/${TOKEN}/payment$`));
  assert.match(urls[1] ?? "", new RegExp(`/checkout/orders/${TOKEN}$`));
});

test("chave de pedido fora do formato nem chega à API", async () => {
  const urls = stubApi(() => Response.json({}));
  const unknown = { message: "Pedido não encontrado." };
  for (const token of ["curto", "..", `${TOKEN}/x`, "a".repeat(201), "é"]) {
    await check(await pay(token), 404, unknown);
    await check(await status(token), 404, unknown);
  }
  assert.deepEqual(urls, []);
});
