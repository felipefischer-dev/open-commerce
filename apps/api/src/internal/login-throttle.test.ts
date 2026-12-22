import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { HttpError } from "../utils/errors.js";
import { clearLoginAttempts, reserveLoginAttempt } from "./login-throttle.js";

function expect429(run: () => void): HttpError {
  try {
    run();
  } catch (error) {
    assert.ok(error instanceof HttpError);
    assert.equal(error.statusCode, 429);
    return error;
  }
  assert.fail("a recusa não lançou");
}

describe("login throttle", { concurrency: false }, () => {
  test("clearLoginAttempts unblocks only that login and keeps the IP counter", () => {
    const ip = "198.51.100.40";
    const blocked = "ana";
    const other = "bruno";

    for (let i = 0; i < 5; i += 1) reserveLoginAttempt(blocked, ip);
    const denied = expect429(() => reserveLoginAttempt(blocked, ip));
    assert.match(denied.message, /Muitas tentativas de login/);

    for (let i = 0; i < 5; i += 1) reserveLoginAttempt(other, ip);
    expect429(() => reserveLoginAttempt(other, ip));

    clearLoginAttempts(blocked);

    reserveLoginAttempt(blocked, ip);
    expect429(() => reserveLoginAttempt(other, ip));

    // O IP já tinha 10 (5+5) e ganhou 1 ao soltar ana. O 21º estoura.
    for (let i = 0; i < 9; i += 1) reserveLoginAttempt(`conta-${i}`, ip);
    expect429(() => reserveLoginAttempt("conta-extra", ip));
    expect429(() => reserveLoginAttempt(blocked, ip));
    reserveLoginAttempt(blocked, "198.51.100.41");
  });
});
