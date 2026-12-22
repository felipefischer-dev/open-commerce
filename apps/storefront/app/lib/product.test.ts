import assert from "node:assert/strict";
import { test } from "node:test";
import { ProductAvailability } from "@open-commerce/shared";
import { contactAction } from "./contact";
import { deadlineLabel, orderMessage, priceLabel } from "./product-texts";
import type { CatalogProduct, CatalogVariant } from "./types";
import { selectVariant, withOption } from "./variants";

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
  const current = variant(["Azul", "M"]);
  assert.equal(withOption(variants, current, 0, "Areia")?.id, "Areia-M");
  assert.equal(withOption(variants, current, 1, "P")?.id, "Azul-P");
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
