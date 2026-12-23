import assert from "node:assert/strict";
import { test } from "node:test";
import { ProductAvailability, ProductStatus } from "@open-commerce/shared";
import {
  addOption,
  addSpec,
  addValue,
  emptyForm,
  type ProductFormState,
  patchOption,
  patchSpec,
  patchVariant,
  renameValue,
  setAvailability,
} from "@/lib/product-form";
import { FIELD, validateProduct } from "@/lib/product-validation";

const VALID: ProductFormState = {
  ...emptyForm(),
  name: "Camiseta",
  price: "59,90",
};

function fields(state: ProductFormState): string[] {
  return [...validateProduct(state).keys()];
}

function withValues(total: number, state = VALID, option = "cor") {
  let next = addOption(state, option, option);
  for (let index = 0; index < total; index += 1) {
    next = addValue(next, option, `Valor ${index}`, `${option}${index}`);
  }
  return next;
}

test("nome e preço bastam para salvar", () => {
  assert.deepEqual(fields(VALID), []);
});

test("os erros vêm na ordem da tela", () => {
  const state = addSpec(addOption(emptyForm(), "", "x"), "Peso", "s");
  assert.deepEqual(
    fields({
      ...state,
      summary: "a".repeat(81),
      productionDays: "91",
      package: { ...state.package, widthCm: "10" },
    }),
    [
      FIELD.name,
      FIELD.summary,
      FIELD.price,
      FIELD.specValue("s"),
      FIELD.optionName("x"),
      FIELD.optionDraft("x"),
      FIELD.productionDays,
      FIELD.package("weightGrams"),
      FIELD.package("heightCm"),
      FIELD.package("lengthCm"),
    ],
  );
});

test("limites do preço", () => {
  assert.deepEqual(fields({ ...VALID, price: "0" }), [FIELD.price]);
  assert.deepEqual(fields({ ...VALID, price: "100.000,00" }), []);
  assert.deepEqual(fields({ ...VALID, price: "100.000,01" }), [FIELD.price]);
});

test("sob encomenda exige um dia e ignora o estoque", () => {
  const state = setAvailability(
    patchVariant(VALID, "", { stock: "x" }),
    ProductAvailability.MADE_TO_ORDER,
  );
  assert.deepEqual(fields(state), [FIELD.productionDays]);
  assert.deepEqual(fields({ ...state, productionDays: "0" }), [
    FIELD.productionDays,
  ]);
  assert.deepEqual(fields({ ...state, productionDays: "1" }), []);
});

test("estoque e preço próprio são conferidos em cada combinação", () => {
  let state = withValues(2);
  state = patchVariant(state, "cor0", { stock: "" });
  state = patchVariant(state, "cor1", { stock: "100.001", price: "abc" });
  assert.deepEqual(fields(state), [
    FIELD.variantStock("cor0"),
    FIELD.variantStock("cor1"),
    FIELD.variantPrice("cor1"),
  ]);
});

test("valores e opções repetidos ignoram acentos e maiúsculas", () => {
  let state = addOption(withValues(0, VALID, "Opção"), "OPCAO", "b");
  state = addValue(state, "Opção", "Café", "v1");
  state = addValue(state, "Opção", "CAFE", "v2");
  state = addValue(state, "b", "P", "v3");
  state = patchOption(state, "b", { draft: "p" });
  assert.deepEqual(fields(state), [
    FIELD.value("v2"),
    FIELD.optionName("b"),
    FIELD.optionDraft("b"),
  ]);
});

test("mais de 100 combinações bloqueia sem conferir cada uma", () => {
  const limit = withValues(10, withValues(10), "tam");
  assert.deepEqual(fields(limit), []);
  const broken = {
    ...withValues(6, withValues(20), "tam"),
    status: ProductStatus.PUBLISHED,
    bulkStock: "5",
  };
  const variants = broken.variants.map((variant) => ({
    ...variant,
    stock: "x",
    price: "x",
    active: false,
  }));
  assert.deepEqual(fields({ ...broken, variants }), [FIELD.combinations]);
});

test("tamanho máximo de cada texto", () => {
  let state = addValue(addOption(VALID, "a".repeat(30), "o"), "o", "v", "v");
  state = {
    ...state,
    name: "a".repeat(120),
    description: "a".repeat(5000),
  };
  state = renameValue(state, "o", "v", "a".repeat(40));
  assert.deepEqual(fields(state), []);
  assert.deepEqual(fields({ ...state, name: "a".repeat(121) }), [FIELD.name]);
  assert.deepEqual(fields({ ...state, description: "a".repeat(5001) }), [
    FIELD.description,
  ]);
  assert.deepEqual(fields(patchOption(state, "o", { name: "a".repeat(31) })), [
    FIELD.optionName("o"),
  ]);
  assert.deepEqual(fields(renameValue(state, "o", "v", "a".repeat(41))), [
    FIELD.value("v"),
  ]);
});

test("mínimos e máximos da embalagem", () => {
  const full = {
    weightGrams: "1",
    widthCm: "0,1",
    heightCm: "200",
    lengthCm: "200",
  };
  assert.deepEqual(fields({ ...VALID, package: full }), []);
  const bad = {
    weightGrams: "0",
    widthCm: "0",
    heightCm: "200,1",
    lengthCm: "201",
  };
  assert.deepEqual(fields({ ...VALID, package: bad }), [
    FIELD.package("weightGrams"),
    FIELD.package("widthCm"),
    FIELD.package("heightCm"),
    FIELD.package("lengthCm"),
  ]);
});

test("estoque para todas sem aplicar bloqueia só onde o campo aparece", () => {
  const state = { ...withValues(2), bulkStock: "5" };
  assert.deepEqual(fields(state), [FIELD.bulkStock]);
  assert.deepEqual(fields({ ...state, bulkStock: " " }), []);
  assert.deepEqual(fields({ ...withValues(1), bulkStock: "5" }), []);
});

test("publicar exige uma combinação à venda; rascunho não", () => {
  const off = patchVariant(withValues(1), "cor0", { active: false });
  assert.deepEqual(fields(off), []);
  assert.deepEqual(fields({ ...off, status: ProductStatus.PUBLISHED }), [
    FIELD.variants,
  ]);
});

test("embalagem inteira ou nenhuma, com medidas quebradas", () => {
  const full = {
    weightGrams: "1.500",
    widthCm: "20,5",
    heightCm: "3",
    lengthCm: "200",
  };
  assert.deepEqual(fields({ ...VALID, package: full }), []);
  assert.deepEqual(
    fields({ ...VALID, package: { ...full, weightGrams: "30001" } }),
    [FIELD.package("weightGrams")],
  );
});

function withSpecs(rows: [name: string, value: string][]): ProductFormState {
  return rows.reduce(
    (state, [name, value], index) =>
      patchSpec(addSpec(state, name, `s${index}`), `s${index}`, { value }),
    VALID,
  );
}

test("na ficha, o erro fica no lado que falta, e a linha em branco passa", () => {
  const state = withSpecs([
    ["Peso", " "],
    ["", "980 g"],
    ["", " "],
    ["Material", "Couro"],
  ]);
  assert.deepEqual(fields(state), [
    FIELD.specValue("s0"),
    FIELD.specName("s1"),
  ]);
});

test("nomes repetidos na ficha ignoram acentos e maiúsculas", () => {
  const state = withSpecs([
    ["Composição", "Lã"],
    [" COMPOSICAO ", "Algodão"],
  ]);
  assert.deepEqual(fields(state), [FIELD.specName("s1")]);
});

test("espaço repetido não esconde um nome repetido na ficha", () => {
  const state = withSpecs([
    ["Peso líquido", "500 g"],
    ["Peso  líquido", "480 g"],
  ]);
  assert.deepEqual(fields(state), [FIELD.specName("s1")]);
});

test("tamanho máximo do resumo e da ficha", () => {
  const full = withSpecs([["a".repeat(40), "b".repeat(200)]]);
  assert.deepEqual(fields({ ...full, summary: "a".repeat(80) }), []);
  assert.deepEqual(fields(withSpecs([["a".repeat(41), "b".repeat(201)]])), [
    FIELD.specName("s0"),
    FIELD.specValue("s0"),
  ]);
});
