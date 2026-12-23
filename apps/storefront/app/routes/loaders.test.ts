import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { isNotFound, stubApi } from "@/testing/api-stub";
import { bareStore, items } from "@/testing/fixtures";
import type { Route as MediaRoute } from "./+types/media";
import type { Route as ProductsRoute } from "./+types/products";
import { loader as aboutLoader } from "./about";
import { loader as homeLoader } from "./home";
import { loader as mediaLoader } from "./media";
import { loader as notFoundLoader } from "./not-found";
import { loader as productsLoader } from "./products";
import * as returnsRoute from "./returns";

const FILE = "0f8fad5b-d9cb-469f-a165-70867728950e.webp";

afterEach(() => mock.restoreAll());

function products(search: string) {
  const request = new Request(`http://loja.test/produtos${search}`);
  return productsLoader({ request, params: {} } as ProductsRoute.LoaderArgs);
}

/** Responde diferente à lista completa e à lista só com foto. */
function stubCatalog(withPhoto: number, all: number): string[] {
  return stubApi((url) => {
    const count = url.includes("withPhoto=true") ? withPhoto : all;
    return Response.json({
      items: items(count),
      page: 1,
      pageCount: 1,
      total: count,
    });
  });
}

function media(file: string) {
  return mediaLoader({ params: { file } } as MediaRoute.LoaderArgs);
}

test("a página inicial mostra só produtos com foto, e conta todos", async () => {
  stubCatalog(3, 5);
  const { items: shown, total } = await homeLoader();
  assert.equal(shown.length, 3);
  assert.equal(total, 5);
});

test("sem nenhuma foto, a página inicial usa a lista normal", async () => {
  stubCatalog(0, 2);
  const { items: shown, total } = await homeLoader();
  assert.equal(shown.length, 2);
  assert.equal(total, 2);
});

test("a página inicial leva no máximo oito produtos", async () => {
  stubCatalog(20, 20);
  assert.equal((await homeLoader()).items.length, 8);
});

test("a lista aceita até a última página", async () => {
  const urls = stubApi(() =>
    Response.json({ items: [], page: 2, pageCount: 2, total: 30 }),
  );
  assert.equal((await products("?pagina=2")).page, 2);
  assert.match(urls[0] ?? "", /\/catalog\/products\?page=2$/);
});

test("uma página além da última é 404", async () => {
  stubApi(() => Response.json({ items: [], page: 3, pageCount: 2, total: 30 }));
  await assert.rejects(products("?pagina=3"), isNotFound);
});

test("/sobre é 404 sem história", async () => {
  stubApi(() => Response.json({ ...bareStore(), about: " " }));
  await assert.rejects(aboutLoader(), isNotFound);
  mock.restoreAll();
  stubApi(() => Response.json({ ...bareStore(), about: "Desde 2016." }));
  assert.deepEqual(await aboutLoader(), { about: "Desde 2016." });
});

test("/trocas não depende de nada para existir", () => {
  assert.equal("loader" in returnsRoute, false);
});

test("endereço desconhecido é 404", () => {
  assert.throws(() => notFoundLoader(), isNotFound);
});

test("a foto repassa só os cabeçalhos conhecidos", async () => {
  const urls = stubApi(
    () =>
      new Response("foto", {
        headers: {
          "content-type": "image/webp",
          "content-length": "4",
          "cache-control": "public, max-age=60",
          "set-cookie": "a=b",
          "x-powered-by": "api",
        },
      }),
  );
  for (const file of [FILE, FILE.replace(".webp", "-sm.webp")]) {
    const response = await media(file);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "foto");
    assert.deepEqual(Object.fromEntries(response.headers), {
      "cache-control": "public, max-age=60",
      "content-length": "4",
      "content-type": "image/webp",
      "x-content-type-options": "nosniff",
    });
    assert.ok(urls.at(-1)?.endsWith(`/media/${file}`));
  }
});

test("foto que não existe é 404; falha da API é 502", async () => {
  stubApi(() => new Response(null, { status: 404 }));
  await assert.rejects(media(FILE), isNotFound);
  mock.restoreAll();
  stubApi(() => new Response("detalhe interno", { status: 500 }));
  const response = await media(FILE);
  assert.equal(response.status, 502);
  assert.equal(await response.text(), "");
});

test("nome que não é de foto é 404 sem chegar à API", async () => {
  const urls = stubApi(() => new Response("x"));
  for (const file of ["..", "../store", "a.webp", `${FILE}.exe`]) {
    await assert.rejects(media(file), isNotFound, file);
  }
  assert.deepEqual(urls, []);
});
