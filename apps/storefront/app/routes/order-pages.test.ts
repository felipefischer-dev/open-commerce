import assert from "node:assert/strict";
import { after, afterEach, before, mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createRequestHandler, type ServerBuild } from "react-router";
import { createServer, type ViteDevServer } from "vite";
import { stubApi } from "@/testing/api-stub";
import { fullStore, orderOf, quoteOf, TOKEN } from "@/testing/fixtures";

/**
 * A loja inteira, montada pelo Vite: só assim passam por aqui os middlewares, a
 * página de erro e a resposta `.data`, que a navegação sem recarregar usa.
 */
let vite: ViteDevServer;
let open: (path: string, init?: RequestInit) => Promise<Response>;

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL("../..", import.meta.url)),
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    logLevel: "error",
  });
  const build = await vite.ssrLoadModule("virtual:react-router/server-build");
  const handler = createRequestHandler(build as ServerBuild, "production");
  open = (path, init) => handler(new Request(`http://loja.test${path}`, init));
});

after(() => vite.close());
afterEach(() => mock.restoreAll());

/** A loja abre normalmente; só o pedido responde o que o teste quer. */
function stubOrder(respond: () => Response | Promise<Response>): string[] {
  return stubApi((url) => {
    if (url.includes("/checkout/orders/")) return respond();
    if (url.endsWith("/checkout/quote")) return Response.json(quoteOf([]));
    return Response.json(fullStore());
  });
}

const isDown = () => Promise.reject(new TypeError("fetch failed"));

const CASES: [string, string, () => void, number, RegExp][] = [
  [
    "pedido",
    TOKEN,
    () => stubOrder(() => Response.json(orderOf())),
    200,
    /Pedido 1001/,
  ],
  [
    "pedido que não existe",
    TOKEN,
    () => stubOrder(() => Response.json({ message: "Não." }, { status: 404 })),
    404,
    /Confira se o link do pedido/,
  ],
  [
    "chave fora do formato",
    "curto",
    () => stubOrder(() => Response.json(orderOf())),
    404,
    /Página não encontrada/,
  ],
  [
    "pedido que a API não conseguiu ler",
    TOKEN,
    () => stubOrder(() => Response.json({}, { status: 500 })),
    503,
    /Não deu para abrir o pedido agora/,
  ],
  [
    "API fora por completo",
    TOKEN,
    () => stubApi(isDown),
    500,
    /Não deu para abrir o pedido agora/,
  ],
];

function checkPrivate(response: Response): void {
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("x-robots-tag"), "noindex");
}

for (const [name, token, stub, status, text] of CASES) {
  test(`${name}: resposta ${status}, e o endereço não vaza`, async () => {
    mock.method(console, "error", () => {});
    stub();
    const page = await open(`/pedido/${token}`);
    assert.equal(page.status, status);
    checkPrivate(page);
    const html = await page.text();
    assert.match(html, text);
    // Nem pelo que a página mostra para compartilhar.
    assert.doesNotMatch(html, /rel="canonical"|property="og:url"/);
    checkPrivate(await open(`/pedido/${token}.data`));
  });
}

test("o que o Mercado Pago põe no endereço não muda a situação", async () => {
  stubOrder(() => Response.json(orderOf({ expiresAt: "2999-01-01" })));
  const forged = "?status=approved&collection_status=approved&payment_id=1";
  const html = await (await open(`/pedido/${TOKEN}${forged}`)).text();
  assert.match(html, /Aguardando o pagamento/);
  assert.match(html, /Se você já pagou, a confirmação aparece aqui/);
  assert.doesNotMatch(html, /Pagamento confirmado/);
});

test("as respostas para a página aberta também não vazam o endereço", async () => {
  stubOrder(() => Response.json(orderOf()));
  checkPrivate(await open(`/pedido/${TOKEN}/situacao`));
  const payment = await open(`/pedido/${TOKEN}/pagamento`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  assert.equal(payment.status, 200);
  checkPrivate(payment);
});
