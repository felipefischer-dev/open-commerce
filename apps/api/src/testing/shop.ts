import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Writable } from "node:stream";
import { mock } from "node:test";
import {
  DeliveryMethod,
  ProductStatus,
  StoreTheme,
  UserRole,
} from "@open-commerce/shared";
import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose, { Types } from "mongoose";
import {
  type FakeMercadoPago,
  startFakeMercadoPago,
} from "../internal/mercado-pago/fake-mercado-pago.js";
import type { PlacedOrderDto } from "../services/checkout/place-order.service.js";
import type { SaveDeliverySettingsInput } from "../services/delivery-settings/delivery-settings.schema.js";
import type { DeliverySettingsDto } from "../services/delivery-settings/delivery-settings.service.js";
import type { ProductDto } from "../services/products/products.service.js";
import { type ApiClient, apiClient, productInput } from "./api-client.js";
import {
  type FakeMelhorEnvio,
  startFakeMelhorEnvio,
} from "./fake-melhor-envio.js";
import { type FakeSmtp, startFakeSmtp } from "./fake-smtp.js";

export const JWT_SECRET = "segredo-so-para-os-testes-da-api-1234";

export const WEBHOOK_SECRET = "segredo-de-teste";
export const MERCADO_PAGO_TOKEN = "chave-de-teste";
export const MELHOR_ENVIO_TOKEN = "chave-do-frete";

export const ADDRESS = {
  postalCode: "80000-000",
  street: "Rua das Flores",
  number: "10",
  complement: "",
  district: "Centro",
  city: "curitiba",
  state: "PR",
};

/** Retirada, uma faixa de motoboy e entrega combinada, tudo em Curitiba. */
export function deliveryInput(
  changes: Partial<SaveDeliverySettingsInput> = {},
): SaveDeliverySettingsInput {
  return {
    city: "Curitiba",
    state: "PR",
    pickup: {
      enabled: true,
      address: "Rua da Loja, 1",
      instructions: "Das 9h às 18h",
      days: 1,
    },
    courier: {
      enabled: true,
      tiers: [
        { name: "Centro", description: "Até 5 km", priceCents: 1200, days: 2 },
      ],
    },
    courierArranged: { enabled: true, instructions: "Chame no WhatsApp" },
    carrier: { enabled: true, originPostalCode: "80000000" },
    revision: 0,
    ...changes,
  };
}

function firstVariant(product: ProductDto) {
  const [variant] = product.variants;
  assert.ok(variant);
  return variant;
}

export interface Shop {
  app: FastifyInstance;
  api: ApiClient;
  mercadoPago: FakeMercadoPago;
  melhorEnvio: FakeMelhorEnvio;
  smtp: FakeSmtp;
  userId: string;
  /** Apaga os dados e liga as entregas de novo. */
  reset(): Promise<DeliverySettingsDto>;
  createProduct(changes?: object): Promise<ProductDto>;
  readProduct(id: string): Promise<ProductDto>;
  countReservations(productId: string): Promise<number>;
  /** Corpo de um pedido para retirar, com um e-mail só dele. */
  orderBody(products: ProductDto[], changes?: object): object;
  post(url: string, payload: object): ReturnType<ApiClient["send"]>;
  visit(url: string): ReturnType<ApiClient["send"]>;
  /** Faz o pedido e devolve também o `id`, que só o painel conhece. */
  placeOrder(
    products: ProductDto[],
    changes?: object,
  ): Promise<PlacedOrderDto & { id: string }>;
  stop(): Promise<void>;
}

/**
 * Leva os serviços de fora para os de teste, sem uma variável de ambiente que
 * poderia mandar as chaves a outro lugar. O resto só sai para a própria máquina.
 */
function redirectFetch(targets: Record<string, string>) {
  const { fetch } = globalThis;
  return mock.method(
    globalThis,
    "fetch",
    async (url: string, init?: RequestInit) => {
      const { origin, hostname } = new URL(url);
      const target = targets[origin];
      if (target === undefined && hostname !== "127.0.0.1") {
        throw new Error(`Teste tentou acessar ${origin}`);
      }
      return fetch(target ? url.replace(origin, target) : url, init);
    },
  );
}

/** API completa para os testes de venda; cada integração liga à parte. */
export async function startShop({
  payments = true,
  freight = false,
  mail = false,
  storeUrl = "https://loja.example.com/",
  logStream,
}: {
  payments?: boolean;
  freight?: boolean;
  mail?: boolean;
  storeUrl?: string;
  logStream?: Writable;
} = {}): Promise<Shop> {
  // Primeiro: se o banco não subir, nada fica aberto segurando o processo.
  const mongo = await MongoMemoryServer.create();
  const mercadoPago = await startFakeMercadoPago();
  const melhorEnvio = await startFakeMelhorEnvio();
  const smtp = await startFakeSmtp();
  const redirected = redirectFetch({
    "https://api.mercadopago.com": mercadoPago.url,
    "https://melhorenvio.com.br": melhorEnvio.url,
  });
  process.env.MONGODB_URI = mongo.getUri("test");
  process.env.JWT_SECRET = JWT_SECRET;
  process.env.NODE_ENV = "test";
  process.env.MERCADO_PAGO_ACCESS_TOKEN = payments ? MERCADO_PAGO_TOKEN : "";
  process.env.MERCADO_PAGO_WEBHOOK_SECRET = payments ? WEBHOOK_SECRET : "";
  process.env.STORE_URL = storeUrl;
  process.env.MELHOR_ENVIO_TOKEN = freight ? MELHOR_ENVIO_TOKEN : "";
  process.env.MELHOR_ENVIO_EMAIL = freight ? "contato@example.com" : "";
  process.env.MELHOR_ENVIO_SANDBOX = "";
  process.env.SMTP_HOST = mail ? "127.0.0.1" : "";
  process.env.SMTP_PORT = String(smtp.port);
  process.env.SMTP_FROM = mail ? "pedidos@example.com" : "";
  process.env.SMTP_USER = "";
  process.env.SMTP_PASSWORD = "";
  // O env é lido na importação, então o servidor só entra depois.
  const { buildServer } = await import("../infra/server.js");
  const app = await buildServer({ logStream });
  const { UserModel } = await import("../models/user.model.js");
  const { ProductModel } = await import("../models/product.model.js");
  const { OrderModel } = await import("../models/order.model.js");
  const { signAccessToken } = await import("../internal/tokens.js");
  const user = await UserModel.create({
    name: "Administrador",
    login: "admin",
    passwordHash: "sem-uso",
    role: UserRole.ADMIN,
  });
  const userId = String(user._id);
  const api = apiClient(app, signAccessToken({ sub: userId, role: user.role }));

  function post(url: string, payload: object) {
    return app.inject({ method: "POST", url, payload });
  }

  function orderBody(products: ProductDto[], changes: object = {}): object {
    return {
      idempotencyKey: randomUUID(),
      items: products.map((product) => {
        const variant = firstVariant(product);
        return {
          slug: product.slug,
          variantId: variant.id,
          quantity: 1,
          unitPriceCents: variant.priceCents ?? product.priceCents,
        };
      }),
      customer: {
        name: "Ana Souza",
        email: `${randomUUID()}@example.com`,
        phone: "(41) 98765-4321",
        document: "529.982.247-25",
      },
      deliveryOptionId: DeliveryMethod.PICKUP,
      deliveryPriceCents: 0,
      address: null,
      note: "",
      ...changes,
    };
  }

  return {
    app,
    api,
    mercadoPago,
    melhorEnvio,
    smtp,
    userId,
    post,
    orderBody,
    visit: async (url) => app.inject({ method: "GET", url }),
    async reset() {
      mercadoPago.reset();
      melhorEnvio.reset();
      smtp.reset();
      const collections = await mongoose.connection.listCollections();
      await Promise.all(
        collections
          .filter(({ name }) => name !== "users")
          .map(({ name }) => mongoose.connection.collection(name).deleteMany()),
      );
      const store = await api.send("PUT", "/store", {
        name: "Oficina",
        theme: StoreTheme.ESSENTIAL,
        colors: { primary: "#1e3a5f", background: "#ffffff" },
        document: "",
        address: "",
        email: "",
        whatsapp: "41987654321",
        returnPolicy: "",
        revision: 0,
      });
      assert.equal(store.statusCode, 200, store.body);
      const delivery = await api.send(
        "PUT",
        "/delivery-settings",
        deliveryInput(),
      );
      assert.equal(delivery.statusCode, 200, delivery.body);
      return delivery.json();
    },
    async createProduct(changes = {}) {
      const response = await api.send("POST", "/products", {
        ...productInput({ status: ProductStatus.PUBLISHED }),
        ...changes,
      });
      assert.equal(response.statusCode, 200, response.body);
      return response.json();
    },
    async readProduct(id) {
      return (await api.send("GET", `/products/${id}`)).json();
    },
    async countReservations(productId) {
      const row = await ProductModel.findById(productId).lean();
      return row?.reservations.length ?? 0;
    },
    async placeOrder(products, changes = {}) {
      const response = await post(
        "/checkout/orders",
        orderBody(products, changes),
      );
      assert.equal(response.statusCode, 200, response.body);
      const order: PlacedOrderDto = response.json();
      const row = await OrderModel.findOne({ token: order.token }).lean();
      assert.ok(row);
      return { ...order, id: String(row._id) };
    },
    async stop() {
      await app.close();
      await mongo.stop();
      redirected.mock.restore();
      await Promise.all([mercadoPago.stop(), melhorEnvio.stop(), smtp.stop()]);
    },
  };
}

/** Grava uma foto direto no banco, sem o armazenamento. */
export async function addPhoto(productId: string): Promise<string> {
  const { ProductModel } = await import("../models/product.model.js");
  const fileId = randomUUID();
  await ProductModel.updateOne(
    { _id: productId },
    {
      $set: {
        images: [
          { _id: new Types.ObjectId(), fileId, width: 1, height: 1, alt: "" },
        ],
      },
    },
  );
  return `/media/${fileId}-sm.webp`;
}

/** Uma variação sem opções, com o estoque pedido. */
export function stockOf(stock: number) {
  return {
    variants: [{ optionValues: [], priceCents: null, stock, active: true }],
  };
}
