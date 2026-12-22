import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { CatalogRequests } from "@/requests/catalog.requests.server";
import { isNotFound, stubApi } from "@/testing/api-stub";
import { apiGet } from "./api.server";

afterEach(() => mock.restoreAll());

test("devolve o JSON da API", async () => {
  const urls = stubApi(() => Response.json({ name: "Loja" }));
  assert.deepEqual(await apiGet("/store"), { name: "Loja" });
  assert.match(urls[0] ?? "", /\/store$/);
});

test("404 e 400 da API viram página não encontrada", async () => {
  for (const status of [404, 400]) {
    stubApi(() => new Response(null, { status }));
    await assert.rejects(apiGet("/x"), isNotFound, String(status));
    mock.restoreAll();
  }
});

test("falha da API vira erro, não 404", async () => {
  stubApi(() => new Response(null, { status: 500 }));
  await assert.rejects(apiGet("/x"), {
    name: "Error",
    message: "A API respondeu 500 em /x",
  });
});

test("produto '.' ou '..' é 404 sem chegar à API", async () => {
  const urls = stubApi(() => Response.json({}));
  for (const slug of [".", ".."]) {
    await assert.rejects(CatalogRequests.readProduct(slug), isNotFound, slug);
  }
  assert.deepEqual(urls, []);
});
