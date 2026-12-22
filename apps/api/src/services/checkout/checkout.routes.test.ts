import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, mock, test } from "node:test";
import {
  CART_MAX_ITEMS,
  CART_MAX_QUANTITY,
  CartItemStatus,
  DeliveryMethod,
  OrderStatus,
  ProductAvailability,
  ProductStatus,
} from "@open-commerce/shared";
import { productInput } from "../../testing/api-client.js";
import { startFakeViaCep } from "../../testing/fake-viacep.js";
import { interleaveBefore } from "../../testing/interleave.js";
import {
  ADDRESS,
  deliveryInput,
  type Shop,
  startShop,
  stockOf,
} from "../../testing/shop.js";
import type { DeliverySettingsDto } from "../delivery-settings/delivery-settings.service.js";
import type { PublicOrderDto } from "../orders/orders.service.js";
import type { ProductDto } from "../products/products.service.js";
import type { CheckoutQuoteDto } from "./checkout.service.js";

const CURITIBA = { postalCode: "80000-000", city: " CURITIBA ", state: "pr" };

function itemOf(product: ProductDto, quantity = 1, index = 0) {
  return {
    slug: product.slug,
    variantId: product.variants[index]?.id,
    quantity,
  };
}

describe("compra sem conta", { concurrency: false }, () => {
  let shop: Shop;
  let settings: DeliverySettingsDto;

  before(async () => {
    shop = await startShop();
  });

  beforeEach(async () => {
    settings = await shop.reset();
  });

  after(() => shop?.stop());

  async function quote(
    items: object[],
    destination: object | null = null,
  ): Promise<CheckoutQuoteDto> {
    const response = await shop.post("/checkout/quote", { items, destination });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  function order(products: ProductDto[], changes: object = {}) {
    return shop.post("/checkout/orders", shop.orderBody(products, changes));
  }

  async function countOrders(): Promise<number> {
    const { OrderModel } = await import("../../models/order.model.js");
    return OrderModel.countDocuments();
  }

  function saveDelivery(changes: object) {
    return shop.api.send("PUT", "/delivery-settings", {
      ...deliveryInput(),
      courier: settings.courier,
      revision: settings.revision,
      ...changes,
    });
  }

  test("orça os itens, o subtotal e o maior prazo de produção", async () => {
    const shirt = await shop.createProduct({
      productionDays: 2,
      options: [
        { name: "Cor", values: ["Azul"] },
        { name: "Tamanho", values: ["P", "M", "G"] },
      ],
      variants: [
        {
          optionValues: ["Azul", "P"],
          priceCents: 7000,
          stock: 5,
          active: true,
        },
        {
          optionValues: ["Azul", "M"],
          priceCents: null,
          stock: 1,
          active: true,
        },
        {
          optionValues: ["Azul", "G"],
          priceCents: null,
          stock: 9,
          active: false,
        },
      ],
    });
    const cake = await shop.createProduct({
      name: "Bolo",
      availability: ProductAvailability.MADE_TO_ORDER,
      productionDays: 5,
      ...stockOf(0),
    });
    const draft = await shop.createProduct({
      name: "Rascunho",
      status: ProductStatus.DRAFT,
      productionDays: 30,
    });
    const empty = await shop.createProduct({ name: "Vazio", ...stockOf(0) });
    const result = await quote([
      itemOf(shirt, 2),
      itemOf(shirt, 3, 1),
      itemOf(shirt, 1, 2),
      itemOf(cake, 4),
      itemOf(draft),
      itemOf(empty),
      { slug: "nao-existe", variantId: "0".repeat(24), quantity: 1 },
    ]);
    assert.equal(result.enabled, true);
    assert.deepEqual(result.items[0], {
      slug: "camiseta",
      variantId: shirt.variants[0]?.id,
      name: "Camiseta",
      variantLabel: "Cor: Azul, Tamanho: P",
      thumbUrl: null,
      quantity: 2,
      unitPriceCents: 7000,
      status: CartItemStatus.OK,
      maxQuantity: null,
    });
    const { OK, NOT_ENOUGH, UNAVAILABLE } = CartItemStatus;
    assert.deepEqual(
      result.items.map((item) => [
        item.name,
        item.status,
        item.unitPriceCents,
        item.maxQuantity,
      ]),
      [
        ["Camiseta", OK, 7000, null],
        ["Camiseta", NOT_ENOUGH, 5990, 1],
        ["Camiseta", UNAVAILABLE, 0, null],
        ["Bolo", OK, 5990, null],
        ["", UNAVAILABLE, 0, null],
        ["Vazio", UNAVAILABLE, 0, null],
        ["", UNAVAILABLE, 0, null],
      ],
    );
    assert.equal(result.subtotalCents, 2 * 7000 + 4 * 5990);
    assert.equal(result.productionDays, 5);
  });

  test("recusa carrinho inválido", async () => {
    const product = await shop.createProduct();
    const item = itemOf(product);
    const many = Array.from({ length: CART_MAX_ITEMS + 1 }, (_, index) => ({
      ...item,
      variantId: index.toString(16).padStart(24, "0"),
    }));
    for (const items of [
      [item, item],
      [{ ...item, quantity: 0 }],
      [{ ...item, quantity: 1.5 }],
      [{ ...item, quantity: CART_MAX_QUANTITY + 1 }],
      [{ ...item, variantId: "abc" }],
      many,
    ]) {
      const response = await shop.post("/checkout/quote", {
        items,
        destination: null,
      });
      assert.equal(response.statusCode, 400, response.body);
    }
  });

  test("lista as entregas que atendem o destino", async () => {
    const ids = async (destination: object | null) =>
      (await quote([], destination)).deliveryOptions.map(({ id }) => id);
    const tier = `courier:${settings.courier.tiers[0]?.id}`;

    assert.deepEqual(await ids(null), ["pickup"]);
    assert.deepEqual(await ids(CURITIBA), ["pickup", tier, "courier_arranged"]);
    assert.deepEqual(await ids({ ...CURITIBA, city: "Lapa" }), ["pickup"]);
    assert.deepEqual(await ids({ ...CURITIBA, state: "SP" }), ["pickup"]);

    const { deliveryOptions } = await quote([], CURITIBA);
    assert.deepEqual(deliveryOptions, [
      {
        id: "pickup",
        method: DeliveryMethod.PICKUP,
        name: "Retirada na loja",
        description: "Rua da Loja, 1 · Das 9h às 18h",
        priceCents: 0,
        days: 1,
      },
      {
        id: tier,
        method: DeliveryMethod.COURIER,
        name: "Centro",
        description: "Até 5 km",
        priceCents: 1200,
        days: 2,
      },
      {
        id: "courier_arranged",
        method: DeliveryMethod.COURIER_ARRANGED,
        name: "Entrega combinada pelo WhatsApp",
        description: "Chame no WhatsApp",
        priceCents: null,
        days: null,
      },
    ]);

    const { StoreModel } = await import("../../models/store.model.js");
    await StoreModel.updateOne({}, { $set: { whatsapp: "" } });
    assert.deepEqual(await ids(CURITIBA), ["pickup", tier]);
  });

  test("só a transportadora ligada não fecha pedidos nesta etapa", async () => {
    const { pickup, courier, courierArranged } = deliveryInput();
    const response = await saveDelivery({
      pickup: { ...pickup, enabled: false },
      courier: { ...courier, enabled: false },
      courierArranged: { ...courierArranged, enabled: false },
    });
    assert.equal(response.statusCode, 200, response.body);
    const result = await quote([], CURITIBA);
    assert.equal(result.enabled, false);
    assert.deepEqual(result.deliveryOptions, []);
  });

  test("entrega combinada sem WhatsApp não fecha pedidos", async () => {
    const { DeliverySettingsModel } = await import(
      "../../models/delivery-settings.model.js"
    );
    const { StoreModel } = await import("../../models/store.model.js");
    await DeliverySettingsModel.updateOne(
      {},
      { $set: { "pickup.enabled": false, "courier.enabled": false } },
    );
    const body = { items: [], destination: null };
    const quote = async () => (await shop.post("/checkout/quote", body)).json();

    assert.equal((await quote()).enabled, true);
    await StoreModel.updateOne({}, { $set: { whatsapp: "" } });
    assert.equal((await quote()).enabled, false);
  });

  test("faz o pedido e mostra só o que é público", async () => {
    const product = await shop.createProduct({ productionDays: 3 });
    const tier = settings.courier.tiers[0];
    const placed = await shop.placeOrder([product], {
      deliveryOptionId: `courier:${tier?.id}`,
      deliveryPriceCents: 1200,
      address: ADDRESS,
      note: "Portão azul",
    });
    assert.equal(placed.number, 1001);
    assert.equal(placed.paymentUrl, null);
    assert.match(placed.token, /^[\w-]{43}$/);

    const response = await shop.visit(`/checkout/orders/${placed.token}`);
    const shown: PublicOrderDto = response.json();
    assert.deepEqual(Object.keys(shown).sort(), [
      "address",
      "cancelReason",
      "createdAt",
      "delivery",
      "deliveryCents",
      "expiresAt",
      "history",
      "items",
      "number",
      "paymentUrl",
      "productionDays",
      "status",
      "subtotalCents",
      "totalCents",
      "trackingCode",
    ]);
    assert.deepEqual(Object.keys(shown.items[0] ?? {}).sort(), [
      "name",
      "quantity",
      "slug",
      "thumbUrl",
      "unitPriceCents",
      "variantLabel",
    ]);
    assert.deepEqual(shown.delivery, {
      method: DeliveryMethod.COURIER,
      name: "Centro",
      description: "Até 5 km",
      days: 2,
    });
    assert.deepEqual(shown.address, { ...ADDRESS, postalCode: "80000000" });
    assert.equal(shown.status, OrderStatus.AWAITING_PAYMENT);
    assert.equal(shown.subtotalCents, 5990);
    assert.equal(shown.deliveryCents, 1200);
    assert.equal(shown.totalCents, 7190);
    assert.equal(shown.productionDays, 3);
    assert.equal(shown.history.length, 1);
    const [event] = shown.history;
    assert.ok(event && shown.expiresAt);
    assert.equal(Date.parse(shown.expiresAt) - Date.parse(event.at), 3_600_000);
    assert.doesNotMatch(
      response.body,
      /example\.com|987654321|52998224725|Ana|Portão/,
    );
    assert.doesNotMatch(
      response.body,
      new RegExp(`${placed.id}|${product.id}`),
    );

    for (const token of ["x", "a".repeat(43)]) {
      const wrong = await shop.visit(`/checkout/orders/${token}`);
      assert.equal(wrong.statusCode, 404);
    }
  });

  test("editar o produto não altera o pedido feito", async () => {
    const product = await shop.createProduct();
    const { token } = await shop.placeOrder([product]);
    const before = (await shop.visit(`/checkout/orders/${token}`)).json();
    const { revision } = await shop.readProduct(product.id);
    const edited = await shop.api.send("PUT", `/products/${product.id}`, {
      ...productInput({ name: "Outra", priceCents: 1 }),
      revision,
    });
    assert.equal(edited.statusCode, 200, edited.body);
    const after = (await shop.visit(`/checkout/orders/${token}`)).json();
    assert.deepEqual(after, before);
  });

  test("a venda não aparece no produto nem reordena a lista", async () => {
    const product = await shop.createProduct();
    await shop.createProduct({ name: "Novo" });
    await shop.placeOrder([product]);
    const sold = await shop.readProduct(product.id);
    assert.equal(sold.updatedAt, product.updatedAt);
    assert.equal(sold.revision, product.revision + 1);
    assert.equal(sold.variants[0]?.stock, 2);
    for (const url of ["/products", `/products/${product.id}`]) {
      const { body } = await shop.api.send("GET", url);
      assert.doesNotMatch(body, /reserv/i);
    }
    const { body } = await shop.visit(`/catalog/products/${product.slug}`);
    assert.doesNotMatch(body, /reserv/i);
  });

  test("produto sob encomenda não ocupa estoque", async () => {
    const product = await shop.createProduct({
      availability: ProductAvailability.MADE_TO_ORDER,
      productionDays: 3,
      ...stockOf(0),
    });
    await shop.placeOrder([product]);
    assert.deepEqual(await shop.readProduct(product.id), product);
    assert.equal(await shop.countReservations(product.id), 0);
  });

  test("dez pedidos juntos para três unidades: só três entram", async () => {
    const product = await shop.createProduct();
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => order([product])),
    );
    const placed = responses.filter(({ statusCode }) => statusCode === 200);
    const refused = responses.filter(({ statusCode }) => statusCode === 409);
    assert.equal(placed.length, 3);
    assert.equal(refused.length, 7);
    for (const response of refused) {
      assert.match(response.json().message, /^Camiseta não está mais/);
    }
    assert.equal(new Set(placed.map((item) => item.json().number)).size, 3);
    const sold = await shop.readProduct(product.id);
    assert.equal(sold.variants[0]?.stock, 0);
    assert.equal(await shop.countReservations(product.id), 3);
    assert.equal(await countOrders(), 3);
  });

  test("o segundo item acaba no meio: o primeiro volta e a chave serve de novo", async () => {
    const first = await shop.createProduct();
    const second = await shop.createProduct({ name: "Boné", ...stockOf(1) });
    const { ProductModel } = await import("../../models/product.model.js");
    const setStock = (stock: number) =>
      ProductModel.collection.updateOne(
        { slug: second.slug },
        { $set: { "variants.0.stock": stock } },
      );
    const body = shop.orderBody([first, second]);
    // A última unidade sai depois da conferência e antes da reserva.
    const interleaved = interleaveBefore("updateOne", async () => {
      await setStock(0);
    });
    try {
      const response = await shop.post("/checkout/orders", body);
      assert.ok(interleaved.ran());
      assert.equal(response.statusCode, 409, response.body);
      assert.match(response.json().message, /^Boné/);
    } finally {
      interleaved.restore();
    }
    assert.equal(
      (await shop.readProduct(first.id)).variants[0]?.stock,
      first.variants[0]?.stock,
    );
    assert.equal(await shop.countReservations(first.id), 0);
    assert.equal(await countOrders(), 0);

    await setStock(1);
    const again = await shop.post("/checkout/orders", body);
    assert.equal(again.statusCode, 200, again.body);
  });

  test("a mesma chave em paralelo cria um pedido e uma reserva", async () => {
    // Com uma unidade só, o envio repetido também encontra o estoque vazio.
    for (const stock of [1, 5]) {
      const product = await shop.createProduct(stockOf(stock));
      const body = shop.orderBody([product]);
      const send = () => shop.post("/checkout/orders", body);
      const responses = await Promise.all([send(), send(), send()]);
      const last = await send();
      assert.equal(last.statusCode, 200, last.body);
      for (const response of responses) {
        if (response.statusCode === 200) {
          assert.deepEqual(response.json(), last.json());
        } else {
          assert.equal(response.statusCode, 409);
          assert.equal(
            response.json().message,
            "Seu pedido está sendo criado. Aguarde um instante.",
          );
        }
      }
      assert.equal(await shop.countReservations(product.id), 1);
      const { variants } = await shop.readProduct(product.id);
      assert.equal(variants[0]?.stock, stock - 1);
    }
    assert.equal(await countOrders(), 2);
  });

  test("o formulário aberto antes da venda recebe 409", async () => {
    const product = await shop.createProduct();
    await shop.placeOrder([product]);
    const response = await shop.api.send("PUT", `/products/${product.id}`, {
      ...productInput({ status: ProductStatus.PUBLISHED }),
      revision: product.revision,
    });
    assert.equal(response.statusCode, 409);
    const { variants } = await shop.readProduct(product.id);
    assert.equal(variants[0]?.stock, 2);
  });

  test("produto antigo, sem o campo de reservas, vende normalmente", async () => {
    const product = await shop.createProduct();
    const { ProductModel } = await import("../../models/product.model.js");
    await ProductModel.collection.updateMany(
      {},
      { $unset: { reservations: "" } },
    );
    await shop.placeOrder([product]);
    assert.equal(await shop.countReservations(product.id), 1);
  });

  test("recusa preço, faixa e entrega que não valem mais", async () => {
    const product = await shop.createProduct();
    const [item] = [{ ...itemOf(product), unitPriceCents: 5990 }];
    const courier = {
      deliveryOptionId: `courier:${settings.courier.tiers[0]?.id}`,
      deliveryPriceCents: 1200,
      address: ADDRESS,
    };
    const cases: [object, number, RegExp][] = [
      [{ items: [{ ...item, unitPriceCents: 1 }] }, 409, /^O preço mudou/],
      [{ deliveryPriceCents: 100 }, 409, /^O preço mudou/],
      [{ ...courier, deliveryPriceCents: 0 }, 409, /^O preço mudou/],
      [
        {
          ...courier,
          deliveryOptionId: "courier_arranged",
          deliveryPriceCents: 0,
        },
        409,
        /^O preço mudou/,
      ],
      [
        { ...courier, address: { ...ADDRESS, city: "Lapa" } },
        409,
        /forma de entrega/,
      ],
      [
        { ...courier, deliveryOptionId: `courier:${"0".repeat(24)}` },
        409,
        /forma de entrega/,
      ],
      [{ ...courier, deliveryOptionId: "carrier:1" }, 409, /forma de entrega/],
      [{ ...courier, address: null }, 400, /endereço/],
      [{ items: [{ ...item, quantity: 4 }] }, 409, /^Camiseta/],
      [{ items: [] }, 400, /vazio/],
      [{ note: "a".repeat(501) }, 400, /500/],
      [{ idempotencyKey: "abc" }, 400, /Chave/],
    ];
    for (const [changes, status, message] of cases) {
      const response = await order([product], changes);
      assert.equal(response.statusCode, status, response.body);
      assert.match(response.json().message, message);
    }
    assert.equal(await countOrders(), 0);
    assert.equal(await shop.countReservations(product.id), 0);
  });

  test("recusa contato inválido dizendo qual", async () => {
    const product = await shop.createProduct();
    const customer = {
      name: "Ana",
      email: "ana@example.com",
      phone: "41987654321",
      document: "",
    };
    const cases: [object, RegExp][] = [
      [{ name: " " }, /nome/],
      [{ email: "ana" }, /e-mail/],
      [{ phone: "123" }, /telefone/],
      [{ document: "52998224724" }, /CPF/],
    ];
    for (const [changes, message] of cases) {
      const response = await order([product], {
        customer: { ...customer, ...changes },
      });
      assert.equal(response.statusCode, 400, response.body);
      assert.match(response.json().message, message);
    }
    assert.equal((await order([product], { customer })).statusCode, 200);
  });

  test("na retirada, o endereço é ignorado", async () => {
    const product = await shop.createProduct();
    const { token } = await shop.placeOrder([product], {
      address: { postalCode: "" },
    });
    const shown = (await shop.visit(`/checkout/orders/${token}`)).json();
    assert.equal(shown.address, null);
  });

  test("o quarto pedido em aberto do mesmo e-mail recebe 429", async () => {
    const product = await shop.createProduct(stockOf(10));
    const customer = (email: string) => ({
      customer: { name: "Ana", email, phone: "41987654321", document: "" },
    });
    const third = {
      ...customer("ANA@example.com"),
      idempotencyKey: randomUUID(),
    };
    await shop.placeOrder([product], customer("ana@example.com"));
    const { id } = await shop.placeOrder(
      [product],
      customer("Ana@Example.com"),
    );
    await shop.placeOrder([product], third);
    const blocked = await order([product], customer("ana@example.com"));
    assert.equal(blocked.statusCode, 429, blocked.body);
    assert.equal(await shop.countReservations(product.id), 3);
    // Repetir o terceiro não é um pedido novo.
    assert.equal((await order([product], third)).statusCode, 200);

    const { OrdersService } = await import("../orders/orders.service.js");
    assert.equal(await OrdersService.markPaid(id), true);
    await shop.placeOrder([product], customer("ana@example.com"));
  });

  test("se a varredura desiste antes, o pedido não fica pronto", async () => {
    const product = await shop.createProduct();
    const { OrdersService } = await import("../orders/orders.service.js");
    // `findOneAndUpdate` é o do número: a reserva já foi feita.
    const interleaved = interleaveBefore("findOneAndUpdate", () =>
      OrdersService.sweep(new Date(Date.now() + 11 * 60_000)),
    );
    try {
      const response = await order([product]);
      assert.ok(interleaved.ran());
      assert.equal(response.statusCode, 409, response.body);
    } finally {
      interleaved.restore();
    }
    assert.equal(await countOrders(), 0);
    assert.equal(await shop.countReservations(product.id), 0);
    const { variants } = await shop.readProduct(product.id);
    assert.equal(variants[0]?.stock, 3);
  });

  test("um erro depois da reserva devolve tudo", async () => {
    const product = await shop.createProduct();
    const interleaved = interleaveBefore("findOneAndUpdate", () =>
      Promise.reject(new Error("banco fora")),
    );
    try {
      assert.equal((await order([product])).statusCode, 500);
    } finally {
      interleaved.restore();
    }
    assert.equal(await countOrders(), 0);
    assert.equal(await shop.countReservations(product.id), 0);
  });

  test("busca o endereço pelo CEP", async () => {
    const viaCep = await startFakeViaCep();
    const { fetch } = globalThis;
    const patched = mock.method(globalThis, "fetch", (url: string) =>
      fetch(url.replace("https://viacep.com.br", viaCep.url)),
    );
    try {
      viaCep.answers.set("80000000", {
        body: '{"logradouro":"Rua A","bairro":"","localidade":"Curitiba","uf":"PR"}',
      });
      const found = await shop.visit("/checkout/address/80000-000");
      assert.deepEqual(found.json(), {
        street: "Rua A",
        district: "",
        city: "Curitiba",
        state: "PR",
      });
      const unknown = await shop.visit("/checkout/address/99999999");
      assert.equal(unknown.statusCode, 404);
      const invalid = await shop.visit("/checkout/address/123");
      assert.equal(invalid.statusCode, 400);
      assert.equal(viaCep.requests.length, 2);
    } finally {
      patched.mock.restore();
      await viaCep.stop();
    }
  });
});
