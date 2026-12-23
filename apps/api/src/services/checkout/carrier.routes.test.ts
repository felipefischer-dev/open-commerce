import "reflect-metadata";
import assert from "node:assert/strict";
import {
  after,
  afterEach,
  before,
  beforeEach,
  describe,
  mock,
  test,
} from "node:test";
import { CartItemStatus, DeliveryMethod } from "@open-commerce/shared";
import { freightService } from "../../testing/fake-melhor-envio.js";
import {
  ADDRESS,
  deliveryInput,
  MELHOR_ENVIO_TOKEN,
  type Shop,
  startShop,
  stockOf,
} from "../../testing/shop.js";
import type { DeliverySettingsDto } from "../delivery-settings/delivery-settings.service.js";
import type { ProductDto } from "../products/products.service.js";
import type { CheckoutQuoteDto } from "./checkout.service.js";

const PACKAGE = { weightGrams: 300, widthCm: 20, heightCm: 5, lengthCm: 30 };
const CARRIER_PRICE = 2748;

describe("frete por transportadora", { concurrency: false }, () => {
  let shop: Shop;
  let settings: DeliverySettingsDto;
  let product: ProductDto;
  let nextPostalCode = 10_000_000;
  /** Um CEP por teste: o cache dura mais que cada um deles. */
  let address: typeof ADDRESS;
  let logged: string[] = [];
  let consoleError: ReturnType<typeof silenceConsole>;

  function silenceConsole() {
    return mock.method(console, "error", (line: unknown) => {
      logged.push(String(line));
    });
  }

  function useNewPostalCode(): void {
    nextPostalCode += 1;
    const digits = String(nextPostalCode);
    address = {
      ...ADDRESS,
      postalCode: `${digits.slice(0, 5)}-${digits.slice(5)}`,
      city: "Lapa",
    };
  }

  before(async () => {
    shop = await startShop({ freight: true });
  });

  beforeEach(async () => {
    settings = await shop.reset();
    product = await shop.createProduct({ package: PACKAGE });
    useNewPostalCode();
    logged = [];
    consoleError = silenceConsole();
  });

  afterEach(() => consoleError.mock.restore());
  after(() => shop?.stop());

  function itemOf(row: ProductDto, quantity = 1) {
    return { slug: row.slug, variantId: row.variants[0]?.id, quantity };
  }

  async function quote(
    items: object[] = [itemOf(product)],
    remoteAddress = "127.0.0.1",
  ): Promise<CheckoutQuoteDto> {
    const { postalCode, city, state } = address;
    const response = await shop.app.inject({
      method: "POST",
      url: "/checkout/quote",
      remoteAddress,
      payload: { items, destination: { postalCode, city, state } },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  const ids = ({ deliveryOptions }: CheckoutQuoteDto) =>
    deliveryOptions.map(({ id }) => id);

  function order(changes: object = {}, products = [product]) {
    return shop.post(
      "/checkout/orders",
      shop.orderBody(products, {
        deliveryOptionId: "carrier:1",
        deliveryPriceCents: CARRIER_PRICE,
        address,
        ...changes,
      }),
    );
  }

  test("oferece os serviços e manda origem, destino e medidas", async () => {
    shop.melhorEnvio.answer = [
      freightService({ id: 2, name: "SEDEX", price: "40.00" }),
      freightService(),
    ];
    const result = await quote([itemOf(product, 2)]);
    assert.equal(result.carrierFailed, false);
    assert.deepEqual(ids(result), ["pickup", "carrier:1", "carrier:2"]);
    assert.deepEqual(result.deliveryOptions[1], {
      id: "carrier:1",
      method: DeliveryMethod.CARRIER,
      name: "Correios PAC",
      description: "",
      priceCents: CARRIER_PRICE,
      days: 7,
    });
    const [request] = shop.melhorEnvio.requests;
    assert.deepEqual(request?.body, {
      from: { postal_code: "80000000" },
      to: { postal_code: address.postalCode.replace("-", "") },
      products: [
        {
          id: product.variants[0]?.id,
          width: 20,
          height: 5,
          length: 30,
          weight: 0.3,
          insurance_value: 59.9,
          quantity: 2,
        },
      ],
    });
    assert.equal(
      request?.headers["user-agent"],
      "Open Commerce (contato@example.com)",
    );
  });

  test("sem destino, itens ou medidas em todos, não calcula nem falha", async () => {
    const bare = await shop.createProduct({ name: "Sem medidas" });
    const results = [
      await quote([]),
      await quote([itemOf(product), itemOf(bare)]),
      await quote([itemOf(product, 99)]),
      (
        await shop.post("/checkout/quote", {
          items: [itemOf(product)],
          destination: null,
        })
      ).json(),
    ];
    for (const result of results) {
      assert.deepEqual(ids(result), ["pickup"]);
      assert.equal(result.carrierFailed, false);
    }
    // O que não está OK não entra na conta nem atrapalha.
    const mixed = await quote([itemOf(product), itemOf(bare, 99)]);
    assert.equal(mixed.items[1]?.status, CartItemStatus.NOT_ENOUGH);
    assert.deepEqual(ids(mixed), ["pickup", "carrier:1"]);
    assert.equal(shop.melhorEnvio.requests.length, 1);
    assert.deepEqual(logged, []);
  });

  test("só com a transportadora, a loja fecha pedidos", async () => {
    const { pickup, courier, courierArranged, carrier } = deliveryInput();
    const save = async (enabled: boolean) => {
      const response = await shop.api.send("PUT", "/delivery-settings", {
        ...deliveryInput(),
        pickup: { ...pickup, enabled: false },
        courier: { ...courier, enabled: false },
        courierArranged: { ...courierArranged, enabled: false },
        carrier: { ...carrier, enabled },
        revision: settings.revision,
      });
      assert.equal(response.statusCode, 200, response.body);
      settings = response.json();
    };
    await save(true);
    assert.equal((await quote()).enabled, true);
    const placed = await order();
    assert.equal(placed.statusCode, 200, placed.body);
    await save(false);
    const off = await quote();
    assert.equal(off.enabled, false);
    assert.deepEqual(ids(off), []);
  });

  test("a falha tira só a transportadora e não fica guardada", async () => {
    for (const answer of [500, 401]) {
      shop.melhorEnvio.answer = answer;
      const failed = await quote();
      assert.equal(failed.carrierFailed, true);
      assert.equal(failed.subtotalCents, 5990);
      assert.deepEqual(ids(failed), ["pickup"]);
    }
    assert.deepEqual(logged, [
      "Falha ao calcular o frete: O Melhor Envio não respondeu. Tente de novo em instantes.",
      "Falha ao calcular o frete: O Melhor Envio recusou a chave da loja. Gere um token novo.",
    ]);
    const output = logged.join("\n");
    assert.ok(!output.includes(MELHOR_ENVIO_TOKEN));
    assert.ok(!output.includes(address.postalCode.replace("-", "")));

    shop.melhorEnvio.answer = [freightService()];
    assert.deepEqual(ids(await quote()), ["pickup", "carrier:1"]);
  });

  test("o pedido fecha com o preço que a pessoa viu", async () => {
    await quote();
    // Mudou lá fora, mas o preço visto ainda vale.
    shop.melhorEnvio.answer = [freightService({ price: "99.00" })];
    const placed = await order();
    assert.equal(placed.statusCode, 200, placed.body);
    assert.equal(shop.melhorEnvio.requests.length, 1);
    const shown = (
      await shop.visit(`/checkout/orders/${placed.json().token}`)
    ).json();
    assert.equal(shown.deliveryCents, CARRIER_PRICE);
    assert.equal(shown.totalCents, 5990 + CARRIER_PRICE);
    assert.equal(shown.delivery.name, "Correios PAC");
    const page = JSON.parse(shop.mercadoPago.requests[0]?.body ?? "");
    assert.equal(page.items[1].unit_price, 27.48);
  });

  test("com o preço vencido, o pedido compara com o novo", async () => {
    await quote();
    shop.melhorEnvio.answer = [freightService({ price: "99.00" })];
    const now = Date.now();
    const clock = mock.method(Date, "now", () => now + 10 * 60_000);
    try {
      const refused = await order();
      assert.equal(refused.statusCode, 409);
      assert.match(refused.json().message, /^O preço mudou/);
    } finally {
      clock.mock.restore();
    }
    assert.equal(shop.melhorEnvio.requests.length, 2);
    assert.equal(await shop.countReservations(product.id), 0);
  });

  test("preço inventado ou serviço que não existe é recusado", async () => {
    const cheap = await order({ deliveryPriceCents: 1 });
    assert.equal(cheap.statusCode, 409);
    assert.match(cheap.json().message, /^O preço mudou/);
    const unknown = await order({ deliveryOptionId: "carrier:99" });
    assert.equal(unknown.statusCode, 409);
    assert.match(unknown.json().message, /forma de entrega/);
  });

  test("com o cálculo fora do ar, o pedido diz isso e a retirada segue", async () => {
    shop.melhorEnvio.answer = 500;
    const failed = await order();
    assert.equal(failed.statusCode, 502);
    // O motivo é para a loja e fica no log.
    assert.equal(
      failed.json().message,
      "Não deu para calcular o frete agora. Tente de novo ou escolha outra entrega.",
    );
    assert.match(logged.at(-1) ?? "", /O Melhor Envio não respondeu/);
    assert.equal(await shop.countReservations(product.id), 0);
    const requests = shop.melhorEnvio.requests.length;
    await shop.placeOrder([product]);
    const tier = settings.courier.tiers[0];
    await shop.placeOrder([product], {
      deliveryOptionId: `courier:${tier?.id}`,
      deliveryPriceCents: 1200,
      address: { ...address, city: "Curitiba" },
    });
    // Quem escolheu outra entrega não espera a transportadora.
    assert.equal(shop.melhorEnvio.requests.length, requests);
  });

  test("o envio pede CPF ou CNPJ; as outras entregas não", async () => {
    const customer = {
      name: "Ana",
      email: "ana@example.com",
      phone: "41987654321",
      document: "",
    };
    const response = await order({ customer });
    assert.equal(response.statusCode, 400);
    assert.equal(
      response.json().message,
      "Informe o CPF ou CNPJ para o envio.",
    );
    assert.equal(shop.melhorEnvio.requests.length, 0);
    await shop.placeOrder([product], { customer });
  });

  test("buscas iguais ao mesmo tempo dividem um pedido e um log", async () => {
    const other = await shop.createProduct({
      name: "Outra",
      package: PACKAGE,
      ...stockOf(5),
    });
    const items = [itemOf(product), itemOf(other, 2)];
    const held = Promise.withResolvers<void>();
    shop.melhorEnvio.hold = held.promise;
    const searches = Promise.all([
      quote(items),
      quote(items.toReversed()),
      quote(items),
    ]);
    while (shop.melhorEnvio.requests.length === 0) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    held.resolve();
    for (const result of await searches) {
      assert.deepEqual(ids(result), ["pickup", "carrier:1"]);
    }
    assert.equal(shop.melhorEnvio.requests.length, 1);

    // Outra quantidade é outra busca.
    await quote([itemOf(product), itemOf(other, 3)]);
    assert.equal(shop.melhorEnvio.requests.length, 2);
  });

  test("só o cálculo novo conta no limite por endereço", async () => {
    const ip = "203.0.113.50";
    for (let i = 0; i < 70; i += 1) await quote(undefined, ip);
    for (let i = 0; i < 59; i += 1) {
      useNewPostalCode();
      const result = await quote(undefined, ip);
      assert.equal(result.carrierFailed, false, `${i}`);
    }
    useNewPostalCode();
    const requests = shop.melhorEnvio.requests.length;
    const blocked = await quote(undefined, ip);
    assert.equal(blocked.carrierFailed, true);
    assert.deepEqual(ids(blocked), ["pickup"]);
    assert.equal(shop.melhorEnvio.requests.length, requests);
    assert.equal((await quote(undefined, "203.0.113.51")).carrierFailed, false);
  });

  test("o painel sabe que o frete está ligado", async () => {
    const { freight, freightSandbox } = (
      await shop.api.send("GET", "/integrations")
    ).json();
    assert.deepEqual([freight, freightSandbox], [true, false]);
  });
});
