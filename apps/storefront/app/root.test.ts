import assert from "node:assert/strict";
import { after, afterEach, mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import { StoreTheme } from "@open-commerce/shared";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { createServer } from "vite";
import { stubApi } from "@/testing/api-stub";
import { fullStore } from "@/testing/fixtures";
import type { Route } from "./+types/root";

// O Vite entende o CSS e as fontes que a raiz importa; o Node sozinho, não.
const vite = await createServer({
  configFile: false,
  root: fileURLToPath(new URL("..", import.meta.url)),
  resolve: { tsconfigPaths: true },
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
  logLevel: "error",
});
after(() => vite.close());
afterEach(() => mock.restoreAll());

const { Layout, ErrorBoundary, loader } = (await vite.ssrLoadModule(
  "/app/root.tsx",
)) as typeof import("./root");

/** O erro ocupa o lugar da página, dentro do documento da loja. */
function ErrorPage() {
  const error = createElement(ErrorBoundary, { error: null, params: {} });
  return createElement(Layout, null, error);
}

test("a página de erro mantém o tema e o nome da loja", () => {
  const Stub = createRoutesStub([
    { id: "root", path: "/", Component: ErrorPage },
  ]);
  for (const theme of Object.values(StoreTheme)) {
    const root = { store: fullStore(theme), checkoutEnabled: false };
    const html = renderToString(
      createElement(Stub, { hydrationData: { loaderData: { root } } }),
    );
    assert.match(html, new RegExp(`data-theme="${theme}"`));
    assert.match(html, /A página não carregou/);
    assert.match(html, /Loja da Lia/);
  }
});

function load(headers: HeadersInit = {}) {
  const request = new Request("http://loja.test/", { headers });
  return loader({ request, params: {} } as Route.LoaderArgs);
}

function stubStore(respondQuote: () => Response | Promise<Response>) {
  return stubApi((url) =>
    url.endsWith("/checkout/quote")
      ? respondQuote()
      : Response.json(fullStore()),
  );
}

const FAILURES: Record<string, () => Response | Promise<Response>> = {
  "erro da API": () => Response.json({ message: "x" }, { status: 500 }),
  "API antiga": () => Response.json({ message: "x" }, { status: 404 }),
  "JSON inválido": () => new Response("<html>"),
  "resposta vazia": () => Response.json(null),
  "rede fora": () => Promise.reject(new TypeError("fetch failed")),
};

/** O que a raiz diz com o orçamento falhando. */
async function loadFailing(respond: () => Response | Promise<Response>) {
  const log = mock.method(console, "error", () => {});
  stubStore(respond);
  const { store, checkoutEnabled } = await load();
  assert.equal(store.name, "Loja da Lia");
  assert.equal(log.mock.callCount(), 1);
  mock.restoreAll();
  return checkoutEnabled;
}

// Antes de qualquer resposta boa: o processo guarda a última.
for (const [reason, respond] of Object.entries(FAILURES)) {
  test(`orçamento com falha (${reason}): a página abre, sem carrinho`, async () => {
    assert.equal(await loadFailing(respond), false);
  });
}

test("uma falha mantém a última resposta conhecida", async () => {
  for (const enabled of [true, false]) {
    stubStore(() => Response.json({ enabled }));
    await load();
    mock.restoreAll();
    for (const respond of Object.values(FAILURES)) {
      assert.equal(await loadFailing(respond), enabled);
    }
  }
});

test("a raiz diz se a loja fecha pedidos", async () => {
  for (const enabled of [true, false]) {
    const urls = stubStore(() => Response.json({ enabled }));
    const { store, checkoutEnabled } = await load();
    assert.equal(checkoutEnabled, enabled);
    assert.equal(store.name, "Loja da Lia");
    assert.equal(urls.length, 2);
    mock.restoreAll();
  }
});

test("as duas leituras saem juntas", async () => {
  const { promise, resolve } = Promise.withResolvers<Response>();
  const urls = stubApi((url) =>
    url.endsWith("/store") ? promise : Response.json({ enabled: true }),
  );
  const pending = load();
  assert.equal(urls.length, 2);
  resolve(Response.json(fullStore()));
  assert.equal((await pending).checkoutEnabled, true);
});
