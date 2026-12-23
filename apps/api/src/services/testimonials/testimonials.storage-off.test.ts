import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { TestimonialSource, UserRole } from "@open-commerce/shared";
import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { type ApiClient, apiClient } from "../../testing/api-client.js";

describe("depoimentos sem armazenamento de fotos", {
  concurrency: false,
}, () => {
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

  test("tudo funciona e só o envio de foto responde 503", async () => {
    const input = {
      name: "Cliente de teste",
      text: "Texto de teste",
      rating: null,
      source: TestimonialSource.IN_PERSON,
      consent: true,
    };
    const created = await api.send("POST", "/testimonials", input);
    assert.equal(created.statusCode, 200, created.body);
    const url = `/testimonials/${created.json().id}`;

    // O arquivo é inválido de propósito: o 503 vem antes da leitura.
    const file = Buffer.from("não é foto");
    const upload = await api.uploadTo(`${url}/photo`, file);
    assert.equal(upload.statusCode, 503);
    assert.equal(
      upload.json().message,
      "Para enviar fotos, configure o Cloudflare R2 no .env da API. Veja o README.",
    );
    const unknown = await api.uploadTo(
      `/testimonials/${"0".repeat(24)}/photo`,
      file,
    );
    assert.equal(unknown.statusCode, 404);
    const missing = await api.send("DELETE", `${url}/photo`);
    assert.equal(missing.statusCode, 404);

    const updated = await api.send("PUT", url, { ...input, name: "Outro" });
    assert.equal(updated.json().name, "Outro");
    const enabled = await api.send("PUT", "/testimonials/settings", {
      enabled: true,
    });
    assert.deepEqual(enabled.json(), { enabled: true });
    assert.equal((await app.inject("/catalog/testimonials")).json().length, 1);
    const hidden = await api.send("PUT", `${url}/visibility`, {
      visible: false,
    });
    assert.equal(hidden.json().visible, false);
    assert.deepEqual((await app.inject("/catalog/testimonials")).json(), []);
    const removed = await api.send("DELETE", url);
    assert.deepEqual(removed.json(), { ok: true });
    const list = await api.send("GET", "/testimonials");
    assert.deepEqual(list.json(), { enabled: true, items: [] });
  });

  test("remove a foto e o depoimento gravados quando havia armazenamento", async () => {
    const { TestimonialModel } = await import(
      "../../models/testimonial.model.js"
    );
    for (const path of ["/photo", ""]) {
      const { _id } = await TestimonialModel.create({
        name: "Cliente de teste",
        text: "Texto de teste",
        source: TestimonialSource.OTHER,
        consentedAt: new Date(),
        photo: { fileId: randomUUID(), width: 40, height: 20 },
      });
      const response = await api.send("DELETE", `/testimonials/${_id}${path}`);
      assert.equal(response.statusCode, 200, response.body);
      const stored = await TestimonialModel.findById(_id).lean();
      assert.equal(stored?.photo ?? null, null);
      assert.equal(stored === null, path === "");
    }
  });
});
