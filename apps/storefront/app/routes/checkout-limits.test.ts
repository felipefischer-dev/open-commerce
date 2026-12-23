import assert from "node:assert/strict";
import { type ChildProcess, fork } from "node:child_process";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Route as QuoteRoute } from "./+types/cart-quote";
import type { Route } from "./+types/postal-code";
import { action } from "./cart-quote";
import { loader } from "./postal-code";

/** O mesmo limite que a API usa nas buscas de CEP. */
const LIMIT = 60;
let api: ChildProcess;

before(async () => {
  api = fork(
    fileURLToPath(new URL("../testing/api-process.ts", import.meta.url)),
    {
      cwd: fileURLToPath(new URL("../../../api", import.meta.url)),
      execArgv: ["--import", "tsx"],
      // Na instalação, a loja chega por uma rede privada; aqui, pelo loopback.
      env: { ...process.env, TRUST_PROXY: "loopback,uniquelocal" },
    },
  );
  const [url] = await Promise.race([
    once(api, "message"),
    once(api, "exit").then(() => {
      throw new Error("A API de teste não subiu");
    }),
  ]);
  process.env.API_URL = String(url);
});

after(async () => {
  if (!api?.connected) return;
  api.disconnect();
  await once(api, "exit");
});

/** A API de teste não alcança o ViaCEP: o 502 conta como uma busca feita. */
async function search(forwardedFor: string): Promise<number> {
  const request = new Request("http://loja.test/cep/80010000", {
    headers: { "x-forwarded-for": forwardedFor },
  });
  const args = { request, params: { postalCode: "80010000" } };
  return (await loader(args as Route.LoaderArgs)).status;
}

test("cada pessoa tem o seu limite, e um endereço forjado não escapa", async () => {
  for (let count = 0; count < LIMIT; count += 1) {
    // Quem forja troca o começo a cada busca; o nginx põe o verdadeiro no fim.
    assert.equal(await search(`198.51.100.${count}, 203.0.113.7`), 502);
  }
  assert.equal(await search("203.0.113.7"), 429);
  assert.equal(await search("198.51.100.200, 203.0.113.7"), 429);
  assert.equal(await search("203.0.113.8"), 502);
});

test("a API de verdade aceita o orçamento que a loja manda", async () => {
  const request = new Request("http://loja.test/carrinho/cotacao", {
    method: "POST",
    body: JSON.stringify({ items: [], destination: null }),
  });
  const response = await action({
    request,
    params: {},
  } as QuoteRoute.ActionArgs);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).enabled, true);
});
