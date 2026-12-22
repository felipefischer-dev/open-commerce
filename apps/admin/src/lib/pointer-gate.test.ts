import assert from "node:assert/strict";
import { test } from "node:test";
import { createPointerGate } from "@/lib/pointer-gate";

/** Relógio de mentira: `tick` entrega o que `defer` agendou. */
function setup() {
  const log: string[] = [];
  let scheduled: (() => void)[] = [];
  const gate = createPointerGate((action) => {
    scheduled.push(action);
    return () => {
      scheduled = scheduled.filter((item) => item !== action);
    };
  });
  return {
    log,
    gate,
    add: (name: string) => gate.run(() => log.push(name)),
    tick: () => {
      const ready = scheduled;
      scheduled = [];
      for (const action of ready) action();
    },
  };
}

test("sem aperto em andamento, roda na hora", () => {
  const { add, log } = setup();
  add("teclado");
  assert.deepEqual(log, ["teclado"]);
});

test("a saída do campo espera o clique, na ordem em que chegou", () => {
  const { gate, add, log, tick } = setup();
  gate.press();
  add("nome");
  add("preço");
  gate.release();
  log.push("clique");
  tick();
  assert.deepEqual(log, ["clique", "nome", "preço"]);
  add("depois");
  assert.equal(log.at(-1), "depois");
});

test("no toque, o aperto do mouse após a soltura segura de novo", () => {
  const { gate, add, log, tick } = setup();
  gate.press();
  gate.release();
  gate.press();
  add("saída");
  tick();
  assert.deepEqual(log, []);
  gate.release();
  gate.release();
  tick();
  assert.deepEqual(log, ["saída"]);
});

test("soltura sem aperto não agenda nada", () => {
  const { gate, add, log } = setup();
  gate.release();
  add("teclado");
  assert.deepEqual(log, ["teclado"]);
});
