import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import {
  IMAGE_MAX_BYTES,
  ProductAvailability,
  ProductStatus,
  UserRole,
} from "@open-commerce/shared";
import { createSigner } from "fast-jwt";
import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import sharp from "sharp";
import {
  type ApiClient,
  apiClient,
  productInput,
} from "../../testing/api-client.js";
import { type FakeS3, startFakeS3 } from "../../testing/fake-s3.js";
import { interleaveBefore } from "../../testing/interleave.js";
import type { ProductDto, ProductSummaryDto } from "./products.service.js";

const BUCKET = "fotos";
const UNKNOWN_ID = "0".repeat(24);
const JWT_SECRET = "segredo-so-para-os-testes-da-api-1234";

const ADMIN_ROUTES = [
  ["GET", "/products"],
  ["POST", "/products"],
  ["GET", `/products/${UNKNOWN_ID}`],
  ["PUT", `/products/${UNKNOWN_ID}`],
  ["DELETE", `/products/${UNKNOWN_ID}`],
  ["POST", `/products/${UNKNOWN_ID}/images`],
  ["PUT", `/products/${UNKNOWN_ID}/images`],
  ["DELETE", `/products/${UNKNOWN_ID}/images/${UNKNOWN_ID}`],
] as const;

function variant(optionValues: string[], changes: object = {}) {
  return { optionValues, priceCents: null, stock: 1, active: true, ...changes };
}

function photo(width = 40, height = 20) {
  return sharp({ create: { width, height, channels: 3, background: "red" } })
    .jpeg()
    .toBuffer();
}

describe("products routes", { concurrency: false }, () => {
  let mongo: MongoMemoryServer;
  let s3: FakeS3;
  let app: FastifyInstance;
  let api: ApiClient;
  let userId: string;

  before(async () => {
    mongo = await MongoMemoryServer.create();
    s3 = await startFakeS3();
    process.env.MONGODB_URI = mongo.getUri("test");
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.NODE_ENV = "test";
    process.env.R2_ACCOUNT_ID = "conta";
    process.env.R2_BUCKET = BUCKET;
    process.env.R2_ACCESS_KEY_ID = "chave";
    process.env.R2_SECRET_ACCESS_KEY = "segredo";
    process.env.R2_ENDPOINT = s3.url;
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
    userId = String(user._id);
    api = apiClient(app, signAccessToken({ sub: userId, role: user.role }));
  });

  beforeEach(async () => {
    const { ProductModel } = await import("../../models/product.model.js");
    await ProductModel.deleteMany({});
    s3.failWhen(null);
    s3.objects.clear();
  });

  after(async () => {
    await app?.close();
    await s3?.stop();
    await mongo?.stop();
  });

  async function create(changes: object = {}): Promise<ProductDto> {
    const response = await api.send("POST", "/products", {
      ...productInput(),
      ...changes,
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  async function read(id: string): Promise<ProductDto> {
    return (await api.send("GET", `/products/${id}`)).json();
  }

  function put(id: string, revision: number, changes: object = {}) {
    return api.send("PUT", `/products/${id}`, {
      ...productInput(),
      ...changes,
      revision,
    });
  }

  async function expectRejected(changes: object, message: RegExp) {
    const response = await api.send("POST", "/products", {
      ...productInput(),
      ...changes,
    });
    assert.equal(response.statusCode, 400, response.body);
    assert.match(response.json().message, message);
  }

  async function addPhotos(id: string, count: number): Promise<ProductDto> {
    const content = await photo();
    for (let i = 0; i < count; i += 1) {
      assert.equal((await api.upload(id, content)).statusCode, 200);
    }
    return read(id);
  }

  const sizes = {
    options: [{ name: "Tamanho", values: ["P", "M"] }],
    variants: [variant(["P"]), variant(["M"])],
  };

  test("every admin route rejects a request without a token", async () => {
    for (const [method, url] of ADMIN_ROUTES) {
      const response = await app.inject({ method, url });
      assert.equal(response.statusCode, 401, `${method} ${url}`);
    }
  });

  test("every admin route rejects a session with another role", async () => {
    // Assinado à mão: o enum ainda não tem outro papel.
    const token = createSigner({ key: JWT_SECRET })({
      sub: userId,
      role: "customer",
    });
    const customer = apiClient(app, token);
    for (const [method, url] of ADMIN_ROUTES) {
      const response = await customer.send(method, url);
      assert.equal(response.statusCode, 403, `${method} ${url}`);
    }
  });

  test("creates and reads a product", async () => {
    const created = await create({
      name: "  Camiseta Básica ",
      package: { weightGrams: 200, widthCm: 20, heightCm: 3.5, lengthCm: 30 },
      ...sizes,
    });
    assert.equal(created.slug, "camiseta-basica");
    assert.equal(created.name, "Camiseta Básica");
    assert.equal(created.revision, 0);
    assert.deepEqual(created.package, {
      weightGrams: 200,
      widthCm: 20,
      heightCm: 3.5,
      lengthCm: 30,
    });
    assert.deepEqual(created.options, sizes.options);
    assert.deepEqual(
      created.variants.map(({ id, ...rest }) => rest),
      sizes.variants,
    );
    assert.deepEqual(created.images, []);
    assert.deepEqual(await read(created.id), created);
  });

  test("salva o resumo e a ficha e os mantém quando não vêm", async () => {
    const fresh = await create();
    assert.equal(fresh.summary, "");
    assert.deepEqual(fresh.specs, []);

    const specs = [
      { name: "Material", value: "Algodão cru" },
      { name: "Gramatura", value: "180 g/m²" },
    ];
    const created = await create({
      summary: "  Leve e\n macia ",
      specs: [{ name: " Material ", value: " Algodão  cru " }, specs[1]],
    });
    assert.equal(created.summary, "Leve e macia");
    assert.deepEqual(created.specs, specs);

    const kept: ProductDto = (
      await put(created.id, 0, { name: "Regata" })
    ).json();
    assert.equal(kept.name, "Regata");
    assert.equal(kept.summary, "Leve e macia");
    assert.deepEqual(kept.specs, specs);

    const cleared = await put(created.id, 1, { summary: "", specs: [] });
    assert.equal(cleared.statusCode, 200, cleared.body);
    assert.equal(cleared.json().summary, "");
    assert.deepEqual(cleared.json().specs, []);
    assert.deepEqual(await read(created.id), cleared.json());
  });

  test("recusa ficha repetida e textos fora do limite", async () => {
    function spec(name: string, value = "x") {
      return { name, value };
    }
    function lines(count: number) {
      return Array.from({ length: count }, (_, i) => spec(`Linha ${i}`));
    }
    await expectRejected(
      { specs: [spec("Dimensão"), spec("DIMENSAO ")] },
      /^A ficha tem linhas com o mesmo nome$/,
    );
    await expectRejected({ specs: lines(13) }, /até 12 linhas/);
    await expectRejected({ specs: [spec(" ")] }, /nome da linha/);
    await expectRejected({ specs: [spec("a".repeat(41))] }, /até 40/);
    await expectRejected({ specs: [spec("Cor", " ")] }, /valor da linha/);
    await expectRejected({ specs: [spec("Cor", "a".repeat(201))] }, /até 200/);
    await expectRejected({ summary: "a".repeat(81) }, /até 80/);
    await create({
      summary: "a".repeat(80),
      specs: [...lines(11), spec("a".repeat(40), "a".repeat(200))],
    });
  });

  test("o produto salvo antes do resumo e da ficha abre normalmente", async () => {
    const { ProductModel } = await import("../../models/product.model.js");
    const { id, slug } = await create({ status: ProductStatus.PUBLISHED });
    await addPhotos(id, 1);
    const other = await create({
      name: "Outro",
      status: ProductStatus.PUBLISHED,
    });
    await ProductModel.collection.updateMany(
      {},
      { $unset: { summary: "", specs: "" } },
    );
    const stored = await ProductModel.collection.findOne({ slug });
    assert.ok(stored && !("specs" in stored) && !("summary" in stored));

    const list = (await app.inject("/catalog/products")).json();
    const page = (await app.inject(`/catalog/products/${other.slug}`)).json();
    const seen = [await read(id), ...list.items, page, ...page.related];
    assert.equal(seen.length, 5);
    for (const product of seen) {
      assert.equal(product.summary, "");
      assert.deepEqual(product.specs, []);
    }
    assert.equal((await put(id, 0)).statusCode, 200);
  });

  test("answers 404 for an unknown product and 400 for a bad id", async () => {
    const url = `/products/${UNKNOWN_ID}`;
    assert.equal((await api.send("GET", url)).statusCode, 404);
    assert.equal((await put(UNKNOWN_ID, 0)).statusCode, 404);
    assert.equal((await api.send("DELETE", url)).statusCode, 404);
    assert.equal((await api.send("GET", "/products/abc")).statusCode, 400);
  });

  test("lists summaries, latest update first", async () => {
    const first = await create({
      options: [{ name: "Tamanho", values: ["P", "M", "G"] }],
      variants: [
        variant(["P"], { stock: 2 }),
        variant(["M"], { stock: 5, priceCents: 7000 }),
        variant(["G"], { stock: 90, priceCents: 100, active: false }),
      ],
    });
    const second = await create({
      name: "Bolo",
      availability: ProductAvailability.MADE_TO_ORDER,
      productionDays: 2,
      variants: [variant([], { active: false, priceCents: 1 })],
    });
    await addPhotos(first.id, 1);

    const rows: ProductSummaryDto[] = (
      await api.send("GET", "/products")
    ).json();
    const current = await read(first.id);
    assert.deepEqual(rows, [
      {
        id: first.id,
        name: "Camiseta",
        status: ProductStatus.DRAFT,
        availability: ProductAvailability.IN_STOCK,
        minPriceCents: 5990,
        maxPriceCents: 7000,
        totalStock: 7,
        activeVariantCount: 2,
        thumbUrl: current.images[0]?.thumbUrl,
        coverSize: {
          width: current.images[0]?.width,
          height: current.images[0]?.height,
        },
        updatedAt: current.updatedAt,
      },
      {
        id: second.id,
        name: "Bolo",
        status: ProductStatus.DRAFT,
        availability: ProductAvailability.MADE_TO_ORDER,
        minPriceCents: 5990,
        maxPriceCents: 5990,
        totalStock: null,
        activeVariantCount: 0,
        thumbUrl: null,
        coverSize: null,
        updatedAt: second.updatedAt,
      },
    ]);
  });

  test("numbers colliding slugs and keeps the slug on rename", async () => {
    const first = await create();
    const second = await create();
    assert.equal(first.slug, "camiseta");
    assert.equal(second.slug, "camiseta-2");
    assert.equal((await create({ name: "★" })).slug, "produto");

    const renamed = await put(second.id, 0, { name: "Outra coisa" });
    assert.equal(renamed.json().slug, "camiseta-2");
  });

  test("concurrent creates with the same name get distinct slugs", async () => {
    const products = await Promise.all(
      Array.from({ length: 8 }, () => create()),
    );
    assert.deepEqual(products.map((product) => product.slug).sort(), [
      "camiseta",
      ...[2, 3, 4, 5, 6, 7, 8].map((n) => `camiseta-${n}`),
    ]);
  });

  test("rejects variants that do not match the options", async () => {
    const message = /cada combinação/;
    const { options } = sizes;
    await expectRejected({ options, variants: [variant(["P"])] }, message);
    await expectRejected(
      { options, variants: [variant(["P"]), variant(["P"])] },
      message,
    );
    await expectRejected(
      { options, variants: [...sizes.variants, variant(["G"])] },
      message,
    );
    await expectRejected({ variants: [] }, message);
  });

  test("rejects repeated names and values, ignoring case and accents", async () => {
    await expectRejected(
      {
        options: [{ name: "Sabor", values: ["Açaí", "ACAI"] }],
        variants: [variant(["Açaí"]), variant(["ACAI"])],
      },
      /valores repetidos/,
    );
    await expectRejected(
      {
        options: [
          { name: "Opção", values: ["A"] },
          { name: "opcao", values: ["B"] },
        ],
        variants: [variant(["A", "B"])],
      },
      /mesmo nome/,
    );
  });

  test("rejects too many combinations and too many options", async () => {
    function values(count: number) {
      return Array.from({ length: count }, (_, i) => `v${i}`);
    }
    await expectRejected(
      {
        options: [
          { name: "A", values: values(20) },
          { name: "B", values: values(6) },
        ],
      },
      /até 100 variações/,
    );
    await expectRejected(
      { options: ["A", "B", "C"].map((name) => ({ name, values: ["x"] })) },
      /até 2 opções/,
    );
    await expectRejected(
      { options: [{ name: "A", values: values(21) }] },
      /até 20 valores/,
    );
  });

  test("messages name the invalid field", async () => {
    await expectRejected({ name: "  " }, /nome do produto/);
    await expectRejected({ priceCents: 0 }, /preço do produto/);
    await expectRejected({ priceCents: 10.5 }, /preço do produto/);
    await expectRejected(
      { variants: [variant([], { stock: -1 })] },
      /estoque da variação/,
    );
    await expectRejected(
      {
        package: { weightGrams: 0, widthCm: 1, heightCm: 1, lengthCm: 1 },
      },
      /peso da embalagem/,
    );
    await expectRejected({ package: undefined }, /embalagem/);
  });

  test("publishing requires an active variant", async () => {
    await expectRejected(
      {
        status: ProductStatus.PUBLISHED,
        variants: [variant([], { active: false })],
      },
      /variação ativa/,
    );
    const published = await create({ status: ProductStatus.PUBLISHED });
    assert.equal(published.status, ProductStatus.PUBLISHED);
  });

  test("a made to order product requires production days", async () => {
    await expectRejected(
      { availability: ProductAvailability.MADE_TO_ORDER, productionDays: 0 },
      /prazo de produção/,
    );
  });

  test("keeps variant ids after renaming and after adding a value", async () => {
    const product = await create(sizes);
    const [small, medium] = product.variants;
    assert.ok(small && medium);

    const renamed = await put(product.id, 0, {
      options: [{ name: "Tamanho", values: ["Pequeno", "M"] }],
      variants: [
        variant(["Pequeno"], { id: small.id }),
        variant(["M"], { id: medium.id }),
      ],
    });
    assert.deepEqual(
      renamed.json().variants.map((row: { id: string }) => row.id),
      [small.id, medium.id],
    );

    const added: ProductDto = (
      await put(product.id, 1, {
        options: [{ name: "Tamanho", values: ["Pequeno", "M", "G"] }],
        variants: [variant(["G"]), variant(["M"]), variant(["Pequeno"])],
      })
    ).json();
    const [large, ...kept] = added.variants.map((row) => row.id);
    assert.deepEqual(kept, [medium.id, small.id]);
    assert.ok(large && !kept.includes(large));
  });

  test("a claimed variant id is not reused by its old combination", async () => {
    const product = await create(sizes);
    const [small] = product.variants;
    assert.ok(small);
    // "P" sem id vem antes, mas o id dele foi pedido pela variação "G".
    const updated: ProductDto = (
      await put(product.id, 0, {
        options: [{ name: "Tamanho", values: ["P", "G"] }],
        variants: [variant(["P"]), variant(["G"], { id: small.id })],
      })
    ).json();
    assert.equal(updated.variants[1]?.id, small.id);
    assert.notEqual(updated.variants[0]?.id, small.id);
  });

  test("rejects unknown and repeated variant ids", async () => {
    const product = await create(sizes);
    const id = product.variants[0]?.id;
    const unknown = await put(product.id, 0, {
      variants: [variant([], { id: UNKNOWN_ID })],
    });
    assert.equal(unknown.statusCode, 400);
    const repeated = await put(product.id, 0, {
      ...sizes,
      variants: [variant(["P"], { id }), variant(["M"], { id })],
    });
    assert.equal(repeated.statusCode, 400);
    assert.deepEqual(await read(product.id), product);
  });

  test("a stale revision answers 409 and changes nothing", async () => {
    const product = await create();
    const updated = await put(product.id, 0, { name: "Nova" });
    assert.equal(updated.json().revision, 1);

    const stale = await put(product.id, 0, { name: "Antiga" });
    assert.equal(stale.statusCode, 409);
    assert.equal(
      stale.json().message,
      "Este produto mudou depois que você abriu a página. Recarregue para ver a versão atual.",
    );
    assert.deepEqual(await read(product.id), updated.json());
  });

  test("only one of two concurrent updates wins", async () => {
    const product = await create();
    const responses = await Promise.all([
      put(product.id, 0, { name: "A" }),
      put(product.id, 0, { name: "B" }),
    ]);
    assert.deepEqual(responses.map((r) => r.statusCode).sort(), [200, 409]);
    const winner = responses.find((r) => r.statusCode === 200);
    assert.deepEqual(await read(product.id), winner?.json());
  });

  test("clears the package", async () => {
    const product = await create({
      package: { weightGrams: 1, widthCm: 1, heightCm: 1, lengthCm: 1 },
    });
    const updated = await put(product.id, 0, { package: null });
    assert.equal(updated.json().package, null);
    assert.equal((await read(product.id)).package, null);
  });

  test("stores an oriented WebP without metadata", async () => {
    const source = await sharp({
      create: { width: 2000, height: 1000, channels: 3, background: "red" },
    })
      .withExif({
        IFD0: { Make: "Celular" },
        IFD3: { GPSLatitudeRef: "S", GPSLatitude: "23/1 33/1 0/1" },
      })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const original = await sharp(source).metadata();
    assert.equal(original.orientation, 6);
    assert.ok(original.exif);
    assert.ok(original.exif.includes("Celular"));
    // 0x8825 é a tag que aponta para o bloco de GPS.
    assert.ok(
      original.exif.includes(Buffer.from([0x88, 0x25])) ||
        original.exif.includes(Buffer.from([0x25, 0x88])),
    );

    const product = await create();
    const response = await api.upload(product.id, source);
    assert.equal(response.statusCode, 200, response.body);
    const updated: ProductDto = response.json();
    assert.equal(updated.revision, 0);
    const [image] = updated.images;
    assert.ok(image);
    assert.equal(image.alt, "Camiseta");
    assert.deepEqual([image.width, image.height], [800, 1600]);
    assert.match(image.url, /^\/media\/[0-9a-f-]{36}\.webp$/);
    assert.equal(image.thumbUrl, image.url.replace(".webp", "-sm.webp"));

    const expected = [
      { url: image.url, width: 800, height: 1600 },
      { url: image.thumbUrl, width: 240, height: 480 },
    ];
    assert.equal(s3.objects.size, 2);
    for (const { url, width, height } of expected) {
      const key = url.replace("/media/", `${BUCKET}/products/`);
      const stored = s3.objects.get(key);
      assert.ok(stored);
      const metadata = await sharp(stored).metadata();
      assert.equal(metadata.format, "webp");
      assert.equal(metadata.exif, undefined);
      assert.equal(metadata.orientation, undefined);
      assert.deepEqual([metadata.width, metadata.height], [width, height]);
    }
  });

  test("accepts PNG and WebP and never enlarges", async () => {
    const product = await create();
    const base = sharp(await photo(40, 20));
    for (const content of [
      await base.clone().png().toBuffer(),
      await base.clone().webp().toBuffer(),
    ]) {
      const response = await api.upload(product.id, content);
      assert.equal(response.statusCode, 200, response.body);
      const image = response.json().images.at(-1);
      assert.deepEqual([image.width, image.height], [40, 20]);
    }
  });

  test("rejects files that are not an accepted photo", async () => {
    const product = await create();
    const jpeg = await photo(400, 400);
    const files = [
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
      ),
      await sharp(jpeg).gif().toBuffer(),
      Buffer.from("isto não é uma foto"),
      jpeg.subarray(0, jpeg.length / 2),
    ];
    for (const file of files) {
      const response = await api.upload(product.id, file);
      assert.equal(response.statusCode, 400, response.body);
      assert.equal(response.json().message, "Envie uma foto JPG, PNG ou WebP");
    }
    assert.equal(s3.objects.size, 0);
  });

  test("rejects a photo with too many pixels", async () => {
    const product = await create();
    const response = await api.upload(product.id, await photo(10_000, 5_001));
    assert.equal(response.statusCode, 400);
    assert.match(response.json().message, /50 megapixels/);
  });

  test("enforces the 10 MB limit", async () => {
    const product = await create();
    const jpeg = await photo();
    const atLimit = Buffer.concat([jpeg, Buffer.alloc(IMAGE_MAX_BYTES)]);
    const accepted = await api.upload(
      product.id,
      atLimit.subarray(0, IMAGE_MAX_BYTES),
    );
    assert.equal(accepted.statusCode, 200, accepted.body);
    const rejected = await api.upload(product.id, atLimit);
    assert.equal(rejected.statusCode, 413);
    assert.equal(rejected.json().message, "A foto passa do limite de 10 MB");
  });

  test("asks for a photo when none is sent", async () => {
    const product = await create();
    const url = `/products/${product.id}/images`;
    const responses = [
      await api.send("POST", url),
      await api.send("POST", url, {}),
      await api.upload(product.id, Buffer.alloc(0)),
    ];
    for (const response of responses) {
      assert.equal(response.statusCode, 400);
      assert.equal(response.json().message, "Envie uma foto");
    }
    const missing = await api.upload(UNKNOWN_ID, await photo());
    assert.equal(missing.statusCode, 404);
  });

  test("keeps the limit of 10 photos under concurrent uploads", async () => {
    const product = await create();
    await addPhotos(product.id, 9);
    const content = await photo();
    const responses = await Promise.all([
      api.upload(product.id, content),
      api.upload(product.id, content),
      api.upload(product.id, content),
    ]);
    assert.deepEqual(
      responses.map((r) => r.statusCode).sort(),
      [200, 409, 409],
    );
    const eleventh = await api.upload(product.id, content);
    assert.equal(eleventh.statusCode, 409);
    assert.equal(eleventh.json().message, "Cada produto pode ter até 10 fotos");
    assert.equal((await read(product.id)).images.length, 10);
    assert.equal(s3.objects.size, 20);
  });

  test("a storage failure on the second file leaves nothing behind", async () => {
    const product = await create();
    s3.failWhen((method, path) => method === "PUT" && path.includes("-sm"));
    const response = await api.upload(product.id, await photo());
    assert.equal(response.statusCode, 502);
    assert.equal(
      response.json().message,
      "Não foi possível acessar o armazenamento de fotos. Tente de novo.",
    );
    assert.equal(s3.objects.size, 0);
    assert.deepEqual((await read(product.id)).images, []);
  });

  test("uma falha do banco depois do envio não deixa arquivos", async () => {
    const product = await create();
    const interleaved = interleaveBefore("findOneAndUpdate", async () => {
      assert.equal(s3.objects.size, 2);
      throw new Error("banco fora do ar");
    });
    try {
      const response = await api.upload(product.id, await photo());
      assert.equal(response.statusCode, 500);
      assert.ok(interleaved.ran());
    } finally {
      interleaved.restore();
    }
    assert.equal(s3.objects.size, 0);
  });

  test("reorders the photos and saves the alt text", async () => {
    const product = await create();
    const { images } = await addPhotos(product.id, 3);
    const reversed = images.toReversed();
    const response = await api.send("PUT", `/products/${product.id}/images`, {
      images: reversed.map(({ id }, i) => ({
        id,
        alt: i === 0 ? "" : ` ${i}`,
      })),
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.json().revision, 0);
    assert.deepEqual(
      response.json().images,
      reversed.map((image, i) => ({ ...image, alt: i === 0 ? "" : `${i}` })),
    );
  });

  test("rejects an order that is not the current set", async () => {
    const product = await create();
    const url = `/products/${product.id}/images`;
    const empty = await api.send("PUT", url, { images: [] });
    assert.equal(empty.statusCode, 200);

    const before = await addPhotos(product.id, 2);
    const [a, b] = before.images.map(({ id }) => ({ id, alt: "x" }));
    const unknown = { id: UNKNOWN_ID, alt: "" };
    for (const images of [[], [a], [a, a], [a, b, b], [a, unknown]]) {
      const response = await api.send("PUT", url, { images });
      assert.equal(response.statusCode, 409, response.body);
      assert.match(response.json().message, /Recarregue/);
    }
    assert.deepEqual(await read(product.id), before);
  });

  /** Reordena com `action` encaixada entre a leitura e a gravação. */
  async function reorderDuring(
    product: ProductDto,
    action: () => Promise<void>,
  ) {
    const interleaved = interleaveBefore("findOneAndUpdate", action);
    try {
      const response = await api.send("PUT", `/products/${product.id}/images`, {
        images: product.images.toReversed().map(({ id }) => ({ id, alt: "" })),
      });
      assert.ok(interleaved.ran());
      return response;
    } finally {
      interleaved.restore();
    }
  }

  test("a reorder does not undo a photo swap made meanwhile", async () => {
    const { id } = await create();
    const product = await addPhotos(id, 2);
    const [first, second] = product.images;
    assert.ok(first && second);

    let swapped: ProductDto | undefined;
    const response = await reorderDuring(product, async () => {
      const url = `/products/${id}/images/${first.id}`;
      assert.equal((await api.send("DELETE", url)).statusCode, 200);
      swapped = await addPhotos(id, 1);
    });
    assert.equal(response.statusCode, 409, response.body);
    assert.equal(swapped?.images.length, 2);
    assert.deepEqual(swapped.images[0], second);
    assert.deepEqual(await read(id), swapped);
  });

  test("a reorder does not lose a photo uploaded meanwhile", async () => {
    const { id } = await create();
    const product = await addPhotos(id, 2);

    let grown: ProductDto | undefined;
    const response = await reorderDuring(product, async () => {
      grown = await addPhotos(id, 1);
    });
    assert.equal(response.statusCode, 409, response.body);
    assert.equal(grown?.images.length, 3);
    assert.deepEqual(await read(id), grown);
  });

  test("a product update keeps the photos", async () => {
    const product = await create();
    const { images } = await addPhotos(product.id, 1);
    const updated = await put(product.id, 0, { name: "Nova", images: [] });
    assert.deepEqual(updated.json().images, images);
  });

  test("deleting a photo removes its files", async () => {
    const product = await create();
    const { images } = await addPhotos(product.id, 2);
    const [first, second] = images;
    assert.ok(first && second);
    const url = `/products/${product.id}/images/${first.id}`;
    const response = await api.send("DELETE", url);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json().images, [second]);
    assert.equal(s3.objects.size, 2);
    assert.equal((await app.inject(first.url)).statusCode, 404);
    assert.equal((await api.send("DELETE", url)).statusCode, 404);
  });

  test("deleting a product removes its files, even if storage fails", async () => {
    const product = await create();
    await addPhotos(product.id, 2);
    const removed = await api.send("DELETE", `/products/${product.id}`);
    assert.deepEqual(removed.json(), { ok: true });
    assert.equal(s3.objects.size, 0);

    const other = await create();
    await addPhotos(other.id, 1);
    s3.failWhen((method) => method === "DELETE");
    const response = await api.send("DELETE", `/products/${other.id}`);
    assert.equal(response.statusCode, 200);
    const gone = await api.send("GET", `/products/${other.id}`);
    assert.equal(gone.statusCode, 404);
  });

  test("serves photos publicly with a long cache", async () => {
    const product = await create();
    const { images } = await addPhotos(product.id, 1);
    const [image] = images;
    assert.ok(image);
    for (const url of [image.url, image.thumbUrl]) {
      const response = await app.inject(url);
      assert.equal(response.statusCode, 200);
      assert.equal(response.headers["content-type"], "image/webp");
      assert.equal(
        response.headers["cache-control"],
        "public, max-age=31536000, immutable",
      );
      assert.equal(response.headers["x-content-type-options"], "nosniff");
      const metadata = await sharp(response.rawPayload).metadata();
      assert.equal(metadata.format, "webp");
    }
  });

  test("an invalid media name never reaches storage", async () => {
    // O objeto existe no bucket: só a conferência do nome impede a leitura.
    s3.objects.set(`${BUCKET}/products/foto.webp`, await photo());
    const requests: string[] = [];
    s3.failWhen((method, path) => {
      requests.push(`${method} ${path}`);
      return false;
    });
    for (const file of ["foto.webp", "..%2Fsegredo.webp"]) {
      const response = await app.inject(`/media/${file}`);
      assert.equal(response.statusCode, 404, file);
    }
    assert.deepEqual(requests, []);
  });

  test("a media error carries no long cache", async () => {
    const missing = "/media/00000000-0000-4000-8000-000000000000.webp";
    const invalid = ["/media/foto.webp", "/media/..%2Fsegredo.webp"];
    for (const url of [missing, ...invalid]) {
      const response = await app.inject(url);
      assert.equal(response.statusCode, 404, url);
      assert.equal(response.headers["cache-control"], undefined);
    }
    s3.failWhen(() => true);
    const failed = await app.inject(missing);
    assert.equal(failed.statusCode, 502);
    assert.equal(failed.headers["cache-control"], undefined);
  });
});
