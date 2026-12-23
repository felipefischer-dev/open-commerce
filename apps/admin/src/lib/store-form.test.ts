import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STORE_ABOUT_MAX_LENGTH,
  STORE_INTRO_MAX_LENGTH,
  STORE_LEGAL_NAME_MAX_LENGTH,
  STORE_PAYMENT_INFO_MAX_LENGTH,
  STORE_SHIPPING_INFO_MAX_LENGTH,
  STORE_TAGLINE_MAX_LENGTH,
  STORE_THEME_COLORS,
  StoreTheme,
} from "@open-commerce/shared";
import { makePhoto, makeStore } from "@/lib/store.fixture";
import {
  changeTheme,
  fromStore,
  hasCustomColors,
  isDirty,
  missingHome,
  missingInfo,
  previewColors,
  shouldReplaceForm,
  tidyColor,
  toPayload,
  validateStore,
} from "@/lib/store-form";

const store = makeStore();

test("abre formatado e salva sem pontuação", () => {
  const state = fromStore(store);
  assert.equal(state.document, "11.222.333/0001-81");
  assert.equal(state.whatsapp, "(41) 98765-4321");
  const { logo: _logo, cover: _cover, aboutPhoto: _about, ...texts } = store;
  assert.deepEqual(toPayload(state, 4), texts);
});

test("as fotos ficam fora do formulário e do envio", () => {
  const withPhotos = makeStore({
    logo: makePhoto("logo"),
    cover: makePhoto("capa"),
    aboutPhoto: makePhoto("historia"),
  });
  const state = fromStore(withPhotos);
  for (const field of ["logo", "cover", "aboutPhoto"]) {
    assert.equal(field in state, false);
    assert.equal(field in toPayload(state, 4), false);
  }
  const saved = { state: fromStore(store), revision: 4 };
  assert.equal(isDirty(saved, state), false);
});

test("os textos da loja vão aparados", () => {
  const texts = {
    legalName: "Lia",
    tagline: "Bolsas",
    intro: "Feitas à mão",
    about: "Um.\n\nDois.",
    coverAlt: "Bolsa",
    aboutPhotoAlt: "Oficina",
    paymentInfo: "Pix",
    shippingInfo: "Correios",
  };
  const typed = Object.fromEntries(
    Object.entries(texts).map(([name, text]) => [name, `  ${text}\n`]),
  );
  const payload = toPayload({ ...fromStore(store), ...typed }, 4);
  assert.partialDeepStrictEqual(payload, texts);
});

test("cada texto da loja vai até o limite", () => {
  const state = fromStore(store);
  const limits = {
    tagline: STORE_TAGLINE_MAX_LENGTH,
    intro: STORE_INTRO_MAX_LENGTH,
    about: STORE_ABOUT_MAX_LENGTH,
    paymentInfo: STORE_PAYMENT_INFO_MAX_LENGTH,
    shippingInfo: STORE_SHIPPING_INFO_MAX_LENGTH,
    legalName: STORE_LEGAL_NAME_MAX_LENGTH,
  };
  for (const [field, max] of Object.entries(limits)) {
    const at = (length: number) => [
      ...validateStore({ ...state, [field]: "a".repeat(length) }).keys(),
    ];
    assert.deepEqual(at(max), []);
    assert.deepEqual(at(max + 1), [field]);
  }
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
    tagline: "a".repeat(200),
    legalName: "a".repeat(200),
    document: "123",
    whatsapp: "98765-4321",
    email: "oi@",
  });
  assert.deepEqual(
    [...errors.keys()],
    [
      "name",
      "primary",
      "background",
      "tagline",
      "legalName",
      "document",
      "whatsapp",
      "email",
    ],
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
    legalName: " ",
    paymentInfo: "",
    shippingInfo: "",
  };
  assert.equal(validateStore(blank).size, 0);
  const purchase = ["pagamento", "frete", "razão social ou nome completo"];
  assert.deepEqual(missingInfo(blank), [
    ...purchase,
    "CPF ou CNPJ",
    "endereço",
    "contato",
    "trocas e devoluções",
  ]);
  assert.deepEqual(missingInfo({ ...blank, email: "oi@loja.com" }), [
    ...purchase,
    "CPF ou CNPJ",
    "endereço",
    "trocas e devoluções",
  ]);
});

test("o que falta na página inicial leva à seção certa", () => {
  const state = fromStore(store);
  const blank = { ...state, tagline: " ", about: "" };
  assert.deepEqual(missingHome(blank, { cover: null }), [
    { label: "foto de capa", section: "abertura" },
    { label: "frase de abertura", section: "abertura" },
    { label: "história", section: "historia" },
  ]);
  assert.deepEqual(missingHome(state, { cover: makePhoto("capa") }), []);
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
