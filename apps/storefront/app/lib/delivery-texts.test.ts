import assert from "node:assert/strict";
import { test } from "node:test";
import { DeliveryMethod } from "@open-commerce/shared";
import { deliveryOption } from "@/testing/fixtures";
import {
  deliveryDeadline,
  deliveryName,
  deliveryPrice,
  deliverySummary,
} from "./delivery-texts";

/** O Intl separa "R$" do número com um espaço que não quebra. */
const plain = (text: string) => text.replace(/\s/g, " ");

test("preço da entrega", () => {
  assert.equal(plain(deliveryPrice({ priceCents: 2748 })), "R$ 27,48");
  assert.equal(deliveryPrice({ priceCents: 0 }), "Grátis");
  assert.equal(deliveryPrice({ priceCents: null }), "A combinar com a loja");
});

test("o prazo soma produção e entrega, menos na transportadora", () => {
  const { CARRIER, COURIER, PICKUP, COURIER_ARRANGED } = DeliveryMethod;
  const cases: [DeliveryMethod, number | null, number, string][] = [
    [
      CARRIER,
      7,
      5,
      "Envio em até 5 dias depois do pagamento. Chega em até 7 dias úteis depois do envio.",
    ],
    [CARRIER, 7, 0, "Chega em até 7 dias úteis depois do envio."],
    [CARRIER, 1, 0, "Chega em até 1 dia útil depois do envio."],
    [CARRIER, 0, 0, "Chega no dia do envio."],
    [COURIER, 1, 5, "Chega em até 6 dias depois do pagamento."],
    [COURIER, 0, 0, "Chega no dia do pagamento."],
    [PICKUP, 1, 5, "Pronto para retirar em até 6 dias depois do pagamento."],
    [PICKUP, 0, 0, "Pronto para retirar no dia do pagamento."],
    [COURIER_ARRANGED, null, 0, "Prazo a combinar com a loja."],
    [
      COURIER_ARRANGED,
      null,
      2,
      "Fica pronto em até 2 dias depois do pagamento. A entrega é combinada com a loja.",
    ],
  ];
  for (const [method, days, production, text] of cases) {
    assert.equal(deliveryDeadline({ method, days }, production), text);
  }
});

test("a linha do resumo não promete um valor que pode mudar", () => {
  const pickup = deliveryOption({
    method: DeliveryMethod.PICKUP,
    priceCents: 0,
  });
  const of = (...prices: (number | null)[]) =>
    plain(
      deliverySummary([
        pickup,
        ...prices.map((priceCents) => deliveryOption({ priceCents })),
      ]),
    );
  assert.equal(of(2748), "R$ 27,48");
  assert.equal(of(4000, 2748), "A partir de R$ 27,48");
  assert.equal(of(1200, null), "A partir de R$ 12,00");
  assert.equal(of(null), "A combinar com a loja");
  assert.equal(of(0), "Grátis");
  assert.equal(of(0, 1200), "Com opção grátis");
  assert.equal(of(), "Só retirada na loja");
  assert.equal(deliverySummary([]), "Sem entrega neste CEP");
});

test("a faixa do motoboy diz que é do motoboy", () => {
  const { CARRIER, COURIER } = DeliveryMethod;
  assert.equal(
    deliveryName({ method: COURIER, name: "Centro" }),
    "Motoboy da loja: Centro",
  );
  assert.equal(deliveryName({ method: CARRIER, name: "PAC" }), "PAC");
});
