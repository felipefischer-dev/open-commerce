import assert from "node:assert/strict";
import { test } from "node:test";
import { CartItemStatus, DeliveryMethod } from "@open-commerce/shared";
import { deliveryOption, quoted, quoteOf } from "@/testing/fixtures";
import {
  currentOption,
  onlyOption,
  optionChange,
  priceChanges,
  waitingOption,
} from "./checkout-changes";

const pac = deliveryOption();
const pickup = deliveryOption({
  id: "pickup",
  method: DeliveryMethod.PICKUP,
  name: "Retirada na loja",
  priceCents: 0,
});

function plain(text: string | null | undefined): string {
  return (text ?? "").replace(/\s/g, " ");
}

test("diz o preço de antes e o de agora", () => {
  const first = quoteOf([
    quoted("1", { variantLabel: "Cor: Azul" }),
    quoted("2"),
  ]);
  const now = quoteOf([
    quoted("1", { variantLabel: "Cor: Azul", unitPriceCents: 6990 }),
    quoted("2"),
  ]);
  assert.deepEqual(priceChanges(first, now).map(plain), [
    "Produto 1 (Cor: Azul): de R$ 59,90 para R$ 69,90 cada.",
  ]);
  assert.deepEqual(priceChanges(first, first), []);
});

test("item que ficou indisponível não vira mudança de preço", () => {
  const gone = quoted("1", {
    status: CartItemStatus.UNAVAILABLE,
    unitPriceCents: 0,
  });
  assert.deepEqual(priceChanges(quoteOf([quoted("1")]), quoteOf([gone])), []);
});

test("a entrega escolhida que sumiu é avisada, e nunca trocada", () => {
  const quote = quoteOf([quoted("1")], { deliveryOptions: [pickup] });
  assert.equal(currentOption(pac, quote), null);
  assert.match(
    optionChange(pac, quote, true) ?? "",
    /Correios PAC, não está mais/,
  );
  const failed = { ...quote, carrierFailed: true };
  assert.match(
    optionChange(pac, failed, true) ?? "",
    /Não deu para calcular agora/,
  );
});

test("a entrega que mudou de preço continua escolhida, com o aviso", () => {
  const dearer = { ...pac, priceCents: 3000 };
  const quote = quoteOf([quoted("1")], { deliveryOptions: [pickup, dearer] });
  assert.equal(currentOption(pac, quote), dearer);
  assert.match(
    plain(optionChange(pac, quote, true)),
    /Correios PAC, mudou de R\$ 27,48 para R\$ 30,00/,
  );
  assert.equal(optionChange(dearer, quote, true), null);
  assert.equal(optionChange(null, quote, true), null);
});

test("sem o endereço, a entrega escolhida espera em vez de sumir", () => {
  const quote = quoteOf([quoted("1")], { deliveryOptions: [pickup] });
  assert.equal(optionChange(pac, quote, false), null);
  assert.equal(waitingOption(pac, quote, false), pac);
  assert.equal(waitingOption(pac, quote, true), null);
  assert.equal(waitingOption(pickup, quote, false), null);
  assert.equal(waitingOption(null, quote, false), null);
});

test("só a opção única, com o endereço completo, já vem marcada", () => {
  const one = quoteOf([quoted("1")], { deliveryOptions: [pickup] });
  assert.equal(onlyOption(one, true), pickup);
  assert.equal(onlyOption(one, false), null);
  assert.equal(onlyOption({ ...one, carrierFailed: true }, true), null);
  const two = quoteOf([quoted("1")], { deliveryOptions: [pickup, pac] });
  assert.equal(onlyOption(two, true), null);
  assert.equal(onlyOption(quoteOf([]), true), null);
});
