import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { UserRole } from "@open-commerce/shared";
import { hash } from "argon2";
import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server-core";

const PASSWORD = "senha-de-teste";

describe("auth routes", { concurrency: false }, () => {
  let mongo: MongoMemoryServer;
  let app: FastifyInstance;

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
    // O env é lido na importação, então o servidor só entra depois.
    const { buildServer } = await import("../../infra/server.js");
    app = await buildServer();
  });

  beforeEach(async () => {
    const { UserModel } = await import("../../models/user.model.js");
    const { clearLoginAttempts } = await import(
      "../../internal/login-throttle.js"
    );
    clearLoginAttempts("admin");
    await UserModel.deleteMany({});
    await UserModel.create({
      name: "Administrador",
      login: "admin",
      passwordHash: await hash(PASSWORD),
      role: UserRole.ADMIN,
    });
  });

  after(async () => {
    await app?.close();
    await mongo?.stop();
  });

  function login(password: string, name = "admin") {
    return app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { login: name, password },
    });
  }

  function me(token?: string) {
    return app.inject({
      method: "GET",
      url: "/auth/me",
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  test("logs in and reads the session without leaking the hash", async () => {
    const response = await login(PASSWORD, "ADMIN");
    assert.equal(response.statusCode, 200);
    assert.ok(!response.body.includes("passwordHash"));

    const session = await me(response.json().token);
    assert.equal(session.statusCode, 200);
    assert.equal(session.json().login, "admin");
  });

  test("answers the same for a wrong password and an unknown login", async () => {
    const wrong = await login("errada");
    const unknown = await login(PASSWORD, "ninguem");
    assert.equal(wrong.statusCode, 401);
    assert.equal(unknown.statusCode, 401);
    assert.deepEqual(wrong.json(), unknown.json());
  });

  test("blocks the sixth attempt after five wrong passwords", async () => {
    for (let i = 0; i < 5; i += 1) {
      assert.equal((await login("errada")).statusCode, 401);
    }
    assert.equal((await login(PASSWORD)).statusCode, 429);
  });

  test("rejects a request without a token or with a forged one", async () => {
    assert.equal((await me()).statusCode, 401);
    assert.equal((await me("forjado")).statusCode, 401);
  });

  test("changing the password ends the old sessions", async () => {
    const { token } = (await login(PASSWORD)).json();
    const changed = await app.inject({
      method: "POST",
      url: "/auth/password",
      headers: { authorization: `Bearer ${token}` },
      payload: { currentPassword: PASSWORD, newPassword: "outra-senha-boa" },
    });
    assert.equal(changed.statusCode, 200);
    assert.equal((await me(token)).statusCode, 401);
    assert.equal((await login(PASSWORD)).statusCode, 401);
    assert.equal((await login("outra-senha-boa")).statusCode, 200);
  });

  test("malformed JSON is a client error", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { "content-type": "application/json" },
      payload: "{",
    });
    assert.equal(response.statusCode, 400);
  });
});
