import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mayHaveOrder,
  newKey,
  nextAttempt,
  parseAttempt,
} from "./order-attempt";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MINUTE = 60_000;
const CONTENT = JSON.stringify({
  name: "Marina Duarte",
  email: "marina@example.com",
  document: "52998224725",
});

test("a chave é um UUID também em http, sem randomUUID", () => {
  const random = {
    getRandomValues: crypto.getRandomValues.bind(crypto),
  } as Parameters<typeof newKey>[0];
  const keys = Array.from({ length: 50 }, () => newKey(random));
  for (const key of keys) assert.match(key, UUID_V4);
  assert.equal(new Set(keys).size, 50);
  assert.match(newKey(), UUID_V4);
});

test("o mesmo conteúdo repete a chave, inclusive depois de recarregar", () => {
  const first = nextAttempt(null, CONTENT, 0);
  const reloaded = parseAttempt(JSON.stringify({ ...first, unsure: true }));
  assert.equal(nextAttempt(reloaded, CONTENT, 10 * MINUTE).key, first.key);
});

test("mudou um dado ou passaram 50 minutos: chave nova", () => {
  const first = nextAttempt(null, CONTENT, 0);
  const changed = CONTENT.replace("Marina", "Mariana");
  assert.notEqual(nextAttempt(first, changed, 1).key, first.key);
  assert.equal(nextAttempt(first, CONTENT, 50 * MINUTE - 1).key, first.key);
  assert.notEqual(nextAttempt(first, CONTENT, 50 * MINUTE).key, first.key);
  assert.notEqual(nextAttempt(first, CONTENT, -1).key, first.key);
});

test("nada do que foi digitado fica guardado", () => {
  const { mark, ...rest } = nextAttempt(null, CONTENT, 0, () => "chave-1");
  assert.deepEqual(rest, { key: "chave-1", createdAt: 0, unsure: false });
  assert.match(mark, /^[0-9a-z]{1,11}$/);
  // Com outra chave, o mesmo conteúdo dá outra marca.
  assert.notEqual(nextAttempt(null, CONTENT, 0, () => "chave-2").mark, mark);
});

test("só um envio recente e sem resposta deixa a dúvida", () => {
  const attempt = nextAttempt(null, CONTENT, 0);
  assert.equal(mayHaveOrder(attempt, 1), false);
  assert.equal(mayHaveOrder({ ...attempt, unsure: true }, 1), true);
  assert.equal(mayHaveOrder({ ...attempt, unsure: true }, 50 * MINUTE), false);
  assert.equal(mayHaveOrder(null, 1), false);
});

test("o que não serve é ignorado", () => {
  for (const text of ["{", "null", "[]", "1", '{"key":"a"}']) {
    assert.equal(parseAttempt(text), null, text);
  }
});
