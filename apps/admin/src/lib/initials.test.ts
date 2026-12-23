import assert from "node:assert/strict";
import { test } from "node:test";
import { initials } from "@/lib/initials";

test("um nome só vira uma letra", () => {
  assert.equal(initials("nome"), "N");
});

test("nome composto usa o primeiro e o último", () => {
  assert.equal(initials("Nome do Cliente"), "NC");
  assert.equal(initials("Nome Meio S."), "NS");
});

test("acentos continuam, mesmo quando vêm separados da letra", () => {
  assert.equal(initials("érica Ávila"), "ÉÁ");
  assert.equal(initials("Érica"), "É");
});

test("espaços sobrando não contam", () => {
  assert.equal(initials("  Nome \n  Cliente  "), "NC");
  assert.equal(initials("   "), "");
});

test("emoji só aparece quando não há letra", () => {
  assert.equal(initials("🌸 Nome 🌸"), "N");
  assert.equal(initials("👩‍🎨 🌸"), "👩‍🎨");
});
