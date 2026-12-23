import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DeliveryMethod,
  OrderCancelReason,
  OrderStatus,
} from "@open-commerce/shared";
import {
  addressLines,
  deadlineText,
  guidance,
  hasTrackingField,
  itemCountText,
  needsArranging,
  nextStep,
  whatsappUrl,
} from "@/lib/orders";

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
      });
      assert.equal(shown.title, title, `${status} ${method}`);
      assert.match(shown.text, text, `${status} ${method}`);
    }
  }
});

test("o pedido cancelado diz o motivo", () => {
  const textFor = (cancelReason: OrderCancelReason | null) =>
    guidance({
      status: OrderStatus.CANCELED,
      cancelReason,
      delivery: delivery(PICKUP),
    }).text;
  assert.match(textFor(OrderCancelReason.PAYMENT_EXPIRED), /não chegou/);
  assert.match(textFor(OrderCancelReason.STORE), /A loja cancelou/);
  assert.match(textFor(null), /não foi registrado/);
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
  const text = (productionDays: number, days: number | null) =>
    deadlineText({ productionDays, delivery: delivery(CARRIER, days) });
  assert.equal(text(5, 7), "12 dias (5 de produção e 7 de entrega)");
  assert.equal(text(0, 1), "1 dia");
  assert.equal(text(2, 0), "2 dias");
  assert.equal(text(0, 0), "No mesmo dia");
  assert.equal(text(0, null), "A combinar");
  assert.equal(text(1, null), "1 dia de produção, e a entrega a combinar");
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
