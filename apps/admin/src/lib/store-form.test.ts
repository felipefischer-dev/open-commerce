import assert from "node:assert/strict";
import { test } from "node:test";
import { STORE_THEME_COLORS, StoreTheme } from "@open-commerce/shared";
import {
  changeTheme,
  fromStore,
  hasCustomColors,
  missingInfo,
  previewColors,
  shouldReplaceForm,
  tidyColor,
  toPayload,
  validateStore,
} from "@/lib/store-form";
import type { Store } from "@/lib/types";

const store: Store = {
  name: "Oficina da Lia",
  theme: StoreTheme.SHOWCASE,
  colors: { ...STORE_THEME_COLORS[StoreTheme.SHOWCASE] },
  document: "11222333000181",
  address: "Rua das Flores, 10",
  email: "oi@loja.com.br",
  whatsapp: "41987654321",
  returnPolicy: "Até 7 dias.",
  revision: 4,
};

test("abre formatado e salva sem pontuação", () => {
  const state = fromStore(store);
  assert.equal(state.document, "11.222.333/0001-81");
  assert.equal(state.whatsapp, "(41) 98765-4321");
  assert.deepEqual(toPayload(state, 4), store);
});

test("a cor aceita código sem # e em maiúsculas", () => {
  assert.equal(tidyColor(" 1E3A5F "), "#1e3a5f");
  assert.equal(tidyColor("#1e3"), "#1e3");
});

test("trocar de tema leva as cores, menos as que a pessoa escolheu", () => {
  const state = fromStore(store);
  const workbench = changeTheme(state, StoreTheme.WORKBENCH);
  assert.deepEqual(workbench.colors, STORE_THEME_COLORS[StoreTheme.WORKBENCH]);
  assert.equal(hasCustomColors(workbench), false);

  const colors = { primary: "#aa0000", background: "#ffffff" };
  const custom = changeTheme({ ...state, colors }, StoreTheme.LABEL);
  assert.deepEqual(custom.colors, colors);
  assert.equal(hasCustomColors(custom), true);
});

test("a prévia não quebra com um código pela metade", () => {
  const state = fromStore(store);
  assert.deepEqual(
    previewColors({
      ...state,
      colors: { primary: "#12", background: "eeeeee" },
    }),
    { primary: "#1f4a3d", background: "#eeeeee" },
  );
});

test("os erros vêm na ordem da tela", () => {
  const errors = validateStore({
    ...fromStore(store),
    name: " ",
    colors: { primary: "azul", background: "" },
    document: "123",
    whatsapp: "98765-4321",
    email: "oi@",
  });
  assert.deepEqual(
    [...errors.keys()],
    ["name", "primary", "background", "document", "whatsapp", "email"],
  );
  assert.equal(validateStore(fromStore(store)).size, 0);
});

test("contato e documento são opcionais, mas a tela avisa", () => {
  const blank = {
    ...fromStore(store),
    document: "",
    address: "",
    email: "",
    whatsapp: "",
    returnPolicy: "",
  };
  assert.equal(validateStore(blank).size, 0);
  assert.deepEqual(missingInfo(blank), [
    "CPF ou CNPJ",
    "endereço",
    "contato",
    "trocas e devoluções",
  ]);
  assert.deepEqual(missingInfo({ ...blank, email: "oi@loja.com" }), [
    "CPF ou CNPJ",
    "endereço",
    "trocas e devoluções",
  ]);
});

test("o e-mail segue a mesma regra da API", () => {
  const state = fromStore(store);
  for (const email of ["joão@loja.com", "a..b@loja.com", "a@loja.com.br."]) {
    assert.deepEqual([...validateStore({ ...state, email }).keys()], ["email"]);
  }
  assert.equal(validateStore({ ...state, email: " oi@loja.com " }).size, 0);
});

test("uma versão mais nova só entra se nada foi digitado", () => {
  const saved = { state: fromStore(store), revision: 4 };
  const typed = { ...saved.state, name: "Outro nome" };
  assert.equal(shouldReplaceForm(saved, { ...saved.state }, 5), true);
  assert.equal(shouldReplaceForm(saved, typed, 5), false);
  assert.equal(shouldReplaceForm(saved, saved.state, 4), false);
  assert.equal(shouldReplaceForm(saved, saved.state, 3), false);
});
