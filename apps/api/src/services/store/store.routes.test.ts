import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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
import { Types } from "mongoose";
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

const TEXTS = {
  legalName: "Lia Souza Cerâmica LTDA",
  tagline: "Cerâmica feita à mão em Curitiba",
  intro: "Peças queimadas em forno a lenha.",
  about: "A Lia começou em 2015.\n\nHoje são três pessoas.",
  coverAlt: "Mesa com canecas",
  aboutPhotoAlt: "Lia no torno",
  paymentInfo: "Pix ou cartão, combinado pelo WhatsApp.",
  shippingInfo: "Correios para todo o Brasil.",
};

const BLANK_TEXTS = Object.fromEntries(
  Object.keys(TEXTS).map((field) => [field, ""]),
);

const NO_PHOTOS = { logo: null, cover: null, aboutPhoto: null };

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
      ...BLANK_TEXTS,
      ...NO_PHOTOS,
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

  test("salva os textos da loja e os mantém quando não vêm", async () => {
    const padded = Object.fromEntries(
      Object.entries(TEXTS).map(([field, value]) => [field, `  ${value} `]),
    );
    const saved = await save(padded);
    assert.equal(saved.statusCode, 200, saved.body);
    assert.partialDeepStrictEqual(saved.json(), TEXTS);

    const without = await save({ name: "Outra", revision: 1 });
    assert.equal(without.statusCode, 200, without.body);
    assert.equal(without.json().name, "Outra");
    assert.partialDeepStrictEqual(without.json(), TEXTS);

    const cleared = await save({ tagline: "", revision: 2 });
    assert.partialDeepStrictEqual(cleared.json(), { ...TEXTS, tagline: "" });
    assert.deepEqual((await visit("/store")).json(), cleared.json());
  });

  test("texto de uma linha perde quebras e espaços repetidos", async () => {
    const saved = await save({
      tagline: "Feito  à\nmão",
      paymentInfo: "Pix\r\n\r\nou  cartão",
      about: "Primeiro.\n\nSegundo.",
    });
    assert.partialDeepStrictEqual(saved.json(), {
      tagline: "Feito à mão",
      paymentInfo: "Pix ou cartão",
      about: "Primeiro.\n\nSegundo.",
    });
  });

  test("limita o tamanho dos textos dizendo qual passou", async () => {
    const limits: [string, number, string][] = [
      ["legalName", 120, "a razão social"],
      ["tagline", 80, "a frase de abertura"],
      ["intro", 240, "o texto de apoio"],
      ["about", 3000, "a história da loja"],
      ["coverAlt", 160, "a descrição da foto de capa"],
      ["aboutPhotoAlt", 160, "a descrição da foto da história"],
      ["paymentInfo", 160, "o pagamento"],
      ["shippingInfo", 160, "o frete"],
    ];
    for (const [field, max, label] of limits) {
      const response = await save({ [field]: "a".repeat(max + 1) });
      assert.equal(response.statusCode, 400, field);
      assert.equal(
        response.json().message,
        `Use até ${max} caracteres em: ${label}`,
      );
    }
    const atLimit = Object.fromEntries(
      limits.map(([field, max]) => [field, "a".repeat(max)]),
    );
    assert.equal((await save(atLimit)).statusCode, 200);
  });

  test("a loja salva antes dos campos novos abre com os padrões", async () => {
    const { StoreModel } = await import("../../models/store.model.js");
    const old = { ...INPUT, revision: 4 };
    await StoreModel.collection.insertOne({ key: "store", ...old });
    const expected = { ...old, ...BLANK_TEXTS, ...NO_PHOTOS };
    assert.deepEqual((await visit("/store")).json(), expected);

    const saved = await save({ revision: 4 });
    assert.equal(saved.statusCode, 200, saved.body);
    assert.partialDeepStrictEqual(saved.json(), BLANK_TEXTS);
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

  /** Fotos direto no banco: o catálogo só lê os metadados. */
  async function addPhoto(slug: string): Promise<void> {
    const { ProductModel } = await import("../../models/product.model.js");
    const image = { fileId: randomUUID(), width: 40, height: 20, alt: slug };
    await ProductModel.updateOne(
      { slug },
      { $push: { images: { _id: new Types.ObjectId(), ...image } } },
    );
  }

  test("filtra os produtos com foto e conta o total do filtro", async () => {
    for (let i = 1; i <= 26; i += 1) {
      const slug = await create({ name: `Item ${i}` });
      if (i <= 25) await addPhoto(slug);
    }
    await addPhoto(
      await create({ name: "Rascunho", status: ProductStatus.DRAFT }),
    );

    for (const query of ["", "?withPhoto=false"]) {
      const all: CatalogPageDto = (
        await visit(`/catalog/products${query}`)
      ).json();
      assert.deepEqual([all.total, all.pageCount], [26, 2]);
      assert.equal(all.items[0]?.slug, "item-26");
    }

    const url = "/catalog/products?withPhoto=true";
    const first: CatalogPageDto = (await visit(url)).json();
    assert.deepEqual([first.total, first.pageCount], [25, 2]);
    assert.equal(first.items.length, 24);
    assert.equal(first.items[0]?.slug, "item-25");
    const second: CatalogPageDto = (await visit(`${url}&page=2`)).json();
    assert.equal(second.total, 25);
    assert.deepEqual(
      second.items.map((item) => item.slug),
      ["item-1"],
    );
  });

  test("recusa filtro de foto que não seja true ou false", async () => {
    for (const query of [
      "withPhoto=1",
      "withPhoto=",
      "withPhoto=TRUE",
      "withPhoto=yes",
      "withPhoto=true&withPhoto=true",
    ]) {
      const response = await visit(`/catalog/products?${query}`);
      assert.equal(response.statusCode, 400, query);
    }
  });

  test("mostra quatro linhas da ficha na lista e todas no produto", async () => {
    const specs = [1, 2, 3, 4, 5, 6].map((n) => ({
      name: `Medida ${n}`,
      value: `${n} cm`,
    }));
    const slug = await create({
      summary: "Caneca de 300 ml",
      specs,
      productionDays: 5,
    });
    const { items }: CatalogPageDto = (await visit("/catalog/products")).json();
    assert.deepEqual(items[0]?.specs, specs.slice(0, 4));
    assert.equal(items[0]?.summary, "Caneca de 300 ml");
    assert.equal(items[0]?.productionDays, 5);
    const product: CatalogProductDto = (
      await visit(`/catalog/products/${slug}`)
    ).json();
    assert.deepEqual(product.specs, specs);
    assert.equal(product.summary, "Caneca de 300 ml");
  });

  test("sugere até quatro outros publicados com foto, do mais novo ao mais antigo", async () => {
    for (const name of ["A", "B", "C", "D", "E", "F"]) {
      await addPhoto(await create({ name }));
    }
    await create({ name: "Sem foto" });
    await addPhoto(
      await create({ name: "Rascunho", status: ProductStatus.DRAFT }),
    );

    async function related(slug: string): Promise<string[]> {
      const response = await visit(`/catalog/products/${slug}`);
      assert.doesNotMatch(response.body, /"stock"|"revision"|"package"/);
      const product: CatalogProductDto = response.json();
      return product.related.map((item) => item.slug);
    }
    assert.deepEqual(await related("e"), ["f", "d", "c", "b"]);
    assert.deepEqual(await related("a"), ["f", "e", "d", "c"]);
    assert.deepEqual(await related("sem-foto"), ["f", "e", "d", "c"]);
    for (const slug of ["rascunho", "nao-existe"]) {
      const response = await visit(`/catalog/products/${slug}`);
      assert.equal(response.statusCode, 404, slug);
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
