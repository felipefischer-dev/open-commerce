import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isUnlikeDoubts,
  NO_ATTEMPTS,
  newKey,
  openDoubts,
  parseAttempts,
  repeatedKey,
  settleAttempt,
  startAttempt,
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

const OTHER = CONTENT.replace("Marina", "Mariana");

test("o mesmo conteúdo repete a chave, inclusive depois de recarregar", () => {
  const first = startAttempt(NO_ATTEMPTS, CONTENT, 0);
  const reloaded = parseAttempts(JSON.stringify(first.attempts));
  const again = startAttempt(reloaded, CONTENT, 10 * MINUTE);
  assert.equal(again.key, first.key);
  assert.deepEqual([first.wasUnsure, again.wasUnsure], [false, true]);
});

test("mudou um dado ou passaram 50 minutos: chave nova", () => {
  const { key, attempts } = startAttempt(NO_ATTEMPTS, CONTENT, 0);
  assert.equal(repeatedKey(attempts, CONTENT, 50 * MINUTE - 1), key);
  assert.equal(repeatedKey(attempts, OTHER, 1), null);
  assert.equal(repeatedKey(attempts, CONTENT, 50 * MINUTE), null);
  assert.equal(repeatedKey(attempts, CONTENT, -1), null);
  assert.notEqual(startAttempt(attempts, OTHER, 1).key, key);
});

test("os 50 minutos contam do último envio recusado", () => {
  const first = startAttempt(NO_ATTEMPTS, CONTENT, 0);
  const refused = settleAttempt(first.attempts, first.key, false);
  const second = startAttempt(refused, CONTENT, 45 * MINUTE);
  assert.equal(second.key, first.key);
  assert.equal(second.wasUnsure, false);
  assert.equal(repeatedKey(second.attempts, CONTENT, 94 * MINUTE), first.key);
});

test("na dúvida, repetir não aumenta o prazo da chave", () => {
  const first = startAttempt(NO_ATTEMPTS, CONTENT, 0);
  const second = startAttempt(first.attempts, CONTENT, 45 * MINUTE);
  assert.equal(second.key, first.key);
  assert.equal(repeatedKey(second.attempts, CONTENT, 51 * MINUTE), null);
});

test("a dúvida continua quando os dados mudam e o outro envio é recusado", () => {
  const lost = startAttempt(NO_ATTEMPTS, CONTENT, 0);
  const other = startAttempt(lost.attempts, OTHER, MINUTE);
  const refused = settleAttempt(other.attempts, other.key, false);
  assert.deepEqual(openDoubts(refused, 2 * MINUTE), [lost.attempts.last]);
  assert.equal(openDoubts(refused, 60 * MINUTE).length, 0);
  // O pedido com aquela chave chegou.
  assert.deepEqual(settleAttempt(refused, lost.key, true).doubts, []);
});

test("desfazer a mudança repete o envio que ficou em dúvida", () => {
  const lost = startAttempt(NO_ATTEMPTS, CONTENT, 0);
  const other = startAttempt(lost.attempts, OTHER, MINUTE);
  const stored = JSON.stringify(
    settleAttempt(other.attempts, other.key, false),
  );
  const refused = parseAttempts(stored);
  const again = startAttempt(refused, CONTENT, 2 * MINUTE);
  assert.deepEqual([again.key, again.wasUnsure], [lost.key, true]);
  // O prazo da chave é o do primeiro envio.
  assert.equal(again.attempts.last?.createdAt, 0);
  assert.equal(repeatedKey(refused, CONTENT, 50 * MINUTE), null);
});

test("só são dados diferentes os que nenhum envio em dúvida tem", () => {
  const { attempts } = startAttempt(NO_ATTEMPTS, CONTENT, 0);
  assert.equal(isUnlikeDoubts(attempts, CONTENT, 1), false);
  assert.equal(isUnlikeDoubts(attempts, OTHER, 1), true);
  // A chave venceu e o pedido será outro, mas com os mesmos dados.
  assert.equal(isUnlikeDoubts(attempts, CONTENT, 55 * MINUTE), false);
});

test("depois do pedido criado, comprar o mesmo de novo é outro pedido", () => {
  const first = startAttempt(NO_ATTEMPTS, CONTENT, 0);
  const done = settleAttempt(first.attempts, first.key, true);
  assert.deepEqual(done, NO_ATTEMPTS);
});

test("nada do que foi digitado fica guardado", () => {
  const { attempts } = startAttempt(NO_ATTEMPTS, CONTENT, 0, () => "chave-1");
  const { mark = "", ...rest } = attempts.last ?? {};
  assert.deepEqual(rest, { key: "chave-1", createdAt: 0 });
  assert.deepEqual(attempts.doubts, [attempts.last]);
  assert.match(mark, /^[0-9a-z]{1,11}$/);
  // Com outra chave, o mesmo conteúdo dá outra marca.
  const other = startAttempt(NO_ATTEMPTS, CONTENT, 0, () => "chave-2");
  assert.notEqual(other.attempts.last?.mark, mark);
});

test("o que não serve é ignorado", () => {
  for (const text of ["{", "null", "[]", "1", '{"last":{"key":"a"}}']) {
    assert.deepEqual(parseAttempts(text), NO_ATTEMPTS, text);
  }
  const good = { key: "b", mark: "x", createdAt: 1 };
  const bad = [{ key: "a" }, { ...good, mark: 1 }];
  const text = JSON.stringify({ last: 1, doubts: [...bad, good] });
  assert.deepEqual(parseAttempts(text), { last: null, doubts: [good] });
});
