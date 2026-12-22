import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { hasDuplicates, normalizeText, slugify } from "./text.js";

describe("text helpers", () => {
  test("normalizes case and accents", () => {
    assert.equal(normalizeText("Açaí"), "acai");
    assert.equal(normalizeText("AÇAÍ"), "acai");
    assert.notEqual(normalizeText("P"), normalizeText("PP"));
  });

  test("detects repeated values", () => {
    assert.equal(hasDuplicates(["a", "b"]), false);
    assert.equal(hasDuplicates(["a", "b", "a"]), true);
    assert.equal(hasDuplicates([]), false);
  });

  test("builds a slug from the name", () => {
    assert.equal(slugify("Camiseta Básica", "produto"), "camiseta-basica");
    assert.equal(slugify("  --Pão & Café (500g)! ", "x"), "pao-cafe-500g");
  });

  test("uses the fallback when nothing is left", () => {
    assert.equal(slugify("★ ★", "produto"), "produto");
    assert.equal(slugify("", "produto"), "produto");
  });
});
