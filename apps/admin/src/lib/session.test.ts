import assert from "node:assert/strict";
import { test } from "node:test";
import { endsSession } from "@/lib/session";

const REFUSED = {
  status: 401,
  anonymous: false,
  sentToken: "a",
  currentToken: "a",
};

test("401 de chamada autenticada termina a sessão", () => {
  assert.equal(endsSession(REFUSED), true);
  assert.equal(endsSession({ ...REFUSED, status: 403 }), false);
});

test("saída em outra aba também termina a sessão", () => {
  const signedOut = { ...REFUSED, sentToken: null, currentToken: null };
  assert.equal(endsSession(signedOut), true);
});

test("senha errada no login não termina a sessão", () => {
  assert.equal(endsSession({ ...REFUSED, anonymous: true }), false);
});

test("resposta atrasada do token antigo não derruba a sessão nova", () => {
  assert.equal(endsSession({ ...REFUSED, currentToken: "b" }), false);
});
