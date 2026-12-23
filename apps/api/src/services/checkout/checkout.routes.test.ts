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
import { Types } from "mongoose";
import { productInput } from "../../testing/api-client.js";
import { startFakeViaCep } from "../../testing/fake-viacep.js";
import { interleaveBefore } from "../../testing/interleave.js";
import {
  ADDRESS,
  addPhoto,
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

  async function expectStock(
    product: ProductDto,
    stock: number,
    reservations: number,
  ): Promise<void> {
    const { ProductModel } = await import("../../models/product.model.js");
    const row = await ProductModel.findById(product.id).lean();
    assert.equal(row?.variants[0]?.stock, stock);
    assert.equal(row?.reservations.length, reservations);
  }

  /** Mesmo e-mail em todos os pedidos dessa pessoa. */
  function customerOf(login: string) {
    const email = `${login}@example.com`;
    return {
      customer: { name: "Ana", email, phone: "41987654321", document: "" },
    };
  }

  function three(product: ProductDto) {
    return { items: [{ ...itemOf(product, 3), unitPriceCents: 5990 }] };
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

  test("a cidade ignora pontuação e espaços repetidos", async () => {
    const pairs: [string, string][] = [
      ["Mogi-Mirim", "mogi  mirim"],
      ["Mogi Mirim", "Mogi-Mirim"],
      ["Santa Bárbara d'Oeste", "SANTA BARBARA D’OESTE"],
      ["Santa Bárbara d’Oeste", "Santa  Bárbara d'Oeste"],
    ];
    for (const [city, typed] of pairs) {
      const saved = await saveDelivery({ city });
      assert.equal(saved.statusCode, 200, saved.body);
      settings = saved.json();
      const near = await quote([], { ...CURITIBA, city: typed });
      assert.equal(near.deliveryOptions.length, 3, typed);
      const far = await quote([], { ...CURITIBA, city: `${typed} do Sul` });
      assert.equal(far.deliveryOptions.length, 1, typed);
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
    assert.match(placed.paymentUrl ?? "", /^https:\/\/www\.mercadopago/);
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
      "refunded",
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
    assert.equal(
      await OrdersService.markPaid(id, {
        id: "1",
        method: "pix",
        amountCents: 5990,
      }),
      true,
    );
    await shop.placeOrder([product], customer("ana@example.com"));
  });

  test("vinte pedidos juntos do mesmo e-mail: no máximo três entram", async () => {
    const product = await shop.createProduct(stockOf(30));
    const responses = await Promise.all(
      Array.from({ length: 20 }, () => order([product], customerOf("ana"))),
    );
    const placed = responses.filter(({ statusCode }) => statusCode === 200);
    assert.ok(placed.length >= 1 && placed.length <= 3, `${placed.length}`);
    for (const response of responses) {
      assert.match(String(response.statusCode), /^(200|429)$/, response.body);
    }
    await expectStock(product, 30 - placed.length, placed.length);
    assert.equal(await countOrders(), placed.length);
  });

  test("um pedido gerado antes e gravado depois não fura o limite", async () => {
    const product = await shop.createProduct(stockOf(10));
    await shop.placeOrder([product], customerOf("ana"));
    await shop.placeOrder([product], customerOf("ana"));
    const { OrderModel } = await import("../../models/order.model.js");
    const { init } = OrderModel;
    let ran = false;
    // O pedido de fora já tem `_id`, menor que o do que entra na frente dele.
    const patched = mock.method(OrderModel, "init", async () => {
      if (!ran) {
        ran = true;
        await shop.placeOrder([product], customerOf("ana"));
      }
      return init.call(OrderModel);
    });
    try {
      const late = await order([product], customerOf("ana"));
      assert.ok(ran);
      assert.equal(late.statusCode, 429, late.body);
    } finally {
      patched.mock.restore();
    }
    await expectStock(product, 7, 3);
    assert.equal(await countOrders(), 3);
  });

  test("limita pedidos novos por endereço público", async () => {
    const product = await shop.createProduct(stockOf(100));
    const send = (body: object, remoteAddress: string) =>
      shop.app.inject({
        method: "POST",
        url: "/checkout/orders",
        payload: body,
        remoteAddress,
      });
    const publicIp = "203.0.113.20";
    const first = shop.orderBody([product]);
    assert.equal((await send(first, publicIp)).statusCode, 200);
    // Nem o corpo inválido nem a repetição contam.
    for (let i = 0; i < 25; i += 1) {
      assert.equal((await send({}, publicIp)).statusCode, 400);
      assert.equal((await send(first, publicIp)).statusCode, 200);
    }
    for (let i = 0; i < 19; i += 1) {
      const response = await send(shop.orderBody([product]), publicIp);
      assert.equal(response.statusCode, 200, response.body);
    }
    const blocked = await send(shop.orderBody([product]), publicIp);
    assert.equal(blocked.statusCode, 429);
    assert.match(blocked.json().message, /^Muitos pedidos deste endereço/);
    assert.equal((await send(first, publicIp)).statusCode, 200);
    await expectStock(product, 80, 20);
    // O servidor da loja fala por todos os clientes.
    for (let i = 0; i < 21; i += 1) {
      const response = await send(shop.orderBody([product]), "172.18.0.4");
      assert.equal(response.statusCode, 200, response.body);
    }
  });

  test("itens em ordem trocada: um dos dois pedidos sempre entra", async () => {
    const pairs = await Promise.all(
      Array.from({ length: 12 }, async (_, index) => {
        const names = [`A${index}`, `B${index}`];
        const [a, b] = await Promise.all(
          names.map((name) => shop.createProduct({ name, ...stockOf(1) })),
        );
        assert.ok(a && b);
        return [a, b];
      }),
    );
    const results = await Promise.all(
      pairs.map((pair) => Promise.all([order(pair), order(pair.toReversed())])),
    );
    for (const result of results) {
      const statuses = result.map(({ statusCode }) => statusCode).sort();
      assert.deepEqual(statuses, [200, 409]);
    }
    for (const product of pairs.flat()) await expectStock(product, 0, 1);
  });

  test("o pedido mostra os itens na ordem do carrinho", async () => {
    const first = await shop.createProduct({ name: "Primeiro" });
    const second = await shop.createProduct({ name: "Segundo" });
    for (const products of [
      [first, second],
      [second, first],
    ]) {
      const { token } = await shop.placeOrder(products);
      const { items }: PublicOrderDto = (
        await shop.visit(`/checkout/orders/${token}`)
      ).json();
      assert.deepEqual(
        items.map(({ name }) => name),
        products.map(({ name }) => name),
      );
    }
  });

  test("três de cinco: estoque, reserva e totais seguem a quantidade", async () => {
    const product = await shop.createProduct(stockOf(5));
    const { id, token } = await shop.placeOrder([product], three(product));
    await expectStock(product, 2, 1);
    const { ProductModel } = await import("../../models/product.model.js");
    const row = await ProductModel.findById(product.id).lean();
    assert.equal(row?.reservations[0]?.quantity, 3);
    const shown: PublicOrderDto = (
      await shop.visit(`/checkout/orders/${token}`)
    ).json();
    assert.equal(shown.items[0]?.quantity, 3);
    assert.equal(shown.subtotalCents, 3 * 5990);
    assert.equal(shown.totalCents, 3 * 5990);
    const page = (await shop.api.send("GET", "/orders")).json();
    assert.equal(page.items[0].itemCount, 3);
    const canceled = await shop.api.send("PUT", `/orders/${id}/status`, {
      from: OrderStatus.AWAITING_PAYMENT,
      to: OrderStatus.CANCELED,
    });
    assert.equal(canceled.statusCode, 200, canceled.body);
    await expectStock(product, 5, 0);
  });

  test("a reserva confere de novo quantidade, publicação e variação", async () => {
    const changes: [object, number][] = [
      [{ "variants.0.stock": 2 }, 2],
      [{ status: ProductStatus.DRAFT }, 5],
      [{ "variants.0.active": false }, 5],
    ];
    const { ProductModel } = await import("../../models/product.model.js");
    for (const [change, stock] of changes) {
      const product = await shop.createProduct(stockOf(5));
      const interleaved = interleaveBefore("updateOne", async () => {
        await ProductModel.collection.updateOne(
          { slug: product.slug },
          { $set: change },
        );
      });
      try {
        const response = await order([product], three(product));
        assert.ok(interleaved.ran());
        assert.equal(response.statusCode, 409, response.body);
      } finally {
        interleaved.restore();
      }
      await expectStock(product, stock, 0);
    }
    assert.equal(await countOrders(), 0);
  });

  test("vende a segunda variação sem mexer na primeira", async () => {
    const product = await shop.createProduct({
      options: [{ name: "Tamanho", values: ["P", "M"] }],
      variants: [
        { optionValues: ["P"], priceCents: null, stock: 4, active: true },
        { optionValues: ["M"], priceCents: 7000, stock: 6, active: true },
      ],
    });
    const { id } = await shop.placeOrder([product], {
      items: [{ ...itemOf(product, 2, 1), unitPriceCents: 7000 }],
    });
    const stocks = async () =>
      (await shop.readProduct(product.id)).variants.map(({ stock }) => stock);
    assert.deepEqual(await stocks(), [4, 4]);
    await shop.api.send("PUT", `/orders/${id}/status`, {
      from: OrderStatus.AWAITING_PAYMENT,
      to: OrderStatus.CANCELED,
    });
    assert.deepEqual(await stocks(), [4, 6]);
  });

  test("reservar duas vezes para o mesmo pedido tira uma vez", async () => {
    const product = await shop.createProduct(stockOf(5));
    const { OrderStockService } = await import(
      "../orders/order-stock.service.js"
    );
    const orderId = new Types.ObjectId();
    const item = {
      productId: product.id,
      variantId: product.variants[0]?.id ?? "",
      quantity: 2,
      reserved: true,
    };
    assert.equal(await OrderStockService.reserve(orderId, item), true);
    assert.equal(await OrderStockService.reserve(orderId, item), false);
    await expectStock(product, 3, 1);
  });

  test("o envio repetido que encontra o estoque vazio recebe o mesmo pedido", async () => {
    const product = await shop.createProduct(stockOf(1));
    const body = shop.orderBody([product]);
    let first: unknown;
    // O primeiro envio inteiro cabe entre as duas buscas pela chave.
    const interleaved = interleaveBefore("find", async () => {
      const response = await shop.post("/checkout/orders", body);
      assert.equal(response.statusCode, 200, response.body);
      first = response.json();
    });
    try {
      const second = await shop.post("/checkout/orders", body);
      assert.ok(interleaved.ran());
      assert.equal(second.statusCode, 200, second.body);
      assert.deepEqual(second.json(), first);
    } finally {
      interleaved.restore();
    }
    await expectStock(product, 0, 1);
  });

  test("a foto do produto vai para o orçamento e para o pedido", async () => {
    const product = await shop.createProduct();
    const thumbUrl = await addPhoto(product.id);
    const { items } = await quote([itemOf(product)]);
    assert.equal(items[0]?.thumbUrl, thumbUrl);
    const { token } = await shop.placeOrder([product]);
    const shown = await shop.visit(`/checkout/orders/${token}`);
    assert.equal(shown.json().items[0].thumbUrl, thumbUrl);
  });

  test("pedido terminado entre a devolução e a exclusão não fica pronto", async () => {
    const product = await shop.createProduct();
    const { OrdersService } = await import("../orders/orders.service.js");
    const released = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<void>();
    let sweeping: Promise<void> | undefined;
    const beforeDelete = interleaveBefore("deleteOne", async () => {
      released.resolve();
      await finished.promise;
    });
    const beforeNumber = interleaveBefore("findOneAndUpdate", async () => {
      sweeping = OrdersService.sweep(new Date(Date.now() + 11 * 60_000));
      await released.promise;
    });
    try {
      const response = await order([product]);
      assert.ok(beforeDelete.ran() && beforeNumber.ran());
      assert.equal(response.statusCode, 409, response.body);
    } finally {
      finished.resolve();
      await sweeping;
      beforeNumber.restore();
      beforeDelete.restore();
    }
    assert.equal(await countOrders(), 0);
    await expectStock(product, 3, 0);
  });

  test("a página do pedido não fica em cache", async () => {
    const product = await shop.createProduct();
    const { token } = await shop.placeOrder([product]);
    for (const value of [token, "outro"]) {
      const { headers } = await shop.visit(`/checkout/orders/${value}`);
      assert.equal(headers["cache-control"], "no-store");
    }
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

      const search = (remoteAddress: string) =>
        shop.app.inject({
          method: "GET",
          url: "/checkout/address/80000000",
          remoteAddress,
        });
      for (let i = 0; i < 60; i += 1) {
        assert.equal((await search("203.0.113.30")).statusCode, 200);
      }
      assert.equal((await search("203.0.113.30")).statusCode, 429);
      assert.equal((await search("203.0.113.31")).statusCode, 200);
      for (let i = 0; i < 61; i += 1) {
        assert.equal((await search("::ffff:172.18.0.4")).statusCode, 200);
      }
    } finally {
      patched.mock.restore();
      await viaCep.stop();
    }
  });
});
