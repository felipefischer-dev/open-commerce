import assert from "node:assert/strict";
import { test } from "node:test";
import { returnPath, returnState } from "@/lib/return-path";

test("depois de entrar, volta para a página pedida, com filtro e âncora", () => {
  const location = { pathname: "/pedidos/abc", search: "?a=1&b=2", hash: "#x" };
  assert.equal(returnPath(returnState(location)), "/pedidos/abc?a=1&b=2#x");
  assert.equal(
    returnPath(returnState({ pathname: "/loja", search: "", hash: "" })),
    "/loja",
  );
});

test("sem página pedida, vai para o início", () => {
  for (const state of [
    null,
    undefined,
    "x",
    1,
    {},
    { passwordChanged: true },
  ]) {
    assert.equal(returnPath(state), "/");
  }
  assert.equal(returnPath({ returnTo: 7 }), "/");
});

test("endereço de fora, da entrada ou da saída vira o início", () => {
  for (const returnTo of [
    "",
    "pedidos",
    "https://outro.example.com/pedidos",
    "//outro.example.com",
    "//outro.example.com/pedidos",
    "/\\outro.example.com/pedidos",
    "/.//outro.example.com",
    "/\\outro.example.com",
    "/\t/outro.example.com",
    "javascript:alert(1)",
    "/login",
    "/login?x=1",
    "/LOGIN/",
    "/sair",
    "/sair#x",
    "/%73air",
    "/pedidos/../sair",
    "/%E0%A4%A",
  ]) {
    assert.equal(returnPath({ returnTo }), "/", returnTo);
  }
  // Só o caminho inteiro conta.
  assert.equal(returnPath({ returnTo: "/sairam" }), "/sairam");
});
