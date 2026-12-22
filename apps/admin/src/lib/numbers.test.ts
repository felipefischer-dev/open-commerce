import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCents } from "@open-commerce/shared";
import {
  parseInteger,
  parseMeasure,
  parsePrice,
  tidyPrice,
} from "@/lib/numbers";

const PRICES: [string, number | null][] = [
  ["59,90", 5990],
  ["59.90", 5990],
  ["1.234,56", 123456],
  ["1234,56", 123456],
  ["R$ 59", 5900],
  ["r$59,9", 5990],
  [" 59 ", 5900],
  ["59,", 5900],
  ["1.234", 123400],
  ["1.234.567,89", 123456789],
  ["0,01", 1],
  ["0", 0],
  ["8,2", 820],
  ["19,99", 1999],
  ["", null],
  ["R$", null],
  ["abc", null],
  ["-5", null],
  ["1,234", null],
  ["1,234.56", null],
  ["12.34.56", null],
  ["1.2345", null],
  ["5 9", null],
];

for (const [text, cents] of PRICES) {
  test(`preço "${text}" vira ${cents}`, () => {
    assert.equal(parsePrice(text), cents);
  });
}

test("o preço formatado volta para os mesmos centavos", () => {
  for (const cents of [1, 10, 99, 100, 5990, 113, 123456, 10_000_000]) {
    assert.equal(parsePrice(formatCents(cents)), cents);
  }
});

test("ao sair do campo o preço é formatado, e o texto inválido fica", () => {
  assert.equal(tidyPrice("59.9"), formatCents(5990));
  assert.equal(tidyPrice("abc"), "abc");
  assert.equal(tidyPrice(""), "");
});

test("inteiros aceitam ponto de milhar e recusam o resto", () => {
  assert.equal(parseInteger(" 12 "), 12);
  assert.equal(parseInteger("1.500"), 1500);
  for (const text of ["", "1,5", "1.5", "-1", "1e3"]) {
    assert.equal(parseInteger(text), null);
  }
});

test("medidas aceitam vírgula ou ponto decimal", () => {
  assert.equal(parseMeasure("10,5"), 10.5);
  assert.equal(parseMeasure("10.5"), 10.5);
  assert.equal(parseMeasure("30"), 30);
  for (const text of ["", "-1", "1,2,3", "a"]) {
    assert.equal(parseMeasure(text), null);
  }
});
