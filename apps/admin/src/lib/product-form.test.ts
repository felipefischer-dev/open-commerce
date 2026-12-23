import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PRODUCT_MAX_SPECS,
  ProductAvailability,
  ProductStatus,
} from "@open-commerce/shared";
import {
  addOption,
  addSpec,
  addValue,
  commitDraft,
  emptyForm,
  fromProduct,
  hasBulkStock,
  type ProductFormState,
  patchOption,
  patchSpec,
  patchVariant,
  removeOption,
  removeSpec,
  removeValue,
  renameValue,
  setAllStock,
  setAvailability,
  stockLostWithOption,
  stockLostWithValue,
  toPayload,
  variantKey,
  variantLabel,
} from "@/lib/product-form";
import type { Product } from "@/lib/types";

const PRODUCT: Product = {
  id: "p1",
  slug: "camiseta",
  name: "Camiseta",
  summary: "Algodão penteado",
  description: "Boa para o dia a dia",
  specs: [
    { name: "Medidas", value: "70 × 50 cm" },
    { name: "Material", value: "Algodão" },
  ],
  status: ProductStatus.PUBLISHED,
  availability: ProductAvailability.IN_STOCK,
  priceCents: 5990,
  productionDays: 2,
  package: { weightGrams: 300, widthCm: 20.5, heightCm: 3, lengthCm: 30 },
  options: [
    { name: "Cor", values: ["Azul", "Verde"] },
    { name: "Tamanho", values: ["P", "M"] },
  ],
  variants: [
    variant("a", ["Azul", "P"], 1),
    variant("b", ["Azul", "M"], 2, 6490),
    variant("c", ["Verde", "P"], 3),
    { ...variant("d", ["Verde", "M"], 0), active: false },
  ],
  images: [],
  revision: 4,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function variant(
  id: string,
  optionValues: string[],
  stock: number,
  priceCents: number | null = null,
) {
  return { id, optionValues, stock, priceCents, active: true };
}

/** "Azul / P": [id, estoque] de cada combinação, na ordem da tela. */
function stocks(state: ProductFormState) {
  return state.variants.map((item) => [
    variantLabel(state.options, item),
    item.id,
    item.stock,
  ]);
}

function withColour(): ProductFormState {
  const start = patchVariant(emptyForm(), "", { stock: "7", price: "10" });
  return addOption(start, "Cor", "cor");
}

test("produto, formulário e envio dão a volta sem perder nada", () => {
  const { name, status, availability, priceCents } = PRODUCT;
  assert.deepEqual(toPayload(fromProduct(PRODUCT)), {
    name,
    summary: PRODUCT.summary,
    description: PRODUCT.description,
    specs: PRODUCT.specs,
    status,
    availability,
    priceCents,
    productionDays: PRODUCT.productionDays,
    package: PRODUCT.package,
    options: PRODUCT.options,
    variants: PRODUCT.variants,
  });
});

test("produto sem opções dá a volta com a variação única", () => {
  const simple: Product = {
    ...PRODUCT,
    package: null,
    options: [],
    variants: [variant("a", [], 12)],
  };
  const payload = toPayload(fromProduct(simple));
  assert.deepEqual(payload.variants, simple.variants);
  assert.equal(payload.package, null);
});

test("a ordem das variações na API não troca os dados de lugar", () => {
  const shuffled = { ...PRODUCT, variants: PRODUCT.variants.toReversed() };
  assert.deepEqual(fromProduct(shuffled), fromProduct(PRODUCT));
});

test("renomear um valor mantém id, estoque e preço", () => {
  const state = renameValue(fromProduct(PRODUCT), "o0", "o0v0", " Azul-claro ");
  const payload = toPayload(state);
  assert.deepEqual(payload.options[0]?.values, ["Azul-claro", "Verde"]);
  assert.deepEqual(payload.variants[1], {
    ...variant("b", ["Azul-claro", "M"], 2, 6490),
  });
});

test("trocar os nomes de dois valores não troca as variações", () => {
  let state = renameValue(fromProduct(PRODUCT), "o0", "o0v0", "Verde");
  state = renameValue(state, "o0", "o0v1", "Azul");
  assert.deepEqual(stocks(state)[0], ["Verde / P", "a", "1"]);
  assert.deepEqual(stocks(state)[2], ["Azul / P", "c", "3"]);
});

test("valor novo cria combinações zeradas e à venda", () => {
  const state = addValue(fromProduct(PRODUCT), "o1", "G", "g");
  assert.deepEqual(stocks(state), [
    ["Azul / P", "a", "1"],
    ["Azul / M", "b", "2"],
    ["Azul / G", undefined, "0"],
    ["Verde / P", "c", "3"],
    ["Verde / M", "d", "0"],
    ["Verde / G", undefined, "0"],
  ]);
  assert.equal(state.variants[2]?.active, true);
  assert.equal("id" in (toPayload(state).variants[2] ?? {}), false);
});

test("a primeira opção passa os dados do produto para o primeiro valor", () => {
  const empty = withColour();
  assert.deepEqual(stocks(empty), [["", undefined, "7"]]);
  const state = addValue(addValue(empty, "cor", "Azul"), "cor", "Verde");
  assert.deepEqual(stocks(state), [
    ["Azul", undefined, "7"],
    ["Verde", undefined, "0"],
  ]);
  assert.equal(state.variants[0]?.price, "10");
});

test("a segunda opção passa cada variação para o primeiro valor dela", () => {
  const oneOption: Product = {
    ...PRODUCT,
    options: [{ name: "Cor", values: ["Azul", "Verde"] }],
    variants: [variant("a", ["Azul"], 5), variant("b", ["Verde"], 6)],
  };
  let state = addOption(fromProduct(oneOption), "Tamanho", "tam");
  state = addValue(addValue(state, "tam", "P"), "tam", "M");
  assert.deepEqual(stocks(state), [
    ["Azul / P", "a", "5"],
    ["Azul / M", undefined, "0"],
    ["Verde / P", "b", "6"],
    ["Verde / M", undefined, "0"],
  ]);
});

test("remover uma opção fica com os dados do primeiro valor dela", () => {
  const state = removeOption(fromProduct(PRODUCT), "o0");
  assert.deepEqual(stocks(state), [
    ["P", "a", "1"],
    ["M", "b", "2"],
  ]);
});

test("remover todas as opções deixa uma variação à venda", () => {
  const off = patchVariant(fromProduct(PRODUCT), "o0v0|o1v0", {
    active: false,
  });
  const state = removeOption(removeOption(off, "o1"), "o0");
  assert.deepEqual(stocks(state), [["", "a", "1"]]);
  assert.equal(state.variants[0]?.active, true);
});

test("remover um valor leva só as combinações dele", () => {
  const state = removeValue(fromProduct(PRODUCT), "o0", "o0v0");
  assert.deepEqual(stocks(state), [
    ["Verde / P", "c", "3"],
    ["Verde / M", "d", "0"],
  ]);
});

test("remover o único valor guarda os dados para o próximo", () => {
  let state = addValue(withColour(), "cor", "Azul", "azul");
  state = removeValue(state, "cor", "azul");
  state = addValue(state, "cor", "Preto");
  assert.deepEqual(stocks(state), [["Preto", undefined, "7"]]);
});

test("o aviso de perda lista só combinações com estoque", () => {
  const state = fromProduct(PRODUCT);
  const labels = (lost: ProductFormState["variants"]) =>
    lost.map((item) => variantLabel(state.options, item));
  assert.deepEqual(labels(stockLostWithValue(state, "o0", "o0v1")), [
    "Verde / P",
  ]);
  assert.deepEqual(labels(stockLostWithOption(state, "o1")), ["Azul / M"]);
  const single = addValue(withColour(), "cor", "Azul", "azul");
  assert.deepEqual(stockLostWithValue(single, "cor", "azul"), []);
  assert.deepEqual(stockLostWithOption(single, "cor"), []);
});

test("o valor digitado entra aparado, e o repetido fica no campo", () => {
  let state = patchOption(withColour(), "cor", { draft: "  Azul " });
  state = commitDraft(state, "cor");
  assert.equal(state.options[0]?.values[0]?.name, "Azul");
  assert.equal(state.options[0]?.draft, "");
  state = commitDraft(patchOption(state, "cor", { draft: "AZUL" }), "cor");
  assert.equal(state.options[0]?.values.length, 1);
  assert.equal(state.options[0]?.draft, "AZUL");
});

test("limites de opções e de valores", () => {
  let state = fromProduct(PRODUCT);
  assert.equal(addOption(state, "Tecido"), state);
  for (let index = 0; index < 30; index += 1) {
    state = addValue(state, "o0", `Cor ${index}`);
  }
  assert.equal(state.options[0]?.values.length, 20);
});

test("estoque igual em todas mantém o resto", () => {
  const state = setAllStock(fromProduct(PRODUCT), "9");
  assert.deepEqual(
    state.variants.map(({ stock }) => stock),
    ["9", "9", "9", "9"],
  );
  assert.equal(state.variants[1]?.id, "b");
});

test("trocar a forma de venda ajusta só o prazo zero", () => {
  const made = setAvailability(emptyForm(), ProductAvailability.MADE_TO_ORDER);
  assert.equal(made.productionDays, "");
  const back = setAvailability(made, ProductAvailability.IN_STOCK);
  assert.equal(back.productionDays, "0");
  const kept = setAvailability(
    fromProduct(PRODUCT),
    ProductAvailability.MADE_TO_ORDER,
  );
  assert.equal(kept.productionDays, "2");
});

test("a chave da variação não depende da ordem dos valores", () => {
  assert.equal(
    variantKey({ valueKeys: ["a", "b"] }),
    variantKey({ valueKeys: ["b", "a"] }),
  );
});

test("sem opções, o preço próprio que sobrou não é enviado", () => {
  let state = removeOption(fromProduct(PRODUCT), "o1");
  state = removeValue(state, "o0", "o0v1");
  state = removeOption(patchVariant(state, "o0v0", { price: "80" }), "o0");
  assert.equal(state.variants[0]?.price, "80");
  assert.equal(toPayload(state).variants[0]?.priceCents, null);
});

test("estoque escondido fora do limite vai como zero", () => {
  for (const stock of ["abc", "100.001"]) {
    const state = setAvailability(
      patchVariant(emptyForm(), "", { stock }),
      ProductAvailability.MADE_TO_ORDER,
    );
    assert.equal(toPayload(state).variants[0]?.stock, 0);
  }
});

test("estoque para todas: aplicar limpa o campo, e ele some sob encomenda", () => {
  const state = { ...fromProduct(PRODUCT), bulkStock: "9" };
  assert.equal(setAllStock(state, "9").bulkStock, "");
  assert.equal(hasBulkStock(state), true);
  assert.equal(
    hasBulkStock(setAvailability(state, ProductAvailability.MADE_TO_ORDER)),
    false,
  );
  assert.equal(hasBulkStock(emptyForm()), false);
});

test("a ficha vai aparada, na ordem da tela e sem as linhas em branco", () => {
  let state = addSpec(emptyForm(), " Medidas ", "a");
  state = patchSpec(state, "a", { value: " 44 cm " });
  state = patchSpec(addSpec(state, "", "b"), "b", { value: "  " });
  state = patchSpec(addSpec(state, "Peso", "c"), "c", { value: "980 g" });
  assert.deepEqual(toPayload(state).specs, [
    { name: "Medidas", value: "44 cm" },
    { name: "Peso", value: "980 g" },
  ]);
  assert.deepEqual(toPayload(removeSpec(state, "a")).specs, [
    { name: "Peso", value: "980 g" },
  ]);
});

test("a ficha para no limite de linhas", () => {
  let state = emptyForm();
  for (let index = 0; index < PRODUCT_MAX_SPECS + 3; index += 1) {
    state = addSpec(state, `Linha ${index}`);
  }
  assert.equal(state.specs.length, PRODUCT_MAX_SPECS);
});
