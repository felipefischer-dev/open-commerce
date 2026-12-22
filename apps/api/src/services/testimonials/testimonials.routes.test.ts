import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import {
  TESTIMONIAL_NAME_MAX_LENGTH,
  TESTIMONIAL_TEXT_MAX_LENGTH,
  TestimonialSource,
  UserRole,
} from "@open-commerce/shared";
import { createSigner } from "fast-jwt";
import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import sharp from "sharp";
import { type ApiClient, apiClient } from "../../testing/api-client.js";
import { type FakeS3, startFakeS3 } from "../../testing/fake-s3.js";
import { interleaveBefore } from "../../testing/interleave.js";
import type {
  PublicTestimonialDto,
  TestimonialDto,
  TestimonialsDto,
} from "./testimonials.service.js";

const BUCKET = "fotos";
const UNKNOWN_ID = "0".repeat(24);
const JWT_SECRET = "segredo-so-para-os-testes-da-api-1234";

function testimonialInput(changes: object = {}) {
  return {
    name: "Cliente de teste",
    text: "Texto de teste",
    rating: 4,
    source: TestimonialSource.WHATSAPP,
    consent: true,
    ...changes,
  };
}

function adminRoutes(id: string) {
  return [
    ["GET", "/testimonials", undefined],
    ["PUT", "/testimonials/settings", { enabled: true }],
    ["POST", "/testimonials", testimonialInput()],
    ["PUT", `/testimonials/${id}`, testimonialInput({ name: "Outro" })],
    ["PUT", `/testimonials/${id}/visibility`, { visible: false }],
    ["DELETE", `/testimonials/${id}`, undefined],
    ["POST", `/testimonials/${id}/photo`, undefined],
    ["DELETE", `/testimonials/${id}/photo`, undefined],
  ] as const;
}

function photo(width = 40, height = 20) {
  return sharp({ create: { width, height, channels: 3, background: "red" } })
    .jpeg()
    .toBuffer();
}

describe("rotas de depoimentos", { concurrency: false }, () => {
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
    const { TestimonialModel } = await import(
      "../../models/testimonial.model.js"
    );
    const { TestimonialSettingsModel } = await import(
      "../../models/testimonial-settings.model.js"
    );
    await TestimonialModel.deleteMany({});
    await TestimonialSettingsModel.deleteMany({});
    s3.failWhen(null);
    s3.objects.clear();
  });

  after(async () => {
    await app?.close();
    await s3?.stop();
    await mongo?.stop();
  });

  async function create(changes: object = {}): Promise<TestimonialDto> {
    const response = await api.send(
      "POST",
      "/testimonials",
      testimonialInput(changes),
    );
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  async function list(): Promise<TestimonialsDto> {
    const response = await api.send("GET", "/testimonials");
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  async function listPublic(): Promise<PublicTestimonialDto[]> {
    const response = await app.inject("/catalog/testimonials");
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  async function setEnabled(enabled: boolean) {
    const response = await api.send("PUT", "/testimonials/settings", {
      enabled,
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(response.json(), { enabled });
  }

  async function hide(id: string): Promise<TestimonialDto> {
    const response = await api.send("PUT", `/testimonials/${id}/visibility`, {
      visible: false,
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  }

  async function sendPhoto(id: string, content?: Buffer) {
    return api.uploadTo(
      `/testimonials/${id}/photo`,
      content ?? (await photo()),
    );
  }

  /** Depoimento já com foto. */
  async function createWithPhoto() {
    const { id } = await create();
    const response = await sendPhoto(id);
    assert.equal(response.statusCode, 200, response.body);
    const testimonial: TestimonialDto = response.json();
    assert.ok(testimonial.photo);
    return { ...testimonial, photo: testimonial.photo };
  }

  function storedKeys() {
    return [...s3.objects.keys()].sort();
  }

  function photoKeys({ url, thumbUrl }: { url: string; thumbUrl: string }) {
    return [url, thumbUrl]
      .map((path) => path.replace("/media/", `${BUCKET}/products/`))
      .sort();
  }

  test("sem token, toda rota do painel responde 401 e nada muda", async () => {
    const { id } = await createWithPhoto();
    const before = await list();
    const keys = storedKeys();
    for (const [method, url, payload] of adminRoutes(id)) {
      const response = await app.inject({ method, url, payload });
      assert.equal(response.statusCode, 401, `${method} ${url}`);
    }
    assert.deepEqual(await list(), before);
    assert.deepEqual(storedKeys(), keys);
  });

  test("com outro papel, toda rota do painel responde 403 e nada muda", async () => {
    const { id } = await createWithPhoto();
    const before = await list();
    const keys = storedKeys();
    // Assinado à mão: o enum ainda não tem outro papel.
    const token = createSigner({ key: JWT_SECRET })({
      sub: userId,
      role: "customer",
    });
    const customer = apiClient(app, token);
    for (const [method, url, payload] of adminRoutes(id)) {
      const response = await customer.send(method, url, payload);
      assert.equal(response.statusCode, 403, `${method} ${url}`);
    }
    assert.deepEqual(await list(), before);
    assert.deepEqual(storedKeys(), keys);
  });

  test("cadastra com a data da autorização e sem guardar o campo consent", async () => {
    const start = Date.now();
    const created = await create({ name: "  Ana ", text: " Gostei\nmuito " });
    const { id, consentedAt, createdAt, ...rest } = created;
    assert.deepEqual(rest, {
      name: "Ana",
      text: "Gostei\nmuito",
      rating: 4,
      source: TestimonialSource.WHATSAPP,
      visible: true,
      photo: null,
    });
    assert.ok(Date.parse(consentedAt) >= start);
    assert.ok(Date.parse(createdAt) >= start);
    assert.deepEqual(await list(), { enabled: false, items: [created] });

    const { TestimonialModel } = await import(
      "../../models/testimonial.model.js"
    );
    const stored = await TestimonialModel.collection.findOne({ name: "Ana" });
    assert.equal(String(stored?._id), id);
    assert.ok(stored && !("consent" in stored));
  });

  test("a edição troca os campos, renova a autorização e mantém o resto", async () => {
    const original = await createWithPhoto();
    await hide(original.id);
    const response = await api.send(
      "PUT",
      `/testimonials/${original.id}`,
      testimonialInput({
        name: "Bia",
        text: "Outro texto",
        rating: 2,
        source: TestimonialSource.EMAIL,
      }),
    );
    assert.equal(response.statusCode, 200, response.body);
    const updated: TestimonialDto = response.json();
    assert.deepEqual(updated, {
      ...original,
      name: "Bia",
      text: "Outro texto",
      rating: 2,
      source: TestimonialSource.EMAIL,
      visible: false,
      consentedAt: updated.consentedAt,
    });
    assert.ok(updated.consentedAt > original.consentedAt);
    assert.deepEqual((await list()).items, [updated]);
  });

  test("lista do mais novo para o mais antigo, mesmo depois de editar", async () => {
    const first = await create();
    const second = await create();
    const third = await create();
    await api.send("PUT", `/testimonials/${first.id}`, testimonialInput());
    assert.deepEqual(
      (await list()).items.map(({ id }) => id),
      [third.id, second.id, first.id],
    );
  });

  test("recusa cada campo inválido no cadastro e na edição", async () => {
    const created = await create();
    const cases: [object, RegExp][] = [
      ...[0, 6, 4.5, "5", undefined].map((rating): [object, RegExp] => [
        { rating },
        /nota de 1 a 5/,
      ]),
      ...[false, undefined, "true"].map((consent): [object, RegExp] => [
        { consent },
        /^Confirme que o cliente autorizou o uso do depoimento$/,
      ]),
      [{ name: "  " }, /nome do cliente/],
      [{ name: "a".repeat(TESTIMONIAL_NAME_MAX_LENGTH + 1) }, /até 60/],
      [{ text: " \n " }, /texto do depoimento/],
      [{ text: "a".repeat(TESTIMONIAL_TEXT_MAX_LENGTH + 1) }, /até 500/],
      [{ source: "fax" }, /por onde/],
      [{ source: undefined }, /por onde/],
    ];
    for (const [changes, message] of cases) {
      const input = testimonialInput(changes);
      for (const response of [
        await api.send("POST", "/testimonials", input),
        await api.send("PUT", `/testimonials/${created.id}`, input),
      ]) {
        assert.equal(response.statusCode, 400, JSON.stringify(changes));
        assert.match(response.json().message, message);
      }
    }
    assert.deepEqual((await list()).items, [created]);
  });

  test("aceita os limites de nota e de tamanho", async () => {
    await create({ rating: 1 });
    const created = await create({
      name: "a".repeat(TESTIMONIAL_NAME_MAX_LENGTH),
      text: "a".repeat(TESTIMONIAL_TEXT_MAX_LENGTH),
      rating: 5,
    });
    assert.equal(created.text.length, TESTIMONIAL_TEXT_MAX_LENGTH);
  });

  test("a falta de nota continua nula no painel e na loja", async () => {
    const created = await create({ rating: null });
    await setEnabled(true);
    assert.equal(created.rating, null);
    assert.equal((await list()).items[0]?.rating, null);
    assert.equal((await listPublic())[0]?.rating, null);

    await api.send("PUT", `/testimonials/${created.id}`, testimonialInput());
    const cleared = await api.send(
      "PUT",
      `/testimonials/${created.id}`,
      testimonialInput({ rating: null }),
    );
    assert.equal(cleared.json().rating, null);
  });

  test("depoimento desconhecido responde 404 e ID inválido, 400", async () => {
    for (const [method, path, payload] of [
      ["PUT", "", testimonialInput()],
      ["PUT", "/visibility", { visible: true }],
      ["DELETE", "", undefined],
    ] as const) {
      const unknown = await api.send(
        method,
        `/testimonials/${UNKNOWN_ID}${path}`,
        payload,
      );
      assert.equal(unknown.statusCode, 404);
      assert.equal(unknown.json().message, "Depoimento não encontrado");
      const invalid = await api.send(
        method,
        `/testimonials/abc${path}`,
        payload,
      );
      assert.equal(invalid.statusCode, 400);
    }
  });

  test("visibilidade e liga/desliga só aceitam booleanos", async () => {
    const { id } = await create();
    for (const value of ["true", 1, null, undefined]) {
      const visibility = await api.send(
        "PUT",
        `/testimonials/${id}/visibility`,
        { visible: value },
      );
      assert.equal(visibility.statusCode, 400);
      const settings = await api.send("PUT", "/testimonials/settings", {
        enabled: value,
      });
      assert.equal(settings.statusCode, 400);
    }
    const { enabled, items } = await list();
    assert.equal(enabled, false);
    assert.equal(items[0]?.visible, true);
  });

  test("ligar ao mesmo tempo cria uma configuração só", async () => {
    await Promise.all(Array.from({ length: 5 }, () => setEnabled(true)));
    const { TestimonialSettingsModel } = await import(
      "../../models/testimonial-settings.model.js"
    );
    assert.equal(await TestimonialSettingsModel.countDocuments(), 1);
    assert.equal((await list()).enabled, true);
  });

  test("a loja só recebe depoimentos com a seção ligada", async () => {
    assert.deepEqual(await listPublic(), []);
    await create();
    assert.deepEqual(await listPublic(), []);
    await setEnabled(true);
    assert.equal((await listPublic()).length, 1);
    await setEnabled(false);
    assert.deepEqual(await listPublic(), []);
  });

  test("um depoimento escondido não aparece na loja até voltar", async () => {
    await setEnabled(true);
    const shown = await create();
    const hidden = await create();
    assert.deepEqual(await hide(hidden.id), { ...hidden, visible: false });
    assert.deepEqual(
      (await listPublic()).map(({ id }) => id),
      [shown.id],
    );
    await api.send("PUT", `/testimonials/${hidden.id}/visibility`, {
      visible: true,
    });
    assert.equal((await listPublic()).length, 2);
  });

  test("a loja recebe no máximo seis, sem repetir", async () => {
    await setEnabled(true);
    const ids = new Set<string>();
    for (let i = 0; i < 8; i += 1) ids.add((await create()).id);
    const seen = new Set<string>();
    for (let i = 0; i < 10; i += 1) {
      const drawn = (await listPublic()).map(({ id }) => id);
      assert.equal(drawn.length, 6);
      assert.equal(new Set(drawn).size, 6);
      assert.ok(drawn.every((id) => ids.has(id)));
      for (const id of drawn) seen.add(id);
    }
    // Sem sorteio, seriam sempre os mesmos seis.
    assert.ok(seen.size > 6);
  });

  test("a loja recebe só os campos públicos", async () => {
    await setEnabled(true);
    const { id, name, text, rating, source, photo } = await createWithPhoto();
    assert.deepEqual(await listPublic(), [
      { id, name, text, rating, source, photo },
    ]);
  });

  test("envia a foto e a serve em /media", async () => {
    const testimonial = await createWithPhoto();
    const { url, thumbUrl, width, height } = testimonial.photo;
    assert.deepEqual([width, height], [40, 20]);
    assert.match(url, /^\/media\/[0-9a-f-]{36}\.webp$/);
    assert.equal(thumbUrl, url.replace(".webp", "-sm.webp"));
    assert.deepEqual(storedKeys(), photoKeys(testimonial.photo));
    assert.deepEqual((await list()).items, [testimonial]);
    for (const path of [url, thumbUrl]) {
      assert.equal((await app.inject(path)).statusCode, 200);
    }
  });

  test("trocar a foto apaga os dois arquivos antigos", async () => {
    const original = await createWithPhoto();
    const response = await sendPhoto(original.id, await photo(30, 60));
    assert.equal(response.statusCode, 200, response.body);
    const replaced: TestimonialDto = response.json();
    assert.ok(replaced.photo);
    assert.notEqual(replaced.photo.url, original.photo.url);
    assert.deepEqual([replaced.photo.width, replaced.photo.height], [30, 60]);
    assert.deepEqual(storedKeys(), photoKeys(replaced.photo));
    assert.deepEqual((await list()).items, [replaced]);
  });

  test("dois envios ao mesmo tempo deixam só os arquivos da foto atual", async () => {
    const { id } = await createWithPhoto();
    const responses = await Promise.all([sendPhoto(id), sendPhoto(id)]);
    assert.deepEqual(
      responses.map(({ statusCode }) => statusCode),
      [200, 200],
    );
    const current = (await list()).items[0]?.photo;
    assert.ok(current);
    assert.deepEqual(storedKeys(), photoKeys(current));
  });

  test("remover a foto apaga os arquivos e mantém o depoimento", async () => {
    const original = await createWithPhoto();
    const url = `/testimonials/${original.id}/photo`;
    const response = await api.send("DELETE", url);
    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(response.json(), { ...original, photo: null });
    assert.deepEqual((await list()).items, [{ ...original, photo: null }]);
    assert.equal(s3.objects.size, 0);

    const again = await api.send("DELETE", url);
    assert.equal(again.statusCode, 404);
    assert.equal(again.json().message, "Foto não encontrada");
  });

  test("excluir o depoimento apaga os arquivos", async () => {
    const { id } = await createWithPhoto();
    const removed = await api.send("DELETE", `/testimonials/${id}`);
    assert.deepEqual(removed.json(), { ok: true });
    assert.equal(s3.objects.size, 0);
    assert.deepEqual((await list()).items, []);
  });

  for (const [operation, path] of [
    ["excluir o depoimento", ""],
    ["remover a foto", "/photo"],
  ] as const) {
    test(`com falha no R2, ${operation} responde 502 e dá para repetir`, async () => {
      // Falha nos dois arquivos e falha só na miniatura.
      for (const failing of [".webp", "-sm.webp"]) {
        const original = await createWithPhoto();
        const url = `/testimonials/${original.id}${path}`;
        s3.failWhen(
          (method, key) => method === "DELETE" && key.endsWith(failing),
        );
        const failed = await api.send("DELETE", url);
        assert.equal(failed.statusCode, 502, failed.body);
        assert.deepEqual(
          (await list()).items.find(({ id }) => id === original.id),
          original,
        );
        assert.deepEqual(
          storedKeys(),
          photoKeys(original.photo).filter((key) => key.endsWith(failing)),
        );

        s3.failWhen(null);
        const retried = await api.send("DELETE", url);
        assert.equal(retried.statusCode, 200, retried.body);
        assert.equal(s3.objects.size, 0);
        assert.deepEqual(
          (await list()).items.find(({ id }) => id === original.id),
          path ? { ...original, photo: null } : undefined,
        );
      }
    });
  }

  test("uma foto trocada durante a remoção responde 409 e a nova fica", async () => {
    const original = await createWithPhoto();
    let replaced: TestimonialDto | undefined;
    const interleaved = interleaveBefore("findOneAndUpdate", async () => {
      const response = await sendPhoto(original.id, await photo(30, 60));
      assert.equal(response.statusCode, 200, response.body);
      replaced = response.json();
    });
    try {
      const response = await api.send(
        "DELETE",
        `/testimonials/${original.id}/photo`,
      );
      assert.ok(interleaved.ran());
      assert.equal(response.statusCode, 409, response.body);
      assert.equal(
        response.json().message,
        "A foto mudou enquanto era removida. Confira a atual.",
      );
    } finally {
      interleaved.restore();
    }
    assert.ok(replaced?.photo);
    assert.notEqual(replaced.photo.url, original.photo.url);
    assert.deepEqual((await list()).items, [replaced]);
    assert.deepEqual(storedKeys(), photoKeys(replaced.photo));
  });

  test("um depoimento excluído durante a remoção da foto responde 404", async () => {
    const { id } = await createWithPhoto();
    const interleaved = interleaveBefore("findOneAndUpdate", async () => {
      const removed = await api.send("DELETE", `/testimonials/${id}`);
      assert.equal(removed.statusCode, 200, removed.body);
    });
    try {
      const response = await api.send("DELETE", `/testimonials/${id}/photo`);
      assert.ok(interleaved.ran());
      assert.equal(response.statusCode, 404);
      assert.equal(response.json().message, "Foto não encontrada");
    } finally {
      interleaved.restore();
    }
    assert.equal(s3.objects.size, 0);
  });

  test("um envio concluído durante a exclusão não deixa sobras", async () => {
    // Com foto antes do envio e sem nenhuma.
    for (const { id } of [await createWithPhoto(), await create()]) {
      const interleaved = interleaveBefore("findOneAndDelete", async () => {
        const response = await sendPhoto(id);
        assert.equal(response.statusCode, 200, response.body);
        assert.equal(s3.objects.size, 2);
      });
      try {
        const removed = await api.send("DELETE", `/testimonials/${id}`);
        assert.ok(interleaved.ran());
        assert.equal(removed.statusCode, 200, removed.body);
      } finally {
        interleaved.restore();
      }
      assert.equal(s3.objects.size, 0);
    }
    assert.deepEqual((await list()).items, []);
  });

  test("uma falha do R2 no envio mantém a foto antiga e não deixa sobras", async () => {
    const original = await createWithPhoto();
    s3.failWhen((method, path) => method === "PUT" && path.includes("-sm"));
    const response = await sendPhoto(original.id);
    assert.equal(response.statusCode, 502);
    assert.deepEqual((await list()).items, [original]);
    assert.deepEqual(storedKeys(), photoKeys(original.photo));
  });

  test("uma falha do banco no envio mantém a foto antiga e não deixa sobras", async () => {
    const original = await createWithPhoto();
    const interleaved = interleaveBefore("findOneAndUpdate", async () => {
      assert.equal(s3.objects.size, 4);
      throw new Error("Falha do banco no teste");
    });
    try {
      const response = await sendPhoto(original.id);
      assert.ok(interleaved.ran());
      assert.equal(response.statusCode, 500);
    } finally {
      interleaved.restore();
    }
    assert.deepEqual((await list()).items, [original]);
    assert.deepEqual(storedKeys(), photoKeys(original.photo));
  });

  test("um depoimento excluído durante o envio não deixa sobras", async () => {
    const { id } = await createWithPhoto();
    const interleaved = interleaveBefore("findOneAndUpdate", async () => {
      const removed = await api.send("DELETE", `/testimonials/${id}`);
      assert.equal(removed.statusCode, 200);
      assert.equal(s3.objects.size, 2);
    });
    try {
      const response = await sendPhoto(id);
      assert.ok(interleaved.ran());
      assert.equal(response.statusCode, 404);
      assert.equal(response.json().message, "Depoimento não encontrado");
    } finally {
      interleaved.restore();
    }
    assert.equal(s3.objects.size, 0);
    assert.deepEqual((await list()).items, []);
  });

  test("recusa arquivo inválido, envio vazio e depoimento desconhecido", async () => {
    const original = await createWithPhoto();
    const invalid = await sendPhoto(original.id, Buffer.from("não é foto"));
    assert.equal(invalid.statusCode, 400);
    // Sem arquivo no corpo: o 404 vem antes da leitura.
    for (const [id, status] of [
      [original.id, 400],
      [UNKNOWN_ID, 404],
    ] as const) {
      const response = await api.send("POST", `/testimonials/${id}/photo`);
      assert.equal(response.statusCode, status);
    }
    assert.deepEqual((await list()).items, [original]);
    assert.deepEqual(storedKeys(), photoKeys(original.photo));
  });
});
