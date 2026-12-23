import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DeliveryMethod,
  OrderCancelReason,
  OrderStatus,
} from "@open-commerce/shared";
import {
  addressLines,
  CHANGED_ELSEWHERE,
  canRefund,
  chargebackText,
  deadlineText,
  doneNotice,
  failureResult,
  guidance,
  hasTrackingField,
  itemCountText,
  needsArranging,
  nextStep,
  paymentMethodLabel,
  refundWarnings,
  whatsappUrl,
} from "@/lib/orders";
import type { OrderPayment } from "@/lib/types";

const { PICKUP, COURIER, COURIER_ARRANGED, CARRIER } = DeliveryMethod;
const METHODS = Object.values(DeliveryMethod);

function delivery(method: DeliveryMethod, days: number | null = 0) {
  return { method, name: "", description: "", days };
}

test("cada situação tem um só próximo passo", () => {
  for (const method of METHODS) {
    assert.deepEqual(nextStep(OrderStatus.PAID, method), {
      to: OrderStatus.PREPARING,
      label: "Começar a preparar",
      confirm: false,
    });
    for (const status of [OrderStatus.READY, OrderStatus.SHIPPED]) {
      assert.deepEqual(nextStep(status, method), {
        to: OrderStatus.DELIVERED,
        label: "Marcar como entregue",
        confirm: true,
      });
    }
    for (const status of [
      OrderStatus.AWAITING_PAYMENT,
      OrderStatus.DELIVERED,
      OrderStatus.CANCELED,
    ]) {
      assert.equal(nextStep(status, method), null);
    }
  }
});

test("depois do preparo, a retirada fica pronta e o resto é enviado", () => {
  assert.deepEqual(nextStep(OrderStatus.PREPARING, PICKUP), {
    to: OrderStatus.READY,
    label: "Marcar como pronto para retirada",
    confirm: false,
  });
  for (const method of [COURIER, COURIER_ARRANGED, CARRIER]) {
    assert.deepEqual(nextStep(OrderStatus.PREPARING, method), {
      to: OrderStatus.SHIPPED,
      label: "Marcar como enviado",
      confirm: false,
    });
  }
});

test("cada situação explica o que fazer, em todas as entregas", () => {
  const same: Partial<Record<OrderStatus, [string, RegExp]>> = {
    [OrderStatus.AWAITING_PAYMENT]: ["Espere o pagamento", /não prepare/],
    [OrderStatus.PAID]: ["Prepare o pedido", /pagamento foi confirmado/],
    [OrderStatus.READY]: ["Entregue a quem vier buscar", /da retirada/],
    [OrderStatus.SHIPPED]: ["Acompanhe a entrega", /quando o pedido chegar/],
    [OrderStatus.DELIVERED]: ["Pedido entregue", /Não falta nada/],
    [OrderStatus.CANCELED]: ["Pedido cancelado", /motivo/],
  };
  const preparing: Record<DeliveryMethod, [string, RegExp]> = {
    [PICKUP]: ["Separe para a retirada", /já puder buscar/],
    [COURIER]: ["Envie o pedido", /sair da loja/],
    [COURIER_ARRANGED]: ["Envie o pedido", /sair da loja/],
    [CARRIER]: ["Envie o pedido", /sair da loja/],
  };
  for (const status of Object.values(OrderStatus)) {
    for (const method of METHODS) {
      const [title, text] = same[status] ?? preparing[method];
      const shown = guidance({
        status,
        cancelReason: null,
        delivery: delivery(method),
        payment: null,
      });
      assert.equal(shown.title, title, `${status} ${method}`);
      assert.match(shown.text, text, `${status} ${method}`);
    }
  }
});

const AT = "2026-12-23T12:00:00.000Z";

function paid(changes: Partial<OrderPayment> = {}): OrderPayment {
  return {
    id: "1001",
    method: "pix",
    amountCents: 12_580,
    paidAt: AT,
    refundedAt: null,
    chargedBack: false,
    ...changes,
  };
}

const refunded = paid({ refundedAt: AT });
const disputed = paid({ chargedBack: true });

test("o pedido cancelado diz o motivo e o que houve com o dinheiro", () => {
  const { PAYMENT_EXPIRED, STORE, REFUNDED } = OrderCancelReason;
  const cases: [OrderCancelReason | null, OrderPayment | null, RegExp][] = [
    [PAYMENT_EXPIRED, null, /^O pagamento não chegou no prazo/],
    [
      PAYMENT_EXPIRED,
      refunded,
      /chegou depois do prazo.*devolução de R\$\s125,80 foi enviada/,
    ],
    [STORE, null, /^A loja cancelou antes do pagamento/],
    [
      STORE,
      refunded,
      /^A loja cancelou, e a devolução de R\$\s125,80 foi enviada/,
    ],
    [STORE, disputed, /contestar a cobrança\. O painel não devolveu nada/],
    [STORE, paid(), /a devolução não aparece aqui/],
    [
      REFUNDED,
      refunded,
      /^O dinheiro foi devolvido pelo Mercado Pago, e por isso/,
    ],
    [null, null, /não foi registrado/],
  ];
  for (const [cancelReason, payment, expected] of cases) {
    const { title, text } = guidance({
      status: OrderStatus.CANCELED,
      cancelReason,
      delivery: delivery(PICKUP),
      payment,
    });
    assert.equal(title, "Pedido cancelado");
    assert.match(text, expected);
    if (cancelReason !== null) assert.match(text, /voltaram ao estoque/);
  }
});

test("devolvido depois de sair da loja também conta que a devolução foi enviada", () => {
  const textFor = (status: OrderStatus, payment: OrderPayment) =>
    guidance({
      status,
      cancelReason: null,
      delivery: delivery(CARRIER),
      payment,
    }).text;
  for (const status of [OrderStatus.SHIPPED, OrderStatus.DELIVERED]) {
    assert.match(
      textFor(status, refunded),
      /devolução de R\$\s125,80 foi enviada/,
    );
    assert.doesNotMatch(textFor(status, paid()), /devolução/);
    assert.doesNotMatch(textFor(status, disputed), /devolução/);
  }
});

test("só o pedido pago que está na loja pode ser cancelado com devolução", () => {
  assert.deepEqual(Object.values(OrderStatus).filter(canRefund), [
    OrderStatus.PAID,
    OrderStatus.PREPARING,
    OrderStatus.READY,
  ]);
});

test("a pergunta diz o valor, o estoque e o e-mail só quando se sabe", () => {
  const text = (payment: OrderPayment | null, email?: boolean) =>
    refundWarnings({ totalCents: 9900, payment }, email).join(" ");
  assert.match(text(paid()), /R\$\s125,80 voltam inteiros pelo Mercado Pago/);
  assert.match(text(paid()), /mesmo meio usado/);
  assert.match(text(paid()), /voltam ao estoque/);
  assert.match(text(paid()), /não pode ser desfeito/);
  assert.match(text(null), /R\$\s99,00/);
  assert.doesNotMatch(text(paid()), /e-mail/);
  assert.match(text(paid(), true), /recebe um e-mail/);
  assert.match(text(paid(), false), /avise quem comprou/);
  assert.match(text(disputed), /contestou a cobrança/);
  assert.doesNotMatch(text(disputed), /voltam inteiros/);
});

test("o aviso depois de cancelar conta o que aconteceu", () => {
  const { CANCELED, PREPARING } = OrderStatus;
  assert.equal(
    doneNotice({ status: PREPARING, payment: paid() }),
    "Situação alterada para: Em preparo.",
  );
  assert.equal(
    doneNotice({ status: CANCELED, payment: null }),
    "Pedido cancelado.",
  );
  assert.match(
    doneNotice({ status: CANCELED, payment: refunded }),
    /cancelado e devolução de R\$\s125,80 enviada pelo Mercado Pago/,
  );
  assert.match(
    doneNotice({ status: CANCELED, payment: disputed }),
    /Nada foi devolvido/,
  );
});

test("depois de uma falha, vale a situação lida de novo", () => {
  const { PAID, PREPARING, SHIPPED, CANCELED } = OrderStatus;
  const cancel = { from: PAID, to: CANCELED };
  const lost = { status: 0, message: "Sem resposta" };
  const conflict = { status: 409, message: "Recusado" };
  const current = (status: OrderStatus, payment = paid()) => ({
    status,
    payment,
  });

  assert.deepEqual(failureResult(cancel, conflict, current(PAID)), {
    error: "Recusado",
  });
  const done = failureResult(cancel, lost, current(CANCELED, refunded));
  assert.ok("notice" in done);
  assert.match(done.notice, /devolução/);
  assert.deepEqual(
    failureResult(cancel, conflict, current(CANCELED, refunded)),
    { error: CHANGED_ELSEWHERE },
  );
  assert.deepEqual(failureResult(cancel, conflict, current(PREPARING)), {
    error: CHANGED_ELSEWHERE,
  });
  for (const [payment, expected] of [
    [refunded, /^A devolução foi enviada pelo Mercado Pago, mas/],
    [disputed, /contestou a cobrança/],
  ] as const) {
    const left = failureResult(cancel, conflict, current(SHIPPED, payment));
    assert.ok("error" in left);
    assert.match(left.error, expected);
  }
});

test("sem saber se a devolução saiu, manda conferir antes de enviar", () => {
  const { AWAITING_PAYMENT, PAID, PREPARING, READY, SHIPPED, CANCELED } =
    OrderStatus;
  const text = (from: OrderStatus, to: OrderStatus, status: number) => {
    const result = failureResult(
      { from, to },
      { status, message: "Falhou." },
      { status: from, payment: paid() },
    );
    assert.ok("error" in result);
    return result.error;
  };
  for (const from of [PAID, PREPARING, READY]) {
    for (const status of [0, 500, 502, 504]) {
      assert.equal(
        text(from, CANCELED, status),
        "Falhou. A devolução pode ter sido feita. Confira no Mercado Pago antes de enviar o pedido.",
      );
    }
    for (const status of [400, 404, 409]) {
      assert.equal(text(from, CANCELED, status), "Falhou.");
    }
  }
  assert.equal(text(AWAITING_PAYMENT, CANCELED, 502), "Falhou.");
  assert.equal(text(PAID, PREPARING, 0), "Falhou.");
  assert.equal(text(PREPARING, SHIPPED, 502), "Falhou.");
});

test("pedido contestado na loja não manda preparar nem enviar", () => {
  const { PAID, PREPARING, READY, SHIPPED, DELIVERED } = OrderStatus;
  const shown = (status: OrderStatus, payment: OrderPayment) =>
    guidance({
      status,
      cancelReason: null,
      delivery: delivery(PICKUP),
      payment,
    });
  for (const status of [PAID, PREPARING, READY]) {
    const { title, text } = shown(status, disputed);
    assert.equal(title, "Confira a contestação antes de continuar");
    assert.doesNotMatch(text, /confirmado|[Mm]arque|[Pp]repare/);
    assert.notEqual(shown(status, paid()).title, title);
  }
  for (const status of [SHIPPED, DELIVERED]) {
    assert.deepEqual(shown(status, disputed), shown(status, paid()));
  }
});

test("a contestação pede a conferência que serve para cada situação", () => {
  for (const status of [
    OrderStatus.PAID,
    OrderStatus.PREPARING,
    OrderStatus.READY,
  ]) {
    assert.match(chargebackText(status), /antes de enviar ou entregar/);
  }
  assert.match(chargebackText(OrderStatus.SHIPPED), /já saiu da loja/);
  assert.match(chargebackText(OrderStatus.DELIVERED), /já foi entregue/);
  assert.match(chargebackText(OrderStatus.CANCELED), /não envie nada/);
  for (const status of Object.values(OrderStatus)) {
    assert.match(chargebackText(status), /Mercado Pago/);
  }
});

test("o meio de pagamento sai em português, até o desconhecido", () => {
  assert.equal(paymentMethodLabel("pix"), "Pix");
  assert.equal(paymentMethodLabel("credit_card"), "Cartão de crédito");
  assert.equal(paymentMethodLabel("debit_card"), "Cartão de débito");
  assert.equal(paymentMethodLabel("account_money"), "Saldo do Mercado Pago");
  for (const other of ["", "digital_currency", "constructor"]) {
    assert.equal(paymentMethodLabel(other), "Mercado Pago");
  }
});

test("lembra de combinar a entrega só antes de enviar", () => {
  const asks = (status: OrderStatus, method: DeliveryMethod) =>
    needsArranging({ status, delivery: delivery(method) });
  assert.equal(asks(OrderStatus.PAID, COURIER_ARRANGED), true);
  assert.equal(asks(OrderStatus.PREPARING, COURIER_ARRANGED), true);
  assert.equal(asks(OrderStatus.SHIPPED, COURIER_ARRANGED), false);
  assert.equal(asks(OrderStatus.AWAITING_PAYMENT, COURIER_ARRANGED), false);
  assert.equal(asks(OrderStatus.PAID, COURIER), false);
});

test("o rastreio só existe na transportadora, ao enviar e depois", () => {
  const shows = (status: OrderStatus, method: DeliveryMethod) =>
    hasTrackingField({ status, delivery: delivery(method) });
  assert.equal(shows(OrderStatus.PREPARING, CARRIER), true);
  assert.equal(shows(OrderStatus.SHIPPED, CARRIER), true);
  assert.equal(shows(OrderStatus.PAID, CARRIER), false);
  assert.equal(shows(OrderStatus.DELIVERED, CARRIER), false);
  assert.equal(shows(OrderStatus.SHIPPED, COURIER), false);
});

test("o prazo soma produção e entrega", () => {
  const text = (productionDays: number, days: number | null, by = COURIER) =>
    deadlineText({ productionDays, delivery: delivery(by, days) });
  assert.equal(text(5, 7), "12 dias (5 de produção e 7 de entrega)");
  assert.equal(text(0, 1), "1 dia");
  assert.equal(text(2, 0), "2 dias");
  assert.equal(text(0, 0), "No mesmo dia");
  assert.equal(text(0, null), "A combinar");
  assert.equal(text(1, null), "1 dia de produção, e a entrega a combinar");
  // A transportadora conta em dias úteis, que não se somam aos de produção.
  assert.equal(
    text(5, 7, CARRIER),
    "5 dias de produção e 7 dias úteis de entrega",
  );
  assert.equal(
    text(1, 1, CARRIER),
    "1 dia de produção e 1 dia útil de entrega",
  );
  assert.equal(text(0, 7, CARRIER), "7 dias úteis de entrega");
});

test("o endereço sai em linhas, com ou sem complemento", () => {
  const address = {
    postalCode: "80000000",
    street: "Rua das Flores",
    number: "10",
    complement: "",
    district: "Centro",
    city: "Curitiba",
    state: "PR",
  };
  assert.deepEqual(addressLines(address), [
    "Rua das Flores, 10",
    "Centro, Curitiba - PR",
    "CEP 80000-000",
  ]);
  assert.equal(
    addressLines({ ...address, complement: "Fundos" })[0],
    "Rua das Flores, 10, Fundos",
  );
});

test("conta itens no singular e no plural", () => {
  assert.equal(itemCountText(1), "1 item");
  assert.equal(itemCountText(12), "12 itens");
});

test("o WhatsApp recebe o 55 do Brasil", () => {
  assert.equal(whatsappUrl("41987654321"), "https://wa.me/5541987654321");
});
