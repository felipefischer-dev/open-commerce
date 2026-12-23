import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { startRepeating } from "./repeat.js";

test("não sobrepõe rodadas, segue depois de um erro e para", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const rounds: { finish(): void; fail(error: Error): void }[] = [];
  const errors: unknown[] = [];
  const signals: AbortSignal[] = [];
  const stop = startRepeating(
    (signal) =>
      new Promise<void>((resolve, reject) => {
        signals.push(signal);
        rounds.push({ finish: resolve, fail: reject });
      }),
    1000,
    (error) => errors.push(error),
  );

  t.mock.timers.tick(3000);
  assert.equal(rounds.length, 1);

  const failure = new Error("banco fora");
  rounds[0]?.fail(failure);
  await setImmediate();
  assert.deepEqual(errors, [failure]);

  t.mock.timers.tick(1000);
  assert.equal(rounds.length, 2);

  assert.equal(signals[1]?.aborted, false);
  let stopped = false;
  const stopping = stop().then(() => {
    stopped = true;
  });
  await setImmediate();
  assert.equal(stopped, false);
  assert.equal(signals[1]?.aborted, true);
  rounds[1]?.finish();
  await stopping;
  t.mock.timers.tick(5000);
  assert.equal(rounds.length, 2);
});
