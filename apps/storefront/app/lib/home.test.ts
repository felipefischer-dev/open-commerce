import assert from "node:assert/strict";
import { test } from "node:test";
import { STORE_COVER_MIN_WIDTH } from "@open-commerce/shared";
import { bareStore, fullStore, image, item, items } from "@/testing/fixtures";
import { fillsOpening, homeView, openedLast, opening } from "./home";
import { purchaseFacts } from "./purchase";

test("a foto da loja abre a página se tiver largura", () => {
  const store = {
    cover: image(STORE_COVER_MIN_WIDTH, 600),
    coverAlt: "Ateliê",
  };
  assert.deepEqual(opening(store, items(1)), {
    image: store.cover,
    alt: "Ateliê",
    slug: null,
  });
  const small = { ...store, cover: image(STORE_COVER_MIN_WIDTH - 1, 600) };
  assert.equal(opening(small, items(1))?.slug, "1");
});

test("sem foto da loja, abre a do produto mais novo que servir", () => {
  const store = { cover: null, coverAlt: "" };
  const list = [
    item("sem-foto", null),
    item("pequena", image(799, 799)),
    item("alta", image(900, 1600)),
    item("larga", image(1600, 800)),
    item("boa", image(800, 800, "Tigela azul")),
    item("outra"),
  ];
  assert.equal(opening(store, list)?.slug, "boa");
  assert.equal(opening(store, list)?.alt, "Tigela azul");
  assert.equal(opening(store, [item("outra")])?.alt, "Produto outra");
  assert.equal(opening(store, list.slice(0, 4)), null);
  assert.equal(opening(store, []), null);
});

test("só a foto deitada da loja enche a abertura a qualquer custo", () => {
  const photo = { image: image(1600, 1000), alt: "", slug: null };
  assert.equal(fillsOpening(photo), true);
  assert.equal(fillsOpening({ ...photo, slug: "caneca" }), false);
  assert.equal(fillsOpening({ ...photo, image: image(800, 1200) }), false);
});

test("a segunda foto é de outro produto e cabe no espaço largo", () => {
  const store = bareStore();
  const list = [item("a"), item("alta", image(800, 1200)), item("b")];
  const view = homeView(store, { items: list, total: 3 });
  assert.equal(view.photo?.slug, "a");
  assert.equal(view.second?.slug, "b");
  assert.equal(
    homeView(store, { items: list.slice(0, 2), total: 2 }).second,
    null,
  );
});

test("com um produto só, o botão leva até ele", () => {
  const data = { items: items(1), total: 1 };
  const own = homeView(fullStore(), data);
  assert.deepEqual(own.action, { to: "/produtos/1", label: "Ver o produto" });
  assert.equal(own.singleOpens, false);
  assert.equal(homeView(bareStore(), data).singleOpens, true);
  // O outro produto não tem foto, então não está em `items`.
  const two = homeView(bareStore(), { ...data, total: 2 });
  assert.equal(two.single, null);
  assert.equal(two.action?.to, "/produtos");
});

test("sem produtos não há botão, e o nome vira título sem a frase", () => {
  const view = homeView(bareStore(), { items: [], total: 0 });
  assert.equal(view.action, null);
  assert.equal(view.title, "Loja da Lia");
  assert.equal(
    homeView(fullStore(), { items: [], total: 0 }).title,
    "Costura sob medida",
  );
});

test("o produto que abriu a página vai para o fim da lista", () => {
  const list = items(3);
  const photo = opening({ cover: null, coverAlt: "" }, list);
  assert.deepEqual(
    openedLast(list, [photo, null]).map(({ slug }) => slug),
    ["2", "3", "1"],
  );
  assert.deepEqual(openedLast(list, [null]), list);
});

test("a desistência aparece sempre; pagamento e frete, só com texto", () => {
  const titles = (store: Parameters<typeof purchaseFacts>[0]) =>
    purchaseFacts(store).map(({ title }) => title);
  assert.deepEqual(titles(fullStore()), [
    "Pagamento",
    "Frete",
    "7 dias para desistir",
  ]);
  assert.deepEqual(titles(bareStore()), ["7 dias para desistir"]);
  assert.equal(purchaseFacts(bareStore())[0]?.to, "/trocas");
});
