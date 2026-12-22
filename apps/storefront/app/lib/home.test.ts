import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { TestimonialSource } from "@open-commerce/shared";
import { loadHome } from "./home.server";
import type { CatalogPage, Testimonial } from "./types";

const catalog: CatalogPage = { items: [], page: 1, pageCount: 2 };
// Fora de ordem de propósito: quem ordena é a API.
const testimonials: Testimonial[] = ["2", "3", "1"].map((id) => ({
  id,
  name: "Nome",
  text: "Texto",
  rating: null,
  source: TestimonialSource.OTHER,
  photo: null,
}));

type Answer = (signal: AbortSignal) => Response | Promise<Response>;

/** Responde no lugar da API e devolve os pedidos feitos. */
function stubApi(answers: { products: Answer; testimonials: Answer }) {
  const requests: { path: string; signal: AbortSignal }[] = [];
  mock.method(
    globalThis,
    "fetch",
    async (url: string, { signal }: { signal: AbortSignal }) => {
      const { pathname, search } = new URL(url);
      requests.push({ path: pathname + search, signal });
      return pathname === "/catalog/testimonials"
        ? answers.testimonials(signal)
        : answers.products(signal);
    },
  );
  return requests;
}

let logged = mock.fn();
beforeEach(() => {
  logged = mock.fn();
  mock.method(console, "error", logged);
});
afterEach(() => mock.restoreAll());

test("a primeira página traz os depoimentos na ordem da API", async () => {
  stubApi({
    products: () => Response.json(catalog),
    testimonials: () => Response.json(testimonials),
  });
  assert.deepEqual(await loadHome("1"), { ...catalog, testimonials });
  assert.equal(logged.mock.callCount(), 0);
});

test("falha nos depoimentos vira lista vazia e fica no log", async () => {
  const failures: Answer[] = [
    () => new Response(null, { status: 500 }),
    () => new Response(null, { status: 404 }),
    () => new Response("<html>", { status: 200 }),
    () => Promise.reject(new TypeError("fetch failed")),
    () => Promise.reject(new DOMException("timeout", "TimeoutError")),
  ];
  for (const [index, failure] of failures.entries()) {
    mock.restoreAll();
    mock.method(console, "error", logged);
    stubApi({
      products: () => Response.json(catalog),
      testimonials: failure,
    });
    assert.deepEqual((await loadHome("1")).testimonials, []);
    assert.equal(logged.mock.callCount(), index + 1);
  }
});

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
  const requests = stubApi({
    products: () => Response.json(catalog),
    testimonials: (signal) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      }),
  });
  const aborted = () =>
    requests.filter(({ signal }) => signal.aborted).map(({ path }) => path);

  const home = loadHome("1");
  t.mock.timers.tick(2_000);
  assert.deepEqual(aborted(), ["/catalog/testimonials"]);
  assert.deepEqual(await home, { ...catalog, testimonials: [] });

  t.mock.timers.tick(7_999);
  assert.deepEqual(aborted(), ["/catalog/testimonials"]);
  t.mock.timers.tick(1);
  assert.equal(aborted().length, 2);
});

test("falha nos produtos continua derrubando a página", async () => {
  stubApi({
    products: () => new Response(null, { status: 500 }),
    testimonials: () => Response.json(testimonials),
  });
  await assert.rejects(loadHome("1"), /A API respondeu 500/);
});

test("página que não existe continua sendo 404", async () => {
  stubApi({
    products: () => Response.json({ ...catalog, page: 3 }),
    testimonials: () => Response.json(testimonials),
  });
  await assert.rejects(
    loadHome("3"),
    (error) => error instanceof Response && error.status === 404,
  );
});

test("só a primeira página busca os depoimentos", async () => {
  const requests = stubApi({
    products: () => Response.json({ ...catalog, page: 2 }),
    testimonials: () => Response.json(testimonials),
  });
  assert.deepEqual((await loadHome("2")).testimonials, []);
  assert.deepEqual(
    requests.map(({ path }) => path),
    ["/catalog/products?page=2"],
  );
});
