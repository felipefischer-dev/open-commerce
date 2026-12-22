import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { isNotFound, stubApi } from "@/testing/api-stub";
import type { Route as HomeRoute } from "./+types/home";
import type { Route as MediaRoute } from "./+types/media";
import { loader as homeLoader } from "./home";
import { loader as mediaLoader } from "./media";
import { loader as notFoundLoader } from "./not-found";

const FILE = "0f8fad5b-d9cb-469f-a165-70867728950e.webp";

afterEach(() => mock.restoreAll());

function home(search: string) {
  const request = new Request(`http://loja.test/${search}`);
  return homeLoader({ request, params: {} } as HomeRoute.LoaderArgs);
}

function media(file: string) {
  return mediaLoader({ params: { file } } as MediaRoute.LoaderArgs);
}

test("a página inicial aceita até a última página", async () => {
  const urls = stubApi(() =>
    Response.json({ items: [], page: 2, pageCount: 2 }),
  );
  assert.equal((await home("?pagina=2")).page, 2);
  assert.match(urls[0] ?? "", /\/catalog\/products\?page=2$/);
});

test("uma página além da última é 404", async () => {
  stubApi(() => Response.json({ items: [], page: 3, pageCount: 2 }));
  await assert.rejects(home("?pagina=3"), isNotFound);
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
