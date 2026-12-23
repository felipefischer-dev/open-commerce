import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { StoreImageSlot, StoreTheme, UserRole } from "@open-commerce/shared";
import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import sharp from "sharp";
import { type ApiClient, apiClient } from "../../testing/api-client.js";
import { type FakeS3, startFakeS3 } from "../../testing/fake-s3.js";
import { interleaveBefore } from "../../testing/interleave.js";
import type { StoreDto } from "./store.service.js";

const BUCKET = "fotos";

const INPUT = {
  name: "Oficina da Lia",
  theme: StoreTheme.WORKBENCH,
  colors: { primary: "#2f5d46", background: "#eef1ec" },
  document: "",
  address: "",
  email: "",
  whatsapp: "",
  returnPolicy: "",
  revision: 0,
};

const SLOTS = [
  [StoreImageSlot.LOGO, "logo"],
  [StoreImageSlot.COVER, "cover"],
  [StoreImageSlot.ABOUT, "aboutPhoto"],
] as const;

function slotUrl(slot: string): string {
  return `/store/images/${slot}`;
}

function photo(width = 1200, height = 600) {
  return sharp({ create: { width, height, channels: 3, background: "red" } })
    .jpeg()
    .toBuffer();
}

/** O erro do índice único, como o driver o entrega. */
function duplicateKey() {
  return Object.assign(new Error("E11000"), {
    code: 11000,
    keyPattern: { key: 1 },
  });
}

describe("fotos da loja", { concurrency: false }, () => {
  let mongo: MongoMemoryServer;
  let s3: FakeS3;
  let app: FastifyInstance;
  let api: ApiClient;

  before(async () => {
    mongo = await MongoMemoryServer.create();
    s3 = await startFakeS3();
    process.env.MONGODB_URI = mongo.getUri("test");
    process.env.JWT_SECRET = "segredo-so-para-os-testes-da-api-1234";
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
    api = apiClient(
      app,
      signAccessToken({ sub: String(user._id), role: user.role }),
    );
  });

  beforeEach(async () => {
    const { StoreModel } = await import("../../models/store.model.js");
    await StoreModel.deleteMany({});
    s3.failWhen(null);
    s3.objects.clear();
  });

  after(async () => {
    await app?.close();
    await s3?.stop();
    await mongo?.stop();
  });

  async function read(): Promise<StoreDto> {
    return (await app.inject("/store")).json();
  }

  async function upload(
    slot: StoreImageSlot,
    content?: Buffer,
  ): Promise<StoreDto> {
    const response = await api.uploadTo(
      slotUrl(slot),
      content ?? (await photo()),
    );
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  /** Falha a próxima gravação da loja, uma vez só. */
  async function failingWrite<T>(error: Error, run: () => Promise<T>) {
    const interleaved = interleaveBefore("findOneAndUpdate", async () => {
      throw error;
    });
    try {
      const result = await run();
      assert.ok(interleaved.ran());
      return result;
    } finally {
      interleaved.restore();
    }
  }

  test("envia, mostra e serve a foto de cada lugar", async () => {
    for (const [index, [slot, field]] of SLOTS.entries()) {
      const uploaded = await upload(slot);
      const store = await read();
      assert.deepEqual(uploaded, store);
      const image = store[field];
      assert.ok(image);
      assert.deepEqual(Object.keys(image).sort(), [
        "height",
        "thumbUrl",
        "url",
        "width",
      ]);
      assert.deepEqual([image.width, image.height], [1200, 600]);
      for (const [url, width] of [
        [image.url, 1200],
        [image.thumbUrl, 480],
      ] as const) {
        const served = await app.inject(url);
        assert.equal(served.statusCode, 200, url);
        const metadata = await sharp(served.rawPayload).metadata();
        assert.equal(metadata.width, width);
      }
      assert.equal(s3.objects.size, (index + 1) * 2);
    }
  });

  test("trocar a foto apaga os arquivos da anterior", async () => {
    const first = await upload(StoreImageSlot.COVER);
    const second = await upload(StoreImageSlot.COVER, await photo(40, 20));
    assert.ok(first.cover && second.cover);
    assert.notEqual(second.cover.url, first.cover.url);
    assert.deepEqual([second.cover.width, second.cover.height], [40, 20]);
    assert.deepEqual(
      [...s3.objects.keys()].sort(),
      [second.cover.url, second.cover.thumbUrl]
        .map((url) => url.replace("/media/", `${BUCKET}/products/`))
        .sort(),
    );
  });

  test("apaga a foto e os arquivos sem mexer nas outras", async () => {
    await upload(StoreImageSlot.LOGO);
    const { logo } = await upload(StoreImageSlot.ABOUT);
    const url = slotUrl(StoreImageSlot.ABOUT);
    const removed = await api.send("DELETE", url);
    assert.equal(removed.statusCode, 200, removed.body);
    assert.equal(removed.json().aboutPhoto, null);
    assert.deepEqual(removed.json().logo, logo);
    assert.deepEqual(await read(), removed.json());
    assert.equal(s3.objects.size, 2);

    const again = await api.send("DELETE", url);
    assert.equal(again.statusCode, 404);
    assert.equal(again.json().message, "Foto não encontrada");
  });

  test("apagar responde 404 sem loja e em loja sem o campo", async () => {
    const url = slotUrl(StoreImageSlot.LOGO);
    assert.equal((await api.send("DELETE", url)).statusCode, 404);
    assert.equal((await api.send("PUT", "/store", INPUT)).statusCode, 200);
    assert.equal((await api.send("DELETE", url)).statusCode, 404);
  });

  test("recusa lugar desconhecido e pedido sem login", async () => {
    const bad = [
      await api.uploadTo(slotUrl("banner"), await photo()),
      await api.send("DELETE", slotUrl("aboutPhoto")),
    ];
    for (const response of bad) {
      assert.equal(response.statusCode, 400);
      assert.equal(response.json().message, "Foto da loja inválida");
    }
    for (const method of ["POST", "DELETE"] as const) {
      const url = slotUrl(StoreImageSlot.LOGO);
      assert.equal((await app.inject({ method, url })).statusCode, 401);
    }
    assert.equal(s3.objects.size, 0);
  });

  test("a foto enviada antes da primeira gravação continua depois dela", async () => {
    const { cover, revision, theme } = await upload(StoreImageSlot.COVER);
    assert.ok(cover);
    assert.equal(revision, 0);
    assert.equal(theme, StoreTheme.SHOWCASE);

    const saved = await api.send("PUT", "/store", INPUT);
    assert.equal(saved.statusCode, 200, saved.body);
    assert.equal(saved.json().revision, 1);
    assert.equal(saved.json().name, INPUT.name);
    assert.deepEqual(saved.json().cover, cover);
  });

  test("enviar e apagar não mudam a revisão nem os textos", async () => {
    const saved = await api.send("PUT", "/store", {
      ...INPUT,
      tagline: "Feito à mão",
    });
    const uploaded = await upload(StoreImageSlot.LOGO);
    assert.deepEqual({ ...uploaded, logo: null }, saved.json());
    const url = slotUrl(StoreImageSlot.LOGO);
    const removed = await api.send("DELETE", url);
    assert.deepEqual(removed.json(), saved.json());
    const next = await api.send("PUT", "/store", { ...INPUT, revision: 1 });
    assert.equal(next.statusCode, 200, next.body);
  });

  test("uma falha no envio não deixa arquivos nem muda a loja", async () => {
    const before = await upload(StoreImageSlot.COVER);
    const objects = [...s3.objects.keys()].sort();
    const content = await photo();
    for (const isFailing of [
      (path: string) => path.includes("-sm"),
      (path: string) => !path.includes("-sm"),
    ]) {
      s3.failWhen((method, path) => method === "PUT" && isFailing(path));
      const response = await api.uploadTo(
        slotUrl(StoreImageSlot.COVER),
        content,
      );
      assert.equal(response.statusCode, 502);
      assert.deepEqual([...s3.objects.keys()].sort(), objects);
    }
    assert.deepEqual(await read(), before);
  });

  test("uma falha do banco apaga só a foto nova", async () => {
    const before = await upload(StoreImageSlot.COVER);
    const objects = [...s3.objects.keys()].sort();
    const content = await photo();
    const response = await failingWrite(new Error("banco fora do ar"), () =>
      api.uploadTo(slotUrl(StoreImageSlot.COVER), content),
    );
    assert.equal(response.statusCode, 500);
    assert.deepEqual([...s3.objects.keys()].sort(), objects);
    assert.deepEqual(await read(), before);
  });

  test("duas primeiras fotos juntas em lugares diferentes ficam as duas", async () => {
    await Promise.all([
      upload(StoreImageSlot.LOGO),
      upload(StoreImageSlot.COVER),
    ]);
    const store = await read();
    assert.ok(store.logo && store.cover);
    assert.equal(s3.objects.size, 4);
    const { StoreModel } = await import("../../models/store.model.js");
    assert.equal(await StoreModel.countDocuments(), 1);
  });

  test("a gravação que perde a corrida da criação é repetida", async () => {
    const uploaded = await failingWrite(duplicateKey(), () =>
      upload(StoreImageSlot.LOGO),
    );
    assert.ok(uploaded.logo);
    assert.equal(s3.objects.size, 2);

    // A primeira foto criou a loja no meio da primeira gravação do formulário.
    const saved = await failingWrite(duplicateKey(), () =>
      api.send("PUT", "/store", INPUT),
    );
    assert.equal(saved.statusCode, 200, saved.body);
    assert.deepEqual(saved.json().logo, uploaded.logo);
  });
});
