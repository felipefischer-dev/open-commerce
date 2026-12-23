import assert from "node:assert/strict";
import { test } from "node:test";
import { ProductAvailability } from "@open-commerce/shared";
import { contactAction } from "./contact";
import {
  availabilityTag,
  countLabel,
  deadlineLabel,
  deadlineShort,
  homeSpecs,
  orderMessage,
  priceLabel,
  summary,
} from "./product-texts";
import type { CatalogProduct, CatalogVariant } from "./types";
import { optionTarget, selectVariant } from "./variants";

function variant(optionValues: string[], available = true): CatalogVariant {
  return {
    id: optionValues.join("-"),
    optionValues,
    priceCents: 5990,
    available,
  };
}

const variants = [
  variant(["Azul", "P"], false),
  variant(["Azul", "M"]),
  variant(["Areia", "P"]),
  variant(["Areia", "M"], false),
];

const product: CatalogProduct = {
  slug: "camiseta",
  name: "Camiseta",
  description: "",
  availability: ProductAvailability.IN_STOCK,
  productionDays: 0,
  options: [
    { name: "Cor", values: ["Azul", "Areia"] },
    { name: "Tamanho", values: ["P", "M"] },
  ],
  variants,
  images: [],
  summary: "",
  specs: [],
  related: [],
};

/** O Intl separa "R$" do valor com um espaço que não quebra. */
function plain(text: string): string {
  return text.replaceAll(" ", " ");
}

test("abre na variação do endereço, mesmo indisponível", () => {
  assert.equal(selectVariant(variants, "Azul-P")?.id, "Azul-P");
});

test("sem variação válida no endereço, abre na primeira disponível", () => {
  assert.equal(selectVariant(variants, null)?.id, "Azul-M");
  assert.equal(selectVariant(variants, "outra")?.id, "Azul-M");
  assert.equal(selectVariant([variant([], false)], null)?.id, "");
  assert.equal(selectVariant([], null), undefined);
});

test("trocar uma opção mantém a outra", () => {
  const all = [
    variant(["Areia", "P"]),
    variant(["Areia", "M"]),
    variant(["Azul", "P"]),
    variant(["Azul", "M"]),
  ];
  const current = variant(["Azul", "M"]);
  assert.equal(optionTarget(all, current, 0, "Areia")?.id, "Areia-M");
  assert.equal(optionTarget(all, current, 1, "P")?.id, "Azul-P");
});

test("um valor à venda em outra combinação leva até ela", () => {
  const current = variant(["Azul", "P"]);
  const crossed = [
    current,
    variant(["Azul", "M"], false),
    variant(["Verde", "P"], false),
    variant(["Verde", "M"]),
  ];
  for (const [index, value] of [
    [0, "Verde"],
    [1, "M"],
  ] as const) {
    const target = optionTarget(crossed, current, index, value);
    assert.equal(target?.id, "Verde-M");
    assert.equal(target?.available, true);
  }
});

test("entre as combinações à venda, vence a mais parecida com a atual", () => {
  const current = variant(["Azul", "P", "Liso"]);
  const three = [
    current,
    variant(["Verde", "P", "Liso"], false),
    variant(["Verde", "M", "Listrado"]),
    variant(["Verde", "M", "Liso"]),
  ];
  assert.equal(optionTarget(three, current, 0, "Verde")?.id, "Verde-M-Liso");
});

test("um valor que não está à venda em nada fica indisponível", () => {
  const sizes = [variant(["P"]), variant(["M"], false), variant(["G"])];
  const current = variant(["P"]);
  assert.equal(optionTarget(sizes, current, 0, "M")?.available, false);
  assert.equal(optionTarget(sizes, current, 0, "M")?.id, "M");
  assert.equal(optionTarget(sizes, current, 0, "G")?.id, "G");
  assert.equal(optionTarget(sizes, current, 0, "GG"), undefined);

  const pairs = [variant(["Azul", "P"]), variant(["Verde", "P"], false)];
  const target = optionTarget(pairs, variant(["Azul", "P"]), 0, "Verde");
  assert.equal(target?.id, "Verde-P");
  assert.equal(target?.available, false);
});

test("o resumo da descrição não parte um emoji", () => {
  assert.equal(summary(`${"a".repeat(159)}🧵fim`), `${"a".repeat(159)}🧵`);
  assert.equal(summary(""), "");
});

test("o preço só diz 'a partir de' quando varia", () => {
  const same = { minPriceCents: 5990, maxPriceCents: 5990 };
  assert.equal(plain(priceLabel(same)), "R$ 59,90");
  assert.equal(
    plain(priceLabel({ ...same, maxPriceCents: 6490 })),
    "A partir de R$ 59,90",
  );
});

test("o prazo acompanha a forma de venda", () => {
  assert.match(deadlineLabel(product), /no mesmo dia/);
  assert.match(deadlineLabel({ ...product, productionDays: 1 }), /até 1 dia\./);
  assert.match(
    deadlineLabel({
      availability: ProductAvailability.MADE_TO_ORDER,
      productionDays: 3,
    }),
    /encomenda.*até 3 dias\./,
  );
});

test("na lista, o prazo é curto e o esgotado vem antes", () => {
  const { MADE_TO_ORDER, IN_STOCK } = ProductAvailability;
  const made = {
    availability: MADE_TO_ORDER,
    productionDays: 20,
    soldOut: false,
  };
  assert.equal(deadlineShort(made), "Sob encomenda, até 20 dias");
  assert.equal(availabilityTag(made), "Sob encomenda");
  const ready = { ...made, availability: IN_STOCK, productionDays: 1 };
  assert.equal(deadlineShort(ready), "Pronta entrega, envio em até 1 dia");
  assert.equal(availabilityTag(ready), null);
  assert.equal(deadlineShort({ ...made, soldOut: true }), "Esgotado");
  assert.equal(availabilityTag({ ...made, soldOut: true }), "Esgotado");
});

test("na página inicial, o prazo da ficha é um só: o calculado", () => {
  const specs = [
    { name: "Peso", value: "200 g" },
    { name: "PRAZO ", value: "uma semana" },
  ];
  assert.deepEqual(homeSpecs({ ...product, specs, soldOut: false }), [
    { name: "Peso", value: "200 g" },
    { name: "Prazo", value: "Pronta entrega, envio no mesmo dia" },
  ]);
});

test("conta os produtos no singular e no plural", () => {
  assert.equal(countLabel(1), "1 produto");
  assert.equal(countLabel(12), "12 produtos");
});

test("a mensagem leva a escolha e o preço", () => {
  assert.equal(
    plain(orderMessage(product, variant(["Azul", "M"]))),
    "Olá! Quero pedir: Camiseta (Cor: Azul, Tamanho: M), R$ 59,90.",
  );
  assert.match(orderMessage(product, variant(["Azul", "P"], false)), /volta/);
});

test("o WhatsApp vem antes do e-mail, e sem contato não há botão", () => {
  const both = { whatsapp: "11987654321", email: "oi@loja.com" };
  assert.equal(
    contactAction(both, "Camiseta", "Olá & tchau")?.href,
    "https://wa.me/5511987654321?text=Ol%C3%A1%20%26%20tchau",
  );
  assert.match(
    contactAction({ ...both, whatsapp: "" }, "Camiseta", "Olá")?.href ?? "",
    /^mailto:oi@loja\.com\?subject=Camiseta&body=/,
  );
  assert.equal(contactAction({ whatsapp: "", email: "" }, "a", "b"), null);
});
