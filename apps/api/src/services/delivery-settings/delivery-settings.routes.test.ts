import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { DELIVERY_MAX_TIERS } from "@open-commerce/shared";
import { deliveryInput, type Shop, startShop } from "../../testing/shop.js";
import type { DeliverySettingsDto } from "./delivery-settings.service.js";

const URL = "/delivery-settings";
const TIER = { name: "Centro", description: "", priceCents: 0, days: 0 };

describe("configuração das entregas", { concurrency: false }, () => {
  let shop: Shop;

  before(async () => {
    shop = await startShop();
  });

  beforeEach(async () => {
    const { DeliverySettingsModel } = await import(
      "../../models/delivery-settings.model.js"
    );
    await DeliverySettingsModel.deleteMany({});
  });

  after(() => shop?.stop());

  function save(changes: object = {}) {
    return shop.api.send("PUT", URL, { ...deliveryInput(), ...changes });
  }

  async function read(): Promise<DeliverySettingsDto> {
    return (await shop.api.send("GET", URL)).json();
  }

  test("começa com tudo desligado", async () => {
    assert.deepEqual(await read(), {
      city: "",
      state: "",
      pickup: { enabled: false, address: "", instructions: "", days: 0 },
      courier: { enabled: false, tiers: [] },
      courierArranged: { enabled: false, instructions: "" },
      carrier: { enabled: false, originPostalCode: "" },
      revision: 0,
    });
    assert.equal((await save(await read())).statusCode, 200);
  });

  test("mantém o id das faixas entre gravações", async () => {
    const first: DeliverySettingsDto = (await save()).json();
    const [tier] = first.courier.tiers;
    assert.ok(tier);
    const response = await save({
      revision: 1,
      courier: {
        enabled: true,
        tiers: [
          { ...TIER, name: "Bairros" },
          { ...tier, priceCents: 1500 },
        ],
      },
    });
    assert.equal(response.statusCode, 200, response.body);
    const saved: DeliverySettingsDto = response.json();
    assert.deepEqual(saved.courier.tiers[1], { ...tier, priceCents: 1500 });
    assert.notEqual(saved.courier.tiers[0]?.id, tier.id);
    assert.deepEqual(await read(), saved);
  });

  test("recusa faixa com id desconhecido", async () => {
    const courier = {
      enabled: true,
      tiers: [{ ...TIER, id: "0".repeat(24) }],
    };
    assert.equal((await save({ courier })).statusCode, 400);
    assert.equal((await read()).revision, 0);
  });

  test("ligar uma entrega exige os dados dela", async () => {
    const { pickup, courier } = deliveryInput();
    const off = { enabled: false, instructions: "" };
    const tiers = (...list: object[]) => ({
      courier: { enabled: true, tiers: list },
    });
    const cases: [object, RegExp][] = [
      [{ pickup: { ...pickup, address: " " } }, /endereço de retirada/],
      [{ pickup: { ...pickup, days: 61 } }, /prazo/],
      [{ pickup: { ...pickup, instructions: "a".repeat(301) } }, /300/],
      [tiers(), /pelo menos uma faixa/],
      [{ city: "", courierArranged: off }, /cidade/],
      [{ state: "", courierArranged: off }, /estado/],
      [{ city: "", courier: { ...courier, enabled: false } }, /cidade/],
      [{ state: "XX" }, /sigla/],
      [{ carrier: { enabled: true, originPostalCode: "" } }, /CEP de origem/],
      [{ carrier: { enabled: false, originPostalCode: "123" } }, /CEP/],
      [tiers(TIER, { ...TIER, name: "CENTRÓ" }), /mesmo nome/],
      [tiers({ ...TIER, name: "a".repeat(61) }), /60/],
      [tiers({ ...TIER, description: "a".repeat(121) }), /120/],
      [tiers({ ...TIER, priceCents: 1_000_001 }), /preço/],
      [tiers({ ...TIER, priceCents: -1 }), /preço/],
      [
        tiers(
          ...Array.from({ length: DELIVERY_MAX_TIERS + 1 }, (_, i) => ({
            ...TIER,
            name: `Faixa ${i}`,
          })),
        ),
        /até 20/,
      ],
    ];
    for (const [changes, message] of cases) {
      const response = await save(changes);
      assert.equal(response.statusCode, 400, response.body);
      assert.match(response.json().message, message);
    }
  });

  test("a revisão antiga recebe 409, também na primeira gravação", async () => {
    const first = await Promise.all([save(), save({ city: "Lapa" })]);
    assert.deepEqual(
      first.map(({ statusCode }) => statusCode).sort(),
      [200, 409],
    );
    assert.equal((await save()).statusCode, 409);
    assert.equal((await save({ revision: 1 })).statusCode, 200);
  });
});
