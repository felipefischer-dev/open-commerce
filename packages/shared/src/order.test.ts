import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DeliveryMethod,
  formatPostalCode,
  isValidPostalCode,
  nextOrderStatus,
  normalizePostalCode,
  OrderStatus,
} from "./order.js";
import { BRAZILIAN_STATES, isValidState } from "./states.js";

test("cada situação tem um próximo passo por forma de entrega", () => {
  const { PICKUP, COURIER, COURIER_ARRANGED, CARRIER } = DeliveryMethod;
  const sent = [COURIER, COURIER_ARRANGED, CARRIER];
  const expected: Record<OrderStatus, (method: DeliveryMethod) => unknown> = {
    [OrderStatus.AWAITING_PAYMENT]: () => null,
    [OrderStatus.PAID]: () => OrderStatus.PREPARING,
    [OrderStatus.PREPARING]: (method) =>
      sent.includes(method) ? OrderStatus.SHIPPED : OrderStatus.READY,
    [OrderStatus.READY]: () => OrderStatus.DELIVERED,
    [OrderStatus.SHIPPED]: () => OrderStatus.DELIVERED,
    [OrderStatus.DELIVERED]: () => null,
    [OrderStatus.CANCELED]: () => null,
  };
  for (const status of Object.values(OrderStatus)) {
    for (const method of [PICKUP, ...sent]) {
      assert.equal(
        nextOrderStatus(status, method),
        expected[status](method),
        `${status} com ${method}`,
      );
    }
  }
});

test("normaliza, confere e mostra o CEP", () => {
  assert.equal(normalizePostalCode(" 80.000-000 "), "80000000");
  assert.ok(isValidPostalCode("80000000"));
  for (const wrong of ["", "8000000", "800000000", "80000-000", "8000000a"]) {
    assert.equal(isValidPostalCode(wrong), false, wrong);
  }
  assert.equal(formatPostalCode("80000000"), "80000-000");
  assert.equal(formatPostalCode("800"), "800");
});

test("a lista tem as 27 siglas", () => {
  assert.equal(new Set(BRAZILIAN_STATES).size, 27);
  assert.ok(isValidState("PR"));
  assert.equal(isValidState("XX"), false);
});
