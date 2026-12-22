import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesSearch } from "@/lib/text";

test("a busca ignora acentos e maiúsculas", () => {
  assert.equal(matchesSearch("Calça de Algodão", "calca"), true);
  assert.equal(matchesSearch("Calca de algodao", "ALGODÃO"), true);
  assert.equal(matchesSearch("Boné", "camisa"), false);
});

test("a busca aceita palavras fora de ordem e espaços sobrando", () => {
  assert.equal(matchesSearch("Camiseta azul lisa", " lisa  camiseta "), true);
  assert.equal(matchesSearch("Camiseta azul lisa", "camiseta verde"), false);
});

test("busca vazia mostra tudo", () => {
  assert.equal(matchesSearch("Camiseta", ""), true);
  assert.equal(matchesSearch("Camiseta", "   "), true);
});
