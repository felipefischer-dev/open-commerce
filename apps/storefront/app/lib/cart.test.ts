import assert from "node:assert/strict";
import { test } from "node:test";
import { variantId } from "@/testing/fixtures";
import {
  addItem,
  CART_MAX_LENGTH,
  type Cart,
  countUnits,
  EMPTY_CART,
  ITEMS_LIMIT,
  parseCart,
  QUANTITY_LIMIT,
  removeItem,
  setQuantity,
} from "./cart";

function item(id: number, quantity = 1) {
  return { slug: `p-${id}`, variantId: variantId(String(id)), quantity };
}

function full(count: number): Cart {
  return Array.from({ length: count }, (_, index) => item(index + 1));
}

test("a mesma variação soma; outra entra no fim", () => {
  const { cart } = addItem([item(1, 2)], item(1, 3));
  assert.deepEqual(cart, [item(1, 5)]);
  assert.deepEqual(addItem(cart, item(2)).cart, [item(1, 5), item(2)]);
  assert.equal(countUnits(addItem(cart, item(2)).cart), 6);
});

test("não passa de 99 unidades, e avisa", () => {
  assert.deepEqual(addItem([item(1, 98)], item(1)), {
    cart: [item(1, 99)],
    notice: null,
  });
  assert.deepEqual(addItem([item(1, 99)], item(1)), {
    cart: [item(1, 99)],
    notice: QUANTITY_LIMIT,
  });
  assert.deepEqual(setQuantity([item(1)], item(1).variantId, 100), {
    cart: [item(1, 99)],
    notice: QUANTITY_LIMIT,
  });
  assert.deepEqual(setQuantity([item(1, 2)], item(1).variantId, 0).cart, [
    item(1, 1),
  ]);
});

test("não passa de 30 itens, e avisa; somar em um deles ainda vale", () => {
  const cart = full(30);
  assert.equal(addItem(full(29), item(30)).cart.length, 30);
  assert.deepEqual(addItem(cart, item(31)), { cart, notice: ITEMS_LIMIT });
  const merged = addItem(cart, item(30));
  assert.equal(merged.notice, null);
  assert.equal(merged.cart.at(-1)?.quantity, 2);
});

test("desfazer devolve o item ao mesmo lugar", () => {
  const cart = full(3);
  const without = removeItem(cart, item(2).variantId).cart;
  assert.deepEqual(without, [item(1), item(3)]);
  assert.deepEqual(addItem(without, item(2), 1).cart, cart);
});

test("lê de volta o que gravou, só com os três campos", () => {
  const cart = [item(1, 99), item(2)];
  assert.deepEqual(parseCart(JSON.stringify(cart)), cart);
  const extra = [{ ...item(1), priceCents: 1, name: "x" }];
  assert.deepEqual(parseCart(JSON.stringify(extra)), [item(1)]);
});

test("o maior carrinho permitido cabe no limite de tamanho", () => {
  const cart = full(30).map((entry) => ({
    ...entry,
    slug: "a".repeat(200),
    quantity: 99,
  }));
  assert.deepEqual(parseCart(JSON.stringify(cart)), cart);
});

const CORRUPT: Record<string, unknown> = {
  objeto: { items: [] },
  nulo: null,
  "item nulo": [null],
  "sem quantidade": [{ slug: "a", variantId: variantId("1") }],
  "quantidade zero": [item(1, 0)],
  "quantidade 100": [item(1, 100)],
  "quantidade quebrada": [item(1, 1.5)],
  "quantidade em texto": [{ ...item(1), quantity: "2" }],
  "endereço vazio": [{ ...item(1), slug: "" }],
  "endereço comprido": [{ ...item(1), slug: "a".repeat(201) }],
  "variação inválida": [{ ...item(1), variantId: "v1" }],
  repetido: [item(1), item(1)],
  "31 itens": full(31),
};

for (const [reason, value] of Object.entries(CORRUPT)) {
  test(`conteúdo que não serve (${reason}) vira carrinho vazio`, () => {
    assert.equal(parseCart(JSON.stringify(value)), EMPTY_CART);
  });
}

test("texto quebrado ou grande demais vira carrinho vazio", () => {
  assert.equal(parseCart("[{"), EMPTY_CART);
  const valid = JSON.stringify([item(1)]);
  assert.equal(parseCart(valid + " ".repeat(CART_MAX_LENGTH)), EMPTY_CART);
});
