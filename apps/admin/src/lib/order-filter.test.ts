import assert from "node:assert/strict";
import { test } from "node:test";
import { OrderStatus } from "@open-commerce/shared";
import {
  cleanSearch,
  listState,
  listUrl,
  OrderListState,
  orderListState,
  readOrderQuery,
  SEARCH_MAX_LENGTH,
  toSearchParams,
} from "@/lib/order-filter";
import type { OrderPageData, OrderSummary } from "@/lib/types";

function read(search: string) {
  return readOrderQuery(new URLSearchParams(search));
}

test("sem nada na URL, mostra tudo desde a primeira página", () => {
  assert.deepEqual(read(""), { status: null, q: "", page: 1 });
});

test("lê os filtros da URL e escreve os mesmos de volta", () => {
  const query = { status: OrderStatus.READY, q: "Ana & Bia", page: 3 };
  assert.deepEqual(read(toSearchParams(query).toString()), query);
});

test("o que é padrão não suja a URL", () => {
  const params = toSearchParams({ status: null, q: "", page: 1 });
  assert.equal(params.toString(), "");
});

test("situação e página inválidas viram o padrão", () => {
  assert.equal(read("status=pago").status, null);
  for (const page of ["0", "-1", "1.5", "abc", "10001", "99999", ""]) {
    assert.equal(read(`page=${page}`).page, 1, page);
  }
  assert.equal(read("page=10000").page, 10_000);
});

test("a busca perde espaços nas pontas e caracteres de controle", () => {
  assert.equal(cleanSearch("  Ana\u0000 Souza\u0007 "), "Ana Souza");
  assert.equal(cleanSearch("Ana\tSouza\r\n"), "Ana Souza");
  assert.equal(read("q=%00%20").q, "");
});

test("a busca para no limite da API", () => {
  assert.equal(cleanSearch("a".repeat(121)).length, SEARCH_MAX_LENGTH);
  assert.equal(cleanSearch(`${"a".repeat(119)} b`), "a".repeat(119));
});

test("acha o número escrito como aparece na tela", () => {
  for (const text of [
    "1001",
    "#1001",
    "# 1001",
    "Pedido 1001",
    "pedido #1001",
  ]) {
    assert.equal(cleanSearch(text), "1001", text);
  }
  for (const text of ["Pedido", "#", "ana#1001", "ana1001@example.com"]) {
    assert.equal(cleanSearch(text), text);
  }
});

const counts: OrderPageData["counts"] = {
  [OrderStatus.AWAITING_PAYMENT]: 0,
  [OrderStatus.PAID]: 0,
  [OrderStatus.PREPARING]: 0,
  [OrderStatus.READY]: 0,
  [OrderStatus.SHIPPED]: 0,
  [OrderStatus.DELIVERED]: 0,
  [OrderStatus.CANCELED]: 0,
};
const empty: OrderPageData = {
  items: [],
  page: 1,
  pageCount: 1,
  total: 0,
  counts,
};

test("separa loja sem pedidos, busca sem resultado e página que sumiu", () => {
  assert.equal(orderListState(empty, { q: "" }), OrderListState.NEVER_SOLD);
  assert.equal(orderListState(empty, { q: "ana" }), OrderListState.NO_RESULTS);
  const sold = { ...empty, counts: { ...counts, [OrderStatus.PAID]: 2 } };
  assert.equal(orderListState(sold, { q: "" }), OrderListState.NO_RESULTS);
  assert.equal(
    orderListState({ ...sold, page: 9, total: 2 }, { q: "" }),
    OrderListState.PAGE_TOO_HIGH,
  );
  const items = [{ id: "1" } as OrderSummary];
  assert.equal(
    orderListState({ ...sold, total: 2, items }, { q: "" }),
    OrderListState.FILLED,
  );
});

test("a resposta de uma busca antiga não faz a loja parecer sem pedidos", () => {
  assert.equal(
    orderListState(empty, { q: "" }, true),
    OrderListState.NO_RESULTS,
  );
});

test("voltar do pedido mantém os filtros da lista", () => {
  assert.equal(
    listUrl(listState("?status=paid&page=2")),
    "/pedidos?status=paid&page=2",
  );
  assert.equal(listUrl(listState("")), "/pedidos");
  for (const state of [null, "x", {}, { orderList: 1 }]) {
    assert.equal(listUrl(state), "/pedidos");
  }
});
