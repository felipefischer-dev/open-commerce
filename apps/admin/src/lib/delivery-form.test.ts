import assert from "node:assert/strict";
import { test } from "node:test";
import { DELIVERY_MAX_TIERS } from "@open-commerce/shared";
import {
  addTier,
  type DeliveryFormState,
  FIELD,
  fromSettings,
  hasNoDelivery,
  moveTier,
  patchTier,
  removeTier,
  shouldReplaceForm,
  tidyPostalCode,
  toPayload,
  validateDelivery,
} from "@/lib/delivery-form";
import type { DeliverySettings } from "@/lib/types";

const settings: DeliverySettings = {
  city: "Curitiba",
  state: "PR",
  pickup: {
    enabled: true,
    address: "Rua das Flores, 10",
    instructions: "Das 9h às 18h",
    days: 1,
  },
  courier: {
    enabled: true,
    tiers: [
      { id: "a", name: "Centro", description: "", priceCents: 1200, days: 0 },
      {
        id: "b",
        name: "Bairros",
        description: "Até 8 km",
        priceCents: 250_050,
        days: 2,
      },
    ],
  },
  courierArranged: { enabled: true, instructions: "Chame no WhatsApp" },
  carrier: { enabled: true, originPostalCode: "80000000" },
  revision: 4,
};

const form = fromSettings(settings);
const nothing: DeliveryFormState = {
  city: "",
  state: "",
  pickup: { enabled: false, address: "", instructions: "", days: "0" },
  courier: { enabled: false, tiers: [] },
  courierArranged: { enabled: false, instructions: "" },
  carrier: { enabled: false, originPostalCode: "" },
};

function errorsOf(state: DeliveryFormState): [string, string][] {
  return [...validateDelivery(state)];
}

function fieldsOf(state: DeliveryFormState): string[] {
  return [...validateDelivery(state).keys()];
}

function withPickup(
  changes: Partial<DeliveryFormState["pickup"]>,
): DeliveryFormState {
  return { ...form, pickup: { ...form.pickup, ...changes } };
}

test("abre formatado e salva os mesmos dados", () => {
  assert.equal(form.courier.tiers[0]?.price, "R$ 12,00");
  assert.deepEqual(errorsOf(form), []);
  assert.deepEqual(toPayload(form, 4), settings);
});

function withCarrier(
  enabled: boolean,
  originPostalCode: string,
): DeliveryFormState {
  return { ...form, carrier: { enabled, originPostalCode } };
}

test("o CEP aparece com traço e vai só com os números", () => {
  assert.equal(form.carrier.originPostalCode, "80000-000");
  for (const [typed, sent] of [
    [" 01310-100 ", "01310100"],
    ["01.310-100", "01310100"],
    ["  ", ""],
  ] as const) {
    assert.deepEqual(toPayload(withCarrier(false, typed), 4).carrier, {
      enabled: false,
      originPostalCode: sent,
    });
  }
  assert.equal(
    toPayload(withCarrier(true, "01310100"), 4).carrier.enabled,
    true,
  );
});

test("o CEP completo ganha o traço, e o incompleto fica como está", () => {
  assert.equal(tidyPostalCode(" 01310100 "), "01310-100");
  assert.equal(tidyPostalCode("01310-100"), "01310-100");
  assert.equal(tidyPostalCode(" 0131 "), "0131");
  assert.equal(tidyPostalCode(""), "");
});

test("ligar a transportadora exige o CEP, e CEP incompleto nunca passa", () => {
  const { carrierPostalCode } = FIELD;
  const missing = [[carrierPostalCode, "Informe o CEP de origem"]];
  const wrong = [[carrierPostalCode, "Informe os 8 números do CEP"]];
  assert.deepEqual(errorsOf(withCarrier(true, "")), missing);
  assert.deepEqual(errorsOf(withCarrier(true, "  ")), missing);
  assert.deepEqual(errorsOf(withCarrier(false, "")), []);
  for (const enabled of [true, false]) {
    assert.deepEqual(errorsOf(withCarrier(enabled, "80000-000")), []);
    assert.deepEqual(errorsOf(withCarrier(enabled, "80000-00")), wrong);
    assert.deepEqual(errorsOf(withCarrier(enabled, "800000000")), wrong);
    assert.deepEqual(errorsOf(withCarrier(enabled, "abc")), wrong);
  }
});

test("o CEP é o último da tela, então o foco vai antes aos outros erros", () => {
  assert.deepEqual(
    fieldsOf({
      ...withCarrier(true, ""),
      pickup: { ...form.pickup, address: "" },
      courierArranged: { enabled: true, instructions: "a".repeat(301) },
    }),
    [FIELD.pickupAddress, FIELD.arrangedInstructions, FIELD.carrierPostalCode],
  );
});

test("a faixa salva mantém o id, e a nova vai sem ele", () => {
  const added = patchTier(addTier(form, "n1"), "n1", {
    name: " Região ",
    price: "10",
    days: "3",
  });
  const { tiers } = toPayload(moveTier(added, "n1", -1), 4).courier;
  assert.deepEqual(
    tiers.map((tier) => tier.id),
    ["a", undefined, "b"],
  );
  assert.deepEqual(tiers[1], {
    name: "Região",
    description: "",
    priceCents: 1000,
    days: 3,
  });
});

test("tira os espaços das pontas ao salvar", () => {
  const state = { ...withPickup({ address: " Rua A " }), city: " Lapa " };
  const payload = toPayload(state, 4);
  assert.equal(payload.pickup.address, "Rua A");
  assert.equal(payload.city, "Lapa");
});

test("tudo desligado e vazio pode ser salvo", () => {
  assert.deepEqual(errorsOf(nothing), []);
});

test("avisa quando não há entrega para oferecer", () => {
  assert.equal(hasNoDelivery(nothing, false, true), true);
  assert.equal(hasNoDelivery(form, true, true), false);
  const arranged = {
    ...nothing,
    courierArranged: { enabled: true, instructions: "" },
  };
  assert.equal(hasNoDelivery(arranged, false, false), false);
  assert.equal(hasNoDelivery(arranged, true, true), true);
  for (const on of [
    { ...arranged, pickup: { ...nothing.pickup, enabled: true } },
    { ...arranged, courier: { enabled: true, tiers: [] } },
  ]) {
    assert.equal(hasNoDelivery(on, true, false), false);
  }
});

test("a transportadora só conta com o Melhor Envio, e na dúvida não avisa", () => {
  const carrier = {
    ...nothing,
    carrier: { enabled: true, originPostalCode: "80000-000" },
  };
  assert.equal(hasNoDelivery(carrier, false, true), false);
  assert.equal(hasNoDelivery(carrier, false, false), true);
  assert.equal(hasNoDelivery(carrier, false, undefined), false);
  assert.equal(hasNoDelivery(nothing, false, undefined), true);
});

test("ligar uma entrega exige os dados dela, na ordem da tela", () => {
  assert.deepEqual(
    fieldsOf({
      ...nothing,
      pickup: { ...nothing.pickup, enabled: true, address: " " },
      courier: { enabled: true, tiers: [] },
    }),
    [FIELD.pickupAddress, FIELD.city, FIELD.state, FIELD.tiers],
  );
  assert.deepEqual(
    fieldsOf({
      ...nothing,
      courierArranged: { enabled: true, instructions: "" },
    }),
    [FIELD.city, FIELD.state],
  );
});

test("a entrega desligada guarda o texto e não exige o que falta", () => {
  const off = withPickup({ enabled: false, address: "" });
  assert.deepEqual(errorsOf(off), []);
  assert.equal(toPayload(off, 4).pickup.instructions, "Das 9h às 18h");
});

test("a entrega desligada ainda respeita os limites da API", () => {
  const off = withPickup({ enabled: false, days: "61" });
  assert.deepEqual(fieldsOf(off), [FIELD.pickupDays]);
  const tier = addTier(nothing, "n1");
  assert.deepEqual(fieldsOf(tier), [
    FIELD.tierName("n1"),
    FIELD.tierPrice("n1"),
    FIELD.tierDays("n1"),
  ]);
});

test("nomes repetidos são recusados sem contar acento e maiúscula", () => {
  const state = patchTier(form, "b", { name: " CENTRÓ " });
  assert.deepEqual(errorsOf(state), [
    [FIELD.tierName("b"), "Já existe uma faixa com este nome"],
  ]);
});

test("preço e prazo param nos limites", () => {
  const check = (changes: Parameters<typeof patchTier>[2]) =>
    fieldsOf(patchTier(form, "a", changes));
  assert.deepEqual(check({ price: "10.000,00", days: "60" }), []);
  assert.deepEqual(check({ price: "0" }), []);
  assert.deepEqual(check({ price: "10.000,01" }), [FIELD.tierPrice("a")]);
  assert.deepEqual(check({ price: "" }), [FIELD.tierPrice("a")]);
  assert.deepEqual(check({ days: "61" }), [FIELD.tierDays("a")]);
  assert.deepEqual(check({ days: "1,5" }), [FIELD.tierDays("a")]);
  assert.deepEqual(check({ days: "" }), [FIELD.tierDays("a")]);
});

test("os textos param nos limites da API", () => {
  const cases: [string, (size: number) => DeliveryFormState, number][] = [
    [FIELD.city, (size) => ({ ...form, city: "a".repeat(size) }), 100],
    [
      FIELD.pickupAddress,
      (size) => withPickup({ address: "a".repeat(size) }),
      200,
    ],
    [
      FIELD.pickupInstructions,
      (size) => withPickup({ instructions: "a".repeat(size) }),
      300,
    ],
    [
      FIELD.tierName("a"),
      (size) => patchTier(form, "a", { name: "a".repeat(size) }),
      60,
    ],
    [
      FIELD.tierDescription("a"),
      (size) => patchTier(form, "a", { description: "a".repeat(size) }),
      120,
    ],
    [
      FIELD.arrangedInstructions,
      (size) => ({
        ...form,
        courierArranged: { enabled: true, instructions: "a".repeat(size) },
      }),
      300,
    ],
  ];
  for (const [field, build, max] of cases) {
    assert.deepEqual(fieldsOf(build(max)), [], field);
    assert.deepEqual(fieldsOf(build(max + 1)), [field]);
  }
});

test("o estado precisa ser uma sigla", () => {
  assert.deepEqual(fieldsOf({ ...form, state: "XX" }), [FIELD.state]);
  assert.deepEqual(fieldsOf({ ...nothing, state: "XX" }), [FIELD.state]);
});

test("não passa do máximo de faixas", () => {
  let state = nothing;
  for (let index = 0; index <= DELIVERY_MAX_TIERS; index += 1) {
    state = addTier(state, `n${index}`);
  }
  assert.equal(state.courier.tiers.length, DELIVERY_MAX_TIERS);
});

test("mover para fora da lista não muda nada, e remover tira só uma", () => {
  const keys = (state: DeliveryFormState) =>
    state.courier.tiers.map(({ key }) => key);
  assert.deepEqual(keys(moveTier(form, "a", 1)), ["b", "a"]);
  assert.deepEqual(keys(moveTier(form, "a", -1)), ["a", "b"]);
  assert.deepEqual(keys(moveTier(form, "b", 1)), ["a", "b"]);
  assert.deepEqual(keys(removeTier(form, "a")), ["b"]);
});

test("uma leitura nova só entra se não houver nada digitado", () => {
  const saved = { state: form, revision: 4 };
  assert.equal(shouldReplaceForm(saved, form, 5), true);
  assert.equal(shouldReplaceForm(saved, form, 4), false);
  assert.equal(shouldReplaceForm(saved, { ...form, city: "x" }, 5), false);
});
