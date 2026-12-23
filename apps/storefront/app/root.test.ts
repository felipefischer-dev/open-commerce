import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { StoreTheme } from "@open-commerce/shared";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { createServer } from "vite";
import { fullStore } from "@/testing/fixtures";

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

const { Layout, ErrorBoundary } = (await vite.ssrLoadModule(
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
    const root = fullStore(theme);
    const html = renderToString(
      createElement(Stub, { hydrationData: { loaderData: { root } } }),
    );
    assert.match(html, new RegExp(`data-theme="${theme}"`));
    assert.match(html, /A página não carregou/);
    assert.match(html, /Loja da Lia/);
  }
});
