import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DeliveryMethod,
  OrderCancelReason,
  OrderStatus,
} from "@open-commerce/shared";
import { EXPIRES_AT, orderOf } from "@/testing/fixtures";
import { deliveryDeadline } from "./delivery-texts";
import {
  cameFromPayment,
  isPayable,
  orderText,
  shouldArrange,
} from "./order-texts";
import type { Order } from "./types";

const OPEN = Date.parse(EXPIRES_AT) - 1;
const METHODS = Object.values(DeliveryMethod);

function by(method: DeliveryMethod, fields: Partial<Order> = {}): Order {
  const days = method === DeliveryMethod.COURIER_ARRANGED ? null : 7;
  const delivery = { method, name: "Correios PAC", description: "", days };
  return orderOf({ delivery, ...fields });
}

function text(order: Order, now = OPEN): string {
  const { title, lines } = orderText(order, now);
  return [title, ...lines].join(" | ");
}

/** Título e começo da frase, para cada situação e forma de entrega. */
const SAID: Record<OrderStatus, Record<DeliveryMethod, RegExp>> = {
  [OrderStatus.AWAITING_PAYMENT]: {
    [DeliveryMethod.PICKUP]: /^Aguardando o pagamento \| .*13:00, no horário/,
    [DeliveryMethod.COURIER]: /^Aguardando o pagamento \| .*13:00, no horário/,
    [DeliveryMethod.COURIER_ARRANGED]:
      /^Aguardando o pagamento \| .*13:00, no horário/,
    [DeliveryMethod.CARRIER]: /^Aguardando o pagamento \| .*13:00, no horário/,
  },
  [OrderStatus.PAID]: {
    [DeliveryMethod.PICKUP]: /^Pagamento confirmado \| A loja já pode preparar/,
    [DeliveryMethod.COURIER]:
      /^Pagamento confirmado \| A loja já pode preparar/,
    [DeliveryMethod.COURIER_ARRANGED]:
      /^Pagamento confirmado \| Agora combine a entrega/,
    [DeliveryMethod.CARRIER]:
      /^Pagamento confirmado \| A loja já pode preparar/,
  },
  [OrderStatus.PREPARING]: {
    [DeliveryMethod.PICKUP]: /^Em preparo \| A loja está preparando/,
    [DeliveryMethod.COURIER]: /^Em preparo \| A loja está preparando/,
    [DeliveryMethod.COURIER_ARRANGED]: /^Em preparo \| A loja está preparando/,
    [DeliveryMethod.CARRIER]: /^Em preparo \| A loja está preparando/,
  },
  [OrderStatus.READY]: {
    [DeliveryMethod.PICKUP]: /^Pronto para retirada \| Já pode vir buscar/,
    [DeliveryMethod.COURIER]: /^Pronto para a entrega/,
    [DeliveryMethod.COURIER_ARRANGED]: /^Pronto para a entrega/,
    [DeliveryMethod.CARRIER]: /^Pronto para a entrega/,
  },
  [OrderStatus.SHIPPED]: {
    [DeliveryMethod.PICKUP]: /^Enviado \| O pedido saiu da loja/,
    [DeliveryMethod.COURIER]: /^Enviado \| O motoboy da loja está com/,
    [DeliveryMethod.COURIER_ARRANGED]: /^Enviado \| .*que você combinou/,
    [DeliveryMethod.CARRIER]: /^Enviado \| O pedido foi enviado por Correios/,
  },
  [OrderStatus.DELIVERED]: {
    [DeliveryMethod.PICKUP]: /^Retirado \| Você já retirou/,
    [DeliveryMethod.COURIER]: /^Entregue \| O pedido já foi entregue/,
    [DeliveryMethod.COURIER_ARRANGED]: /^Entregue \| O pedido já foi entregue/,
    [DeliveryMethod.CARRIER]: /^Entregue \| O pedido já foi entregue/,
  },
  [OrderStatus.CANCELED]: {
    [DeliveryMethod.PICKUP]: /^Cancelado \| /,
    [DeliveryMethod.COURIER]: /^Cancelado \| /,
    [DeliveryMethod.COURIER_ARRANGED]: /^Cancelado \| /,
    [DeliveryMethod.CARRIER]: /^Cancelado \| /,
  },
};

for (const status of Object.values(OrderStatus)) {
  test(`situação ${status}: o que cada forma de entrega diz`, () => {
    for (const method of METHODS) {
      const order = by(method, { status });
      assert.match(text(order), SAID[status][method], method);
      // A devolução é dita em qualquer situação, e só quando houve.
      assert.doesNotMatch(text(order), /dinheiro foi devolvido/);
      assert.match(
        text({ ...order, refunded: true }),
        /dinheiro foi devolvido pelo Mercado Pago/,
      );
    }
  });
}

test("o prazo é o mesmo texto do carrinho, enquanto ainda importa", () => {
  const waiting = [
    OrderStatus.AWAITING_PAYMENT,
    OrderStatus.PAID,
    OrderStatus.PREPARING,
  ];
  for (const status of Object.values(OrderStatus)) {
    for (const method of METHODS) {
      const order = by(method, { status });
      const deadline = deliveryDeadline(order.delivery, order.productionDays);
      assert.equal(
        text(order).includes(deadline),
        waiting.includes(status),
        `${status} ${method}`,
      );
    }
  }
});

test("cada cancelamento tem o seu motivo", () => {
  const said = (cancelReason: OrderCancelReason | null) =>
    text(orderOf({ status: OrderStatus.CANCELED, cancelReason }));
  assert.match(said(OrderCancelReason.PAYMENT_EXPIRED), /prazo para pagar/);
  assert.match(said(OrderCancelReason.STORE), /A loja cancelou/);
  assert.match(said(OrderCancelReason.REFUNDED), /pagamento foi devolvido/);
  assert.match(said(null), /não vai ser entregue/);
});

test("enviado sem código de rastreio: a página diz que falta", () => {
  const order = by(DeliveryMethod.CARRIER, { status: OrderStatus.SHIPPED });
  assert.match(text(order), /ainda não informou o código/);
  assert.doesNotMatch(
    text({ ...order, trackingCode: "AA1" }),
    /ainda não informou/,
  );
});

test("prazo vencido que a API ainda não cancelou não oferece pagamento", () => {
  const order = orderOf();
  const end = Date.parse(EXPIRES_AT);
  assert.equal(isPayable(order, end - 1), true);
  assert.equal(isPayable(order, end), false);
  assert.match(text(order, end), /^O prazo para pagar acabou \| Não pague/);
  // A API ainda aceita o pagamento por um tempo; depois, só a loja resolve.
  const late = end + 17 * 60_000;
  assert.match(
    text(order, late - 1),
    /a confirmação pode levar alguns minutos/,
  );
  assert.match(text(order, late), /Se você pagou, fale com a loja/);
  assert.doesNotMatch(text(order, late), /pode levar/);
  assert.equal(isPayable(orderOf({ expiresAt: null }), end - 1), false);
  assert.equal(
    isPayable(orderOf({ status: OrderStatus.PAID }), end - 1),
    false,
  );
});

test("combinar a entrega é o próximo passo só depois de pago", () => {
  const steps = Object.values(OrderStatus).filter((status) =>
    shouldArrange(by(DeliveryMethod.COURIER_ARRANGED, { status })),
  );
  assert.deepEqual(steps, [
    OrderStatus.PAID,
    OrderStatus.PREPARING,
    OrderStatus.READY,
  ]);
  assert.ok(
    !shouldArrange(by(DeliveryMethod.CARRIER, { status: OrderStatus.PAID })),
  );
});

test("a volta do Mercado Pago é reconhecida pelo endereço", () => {
  assert.ok(cameFromPayment("?collection_id=1&status=approved"));
  assert.ok(cameFromPayment("?preference_id=x"));
  assert.ok(!cameFromPayment("?utm_source=x"));
  assert.ok(!cameFromPayment(""));
});
