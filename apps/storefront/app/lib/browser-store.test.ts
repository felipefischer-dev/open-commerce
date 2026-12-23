import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createBrowserStore } from "./browser-store";

class FakeStorage {
  readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

const EMPTY: number[] = [];
let page: EventTarget;

beforeEach(() => {
  page = new EventTarget();
  Object.assign(globalThis, { window: page });
});
afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

function open(storage: () => unknown) {
  return createBrowserStore<number[]>({
    storage: storage as () => Storage,
    key: "lista",
    parse: (text) => JSON.parse(text) as number[],
    empty: EMPTY,
  });
}

/** O evento que o navegador manda quando outra aba grava. */
function otherTab(key: string | null): void {
  page.dispatchEvent(Object.assign(new Event("storage"), { key }));
}

test("devolve o mesmo objeto até algo mudar", () => {
  const storage = new FakeStorage();
  const store = open(() => storage);
  assert.equal(store.read(), EMPTY);
  store.write([1]);
  const first = store.read();
  assert.deepEqual(first, [1]);
  assert.equal(store.read(), first);
  store.write([1, 2]);
  assert.deepEqual(store.read(), [1, 2]);
});

test("a mudança de outra aba avisa e vale na leitura", () => {
  const storage = new FakeStorage();
  const store = open(() => storage);
  let calls = 0;
  const stop = store.subscribe(() => {
    calls += 1;
  });
  open(() => storage).write([7]);
  otherTab("outra-chave");
  assert.equal(calls, 0);
  otherTab("lista");
  assert.equal(calls, 1);
  assert.deepEqual(store.read(), [7]);
  otherTab(null);
  page.dispatchEvent(new Event("pageshow"));
  assert.equal(calls, 3);
  stop();
  otherTab("lista");
  store.write([8]);
  assert.equal(calls, 3);
});

test("armazenamento bloqueado ou cheio: vale na memória", () => {
  const blocked = () => {
    throw new DOMException("bloqueado", "SecurityError");
  };
  const fullStorage = new FakeStorage();
  fullStorage.setItem("lista", "[9]");
  fullStorage.setItem = () => {
    throw new DOMException("cheio", "QuotaExceededError");
  };
  for (const storage of [blocked, () => fullStorage]) {
    const store = open(storage);
    store.read();
    let calls = 0;
    store.subscribe(() => {
      calls += 1;
    });
    store.write([1]);
    assert.deepEqual(store.read(), [1]);
    assert.equal(calls, 1);
  }
});
