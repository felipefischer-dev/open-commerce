import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatDocument,
  formatPhone,
  isValidDocument,
  isValidEmail,
  isValidPhone,
  normalizeDocument,
  normalizePhone,
} from "./store.js";

test("confere CPF e CNPJ, com ou sem pontuação", () => {
  assert.ok(isValidDocument(normalizeDocument("529.982.247-25")));
  assert.ok(isValidDocument(normalizeDocument("11.222.333/0001-81")));
  assert.ok(isValidDocument(normalizeDocument("12.abc.345/01de-35")));
  for (const wrong of [
    "",
    "52998224724",
    "11222333000180",
    "12ABC34501DE34",
    "11111111111",
    "00000000000000",
    "123",
  ]) {
    assert.equal(isValidDocument(wrong), false, wrong);
  }
});

test("mostra o documento com o nome dele", () => {
  assert.equal(formatDocument("52998224725"), "CPF 529.982.247-25");
  assert.equal(formatDocument("12ABC34501DE35"), "CNPJ 12.ABC.345/01DE-35");
});

test("aceita telefone com DDD, com ou sem o 55", () => {
  assert.equal(normalizePhone("+55 (11) 98765-4321"), "11987654321");
  assert.equal(normalizePhone("55 98765-4321"), "55987654321");
  assert.ok(isValidPhone("11987654321"));
  assert.ok(isValidPhone("1133334444"));
  assert.equal(isValidPhone("987654321"), false);
  assert.equal(isValidPhone("11887654321"), false);
  assert.equal(formatPhone("11987654321"), "(11) 98765-4321");
  assert.equal(formatPhone("1133334444"), "(11) 3333-4444");
});

test("aceita e-mail comum e recusa o que quebraria o link", () => {
  for (const right of [
    "oi@loja.com.br",
    "Lia.Souza+pedidos@minha-loja.com",
    "a_b-c@x1.co",
  ]) {
    assert.ok(isValidEmail(right), right);
  }
  for (const wrong of [
    "",
    "oi",
    "oi@",
    "oi@loja",
    "joão@loja.com",
    "oi@lojão.com",
    "a..b@loja.com",
    ".a@loja.com",
    "a.@loja.com",
    "a@loja.com.br.",
    "a@loja..com",
    "a@-loja.com",
    "a@b@loja.com",
    "a?b@loja.com",
    "a@loja.com?bcc=x",
    "a&b@loja.com",
    "a%0A@loja.com",
    "d'avila@loja.com",
    '"a"@loja.com',
    "a b@loja.com",
    "a@loja.com ",
    "a@loja.com\n",
  ]) {
    assert.equal(isValidEmail(wrong), false, wrong);
  }
});
