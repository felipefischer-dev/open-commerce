import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CartItemStatus,
  DeliveryMethod,
  OrderStatus,
} from "@open-commerce/shared";
import {
  deliveryOption,
  EXPIRES_AT,
  orderOf,
  quoted,
  quoteOf,
  TOKEN,
  variantId,
} from "@/testing/fixtures";
import type { Cart } from "./cart";
import { type CheckoutErrors, EMPTY_FORM } from "./checkout-form";
import {
  NO_ATTEMPTS,
  type OrderAttempts,
  openDoubts,
  startAttempt,
} from "./order-attempt";
import { ShopperError, UNCERTAIN_ORDER } from "./shopper-error";
import {
  CHECKING,
  createOrderSubmitter,
  type Draft,
  orderContent,
  type SubmitWorld,
} from "./submit-order";
import type { Order, OrderInput, PlacedOrder } from "./types";

const PATH = `/pedido/${TOKEN}`;
const PAY = "https://www.mercadopago.com.br/pagar";
const PLACED: PlacedOrder = { token: TOKEN, number: 1001, paymentUrl: PAY };
const CURITIBA = { postalCode: "80010000", city: "Curitiba", state: "PR" };
const OPEN = Date.parse(EXPIRES_AT) - 60_000;
const line = (id: string) => ({
  slug: `produto-${id}`,
  variantId: variantId(id),
  quantity: 1,
});
const pickup = deliveryOption({
  id: "pickup",
  method: DeliveryMethod.PICKUP,
  priceCents: 0,
});
const pac = deliveryOption();
const FORM = {
  ...EMPTY_FORM,
  name: "Marina Duarte",
  email: "marina@example.com",
  phone: "41988887777",
};
const COMPLETE = {
  ...FORM,
  ...CURITIBA,
  street: "Rua XV de Novembro",
  number: "1505",
  district: "Centro",
  document: "52998224725",
  destination: CURITIBA,
};

function draft(changes: Partial<Draft> = {}): Draft {
  return {
    cart: [line("1")],
    form: FORM,
    quote: quoteOf([quoted("1")], { deliveryOptions: [pickup, pac] }),
    option: pickup,
    waiting: null,
    result: { destination: null, loading: false, error: null },
    searching: false,
    ...changes,
  };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

/** O navegador e a loja de mentira. `steps` conta o que houve, em ordem. */
function start(changes: Partial<SubmitWorld> = {}) {
  const steps: string[] = [];
  const sent: OrderInput[] = [];
  const kept = {
    attempts: NO_ATTEMPTS as OrderAttempts,
    /** O que estava guardado na hora de cada envio. */
    onSend: [] as OrderAttempts[],
    cart: [line("1"), line("2")] as Cart,
    path: "/finalizar",
    errors: null as CheckoutErrors | null,
    failure: null as string | null,
    outdated: false,
    keys: 0,
  };
  const { send = async () => PLACED, ...rest } = changes;
  const submitter = createOrderSubmitter({
    readOrder: async () => ({ order: orderOf(), now: OPEN }),
    attempts: {
      read: () => kept.attempts,
      write: (attempts) => {
        kept.attempts = attempts;
      },
    },
    changeCart: (change) => {
      steps.push("carrinho");
      kept.cart = change(kept.cart).cart;
    },
    clearForm: () => steps.push("formulário"),
    now: () => 0,
    createKey: () => `chave-${++kept.keys}`,
    waits: [],
    replaceUrl: (path) => {
      steps.push("endereço");
      kept.path = path;
    },
    showOrder: async (path) => {
      steps.push("pedido");
      submitter.goingTo(path);
    },
    open: (url) => steps.push(`abre ${url}`),
    focusPage: () => steps.push("foco"),
    ...rest,
    send: (input, signal) => {
      sent.push(input);
      kept.onSend.push(kept.attempts);
      return send(input, signal);
    },
  });
  const submit = (changed: Partial<Draft> = {}) =>
    submitter.submit(draft(changed), {
      invalid: (errors) => {
        kept.errors = errors;
      },
      failed: (failure, outdated) => {
        Object.assign(kept, { failure, outdated });
      },
      sending: () => steps.push("envio"),
    });
  return { submitter, submit, steps, sent, kept };
}

const DONE = ["envio", "carrinho", "formulário", "endereço", "pedido"];
const fails = (error: unknown) => () => Promise.reject(error);
const lost = new ShopperError(0, UNCERTAIN_ORDER);

test("tudo o que não pode se perder vem antes de abrir o pedido", async () => {
  const { submit, steps, kept } = start();
  await submit();
  assert.deepEqual(steps, [...DONE, `abre ${PAY}`]);
  assert.deepEqual(kept.cart, [line("2")]);
  assert.deepEqual(kept.attempts, NO_ATTEMPTS);
  assert.equal(kept.path, PATH);
});

test("se o roteador recarregar a página, o pedido já está guardado", async () => {
  // Ele nunca responde: o documento está sendo trocado.
  const { submit, kept } = start({ showOrder: () => new Promise(() => {}) });
  void submit();
  await tick();
  assert.deepEqual(kept.cart, [line("2")]);
  assert.deepEqual(kept.attempts, NO_ATTEMPTS);
  assert.equal(kept.path, PATH);
});

test("se a página do pedido não abrir, ela é carregada por inteiro", async () => {
  const { submit, steps, kept } = start({
    showOrder: fails(new Error("rota")),
  });
  await submit();
  assert.equal(steps.at(-1), `abre ${PATH}`);
  assert.equal(kept.failure, null);
});

test("a chave é guardada antes de o pedido sair", async () => {
  const { submit, sent, kept } = start({ send: fails(lost) });
  await submit();
  const [atSend = NO_ATTEMPTS] = kept.onSend;
  assert.equal(atSend.last?.key, sent[0]?.idempotencyKey);
  assert.equal(openDoubts(atSend, 0).length, 1);
});

test("clicar de novo durante o envio não manda outro", async () => {
  let answer = (_: PlacedOrder) => {};
  const { submit, sent } = start({
    send: () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  });
  const first = submit();
  // Sem esperar: um segundo envio nunca teria resposta.
  void submit();
  await tick();
  assert.equal(sent.length, 1);
  answer(PLACED);
  await first;
  // O pedido existe e a página está trocando.
  void submit();
  await tick();
  assert.equal(sent.length, 1);
});

test("com os valores da tela vencidos, nada é enviado", async () => {
  const fresh = { destination: CURITIBA, loading: false, error: null };
  const carrier = { form: COMPLETE, option: pac };
  const other = { ...CURITIBA, city: "Colombo" };
  const stale: Partial<Draft>[] = [
    { result: { ...fresh, loading: true } },
    { result: { ...fresh, error: "Caiu." } },
    { searching: true },
    { ...carrier, result: { ...fresh, destination: other } },
    { ...carrier, result: { ...fresh, destination: null } },
    // O orçamento novo não chegou: a escolhida ainda não vale.
    { ...carrier, option: null, waiting: pac, result: fresh },
  ];
  for (const changes of stale) {
    const { submit, sent, kept } = start();
    await submit(changes);
    assert.deepEqual([sent.length, kept.failure], [0, CHECKING]);
    assert.equal(kept.outdated, changes.result?.error === "Caiu.");
  }
  const { submit, sent } = start();
  await submit({ ...carrier, result: fresh });
  assert.equal(sent.length, 1);
});

test("com erro nos campos ou item com problema, nada é enviado", async () => {
  const { submit, sent, kept } = start();
  await submit({ form: EMPTY_FORM });
  assert.ok(kept.errors?.name);
  const gone = quoted("1", { status: CartItemStatus.UNAVAILABLE });
  await submit({ quote: quoteOf([gone]) });
  assert.equal(sent.length, 0);
});

test("a entrega que espera o endereço cobra o que falta nele", async () => {
  const { submit, kept } = start();
  const form = { ...COMPLETE, city: "", state: "", destination: null };
  await submit({ form, option: null, waiting: pac });
  assert.deepEqual(Object.keys(kept.errors ?? {}), ["city", "state"]);
});

test("recusado, dá para tentar de novo com a mesma chave e sem dúvida", async () => {
  const refused = new ShopperError(409, "O preço mudou.");
  const { submit, sent, kept, steps } = start({ send: fails(refused) });
  await submit();
  assert.deepEqual([kept.failure, kept.outdated], ["O preço mudou.", true]);
  assert.deepEqual(openDoubts(kept.attempts, 0), []);
  await submit();
  assert.equal(sent[0]?.idempotencyKey, sent[1]?.idempotencyKey);
  assert.deepEqual(steps, ["envio", "envio"]);
  assert.equal(kept.cart.length, 2);
});

test("sem resposta, a dúvida fica, mesmo com outro envio recusado", async () => {
  const errors: unknown[] = [new TypeError("rede"), new ShopperError(409, "x")];
  const { submit, kept } = start({ send: () => fails(errors.shift())() });
  await submit();
  assert.equal(kept.failure, UNCERTAIN_ORDER);
  await submit({ form: { ...FORM, note: "Outra" } });
  assert.deepEqual(
    openDoubts(kept.attempts, 0).map(({ key }) => key),
    ["chave-1"],
  );
});

test("o pedido que chega resolve só a dúvida dele", async () => {
  const { submit, kept } = start();
  kept.attempts = startAttempt(NO_ATTEMPTS, "antigo", 0, () => "a").attempts;
  await submit();
  assert.deepEqual(
    openDoubts(kept.attempts, 0).map(({ key }) => key),
    ["a"],
  );
});

test("quem sai da página não é levado ao pagamento, e a dúvida fica", async () => {
  const { submitter, submit, kept, steps } = start({
    send: async () => {
      submitter.stop();
      return PLACED;
    },
  });
  await submit();
  assert.deepEqual(steps, ["envio"]);
  assert.equal(openDoubts(kept.attempts, 0).length, 1);
});

test("quem sai no meio do envio não recebe o aviso de falha", async () => {
  const { submitter, submit, kept } = start({
    send: async () => {
      submitter.stop();
      throw lost;
    },
  });
  await submit();
  assert.equal(kept.failure, null);
  assert.equal(openDoubts(kept.attempts, 0).length, 1);
});

test("um link clicado com o pedido abrindo vale mais que o pagamento", async () => {
  // O endereço já é o do pedido; só o roteador sabe que a pessoa desviou.
  for (const end of [async () => {}, fails(new Error("rota"))]) {
    const { submitter, submit, kept, steps } = start({
      showOrder: (path) => {
        submitter.goingTo(path);
        submitter.goingTo("/carrinho");
        return end();
      },
    });
    await submit();
    assert.equal(kept.path, PATH);
    assert.equal(steps.at(-1), "endereço");
    assert.deepEqual(kept.cart, [line("2")]);
  }
});

test("um link clicado durante o envio não é desfeito pelo pedido", async () => {
  const { submitter, submit, kept, steps } = start({
    send: async () => {
      submitter.goingTo("/carrinho");
      return PLACED;
    },
  });
  await submit();
  assert.equal(steps.at(-1), "endereço");
  // Nada se perde: o pedido existe, e o carrinho já não tem os itens dele.
  assert.deepEqual(kept.attempts, NO_ATTEMPTS);
  assert.deepEqual(kept.cart, [line("2")]);
});

test("ir para outra parte da mesma página não é sair", async () => {
  const { submitter, submit, steps } = start({
    send: async () => {
      submitter.goingTo("/carrinho");
      submitter.goingTo(null);
      return PLACED;
    },
  });
  await submit();
  assert.equal(steps.at(-1), `abre ${PAY}`);
});

test("desfeita a mudança, o envio usa a chave que ficou em dúvida", async () => {
  const errors: unknown[] = [lost, new ShopperError(409, "x"), lost];
  const { submit, sent } = start({ send: () => fails(errors.shift())() });
  await submit();
  await submit({ form: { ...FORM, note: "Outra" } });
  await submit();
  assert.deepEqual(
    sent.map(({ idempotencyKey }) => idempotencyKey),
    ["chave-1", "chave-2", "chave-1"],
  );
});

const { form, option, quote } = draft();
assert.ok(option);
const same = orderContent(form, option, quote);

/** O segundo envio de um pedido que ficou sem resposta. */
async function retry(read: () => Promise<Order>): Promise<string | undefined> {
  const { submit, steps, kept, sent } = start({
    readOrder: async () => ({ order: await read(), now: OPEN }),
  });
  kept.attempts = startAttempt(NO_ATTEMPTS, same, 0, () => "a").attempts;
  await submit();
  assert.equal(sent[0]?.idempotencyKey, "a");
  return steps.at(-1);
}

test("repetir um envio em dúvida só abre o pagamento se ainda dá para pagar", async () => {
  assert.equal(await retry(async () => orderOf()), `abre ${PAY}`);
  const paid = orderOf({ status: OrderStatus.PAID });
  assert.equal(await retry(async () => paid), "foco");
  assert.equal(await retry(fails(new Error("rede"))), "foco");
});

test("sem página de pagamento segura, a pessoa fica no pedido", async () => {
  for (const paymentUrl of [null, "javascript:alert(1)"]) {
    const { submit, steps } = start({
      send: async () => ({ ...PLACED, paymentUrl }),
    });
    await submit();
    assert.deepEqual(steps, [...DONE, "foco"]);
  }
});
