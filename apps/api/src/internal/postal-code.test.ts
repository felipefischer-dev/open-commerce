import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { type FakeViaCep, startFakeViaCep } from "../testing/fake-viacep.js";
import { createPostalCodeLookup } from "./postal-code.js";

const FOUND = JSON.stringify({
  cep: "80000-000",
  logradouro: "Rua das Flores",
  bairro: "Centro",
  localidade: "Curitiba",
  uf: "PR",
});

describe("busca de endereço pelo CEP", { concurrency: false }, () => {
  let viaCep: FakeViaCep;

  before(async () => {
    viaCep = await startFakeViaCep();
  });

  beforeEach(() => {
    viaCep.requests.length = 0;
    viaCep.answers.clear();
  });

  after(() => viaCep.stop());

  test("devolve o endereço e guarda a resposta", async () => {
    viaCep.answers.set("80000000", { body: FOUND });
    const lookup = createPostalCodeLookup(viaCep.url);
    const expected = {
      street: "Rua das Flores",
      district: "Centro",
      city: "Curitiba",
      state: "PR",
    };
    assert.deepEqual(await lookup("80000000"), expected);
    assert.deepEqual(await lookup("80000000"), expected);
    assert.deepEqual(viaCep.requests, ["80000000"]);
  });

  test("CEP desconhecido é 404, com erro em texto ou booleano", async () => {
    viaCep.answers.set("11111111", { body: '{"erro":true}' });
    const lookup = createPostalCodeLookup(viaCep.url);
    for (const cep of ["11111111", "22222222"]) {
      await assert.rejects(lookup(cep), {
        statusCode: 404,
        message: "CEP não encontrado",
      });
    }
  });

  test("falha do serviço é 502 e não fica guardada", async () => {
    const failure = {
      statusCode: 502,
      message: "Não deu para buscar o endereço. Preencha à mão.",
    };
    const lookup = createPostalCodeLookup(viaCep.url);
    for (const answer of [
      { status: 500, body: "{}" },
      { body: "<html>" },
      { body: '{"outro":1}' },
    ]) {
      viaCep.answers.set("80000000", answer);
      await assert.rejects(lookup("80000000"), failure);
    }
    viaCep.answers.set("80000000", { body: FOUND });
    assert.equal((await lookup("80000000")).city, "Curitiba");
    await assert.rejects(
      createPostalCodeLookup("http://127.0.0.1:1")("80000000"),
      failure,
    );
  });

  test("guarda até 500 endereços e descarta o mais antigo", async () => {
    const lookup = createPostalCodeLookup(viaCep.url);
    for (let i = 0; i <= 500; i += 1) {
      const cep = String(10_000_000 + i);
      viaCep.answers.set(cep, { body: FOUND });
      await lookup(cep);
    }
    await lookup("10000500");
    assert.equal(viaCep.requests.length, 501);
    await lookup("10000000");
    assert.equal(viaCep.requests.length, 502);
  });
});
