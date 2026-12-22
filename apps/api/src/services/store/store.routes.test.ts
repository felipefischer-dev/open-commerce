import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import {
  ProductAvailability,
  ProductStatus,
  STORE_THEME_COLORS,
  StoreTheme,
  UserRole,
} from "@open-commerce/shared";
import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import {
  type ApiClient,
  apiClient,
  productInput,
} from "../../testing/api-client.js";
import type {
  CatalogPageDto,
  CatalogProductDto,
} from "../catalog/catalog.service.js";
import type { StoreDto } from "./store.service.js";

const INPUT = {
  name: "Oficina da Lia",
  theme: StoreTheme.ATELIER,
  colors: { primary: "#2F5D46", background: "#eef1ec" },
  document: "11.222.333/0001-81",
  address: "Rua das Flores, 10, Curitiba, PR",
  email: "oi@oficinadalia.com.br",
  whatsapp: "+55 (41) 98765-4321",
  returnPolicy: "Devolva em até 7 dias.",
  revision: 0,
};

describe("rotas públicas da loja", { concurrency: false }, () => {
  let mongo: MongoMemoryServer;
  let app: FastifyInstance;
  let api: ApiClient;

  before(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri("test");
    process.env.JWT_SECRET = "segredo-so-para-os-testes-da-api-1234";
    process.env.NODE_ENV = "test";
    // O env é lido na importação, então o servidor só entra depois.
    const { buildServer } = await import("../../infra/server.js");
    app = await buildServer();
    const { UserModel } = await import("../../models/user.model.js");
    const { signAccessToken } = await import("../../internal/tokens.js");
    const user = await UserModel.create({
      name: "Administrador",
      login: "admin",
      passwordHash: "sem-uso",
      role: UserRole.ADMIN,
    });
    api = apiClient(
      app,
      signAccessToken({ sub: String(user._id), role: user.role }),
    );
  });

  beforeEach(async () => {
    const { ProductModel } = await import("../../models/product.model.js");
    const { StoreModel } = await import("../../models/store.model.js");
    await ProductModel.deleteMany({});
    await StoreModel.deleteMany({});
  });

  after(async () => {
    await app?.close();
    await mongo?.stop();
  });

  /** Sem login, como quem visita a loja. */
  function visit(url: string) {
    return app.inject({ method: "GET", url });
  }

  function save(changes: object = {}) {
    return api.send("PUT", "/store", { ...INPUT, ...changes });
  }

  async function create(changes: object = {}): Promise<string> {
    const response = await api.send("POST", "/products", {
      ...productInput({ status: ProductStatus.PUBLISHED }),
      ...changes,
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json().slug;
  }

  test("a loja nova já tem tema e cores", async () => {
    const store: StoreDto = (await visit("/store")).json();
    assert.equal(store.name, "");
    assert.equal(store.theme, StoreTheme.ESSENTIAL);
    assert.deepEqual(store.colors, STORE_THEME_COLORS[StoreTheme.ESSENTIAL]);
    assert.equal(store.revision, 0);
  });

  test("salva os dados normalizados e mostra sem login", async () => {
    const response = await save();
    assert.equal(response.statusCode, 200, response.body);
    const expected = {
      ...INPUT,
      colors: { primary: "#2f5d46", background: "#eef1ec" },
      document: "11222333000181",
      whatsapp: "41987654321",
      revision: 1,
    };
    assert.deepEqual(response.json(), expected);
    assert.deepEqual((await visit("/store")).json(), expected);
  });

  test("só administrador salva", async () => {
    const response = await app.inject({
      method: "PUT",
      url: "/store",
      payload: INPUT,
    });
    assert.equal(response.statusCode, 401);
  });

  test("recusa dados inválidos dizendo qual", async () => {
    const cases: [object, RegExp][] = [
      [{ name: "  " }, /nome da loja/],
      [{ theme: "outro" }, /Tema/],
      [{ colors: { primary: "red", background: "#ffffff" } }, /dos botões/],
      [{ colors: { primary: "#000000", background: "#fff" } }, /de fundo/],
      [{ document: "11.222.333/0001-80" }, /CPF ou CNPJ/],
      [{ email: "contato" }, /e-mail/],
      [{ email: "oi@loja.com?bcc=outro" }, /e-mail/],
      [{ email: "d'avila@loja.com" }, /e-mail/],
      [{ whatsapp: "98765-4321" }, /DDD/],
    ];
    for (const [changes, message] of cases) {
      const response = await save(changes);
      assert.equal(response.statusCode, 400, response.body);
      assert.match(response.json().message, message);
    }
  });

  test("aceita contato em branco", async () => {
    const blank = {
      document: "",
      address: "",
      email: "",
      whatsapp: "",
      returnPolicy: "",
    };
    assert.equal((await save(blank)).statusCode, 200);
  });

  test("a segunda edição da mesma versão recebe 409", async () => {
    assert.equal((await save()).statusCode, 200);
    assert.equal((await save({ name: "Outra" })).statusCode, 409);
    assert.equal((await save({ revision: 5 })).statusCode, 409);
    assert.equal((await save({ revision: 1 })).statusCode, 200);
  });

  test("duas primeiras gravações juntas criam uma loja só", async () => {
    const responses = await Promise.all([save(), save({ name: "Outra" })]);
    const statuses = responses.map((response) => response.statusCode).sort();
    assert.deepEqual(statuses, [200, 409]);
    const { StoreModel } = await import("../../models/store.model.js");
    assert.equal(await StoreModel.countDocuments(), 1);
  });

  test("o catálogo só tem publicados, do mais novo ao mais antigo", async () => {
    await create({ name: "Primeiro" });
    await create({ name: "Rascunho", status: ProductStatus.DRAFT });
    await create({ name: "Segundo" });
    const page: CatalogPageDto = (await visit("/catalog/products")).json();
    assert.deepEqual(
      page.items.map((item) => item.slug),
      ["segundo", "primeiro"],
    );
    assert.equal(page.pageCount, 1);
    assert.equal((await visit("/catalog/products/rascunho")).statusCode, 404);
  });

  test("divide o catálogo em páginas", async () => {
    for (let i = 1; i <= 25; i += 1) await create({ name: `Item ${i}` });
    const second: CatalogPageDto = (
      await visit("/catalog/products?page=2")
    ).json();
    assert.equal(second.pageCount, 2);
    assert.deepEqual(
      second.items.map((item) => item.slug),
      ["item-1"],
    );
    for (const page of ["0", "abc", "1.5"]) {
      const response = await visit(`/catalog/products?page=${page}`);
      assert.equal(response.statusCode, 400, page);
    }
  });

  test("mostra se dá para comprar, sem a quantidade em estoque", async () => {
    const slug = await create({
      options: [{ name: "Tamanho", values: ["P", "M", "G"] }],
      variants: [
        { optionValues: ["P"], priceCents: null, stock: 7, active: true },
        { optionValues: ["M"], priceCents: 6990, stock: 0, active: true },
        { optionValues: ["G"], priceCents: 9990, stock: 7, active: false },
      ],
    });
    const response = await visit(`/catalog/products/${slug}`);
    assert.doesNotMatch(response.body, /"stock"|"revision"|"package"/);
    const product: CatalogProductDto = response.json();
    assert.deepEqual(
      product.variants.map(({ priceCents, available }) => [
        priceCents,
        available,
      ]),
      [
        [5990, true],
        [6990, false],
        [9990, false],
      ],
    );
    const { items }: CatalogPageDto = (await visit("/catalog/products")).json();
    assert.equal(items[0]?.soldOut, false);
    assert.equal(items[0]?.maxPriceCents, 5990);
  });

  test("a faixa de preço vem do que dá para comprar agora", async () => {
    const options = [{ name: "Tamanho", values: ["P", "M", "G"] }];
    const variants = (stock: number) => [
      { optionValues: ["P"], priceCents: 1000, stock: 0, active: true },
      { optionValues: ["M"], priceCents: 2000, stock, active: true },
      { optionValues: ["G"], priceCents: 500, stock: 7, active: false },
    ];
    await create({ name: "Esgotada", options, variants: variants(0) });
    await create({ name: "Parcial", options, variants: variants(2) });
    await create({
      name: "Encomenda",
      options,
      variants: variants(0),
      availability: ProductAvailability.MADE_TO_ORDER,
      productionDays: 3,
    });
    const range = (item: { minPriceCents: number; maxPriceCents: number }) => [
      item.minPriceCents,
      item.maxPriceCents,
    ];
    const { items }: CatalogPageDto = (await visit("/catalog/products")).json();
    assert.deepEqual(
      items.map((item) => [item.slug, ...range(item)]),
      [
        ["encomenda", 1000, 2000],
        ["parcial", 2000, 2000],
        ["esgotada", 1000, 2000],
      ],
    );
    // No painel, a faixa continua sendo a das variações ativas.
    const admin = (await api.send("GET", "/products")).json();
    assert.deepEqual(admin.map(range), Array(3).fill([1000, 2000]));
  });

  test("sob encomenda vende sem estoque; pronta entrega esgota", async () => {
    const empty = [
      { optionValues: [], priceCents: null, stock: 0, active: true },
    ];
    await create({ name: "Pronta", variants: empty });
    await create({
      name: "Encomenda",
      variants: empty,
      availability: ProductAvailability.MADE_TO_ORDER,
      productionDays: 3,
    });
    const { items }: CatalogPageDto = (await visit("/catalog/products")).json();
    assert.deepEqual(
      items.map((item) => [item.slug, item.soldOut]),
      [
        ["encomenda", false],
        ["pronta", true],
      ],
    );
  });
});
