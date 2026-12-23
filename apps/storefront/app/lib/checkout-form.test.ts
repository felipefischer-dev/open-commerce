import assert from "node:assert/strict";
import { test } from "node:test";
import { DeliveryMethod } from "@open-commerce/shared";
import { deliveryOption, quoted, quoteOf } from "@/testing/fixtures";
import {
  type CheckoutForm,
  changeField,
  changePostalCode,
  EMPTY_FORM,
  fieldError,
  fillAddress,
  findErrors,
  settleDestination,
  takeCartDestination,
  toOrderInput,
} from "./checkout-form";

const FOUND = {
  street: "Rua XV de Novembro",
  district: "Centro",
  city: "Curitiba",
  state: "PR",
};
const CURITIBA = { postalCode: "80010000", city: "Curitiba", state: "PR" };
const carrier = deliveryOption();
const courier = deliveryOption({
  id: "courier:1",
  method: DeliveryMethod.COURIER,
});
const arranged = deliveryOption({
  id: "courier_arranged",
  method: DeliveryMethod.COURIER_ARRANGED,
  priceCents: null,
  days: null,
});
const pickup = deliveryOption({
  id: "pickup",
  method: DeliveryMethod.PICKUP,
  priceCents: 0,
});

const FULL: CheckoutForm = {
  ...EMPTY_FORM,
  name: " Marina Duarte ",
  email: " Marina@Example.com ",
  phone: "+55 (41) 98888-7777",
  postalCode: "80010-000",
  city: "Curitiba",
  state: "PR",
  street: "Rua XV de Novembro",
  number: "1505",
  complement: "",
  district: "Centro",
  document: "529.982.247-25",
  note: " Porteiro ",
  destination: CURITIBA,
};

function typed(postalCode = "80010-000"): CheckoutForm {
  return changePostalCode(EMPTY_FORM, postalCode);
}

test("a busca do CEP completa o endereço e o destino", () => {
  const form = fillAddress(typed(), "80010000", FOUND);
  assert.deepEqual(
    [form.street, form.district, form.city, form.state],
    ["Rua XV de Novembro", "Centro", "Curitiba", "PR"],
  );
  assert.deepEqual(form.destination, CURITIBA);
});

test("a resposta que demora não apaga o que foi digitado", () => {
  let form = changeField(typed(), "street", "Rua do Fundo");
  form = changeField(form, "city", "Colombo");
  form = fillAddress(form, "80010000", FOUND);
  assert.equal(form.street, "Rua do Fundo");
  assert.equal(form.city, "Colombo");
  assert.equal(form.district, "Centro");
  assert.equal(form.destination?.city, "Colombo");
});

test("a resposta de um CEP que já foi trocado não vale", () => {
  const form = typed("01001-000");
  assert.equal(fillAddress(form, "80010000", FOUND), form);
});

test("trocar o CEP limpa o que veio da busca e mantém a rua digitada", () => {
  const filled = fillAddress(typed(), "80010000", FOUND);
  const byHand = changeField(filled, "street", "Rua do Fundo");
  const form = changePostalCode(byHand, "01001-000");
  assert.equal(form.street, "Rua do Fundo");
  assert.deepEqual([form.district, form.city, form.state], ["", "", ""]);
  // A cidade digitada é do CEP antigo: a resposta nova vale.
  const wrong = changePostalCode(
    changeField(filled, "city", "Colombo"),
    "01001-000",
  );
  const next = { ...FOUND, city: "São Paulo", state: "SP" };
  assert.equal(fillAddress(wrong, "01001000", next).city, "São Paulo");
});

test("pontuar o mesmo CEP não limpa nada; apagar tudo tira o destino", () => {
  const filled = fillAddress(typed("80010000"), "80010000", FOUND);
  assert.equal(changePostalCode(filled, "80010-000").city, "Curitiba");
  // No meio da troca, as entregas do destino anterior continuam na tela.
  assert.deepEqual(changePostalCode(filled, "8001").destination, CURITIBA);
  assert.equal(changePostalCode(filled, "").destination, null);
});

test("cidade de CEP único deixa a rua para a pessoa", () => {
  const found = { ...FOUND, street: "", district: "" };
  const form = fillAddress(typed(), "80010000", found);
  assert.equal(form.street, "");
  assert.deepEqual(form.destination, CURITIBA);
});

test("o destino só muda quando os três campos servem", () => {
  const form = changeField(typed(), "city", "Curitiba");
  assert.equal(settleDestination(form), form);
  const ready = settleDestination(changeField(form, "state", "PR"));
  assert.deepEqual(ready.destination, CURITIBA);
  assert.equal(settleDestination(ready), ready);
});

test("o CEP do carrinho entra uma vez e não desfaz o que mudou aqui", () => {
  const form = takeCartDestination(EMPTY_FORM, CURITIBA);
  assert.equal(form.postalCode, "80010-000");
  assert.deepEqual(form.destination, CURITIBA);
  const changed = changePostalCode(form, "01001-000");
  assert.equal(takeCartDestination(changed, CURITIBA), changed);
  // Trocado no carrinho, o novo vale.
  const other = { postalCode: "30110000", city: "Belo Horizonte", state: "MG" };
  assert.equal(takeCartDestination(changed, other).postalCode, "30110-000");
  assert.equal(takeCartDestination(form, null), form);
});

test("no envio, todos os erros vêm de uma vez", () => {
  assert.deepEqual(Object.keys(findErrors(EMPTY_FORM, carrier, true)), [
    "name",
    "email",
    "phone",
    "postalCode",
    "city",
    "state",
    "street",
    "number",
    "district",
    "document",
  ]);
  assert.deepEqual(findErrors(FULL, carrier, true), {});
});

test("cada entrega pede só o que precisa", () => {
  const contact = {
    ...EMPTY_FORM,
    name: "M",
    email: FULL.email,
    phone: FULL.phone,
  };
  assert.deepEqual(findErrors(contact, pickup, true), {});
  // CEP pela metade não atrapalha quem vai retirar.
  assert.deepEqual(
    findErrors({ ...contact, postalCode: "800" }, pickup, true),
    {},
  );
  for (const option of [courier, arranged]) {
    const errors = findErrors(contact, option, true);
    assert.ok(errors.street && errors.postalCode);
    assert.equal(errors.document, undefined);
  }
  assert.deepEqual(findErrors({ ...FULL, document: "" }, carrier, true), {
    document: "Informe o CPF ou CNPJ para o envio.",
  });
});

test("sem entrega escolhida: escolher, ou informar o CEP quando não há nenhuma", () => {
  const contact = { ...FULL, postalCode: "", city: "", state: "" };
  assert.deepEqual(findErrors(contact, null, true), {
    option: "Escolha a forma de entrega.",
  });
  assert.deepEqual(findErrors(contact, null, false), {
    postalCode: "Informe o CEP com 8 números.",
  });
  assert.deepEqual(
    Object.keys(
      findErrors({ ...contact, postalCode: "80010000" }, null, false),
    ),
    ["city", "state"],
  );
});

test("os formatos aceitos são os da API, com ou sem pontuação", () => {
  const fine: [Parameters<typeof fieldError>[0], string][] = [
    ["phone", "41988887777"],
    ["phone", "+55 41 3333-4444"],
    ["postalCode", "80010000"],
    ["document", "52998224725"],
    ["document", "11.222.333/0001-81"],
    ["email", " A.b+c@example.com.br "],
  ];
  for (const [field, value] of fine) {
    assert.equal(fieldError(field, value), null, value);
  }
  const wrong: typeof fine = [
    ["phone", "98888-7777"],
    ["postalCode", "8001-000"],
    ["document", "111.111.111-11"],
    ["document", "529.982.247-24"],
    ["email", "marina@"],
    ["state", "XX"],
    ["name", "a".repeat(121)],
    ["note", "a".repeat(501)],
    ["city", "a".repeat(101)],
  ];
  for (const [field, value] of wrong)
    assert.ok(fieldError(field, value), value);
  // Ao sair de um campo vazio, ninguém é cobrado ainda.
  assert.equal(fieldError("name", " "), null);
});

test("o pedido leva os dados limpos e o preço que a pessoa viu", () => {
  const quote = quoteOf([quoted("1", { quantity: 2, unitPriceCents: 7450 })]);
  const order = toOrderInput(FULL, carrier, quote);
  assert.deepEqual(order.items, [
    {
      slug: "produto-1",
      variantId: "1".padStart(24, "0"),
      quantity: 2,
      unitPriceCents: 7450,
    },
  ]);
  assert.deepEqual(order.customer, {
    name: "Marina Duarte",
    email: "marina@example.com",
    phone: "41988887777",
    document: "52998224725",
  });
  assert.equal(order.deliveryPriceCents, carrier.priceCents);
  assert.equal(order.address?.postalCode, "80010000");
  assert.equal(order.note, "Porteiro");
});

test("o que a entrega não precisa não sai do navegador", () => {
  const quote = quoteOf([quoted("1")]);
  assert.equal(toOrderInput(FULL, pickup, quote).address, null);
  for (const option of [pickup, courier, arranged]) {
    assert.equal(toOrderInput(FULL, option, quote).customer.document, "");
  }
  assert.equal(toOrderInput(FULL, arranged, quote).deliveryPriceCents, null);
});
