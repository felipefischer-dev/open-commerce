import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ProductAvailability,
  ProductStatus,
  StoreTheme,
} from "@open-commerce/shared";
import {
  FREIGHT_SANDBOX,
  isReady,
  type Reading,
  type SetupItem,
  type SetupReadings,
  setupChecklist,
  setupSummary,
} from "@/lib/setup";
import type {
  DeliverySettings,
  Integrations,
  ProductSummary,
  Store,
} from "@/lib/types";

const product: ProductSummary = {
  id: "a",
  name: "Caneca",
  status: ProductStatus.PUBLISHED,
  availability: ProductAvailability.IN_STOCK,
  minPriceCents: 1000,
  maxPriceCents: 1000,
  totalStock: 2,
  activeVariantCount: 1,
  thumbUrl: null,
  updatedAt: "2026-12-23T12:00:00.000Z",
};
const store: Store = {
  name: "Oficina",
  theme: StoreTheme.ESSENTIAL,
  colors: { primary: "#1e3a5f", background: "#ffffff" },
  document: "",
  address: "",
  email: "loja@example.com",
  whatsapp: "41987654321",
  returnPolicy: "",
  revision: 1,
};
const off: DeliverySettings = {
  city: "",
  state: "",
  pickup: { enabled: false, address: "", instructions: "", days: 0 },
  courier: { enabled: false, tiers: [] },
  courierArranged: { enabled: false, instructions: "" },
  carrier: { enabled: false, originPostalCode: "" },
  revision: 1,
};
const pickup = { ...off, pickup: { ...off.pickup, enabled: true } };
const arranged = {
  ...off,
  courierArranged: { enabled: true, instructions: "" },
};
const carrier = {
  ...off,
  carrier: { enabled: true, originPostalCode: "80000000" },
};
const configured: Integrations = {
  payments: true,
  freight: true,
  freightSandbox: false,
  email: true,
};

function read<T>(data: T): Reading<T> {
  return { data, failed: false };
}
const loading = { data: undefined, failed: false };
const failed = { data: undefined, failed: true };

const everything: SetupReadings = {
  products: read([product]),
  delivery: read(pickup),
  store: read(store),
  integrations: read(configured),
};

function itemOf(
  id: SetupItem["id"],
  changes: Partial<SetupReadings>,
): SetupItem {
  const items = setupChecklist({ ...everything, ...changes });
  const item = items.find((candidate) => candidate.id === id);
  assert.ok(item);
  return item;
}

function summaryOf(changes: Partial<SetupReadings>): string {
  return setupSummary(setupChecklist({ ...everything, ...changes }));
}

test("com tudo pronto, a loja está pronta para vender", () => {
  const items = setupChecklist(everything);
  assert.deepEqual(
    items.map(({ state }) => state),
    ["done", "done", "done", "done"],
  );
  assert.ok(isReady(items));
  assert.equal(setupSummary(items), "Sua loja está pronta para vender.");
});

test("só conta produto publicado, com estoque ou sob encomenda", () => {
  const state = (changes: Partial<ProductSummary>) =>
    itemOf("product", { products: read([{ ...product, ...changes }]) }).state;
  assert.equal(state({}), "done");
  assert.equal(state({ totalStock: null }), "done");
  assert.equal(state({ totalStock: 0 }), "missing");
  assert.equal(state({ status: ProductStatus.DRAFT }), "missing");
  assert.equal(
    state({ status: ProductStatus.DRAFT, totalStock: null }),
    "missing",
  );
  const sold = { ...product, id: "b", totalStock: 0 };
  assert.equal(
    itemOf("product", { products: read([sold, product]) }).state,
    "done",
  );
});

test("o link do produto depende de já haver algum", () => {
  const link = (products: ProductSummary[]) =>
    itemOf("product", { products: read(products) }).link?.to;
  assert.equal(link([]), "/produtos/novo");
  assert.equal(link([{ ...product, totalStock: 0 }]), "/produtos");
});

test("a entrega precisa aparecer de verdade para quem compra", () => {
  const item = (changes: Partial<SetupReadings>) => itemOf("delivery", changes);
  const withoutWhatsapp = read({ ...store, whatsapp: "" });
  const withoutFreight = read({ ...configured, freight: false });

  const nothing = item({ delivery: read(off) });
  assert.equal(nothing.state, "missing");
  assert.equal(nothing.link?.to, "/entregas");

  assert.equal(item({ delivery: read(arranged) }).state, "done");
  const mute = item({ delivery: read(arranged), store: withoutWhatsapp });
  assert.equal(mute.state, "missing");
  assert.equal(mute.link?.to, "/loja");

  assert.equal(item({ delivery: read(carrier) }).state, "done");
  const unplugged = item({
    delivery: read(carrier),
    integrations: withoutFreight,
  });
  assert.equal(unplugged.state, "missing");
  assert.match(unplugged.text, /Melhor Envio/);
});

test("só com a transportadora, teste não vale e produção pede as medidas", () => {
  const sandbox = read({ ...configured, freightSandbox: true });
  const testing = itemOf("delivery", {
    delivery: read(carrier),
    integrations: sandbox,
  });
  assert.equal(testing.state, "missing");
  assert.equal(testing.text, FREIGHT_SANDBOX);
  assert.match(testing.link?.to ?? "", /instalacao\.md#melhor-envio$/);

  const live = itemOf("delivery", { delivery: read(carrier) });
  assert.equal(live.state, "done");
  assert.match(live.text, /peso e medidas/);
  assert.equal(live.link?.to, "/produtos");

  // Com outra entrega que aparece, a transportadora não muda nada.
  for (const delivery of [
    { ...pickup, carrier: carrier.carrier },
    { ...arranged, carrier: carrier.carrier },
  ]) {
    const item = itemOf("delivery", {
      delivery: read(delivery),
      integrations: sandbox,
    });
    assert.equal(item.state, "done");
    assert.equal(item.link, null);
  }
  // A combinada pode ou não aparecer: só dá para saber com a loja.
  const both = read({ ...arranged, carrier: carrier.carrier });
  assert.equal(
    itemOf("delivery", {
      delivery: both,
      store: failed,
      integrations: sandbox,
    }).state,
    "failed",
  );
  assert.equal(
    itemOf("delivery", {
      delivery: both,
      store: read({ ...store, whatsapp: "" }),
      integrations: sandbox,
    }).text,
    FREIGHT_SANDBOX,
  );
});

test("o que não se sabe da entrega só atrapalha quando faz diferença", () => {
  const state = (changes: Partial<SetupReadings>) =>
    itemOf("delivery", changes).state;
  const unknown = { store: failed, integrations: failed };
  assert.equal(state({ delivery: read(pickup), ...unknown }), "done");
  assert.equal(state({ delivery: read(off), ...unknown }), "missing");
  assert.equal(state({ delivery: read(arranged), store: failed }), "failed");
  assert.equal(state({ delivery: read(arranged), store: loading }), "loading");
  assert.equal(
    state({ delivery: read(carrier), integrations: failed }),
    "failed",
  );
  assert.equal(
    state({ delivery: read(carrier), integrations: loading }),
    "loading",
  );
});

test("uma leitura que falhou ou não chegou nunca vira falta", () => {
  for (const [reading, state] of [
    [loading, "loading"],
    [failed, "failed"],
  ] as const) {
    const items = setupChecklist({
      products: reading,
      delivery: reading,
      store: reading,
      integrations: reading,
    });
    assert.deepEqual(
      items.map((item) => item.state),
      [state, state, state, state],
    );
    assert.ok(items.every(({ link }) => link === null));
    assert.ok(!isReady(items));
  }
  // A atualização falhou, e a leitura antiga ficou.
  assert.equal(
    itemOf("payments", {
      integrations: {
        data: { ...configured, payments: false },
        failed: true,
      },
    }).state,
    "failed",
  );
});

test("sem Mercado Pago, aponta o guia de instalação", () => {
  const item = itemOf("payments", {
    integrations: read({ ...configured, payments: false }),
  });
  assert.equal(item.state, "missing");
  assert.match(item.link?.to ?? "", /docs\/instalacao\.md#mercado-pago$/);
});

test("os e-mails são opcionais e pedem também o da loja", () => {
  const withoutEmail = read({ ...configured, email: false });
  const nameless = read({ ...store, email: "" });

  const server = itemOf("emails", { integrations: withoutEmail });
  assert.equal(server.state, "missing");
  assert.equal(server.optional, true);
  assert.match(server.link?.to ?? "", /#e-mails$/);

  const shop = itemOf("emails", { store: nameless });
  assert.equal(shop.state, "missing");
  assert.equal(shop.link?.to, "/loja");
  assert.match(shop.text, /aviso de pedido novo/);

  assert.equal(itemOf("emails", { store: failed }).state, "failed");
  assert.equal(itemOf("emails", { integrations: loading }).state, "loading");
  assert.ok(
    isReady(setupChecklist({ ...everything, integrations: withoutEmail })),
  );
  assert.ok(isReady(setupChecklist({ ...everything, store: nameless })));
});

test("o resumo conta só o que é obrigatório", () => {
  const nothing = read([]);
  const unpaid = read({ ...configured, payments: false, email: false });
  assert.equal(summaryOf({ products: nothing }), "Falta 1 item de 3.");
  assert.equal(
    summaryOf({ products: nothing, integrations: unpaid }),
    "Faltam 2 itens de 3.",
  );
  assert.equal(
    summaryOf({ products: nothing, integrations: failed }),
    "Falta 1 item, e não deu para conferir 1.",
  );
  assert.equal(
    summaryOf({ products: failed }),
    "Não deu para conferir 1 item.",
  );
  assert.equal(
    summaryOf({ products: loading, integrations: failed }),
    "Conferindo a sua loja…",
  );
});
