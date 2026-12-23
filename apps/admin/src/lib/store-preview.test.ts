import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  ProductAvailability,
  ProductStatus,
  STORE_COVER_MIN_WIDTH,
  StoreTheme,
} from "@open-commerce/shared";
import { makePhoto, makeStore } from "./store.fixture.js";
import { previewContent } from "./store-preview.js";
import type { ProductSummary } from "./types.js";

function product(
  id: string,
  changes: Partial<ProductSummary> = {},
): ProductSummary {
  return {
    id,
    name: `Produto ${id}`,
    status: ProductStatus.PUBLISHED,
    availability: ProductAvailability.IN_STOCK,
    minPriceCents: 1000,
    maxPriceCents: 1000,
    totalStock: 1,
    activeVariantCount: 1,
    thumbUrl: `/media/${id}-sm.webp`,
    coverSize: { width: 1200, height: 900 },
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...changes,
  };
}

const store = makeStore();
const cover = makePhoto("capa");
const withCover = { logo: null, cover };
const bare = { logo: null, cover: null };
const ids = (items: { id: string }[]) => items.map(({ id }) => id);

describe("prévia da loja", () => {
  test("sem frase, abre com o nome; sem nome, com um exemplo", () => {
    const named = makeStore({ tagline: "  " });
    assert.equal(previewContent(named, bare, []).title, "Oficina da Lia");
    const empty = makeStore({ tagline: "", name: "" });
    assert.equal(previewContent(empty, bare, []).title, "Nome da loja");
  });

  test("abre com a capa larga e, sem ela, com o produto mais novo", () => {
    const items = [product("1"), product("3"), product("2")];
    assert.equal(previewContent(store, withCover, items).photo, cover.url);
    const narrow = { ...cover, width: STORE_COVER_MIN_WIDTH - 1 };
    const photos = { logo: null, cover: narrow };
    const content = previewContent(store, photos, items);
    assert.equal(content.photo, "/media/3-sm.webp");
    assert.equal(content.second, "/media/2-sm.webp");
    assert.deepEqual(ids(content.products), ["1", "3", "2"]);
  });

  test("só a Vitrine põe um segundo produto na abertura", () => {
    const items = [product("1"), product("2")];
    const other = makeStore({ theme: StoreTheme.WORKBENCH });
    const content = previewContent(other, withCover, items);
    assert.equal(content.second, null);
    assert.deepEqual(ids(content.products), ["2", "1"]);
  });

  test("só entram produtos publicados e, se algum tiver foto, com foto", () => {
    const items = [
      product("1"),
      product("2", { thumbUrl: null, coverSize: null }),
      product("3", { status: ProductStatus.DRAFT }),
    ];
    const content = previewContent(store, withCover, items);
    assert.deepEqual(ids(content.products), ["1"]);
    // O sem foto também está à venda, na lista de produtos.
    assert.equal(content.action, "Ver os produtos");
    const open = previewContent(store, bare, items);
    assert.equal(open.photo, "/media/1-sm.webp");
    assert.equal(open.single, null);
    assert.deepEqual(ids(open.products), ["1"]);
  });

  test("o único produto, na foto de abertura, não se repete", () => {
    const content = previewContent(store, bare, [product("1")]);
    assert.equal(content.single?.id, "1");
    assert.deepEqual(content.products, []);
    assert.equal(content.action, "Ver o produto");
  });

  test("não abre com foto que a loja recusaria", () => {
    const items = [
      product("4", { coverSize: { width: 799, height: 799 } }),
      product("3", { coverSize: { width: 900, height: 1600 } }),
      product("2"),
      product("1", { coverSize: { width: 600, height: 500 } }),
    ];
    const content = previewContent(store, bare, items);
    assert.equal(content.photo, "/media/2-sm.webp");
    assert.equal(content.second, "/media/4-sm.webp");
    const refused = previewContent(store, bare, items.slice(0, 2));
    assert.equal(refused.photo, null);
    assert.equal(refused.second, null);
    assert.deepEqual(ids(refused.products), ["4", "3"]);
  });

  test("sem produtos, mostra exemplos sem foto", () => {
    const content = previewContent(store, bare, []);
    assert.equal(content.photo, null);
    assert.equal(content.products.length, 2);
    assert.ok(content.products.every(({ photo }) => photo === null));
    assert.equal(content.samples, true);
    assert.equal(previewContent(store, bare, [product("1")]).samples, false);
  });

  test("preço que varia mostra o menor", () => {
    const items = [product("1", { maxPriceCents: 2000 })];
    const [first] = previewContent(store, withCover, items).products;
    assert.match(first?.price ?? "", /^A partir de R\$/);
  });
});
