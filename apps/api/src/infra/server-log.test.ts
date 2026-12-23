import "reflect-metadata";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { after, before, beforeEach, describe, test } from "node:test";
import { type Shop, startShop } from "../testing/shop.js";

describe("log de acesso", { concurrency: false }, () => {
  let shop: Shop;
  let lines: string[] = [];

  before(async () => {
    const logStream = new Writable({
      write(chunk, _encoding, done) {
        lines.push(String(chunk));
        done();
      },
    });
    shop = await startShop({ logStream });
  });

  beforeEach(() => {
    lines = [];
  });

  after(() => shop?.stop());

  function loggedUrls(): string[] {
    return lines.flatMap((line) => JSON.parse(line).req?.url ?? []);
  }

  test("registra a rota sem a busca, o token nem o CEP", async () => {
    const cases: ["GET" | "OPTIONS", string, string][] = [
      ["GET", "/store", "/store"],
      ["OPTIONS", "/orders?q=SEGREDO", "/orders"],
      ["GET", "/orders?q=SEGREDO", "/orders"],
      ["GET", "/checkout/orders/SEGREDO", "/checkout/orders/***"],
      ["GET", "/checkout/orders/SEGREDO/", "/checkout/orders/***"],
      ["GET", "/checkout/orders/SEGREDO%zz", "/checkout/orders/***"],
      [
        "GET",
        `/checkout/orders/${"SEGREDO".repeat(40)}`,
        "/checkout/orders/***",
      ],
      ["GET", "/checkout/address/SEGREDO", "/checkout/address/***"],
      ["GET", "/nada?SEGREDO", "/nada"],
    ];
    for (const [method, url] of cases) {
      const response = await shop.app.inject({
        method,
        url,
        headers: {
          origin: "http://localhost:5173",
          "access-control-request-method": "GET",
        },
      });
      assert.doesNotMatch(response.body, /SEGREDO/, url);
    }
    assert.deepEqual(
      loggedUrls(),
      cases.map(([, , logged]) => logged),
    );
    assert.doesNotMatch(lines.join(""), /SEGREDO/);
  });

  test("rota desconhecida responde 404 sem repetir o endereço", async () => {
    const response = await shop.visit("/nada/SEGREDO");
    assert.equal(response.statusCode, 404);
    assert.deepEqual(response.json(), {
      message: "Rota não encontrada",
      error: "Not Found",
      statusCode: 404,
    });
  });
});
