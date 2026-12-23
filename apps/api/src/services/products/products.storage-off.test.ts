import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { StoreImageSlot, UserRole } from "@open-commerce/shared";
import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import sharp from "sharp";
import {
  type ApiClient,
  apiClient,
  productInput,
} from "../../testing/api-client.js";

describe("API without photo storage", { concurrency: false }, () => {
  let mongo: MongoMemoryServer;
  let app: FastifyInstance;
  let api: ApiClient;

  before(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri("test");
    process.env.JWT_SECRET = "segredo-so-para-os-testes-da-api-1234";
    process.env.NODE_ENV = "test";
    process.env.R2_ACCOUNT_ID = "";
    process.env.R2_BUCKET = "";
    process.env.R2_ACCESS_KEY_ID = "";
    process.env.R2_SECRET_ACCESS_KEY = "";
    process.env.R2_ENDPOINT = "";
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

  after(async () => {
    await app?.close();
    await mongo?.stop();
  });

  test("products work and only the upload answers 503", async () => {
    const created = await api.send("POST", "/products", productInput());
    assert.equal(created.statusCode, 200);
    const product = created.json();

    const photo = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "red" },
    })
      .jpeg()
      .toBuffer();
    const upload = await api.upload(product.id, photo);
    assert.equal(upload.statusCode, 503);
    assert.equal(
      upload.json().message,
      "Para enviar fotos, configure o Cloudflare R2 no .env da API. Veja o README.",
    );

    const unknown = await api.upload("0".repeat(24), photo);
    assert.equal(unknown.statusCode, 404);

    const updated = await api.send("PUT", `/products/${product.id}`, {
      ...productInput({ name: "Regata" }),
      revision: 0,
    });
    assert.equal(updated.json().name, "Regata");
    const removed = await api.send("DELETE", `/products/${product.id}`);
    assert.deepEqual(removed.json(), { ok: true });
  });

  test("a foto da loja responde 503 sem ler o arquivo", async () => {
    const url = `/store/images/${StoreImageSlot.COVER}`;
    // Sem arquivo no pedido, a leitura responderia 400.
    const response = await api.send("POST", url);
    assert.equal(response.statusCode, 503, response.body);
    assert.equal((await api.send("DELETE", url)).statusCode, 404);
    assert.equal((await api.send("GET", "/store")).json().cover, null);
  });
});
