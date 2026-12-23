import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { isNotFound, stubApi } from "@/testing/api-stub";
import { bareStore, items, testimonial } from "@/testing/fixtures";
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

// Fora de ordem de propósito: quem ordena é a API.
const TESTIMONIALS = ["2", "3", "1"].map((id) => testimonial(id));

function isTestimonials(url: string): boolean {
  return new URL(url).pathname === "/catalog/testimonials";
}

/** Responde diferente à lista completa, à lista só com foto e aos depoimentos. */
function stubCatalog(
  withPhoto: number,
  all: number,
  respondTestimonials: Parameters<typeof stubApi>[0] = () =>
    Response.json(TESTIMONIALS),
): string[] {
  return stubApi((url, signal, init) => {
    if (isTestimonials(url)) return respondTestimonials(url, signal, init);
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

test("a página inicial traz os depoimentos na ordem da API", async () => {
  const log = mock.method(console, "error", () => {});
  const urls = stubCatalog(3, 5);
  assert.deepEqual((await homeLoader()).testimonials, TESTIMONIALS);
  assert.equal(urls.length, 3);
  assert.equal(log.mock.callCount(), 0);
});

const FAILURES: Record<string, () => Response | Promise<Response>> = {
  "erro da API": () => new Response(null, { status: 500 }),
  "endereço desconhecido": () => new Response(null, { status: 404 }),
  "JSON inválido": () => new Response("<html>"),
  "rede fora": () => Promise.reject(new TypeError("fetch failed")),
};

for (const [reason, respond] of Object.entries(FAILURES)) {
  test(`depoimentos com falha (${reason}) não derrubam a página`, async () => {
    const log = mock.method(console, "error", () => {});
    stubCatalog(3, 5, respond);
    const home = await homeLoader();
    assert.deepEqual(home.testimonials, []);
    assert.equal(home.items.length, 3);
    assert.equal(home.total, 5);
    assert.equal(log.mock.callCount(), 1);
  });
}

test("depoimentos lentos são abandonados bem antes dos produtos", async (t) => {
  // `AbortSignal.timeout` não segue o relógio simulado; `setTimeout`, sim.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    const controller = new AbortController();
    setTimeout(
      () => controller.abort(new DOMException("timeout", "TimeoutError")),
      ms,
    );
    return controller.signal;
  });
  const log = mock.method(console, "error", () => {});
  const signals = new Map<string, AbortSignal>();
  stubApi((url, signal) => {
    assert.ok(signal);
    signals.set(url, signal);
    if (!isTestimonials(url)) {
      return Response.json({
        items: items(1),
        page: 1,
        pageCount: 1,
        total: 1,
      });
    }
    return new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
    });
  });
  const aborted = () =>
    [...signals].filter(([, { aborted }]) => aborted).map(([url]) => url);

  const home = homeLoader();
  t.mock.timers.tick(1_999);
  assert.deepEqual(aborted(), []);
  t.mock.timers.tick(1);
  assert.equal(aborted().length, 1);
  assert.ok(isTestimonials(aborted()[0] ?? ""));
  assert.deepEqual((await home).testimonials, []);
  assert.equal(log.mock.callCount(), 1);

  t.mock.timers.tick(7_999);
  assert.equal(aborted().length, 1);
  t.mock.timers.tick(1);
  assert.equal(aborted().length, 3);
});

test("falha em qualquer lista de produtos derruba a página inicial", async () => {
  for (const broken of [true, false]) {
    stubApi((url) => {
      if (isTestimonials(url)) return Response.json(TESTIMONIALS);
      return url.includes("withPhoto=true") === broken
        ? new Response(null, { status: 500 })
        : Response.json({ items: items(1), page: 1, pageCount: 1, total: 1 });
    });
    await assert.rejects(homeLoader(), /A API respondeu 500/);
    mock.restoreAll();
  }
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
